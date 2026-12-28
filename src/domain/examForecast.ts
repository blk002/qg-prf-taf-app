import {
  calcAbdominal,
  calcBarra,
  calcCorrida,
  calcImpulsao,
  calcShuttle,
  parseDateToIso,
  sortSimulados,
  TAF_MIN_POR_TESTE,
} from './prfTafScoring';
import type { Genero, TafSimulado } from './types';

export const FORECAST_MIN_SIMS = 3;
export const FORECAST_MIN_SPAN_DAYS = 28;

interface TestSpec {
  name: string;
  key: 'barra' | 'abdominal' | 'impulsao' | 'corrida' | 'shuttle';
  score: (value: number, isMale: boolean) => number;
  /** Variação comum de um dia para outro, usada como margem mínima. É uma estimativa do app. */
  noise: number;
  lower?: boolean;
  whole?: boolean;
}

const TESTS: TestSpec[] = [
  { name: 'Barra Fixa', key: 'barra', score: calcBarra, noise: 1, whole: true },
  { name: 'Shuttle Run', key: 'shuttle', score: calcShuttle, noise: 0.2, lower: true },
  { name: 'Impulsão', key: 'impulsao', score: calcImpulsao, noise: 0.05 },
  { name: 'Abdominal', key: 'abdominal', score: calcAbdominal, noise: 2, whole: true },
  { name: 'Corrida', key: 'corrida', score: calcCorrida, noise: 60 },
];

export interface TestForecast {
  name: string;
  key: TestSpec['key'];
  last: number;
  expected: number;
  /** Pontos no cenário ruim, esperado e bom. */
  pts: { low: number; mid: number; high: number };
}

export type ExamForecast =
  | { kind: 'FALTAM_SIMULADOS'; missing: number }
  | { kind: 'POUCO_TEMPO'; daysMissing: number }
  | {
      kind: 'PREVISAO';
      status: 'NO_CAMINHO' | 'POSSIVEL' | 'ABAIXO';
      tests: TestForecast[];
      total: { low: number; mid: number; high: number };
      /** Prova que mais precisa de atenção. */
      focus: string;
    };

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

/** Reta de tendência e distância típica dos pontos até ela. */
function trend(points: { x: number; y: number }[]) {
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  const sxx = points.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  const slope = sxx > 0 ? points.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx : 0;
  const at = (x: number) => my + slope * (x - mx);
  const spread = Math.sqrt(points.reduce((a, p) => a + (p.y - at(p.x)) ** 2, 0) / Math.max(1, n - 2));
  return { slope, at, spread };
}

/**
 * Estima a nota no dia da prova pela tendência dos simulados.
 * Nunca projeta mais tempo do que o já observado: evolução não é uma reta para sempre.
 */
export function forecastExam(
  history: TafSimulado[],
  genero: Genero,
  examDate: string,
  goalPts: number
): ExamForecast {
  const isMale = genero !== 'feminino';
  const sims = sortSimulados(history).filter(
    (s) => (s.genero !== 'feminino') === isMale && parseDateToIso(s.data)
  );
  const series = TESTS.map((spec) =>
    sims
      .filter((s) => !(s.naoRealizadas ?? []).includes(spec.name) && (s[spec.key] > 0 || spec.key === 'barra'))
      .map((s) => ({ x: dayNumber(parseDateToIso(s.data)!), y: s[spec.key] }))
  );
  const fewest = Math.min(...series.map((p) => new Set(p.map((v) => v.x)).size));
  if (fewest < FORECAST_MIN_SIMS) return { kind: 'FALTAM_SIMULADOS', missing: FORECAST_MIN_SIMS - fewest };
  const shortest = Math.min(...series.map((p) => p[p.length - 1].x - p[0].x));
  if (shortest < FORECAST_MIN_SPAN_DAYS) return { kind: 'POUCO_TEMPO', daysMissing: FORECAST_MIN_SPAN_DAYS - shortest };

  const tests = TESTS.map((spec, i): TestForecast => {
    const points = series[i];
    const last = points[points.length - 1];
    const { slope, at, spread } = trend(points);
    const horizon = Math.max(0, Math.min(dayNumber(examDate) - last.x, last.x - points[0].x));
    const margin = Math.max(spec.noise, spread);
    const expected = Math.max(0, at(last.x) + slope * horizon);
    const worse = spec.lower ? expected + margin : Math.max(0, expected - margin);
    const better = spec.lower ? Math.max(0.01, expected - margin) : expected + margin;
    const pts = (value: number) => spec.score(spec.whole ? Math.floor(value + 1e-6) : value, isMale);
    return {
      name: spec.name,
      key: spec.key,
      last: last.y,
      expected,
      pts: { low: pts(worse), mid: pts(expected), high: pts(better) },
    };
  });
  const sum = (level: 'low' | 'mid' | 'high') => tests.reduce((a, t) => a + t.pts[level], 0);
  const total = { low: sum('low'), mid: sum('mid'), high: sum('high') };
  const passes = (level: 'low' | 'mid' | 'high') =>
    tests.every((t) => t.pts[level] >= TAF_MIN_POR_TESTE) && total[level] >= goalPts;
  const focus = tests.reduce((worst, t) =>
    t.pts.mid < worst.pts.mid || (t.pts.mid === worst.pts.mid && t.pts.low < worst.pts.low) ? t : worst
  ).name;
  return {
    kind: 'PREVISAO',
    status: passes('low') ? 'NO_CAMINHO' : passes('high') ? 'POSSIVEL' : 'ABAIXO',
    tests,
    total,
    focus,
  };
}
