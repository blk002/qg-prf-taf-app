import type { TafAvaliacao, TafSimulado, WeakTestResult } from './types';

/** Regras do Edital PRF nº 1/2021, Anexo III, subitens 2.3 e 2.4. */
export const TAF_MIN_POR_TESTE = 2;
export const TAF_MIN_MEDIA = 3;
export const TAF_MIN_TOTAL = TAF_MIN_MEDIA * 5;
/** Ordem oficial das provas (subitem 11.6) e intervalo mínimo entre elas. */
export const TAF_ORDEM = ['Barra Fixa', 'Shuttle Run', 'Impulsão', 'Abdominal', 'Corrida'] as const;
export const TAF_INTERVALO_SEG = 5 * 60;

function testScores(s: TafSimulado): [string, number][] {
  return [
    ['Barra Fixa', s.ptsBarra],
    ['Shuttle Run', s.ptsShuttle],
    ['Impulsão', s.ptsImpulsao],
    ['Abdominal', s.ptsAbdominal],
    ['Corrida', s.ptsCorrida],
  ];
}

/** Aprova só com 2,00 em cada prova e média 3,00 (15 pontos no total). */
export function avaliarTaf(sim: TafSimulado): TafAvaliacao {
  const abaixoDoMinimo = testScores(sim)
    .filter(([, pts]) => pts < TAF_MIN_POR_TESTE)
    .map(([name]) => name);
  return {
    apto: abaixoDoMinimo.length === 0 && sim.totalPts >= TAF_MIN_TOTAL,
    media: sim.totalPts / 5,
    abaixoDoMinimo,
    faltamPts: Math.max(0, TAF_MIN_TOTAL - sim.totalPts),
  };
}

/** Frase curta com a situação do simulado. */
export function resumoAvaliacao(sim: TafSimulado): string {
  const a = avaliarTaf(sim);
  if (a.apto) return `APTO · média ${a.media.toFixed(2)} (mínimo 3,00)`.replace('.', ',');
  if (a.abaixoDoMinimo.length) return `ELIMINADO em ${a.abaixoDoMinimo.join(', ')} (mínimo de 2,0 por prova)`;
  return `REPROVADO · faltam ${a.faltamPts.toFixed(1).replace('.', ',')} pts para os 15`;
}

