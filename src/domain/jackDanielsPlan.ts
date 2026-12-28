import { parseRunWorkoutSteps } from './runStepParser';
import type { RunWorkout } from './types';
import { formatSec, pacesForVdot, secondsForDistance } from './vdotCalculator';

/** Abaixo deste VDOT os tiros do plano são trocados por corrida e caminhada. */
export const VDOT_MIN_TIROS = 30;

export function estimateRunDurationMinutes(prescription: string, vdot = 34): number {
  const seconds = parseRunWorkoutSteps({ prescription }, pacesForVdot(vdot)).reduce(
    (acc, step) => acc + step.durationSeconds,
    0
  );
  return Math.min(150, Math.max(10, Math.round(seconds / 60)));
}

function w(id: string, phase: string, week: number, code: string, prescription: string): RunWorkout {
  return {
    id,
    phase,
    week,
    code,
    prescription,
    status: 'PENDENTE',
    notes: '',
    completedDate: null,
    durationMin: null,
    startMin: null,
  };
}

/**
 * Plano de 1.500 m a 2 milhas, semanas 7 a 24 (54 treinos), baseado em Jack Daniels.
 * "@" marca onde entra o ritmo: ele é calculado pelo VDOT atual em renderPrescription.
 */
function planTemplates(): RunWorkout[] {
  return [
    // Fase II — Semanas 7 a 12
    w('II-7-Q1', 'II', 7, 'Q1', '60 min a @E por km'),
    w('II-7-Q2', 'II', 7, 'Q2', '20 min + 8×200 m (@), trote 200 m + 10 min'),
    w('II-7-Q3', 'II', 7, 'Q3', '10 min + 10×200 m (@), trote 200 m + 20 min'),
    w('II-8-Q1', 'II', 8, 'Q1', '60 min a @E por km'),
    w('II-8-Q2', 'II', 8, 'Q2', '20 min + 2×200 m (@), trote 200 m + 4×400 m (@), trote 400 m + 10 min'),
    w('II-8-Q3', 'II', 8, 'Q3', '20 min + 10×200 m (@), trote 200 m + 10 min'),
    w('II-9-Q1', 'II', 9, 'Q1', '60 min a @E por km'),
    w('II-9-Q2', 'II', 9, 'Q2', '10 min + 2×200 m (@), trote 200 m + 6×400 m (@), trote 400 m + 10 min'),
    w('II-9-Q3', 'II', 9, 'Q3', '10 min + 6×200 m (@), trote 200 m + 10 min + 4×200 m (@), trote 200 m + 10 min'),
    w('II-10-Q1', 'II', 10, 'Q1', '60 min a @E por km'),
    w('II-10-Q2', 'II', 10, 'Q2', '20 min + 3 séries de (200 m em @, trote 200 m, 200 m em @, trote 400 m, 400 m em @, trote 200 m) + 10 min'),
    w('II-10-Q3', 'II', 10, 'Q3', '10 min + 6×400 m (@), trote 400 m + 2×200 m (@), trote 200 m + 10 min'),
    w('II-11-Q1', 'II', 11, 'Q1', '60 min a @E por km'),
    w('II-11-Q2', 'II', 11, 'Q2', '20 min + 4×200 m (@), trote 200 m + 2×600 m (@), trote 600 m + 4×200 m (@), trote 200 m + 10 min'),
    w('II-11-Q3', 'II', 11, 'Q3', '10 min + 4 acelerações + 600 m (@), trote 600 m + 2×400 m (@), trote 400 m + 4×200 m (@), trote 200 m + 20 min'),
    w('II-12-Q1', 'II', 12, 'Q1', '60 min a @E por km'),
    w('II-12-Q2', 'II', 12, 'Q2', '10 min + 2×200 m (@), trote 200 m + 2×400 m (@), trote 400 m + 2×600 m (@), trote 600 m + 15 min'),
    w('II-12-Q3', 'II', 12, 'Q3', '10 min + 6×200 m (@), trote 200 m + 4×300 m (@), trote 300 m + 20 min'),
    // Fase III — Semanas 13 a 18
    w('III-13-Q1', 'III', 13, 'Q1', '60–70 min a @E por km + 8 acelerações'),
    w('III-13-Q2', 'III', 13, 'Q2', '10 min + 16×200 m (@), trote 200 m + 1 milha leve'),
    w('III-13-Q3', 'III', 13, 'Q3', '20 min + 4×600 m (@), trote 600 m + 4×200 m (@), trote 200 m + 15 min'),
    w('III-14-Q1', 'III', 14, 'Q1', '10 min + 8×400 m (@), trote 400 m + 20 min'),
    w('III-14-Q2', 'III', 14, 'Q2', '15 min + 4×800 m (@), trote 3 min + 6 acelerações + 15 min'),
    w('III-14-Q3', 'III', 14, 'Q3', '20 min + 3×1 milha (@), descanso 2 min + 20 min'),
    w('III-15-Q1', 'III', 15, 'Q1', '60–70 min a @E por km + 8 acelerações'),
    w('III-15-Q2', 'III', 15, 'Q2', '20 min + 4×600 m (@), trote 600 m + 4×200 m (@), trote 200 m + 10 min'),
    w('III-15-Q3', 'III', 15, 'Q3', '15 min + 8×2 min fortes (esforço de 10–12 min), trote 1 min + 1 milha leve + 4×200 m (@), trote 200 m + 15 min'),
    w('III-16-Q1', 'III', 16, 'Q1', '20 min + 8×400 m (@), trote 400 m + 15 min'),
    w('III-16-Q2', 'III', 16, 'Q2', '20 min + 4×800 m (@), trote 3 min + 6 acelerações + 15 min'),
    w('III-16-Q3', 'III', 16, 'Q3', '15 min + 3 milhas seguidas (@) + 6×200 m (@), trote 200 m + 10 min'),
    w('III-17-Q1', 'III', 17, 'Q1', '60–70 min a @E por km + 8 acelerações'),
    w('III-17-Q2', 'III', 17, 'Q2', '20 min + 4×600 m (@), trote 600 m + 4×200 m (@), trote 200 m + 10 min'),
    w('III-17-Q3', 'III', 17, 'Q3', '10 min + 4×800 m (@), trote 400 m + 4×200 m (@), trote 200 m + 20 min'),
    w('III-18-Q1', 'III', 18, 'Q1', '20 min + 2×600 m (@), trote 600 m + 3×400 m (@), trote 400 m + 4×200 m (@), trote 200 m + 10 min'),
    w('III-18-Q2', 'III', 18, 'Q2', '15 min + 4×800 m (@), trote 3 min + 6 acelerações + 10 min'),
    w('III-18-Q3', 'III', 18, 'Q3', '10 min + 3×1 milha (@), descanso 1 min + 4×200 m (@), trote 200 m + 10 min'),
    // Fase IV — Semanas 19 a 24
    w('IV-19-Q1', 'IV', 19, 'Q1', '60 min a @E por km + 8 acelerações'),
    w('IV-19-Q2', 'IV', 19, 'Q2', '10 min + 4×600 m (@), trote 600 m + 15 min'),
    w('IV-19-Q3', 'IV', 19, 'Q3', '20 min + 2 milhas seguidas (@) + 4×200 m (@), trote 200 m + 1×1 milha (@), descanso 1 min + 4×200 m (@), trote 200 m + 10 min'),
    w('IV-20-Q1', 'IV', 20, 'Q1', '60 min a @E por km + 6 acelerações'),
    w('IV-20-Q2', 'IV', 20, 'Q2', '10 min + 2×600 m (@), trote 1 km + 2×400 m (@), trote 400 m + 4×200 m (@), trote 200 m + 10 min'),
    w('IV-20-Q3', 'IV', 20, 'Q3', '20 min + 4×200 m (@), trote 200 m + 4×400 m (@), trote 400 m + 6 acelerações + 10 min'),
    w('IV-21-Q1', 'IV', 21, 'Q1', '20 min + 3 milhas seguidas (@) + 8 acelerações + 20 min'),
    w('IV-21-Q2', 'IV', 21, 'Q2', '20 min + 600 m (@), trote 600 m + 2×400 m (@), trote 400 m + 4×200 m (@), trote 200 m + 10 min'),
    w('IV-21-Q3', 'IV', 21, 'Q3', '20 min + 3×1 milha (@), descanso 2 min + 6×200 m (@), trote 200 m + 10 min (pule se houver prova no fim de semana)'),
    w('IV-22-Q1', 'IV', 22, 'Q1', '60 min a @E por km + 8 acelerações'),
    w('IV-22-Q2', 'IV', 22, 'Q2', '20 min + 8×400 m (@), trote 400 m + 10 min'),
    w('IV-22-Q3', 'IV', 22, 'Q3', '20 min + 3×1 milha (@), descanso 1 min + 8×200 m (@), trote 200 m + 10 min'),
    w('IV-23-Q1', 'IV', 23, 'Q1', '10 min + 3×1 milha (@), descanso 1 min + 4×200 m (@), trote 200 m + 10 min'),
    w('IV-23-Q2', 'IV', 23, 'Q2', '20 min + 2 séries de (1 milha em @, trote 400 m, 4×200 m em @, trote 200 m) + 1 milha leve'),
    w('IV-23-Q3', 'IV', 23, 'Q3', '10 min + 2×800 m (@), trote 3 min + 4×400 m (@), trote 400 m + 15 min (pule se houver prova grande)'),
    w('IV-24-Q1', 'IV', 24, 'Q1', '50 min a @E por km + 6 acelerações'),
    w('IV-24-Q2', 'IV', 24, 'Q2', '10 min + 2×200 m (@), trote 200 m + 2×1 milha (@), descanso 2 min + 2×200 m (@), trote 200 m + 10 min'),
    w('IV-24-Q3', 'IV', 24, 'Q3', '20 min + acelerações + dia da prova'),
  ];
}

