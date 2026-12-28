/**
 * Distribui os treinos de força nos dias sem corrida.
 * Os dias são números contados a partir da segunda-feira da semana (0 = segunda, -1 = domingo anterior).
 */
export type StrengthKind = 'BARRA_A' | 'BARRA_B' | 'PERNAS';

/** Dias mínimos entre dois estímulos de barra: 2 significa sempre um dia de folga no meio (48 h). */
export const BAR_GAP_DAYS = 2;
/** Dias mínimos entre o treino de pernas e a corrida forte seguinte. */
export const LEGS_TO_HARD_RUN_DAYS = 2;

export interface StrengthScheduleInput {
  freeDays: number[];
  wanted: StrengthKind[];
  /** Dias em que a barra já foi ou será exigida (treino feito, simulado, prova). */
  barDays: number[];
  legDays: number[];
  /** Corridas fortes, feitas ou previstas, incluindo o começo da semana seguinte. */
  hardRunDays: number[];
}

const isBar = (kind: StrengthKind) => kind !== 'PERNAS';
const VALUE: Record<StrengthKind, number> = { BARRA_A: 100, PERNAS: 90, BARRA_B: 70 };

export function canPlace(kind: StrengthKind, day: number, input: StrengthScheduleInput): boolean {
  if (isBar(kind)) return input.barDays.every((d) => Math.abs(d - day) >= BAR_GAP_DAYS);
  return (
    input.legDays.every((d) => Math.abs(d - day) >= 2) &&
    input.hardRunDays.every((d) => d < day || d - day >= LEGS_TO_HARD_RUN_DAYS)
  );
}

function score(plan: Map<number, StrengthKind>, input: StrengthScheduleInput): number {
  let total = 0;
  const days = [...plan.entries()];
  const dayOf = (kind: StrengthKind) => days.find(([, k]) => k === kind)?.[0];
  for (const [day, kind] of days) {
    total += VALUE[kind];
    if (kind === 'BARRA_A' && input.hardRunDays.includes(day + 1)) total -= 4;
    if (kind === 'PERNAS') {
      // Pernas ainda cansadas do tiro de ontem: só se não houver dia melhor.
      if (input.hardRunDays.includes(day - 1)) total -= 20;
      const next = Math.min(...input.hardRunDays.filter((d) => d > day), 99);
      if (next - day >= 3) total += 3;
      if (input.freeDays.includes(day - 1) && !plan.has(day - 1)) total += 2;
    }
  }
  const a = dayOf('BARRA_A');
  const b = dayOf('BARRA_B');
  if (a !== undefined && b !== undefined && b < a) total -= 5;
  if (!plan.has(6)) total += 1;
  return total;
}

/** Testa todas as combinações (no máximo 4 dias e 3 treinos) e fica com a melhor. */
export function planStrengthDays(input: StrengthScheduleInput): Map<number, StrengthKind> {
  let best = new Map<number, StrengthKind>();
  let bestScore = -Infinity;
  const visit = (index: number, plan: Map<number, StrengthKind>, left: StrengthKind[]) => {
    if (index === input.freeDays.length) {
      const s = score(plan, input);
      if (s > bestScore) {
        bestScore = s;
        best = new Map(plan);
      }
      return;
    }
    const day = input.freeDays[index];
    for (const kind of left) {
      const taken = [...plan.entries()].filter(([, k]) => isBar(k)).map(([d]) => d);
      if (!canPlace(kind, day, { ...input, barDays: [...input.barDays, ...taken] })) continue;
      plan.set(day, kind);
      visit(index + 1, plan, left.filter((k) => k !== kind));
      plan.delete(day);
    }
    visit(index + 1, plan, left);
  };
  visit(0, new Map(), input.wanted);
  return best;
}