/** Aceita DD/MM/AAAA e AAAA-MM-DD. Devolve AAAA-MM-DD, ou null se a data não existe. */
export function parseDateToIso(value: string): string | null {
  const text = String(value ?? '').trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  const parts = br ? [br[3], br[2], br[1]] : iso ? [iso[1], iso[2], iso[3]] : null;
  if (!parts) return null;
  const [y, m, d] = parts.map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isoToBr(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Do mais antigo para o mais novo, pela data da prova e não pela ordem de cadastro. */
export function sortSimulados(history: TafSimulado[]): TafSimulado[] {
  return [...history].sort(
    (a, b) =>
      (parseDateToIso(a.data) ?? '').localeCompare(parseDateToIso(b.data) ?? '') || a.id - b.id
  );
}

export interface SimuladoInput {
  data: string;
  genero: string;
  barra: number | null;
  abdominal: number | null;
  impulsao: number | null;
  corrida: number | null;
  shuttle: number | null;
}

/** Lê número digitado com vírgula ou ponto. Vazio vira null; texto inválido vira NaN. */
export function parseMark(text: string): number | null {
  const clean = String(text ?? '').trim().replace(',', '.');
  return clean === '' ? null : Number(clean);
}

export function validateSimulado(input: SimuladoInput, todayIso: string): string | null {
  const iso = parseDateToIso(input.data);
  if (!iso) return 'Data inválida. Use DD/MM/AAAA.';
  if (iso > todayIso) return 'A data do simulado não pode ser no futuro.';
  const check = (value: number | null, min: number, max: number, message: string) =>
    value !== null && value !== 0 && !(value >= min && value <= max) ? message : null;
  const wholeNumber = (value: number | null) => value === null || Number.isInteger(value);
  if (input.impulsao !== null && input.impulsao >= 50 && input.impulsao <= 400) {
    return `Impulsão em metros: digite ${(input.impulsao / 100).toFixed(2).replace('.', ',')}.`;
  }
  return (
    (input.genero === 'feminino'
      ? check(input.barra, 0.1, 180, 'Barra: informe os segundos, de 0 a 180.')
      : check(input.barra, 1, 60, 'Barra: informe as repetições, de 0 a 60.') ??
        (wholeNumber(input.barra) ? null : 'Barra: use um número inteiro.')) ??
    check(input.abdominal, 1, 100, 'Abdominal: informe as repetições, de 0 a 100.') ??
    (wholeNumber(input.abdominal) ? null : 'Abdominal: use um número inteiro.') ??
    check(input.impulsao, 0.5, 4, 'Impulsão: informe em metros, de 0,50 a 4,00.') ??
    check(input.corrida, 500, 5000, 'Corrida: informe os metros, de 500 a 5000.') ??
    check(input.shuttle, 7, 40, 'Shuttle: informe os segundos, de 7 a 40.') ??
    ([input.barra, input.abdominal, input.impulsao, input.corrida, input.shuttle].every(
      (v) => v === null || v === 0
    )
      ? 'Preencha pelo menos uma prova.'
      : null)
  );
}

export function calcBarra(value: number, isMale: boolean): number {
  if (isMale) {
    if (value < 3) return 0;
    if (value < 4) return 2;
    if (value < 5) return 2.5;
    if (value < 6) return 3;
    if (value < 7) return 3.5;
    if (value < 8) return 4;
    if (value < 9) return 4.5;
    return 5;
  }
  if (value < 10) return 0;
  if (value < 13) return 2;
  if (value < 16) return 2.5;
  if (value < 19) return 3;
  if (value < 22) return 3.5;
  if (value < 25) return 4;
  if (value < 28) return 4.5;
  return 5;
}

export function calcAbdominal(value: number, isMale: boolean): number {
  if (isMale) {
    if (value < 35) return 0;
    if (value <= 38) return 2;
    if (value <= 42) return 2.5;
    if (value <= 46) return 3;
    if (value <= 50) return 3.5;
    if (value <= 54) return 4;
    if (value <= 58) return 4.5;
    return 5;
  }
  if (value < 28) return 0;
  if (value <= 30) return 2;
  if (value <= 33) return 2.5;
  if (value <= 36) return 3;
  if (value <= 39) return 3.5;
  if (value <= 42) return 4;
  if (value <= 45) return 4.5;
  return 5;
}

export function calcImpulsao(rawValue: number, isMale: boolean): number {
  // O edital só trabalha com centímetros inteiros: frações são descartadas.
  const value = Math.floor(rawValue * 100 + 1e-6) / 100;
  if (isMale) {
    if (value <= 2.0) return 0;
    if (value <= 2.05) return 2;
    if (value <= 2.1) return 2.5;
    if (value <= 2.15) return 3;
    if (value <= 2.2) return 3.5;
    if (value <= 2.25) return 4;
    if (value <= 2.3) return 4.5;
    return 5;
  }
  if (value <= 1.6) return 0;
  if (value <= 1.65) return 2;
  if (value <= 1.7) return 2.5;
  if (value <= 1.75) return 3;
  if (value <= 1.8) return 3.5;
  if (value <= 1.85) return 4;
  if (value <= 1.9) return 4.5;
  return 5;
}

export function calcCorrida(value: number, isMale: boolean): number {
  if (isMale) {
    if (value <= 2300) return 0;
    if (value <= 2400) return 2;
    if (value <= 2500) return 2.5;
    if (value <= 2600) return 3;
    if (value <= 2700) return 3.5;
    if (value <= 2800) return 4;
    if (value <= 2900) return 4.5;
    return 5;
  }
  if (value <= 2000) return 0;
  if (value <= 2100) return 2;
  if (value <= 2200) return 2.5;
  if (value <= 2300) return 3;
  if (value <= 2400) return 3.5;
  if (value <= 2500) return 4;
  if (value <= 2600) return 4.5;
  return 5;
}

export function calcShuttle(value: number, isMale: boolean): number {
  if (value <= 0) return 0;
  if (isMale) {
    if (value >= 14.0) return 0;
    if (value >= 13.5) return 2;
    if (value >= 13.0) return 2.5;
    if (value >= 12.5) return 3;
    if (value >= 12.0) return 3.5;
    if (value >= 11.5) return 4;
    if (value >= 11.0) return 4.5;
    return 5;
  }
  if (value >= 16.0) return 0;
  if (value >= 15.5) return 2;
  if (value >= 15.0) return 2.5;
  if (value >= 14.5) return 3;
  if (value >= 14.0) return 3.5;
  if (value >= 13.5) return 4;
  if (value >= 13.0) return 4.5;
  return 5;
}

export function buildSimulado(
  id: number,
  data: string,
  genero: string,
  barra: number,
  abdominal: number,
  impulsao: number,
  corrida: number,
  shuttle: number
): TafSimulado {
  const isMale = genero !== 'feminino';
  const safe = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  barra = safe(barra);
  abdominal = safe(abdominal);
  impulsao = safe(impulsao);
  corrida = safe(corrida);
  shuttle = safe(shuttle);
  const ptsBarra = calcBarra(barra, isMale);
  const ptsAbdominal = calcAbdominal(abdominal, isMale);
  const ptsImpulsao = calcImpulsao(impulsao, isMale);
  const ptsCorrida = calcCorrida(corrida, isMale);
  const ptsShuttle = calcShuttle(shuttle, isMale);
  const totalPts = ptsBarra + ptsAbdominal + ptsImpulsao + ptsCorrida + ptsShuttle;
  return {
    id,
    data,
    genero: isMale ? 'masculino' : 'feminino',
    barra,
    abdominal,
    impulsao,
    corrida,
    shuttle,
    ptsBarra,
    ptsAbdominal,
    ptsImpulsao,
    ptsCorrida,
    ptsShuttle,
    totalPts,
  };
}

/**
 * Prova que mais precisa de treino: a menor nota do último simulado.
 * Quem está abaixo de 2,00 vem primeiro, porque elimina. A média desempata.
 */
export function findWeakestTest(history: TafSimulado[]): WeakTestResult | null {
  if (!history.length) return null;
  const sorted = sortSimulados(history);
  const latest = testScores(sorted[sorted.length - 1]);
  const all = sorted.map(testScores);
  return latest
    .map(([name, lastPts], i) => ({
      name,
      lastPts,
      averagePts: all.reduce((acc, scores) => acc + scores[i][1], 0) / all.length,
    }))
    .reduce((min, cur) =>
      cur.lastPts < min.lastPts || (cur.lastPts === min.lastPts && cur.averagePts < min.averagePts)
        ? cur
        : min
    );
}
