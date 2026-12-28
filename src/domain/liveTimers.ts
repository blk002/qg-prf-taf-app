import type { RunStep, RunWorkout } from './types';

/**
 * Corrida guiada medida pelo relógio do aparelho: se a tela apagar ou o sistema
 * congelar o app, a contagem se acerta sozinha na volta.
 */
export interface GuidedRunState {
  workout: RunWorkout;
  steps: RunStep[];
  currentStepIndex: number;
  stepRemainingSeconds: number;
  totalElapsedSeconds: number;
  isRunning: boolean;
  voiceEnabled: boolean;
  /** Índices dos blocos realmente cumpridos (blocos pulados não entram). */
  completedSteps: number[];
  finished: boolean;
  /** Fim do bloco atual (ms), quando rodando. */
  stepEndsAt: number | null;
  /** Tempo já acumulado antes da última largada (ms). */
  accumulatedMs: number;
  runningSince: number | null;
}

export type GuidedEvent = { type: 'TEN' } | { type: 'STEP'; step: RunStep } | { type: 'DONE' };

export function createGuidedRun(workout: RunWorkout, steps: RunStep[], now: number): GuidedRunState {
  return {
    workout,
    steps,
    currentStepIndex: 0,
    stepRemainingSeconds: steps[0].durationSeconds,
    totalElapsedSeconds: 0,
    isRunning: true,
    voiceEnabled: true,
    completedSteps: [],
    finished: false,
    stepEndsAt: now + steps[0].durationSeconds * 1000,
    accumulatedMs: 0,
    runningSince: now,
  };
}

const add = (done: number[], index: number) => (done.includes(index) ? done : [...done, index]);

export function tickGuidedRun(
  state: GuidedRunState,
  now: number
): { next: GuidedRunState; events: GuidedEvent[] } {
  if (!state.isRunning || state.stepEndsAt === null || state.runningSince === null) {
    return { next: state, events: [] };
  }
  const events: GuidedEvent[] = [];
  let { currentStepIndex: index, stepEndsAt, completedSteps } = state;
  let moved = false;

  while (now >= stepEndsAt) {
    completedSteps = add(completedSteps, index);
    if (index + 1 >= state.steps.length) {
      const total = Math.round((state.accumulatedMs + (stepEndsAt - state.runningSince)) / 1000);
      return {
        next: {
          ...state,
          currentStepIndex: index,
          completedSteps,
          stepRemainingSeconds: 0,
          totalElapsedSeconds: total,
          accumulatedMs: total * 1000,
          isRunning: false,
          finished: true,
          stepEndsAt: null,
          runningSince: null,
        },
        events: [{ type: 'DONE' }],
      };
    }
    index += 1;
    stepEndsAt += state.steps[index].durationSeconds * 1000;
    moved = true;
  }

  const remaining = Math.max(0, Math.ceil((stepEndsAt - now) / 1000));
  // Depois de um congelamento só o bloco atual é anunciado, não todos os que passaram.
  if (moved) events.push({ type: 'STEP', step: state.steps[index] });
  else if (state.stepRemainingSeconds > 10 && remaining <= 10 && state.steps[index].durationSeconds > 20) {
    events.push({ type: 'TEN' });
  }
  return {
    next: {
      ...state,
      currentStepIndex: index,
      stepEndsAt,
      completedSteps,
      stepRemainingSeconds: remaining,
      totalElapsedSeconds: Math.floor((state.accumulatedMs + (now - state.runningSince)) / 1000),
    },
    events,
  };
}

export function pauseGuidedRun(state: GuidedRunState, now: number): GuidedRunState {
  if (!state.isRunning || state.runningSince === null || state.stepEndsAt === null) return state;
  return {
    ...state,
    isRunning: false,
    accumulatedMs: state.accumulatedMs + (now - state.runningSince),
    stepRemainingSeconds: Math.max(0, Math.ceil((state.stepEndsAt - now) / 1000)),
    runningSince: null,
    stepEndsAt: null,
  };
}

export function resumeGuidedRun(state: GuidedRunState, now: number): GuidedRunState {
  if (state.isRunning || state.finished) return state;
  return {
    ...state,
    isRunning: true,
    runningSince: now,
    stepEndsAt: now + state.stepRemainingSeconds * 1000,
  };
}

export function moveGuidedStep(state: GuidedRunState, delta: 1 | -1, now: number): GuidedRunState {
  const target = state.currentStepIndex + delta;
  if (target < 0 || target >= state.steps.length) return state;
  const current = state.steps[state.currentStepIndex];
  const elapsed = current.durationSeconds - state.stepRemainingSeconds;
  // Avançar vale como bloco feito se a maior parte dele já passou (quem corre mais rápido
  // que o previsto chega antes do tempo estimado).
  const counted = delta === 1 && elapsed >= current.durationSeconds * 0.6;
  return {
    ...state,
    finished: false,
    currentStepIndex: target,
    completedSteps: counted ? add(state.completedSteps, state.currentStepIndex) : state.completedSteps,
    stepRemainingSeconds: state.steps[target].durationSeconds,
    stepEndsAt: state.isRunning ? now + state.steps[target].durationSeconds * 1000 : null,
  };
}

/** Restaura uma corrida salva: volta pausada no ponto em que o app parou. */
export function restoreGuidedRun(raw: unknown): GuidedRunState | null {
  const g = raw as Partial<GuidedRunState> | null;
  if (!g || !g.workout?.id || !Array.isArray(g.steps) || !g.steps.length) return null;
  if (!g.steps[g.currentStepIndex ?? 0]) return null;
  return {
    ...(g as GuidedRunState),
    completedSteps: Array.isArray(g.completedSteps) ? g.completedSteps : [],
    isRunning: false,
    stepEndsAt: null,
    runningSince: null,
    accumulatedMs: (g.totalElapsedSeconds ?? 0) * 1000,
    finished: Boolean(g.finished),
  };
}
