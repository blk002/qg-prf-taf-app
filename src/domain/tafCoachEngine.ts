import {
  calcAbdominal,
  calcBarra,
  calcCorrida,
  calcImpulsao,
  calcShuttle,
  findWeakestTest,
  sortSimulados,
} from './prfTafScoring';
import type { CoachGapInsight, ReadinessLevel, TafSimulado } from './types';

export const READINESS_OPTIONS: { level: ReadinessLevel; label: string; shortTip: string }[] = [
  {
    level: 'ALTA',
    label: 'Alta',
    shortTip: 'Energia alta: mantenha os ritmos-alvo e busque progressão nas séries.',
  },
  {
    level: 'NORMAL',
    label: 'Normal',
    shortTip: 'Prontidão equilibrada: siga a prescrição do dia sem pular aquecimento.',
  },
  {
    level: 'CANSADO',
    label: 'Cansado',
    shortTip: 'Fadiga alta: a força de hoje perde uma série por exercício e o tiro pode virar corrida leve.',
  },
];

export function analyzeNextPointGain(history: TafSimulado[]): CoachGapInsight | null {
  if (!history.length) return null;
  const latest = sortSimulados(history).at(-1)!;
  const isMale = latest.genero !== 'feminino';

  const weakest = findWeakestTest(history)!;
  if (weakest.lastPts >= 5) {
    return {
      testName: 'TAF Completo',
      currentPts: 5,
      nextPts: 5,
      actionTip: 'Você já atingiu 25/25 pts! Mantenha o ritmo semanal sem overtraining.',
    };
  }

  switch (weakest.name) {
    case 'Barra Fixa': {
      const target = isMale
        ? latest.barra < 3
          ? 3
          : Math.floor(latest.barra) + 1
        : ([10, 13, 16, 19, 22, 25, 28].find((t) => t > latest.barra) ?? 28);
      const nextPts = calcBarra(target, isMale);
      const unit = isMale ? 'reps' : 'seg';
      return {
        testName: 'Barra Fixa',
        currentPts: latest.ptsBarra,
        nextPts,
        actionTip: `Chegue em ${Math.round(target)} ${unit} (hoje ${Number(latest.barra.toFixed(1))}) para subir para ${nextPts.toFixed(1)} pts.`,
      };
    }
    case 'Abdominal': {
      const thresholds = isMale ? [35, 39, 43, 47, 51, 55, 59] : [28, 31, 34, 37, 40, 43, 46];
      const next = thresholds.find((t) => t > latest.abdominal) ?? thresholds[thresholds.length - 1];
      const nextPts = calcAbdominal(next, isMale);
      const delta = Math.max(1, Math.round(next - latest.abdominal));
      return {
        testName: 'Abdominal',
        currentPts: latest.ptsAbdominal,
        nextPts,
        actionTip: `+${delta} reps em 1 min (meta: ${next} reps) vale ${nextPts.toFixed(1)} pts.`,
      };
    }
    case 'Impulsão': {
      const thresholds = isMale
        ? [2.01, 2.06, 2.11, 2.16, 2.21, 2.26, 2.31]
        : [1.61, 1.66, 1.71, 1.76, 1.81, 1.86, 1.91];
      const next = thresholds.find((t) => t > latest.impulsao + 0.001) ?? thresholds[thresholds.length - 1];
      const nextPts = calcImpulsao(next, isMale);
      const deltaCm = Math.max(1, Math.round((next - latest.impulsao) * 100));
      return {
        testName: 'Impulsão',
        currentPts: latest.ptsImpulsao,
        nextPts,
        actionTip: `Ganhe +${deltaCm} cm (meta: ${next.toFixed(2)} m) para ir a ${nextPts.toFixed(1)} pts.`,
      };
    }
    case 'Corrida': {
      const thresholds = isMale
        ? [2301, 2401, 2501, 2601, 2701, 2801, 2901]
        : [2001, 2101, 2201, 2301, 2401, 2501, 2601];
      const next = thresholds.find((t) => t > latest.corrida) ?? thresholds[thresholds.length - 1];
      const nextPts = calcCorrida(next, isMale);
      const deltaM = Math.max(1, Math.round(next - latest.corrida));
      return {
        testName: 'Corrida 12 min',
        currentPts: latest.ptsCorrida,
        nextPts,
        actionTip: `+${deltaM} m nos 12 min (meta: ${next} m) garante ${nextPts.toFixed(1)} pts.`,
      };
    }
    default: {
      const thresholds = isMale
        ? [13.99, 13.49, 12.99, 12.49, 11.99, 11.49, 10.99]
        : [15.99, 15.49, 14.99, 14.49, 13.99, 13.49, 12.99];
      const next =
        latest.shuttle <= 0
          ? thresholds[0]
          : (thresholds.find((t) => t < latest.shuttle && calcShuttle(t, isMale) > latest.ptsShuttle) ?? thresholds[thresholds.length - 1]);
      const nextPts = calcShuttle(next, isMale);
      return {
        testName: 'Shuttle Run',
        currentPts: latest.ptsShuttle,
        nextPts,
        actionTip: `Baixe para ${next.toFixed(2)} s no shuttle para cravar ${nextPts.toFixed(1)} pts.`,
      };
    }
  }
}