const TEMPLATE_BY_ID = new Map(planTemplates().map((r) => [r.id, r]));

function easyText(vdot: number): string {
  const p = pacesForVdot(vdot);
  return `${formatSec(p.easyFastSec)}–${formatSec(p.easySlowSec)}`;
}

/** Corrida e caminhada para quem ainda não aguenta os tiros (VDOT abaixo de 30). */
function basePrescription(week: number, code: string): string {
  const stage = Math.max(0, week - 7);
  if (code === 'Q2') {
    const reps = Math.min(10, 5 + Math.floor(stage / 3));
    return `10 min + ${reps}×1 min moderados, caminhada 2 min + 10 min`;
  }
  const run = Math.min(12, 2 + Math.floor(stage / 2));
  const total = code === 'Q3' ? 36 : 30;
  const reps = Math.max(3, Math.round(total / (run + 1)));
  return `5 min + ${reps}×${run} min leves, caminhada 1 min + 5 min`;
}

function comebackPrescription(code: string, vdot: number): string {
  const easy = easyText(vdot);
  if (code === 'Q2') return `25 min a ${easy} por km + 4 acelerações`;
  return `${code === 'Q3' ? 35 : 30} min a ${easy} por km`;
}

export function renderPrescription(run: RunWorkout, vdot: number): string {
  const template = TEMPLATE_BY_ID.get(run.id);
  if (!template) return run.prescription;
  if (/dia da prova/i.test(template.prescription)) return template.prescription;
  if (vdot < VDOT_MIN_TIROS) return basePrescription(template.week, template.code);
  if (run.adaptation === 'RETORNO') return comebackPrescription(template.code, vdot);

  const paces = pacesForVdot(vdot);
  return template.prescription
    .replace(/a @E por km/g, `a ${easyText(vdot)} por km`)
    .replace(/(\d+) milhas seguidas \(@\)/g, (_, n: string) => {
      const total = secondsForDistance(Number(n) * 1609.34, 'T', vdot);
      return `${n} milhas seguidas (${paces.thresholdKm}, ~${formatSec(total)})`;
    })
    .replace(/1 milha (\(@\)|em @)/g, (_, slot: string) => slot.replace('@', paces.thresholdMile)
      .replace(/^/, '1 milha '))
    .replace(/(\d+) m (\(@\)|em @)/g, (_, d: string, slot: string) => {
      const meters = Number(d);
      const time = formatSec(secondsForDistance(meters, meters >= 800 ? 'I' : 'R', vdot));
      return `${d} m ${slot.replace('@', time)}`;
    });
}

/**
 * Atualiza o texto dos treinos que ainda não foram feitos para o VDOT atual e garante
 * que o plano esteja completo e em ordem. O que já foi registrado não muda.
 */
export function refreshPlan(runs: RunWorkout[], vdot: number): RunWorkout[] {
  const byId = new Map(runs.map((r) => [r.id, r]));
  const planned = planTemplates().map((template) => {
    const saved = byId.get(template.id);
    const run: RunWorkout = saved
      ? { ...saved, phase: template.phase, week: template.week, code: template.code }
      : template;
    if (run.status === 'FEITO' || run.status === 'PARCIAL') return run;
    return { ...run, prescription: renderPrescription(run, vdot) };
  });
  const extras = runs.filter((r) => !TEMPLATE_BY_ID.has(r.id));
  return [...planned, ...extras];
}

export function defaultJackDanielsWorkouts(vdot = 34): RunWorkout[] {
  return refreshPlan([], vdot);
}

/** Treino forte: tem tiros, milhas no limiar ou blocos rápidos. */
export function isHardRun(prescription: string): boolean {
  if (/leves, caminhada/.test(prescription)) return false;
  return /×/.test(prescription) || /milhas seguidas/i.test(prescription) || /dia da prova/i.test(prescription);
}

const DETRAINING: [number, number][] = [
  [5, 1],
  [7, 0.994],
  [14, 0.973],
  [21, 0.952],
  [28, 0.931],
  [35, 0.91],
  [42, 0.889],
  [49, 0.868],
  [56, 0.847],
  [70, 0.805],
  [72, 0.8],
];

/** Fator de Daniels para o VDOT depois de dias parados, sem outro treino. */
export function detrainingFactor(daysOff: number): number {
  if (daysOff <= 5) return 1;
  for (let i = 1; i < DETRAINING.length; i++) {
    const [d1, f1] = DETRAINING[i];
    const [d0, f0] = DETRAINING[i - 1];
    if (daysOff <= d1) return f0 + ((f1 - f0) * (daysOff - d0)) / (d1 - d0);
  }
  return 0.8;
}

/** Quantos treinos leves de retorno fazer antes de voltar aos tiros. */
export function comebackRunCount(daysOff: number): number {
  if (daysOff >= 28) return 6;
  if (daysOff >= 14) return 3;
  if (daysOff >= 10) return 1;
  return 0;
}
