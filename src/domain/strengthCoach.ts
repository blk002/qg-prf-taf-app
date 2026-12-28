import { sortSimulados } from './prfTafScoring';
import { isLowerBetter } from './strengthModels';
import type {
  ExerciseLog,
  ExerciseTemplate,
  Genero,
  LoggedSet,
  ReadinessLevel,
  StrengthSession,
  TafSimulado,
  WorkoutTemplate,
} from './types';

/** Semana do ciclo de força: 0 base, 1 e 2 sobem, 3 é mais leve. */
export function strengthCycleWeek(date: Date): number {
  const midday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  midday.setDate(midday.getDate() - ((midday.getDay() + 6) % 7));
  return Math.floor(Math.round(midday.getTime() / 86400000) / 7) % 4;
}

export const CYCLE_LABELS = [
  'Semana 1 do ciclo: base',
  'Semana 2 do ciclo: tente +1 rep por série',
  'Semana 3 do ciclo: +1 série nos dois primeiros exercícios',
  'Semana 4 do ciclo: mais leve, para recuperar',
];

export interface StrengthContext {
  genero: Genero;
  tafHistory: TafSimulado[];
  strengthHistory: StrengthSession[];
  readiness: ReadinessLevel;
  date: Date;
}

/** Últimos registros de um exercício, do mais novo para o mais antigo. */
export function exerciseLogs(history: StrengthSession[], exerciseId: string): ExerciseLog[] {
  return [...history]
    .sort((a, b) => b.id - a.id)
    .flatMap((s) => s.exercises)
    .filter((l) => l.exerciseId === exerciseId && l.sets.length > 0);
}

/** Melhor marca recente na barra: último simulado ou melhor série das últimas 4 sessões. */
export function currentBarMax(ctx: StrengthContext): number | null {
  const female = ctx.genero === 'feminino';
  const sims = sortSimulados(ctx.tafHistory).filter(
    (s) => (s.genero === 'feminino') === female && !(s.naoRealizadas ?? []).includes('Barra Fixa')
  );
  const sim = sims[sims.length - 1]?.barra ?? null;
  const logs = exerciseLogs(ctx.strengthHistory, female ? 'barra_isometria' : 'barra_pronada').slice(0, 4);
  const logged = logs.length ? Math.max(...logs.flatMap((l) => l.sets.map((s) => s.repsOrSeconds))) : null;
  if (sim === null && logged === null) return null;
  return Math.max(sim ?? 0, logged ?? 0);
}

function barExercises(base: ExerciseTemplate, ctx: StrengthContext, isVolumeDay: boolean): ExerciseTemplate[] {
  const max = currentBarMax(ctx);
  if (ctx.genero === 'feminino') {
    const hold: ExerciseTemplate = {
      ...base,
      id: 'barra_isometria',
      name: 'Isometria na Barra (Prova Feminina)',
      isTimed: true,
      cue: 'Queixo acima da barra sem encostar, cotovelos totalmente dobrados e corpo na vertical.',
    };
    if (max === null || max < 5) {
      return [
        { ...hold, sets: 4, targetRepsOrTime: '3–8s (suba com apoio de um banco)' },
        { ...base, id: 'barra_negativa', name: 'Barra Negativa', sets: 3, targetRepsOrTime: '3–5 reps', cue: 'Suba com apoio e desça em 5 segundos.' },
      ];
    }
    const seconds = Math.max(4, Math.round(max * (isVolumeDay ? 0.5 : 0.7)));
    return [{ ...hold, sets: isVolumeDay ? 4 : 5, targetRepsOrTime: `${seconds}–${seconds + 3}s` }];
  }
  if (max === null) {
    return [{ ...base, targetRepsOrTime: isVolumeDay ? 'Metade do seu máximo' : 'Pare com 2 reps na reserva' }];
  }
  if (max < 1) {
    return [
      { ...base, id: 'barra_negativa', name: 'Barra Negativa', sets: isVolumeDay ? 3 : 4, targetRepsOrTime: '3–5 reps', cue: 'Suba com apoio de um banco e desça em 5 segundos, até esticar os braços.' },
      { ...base, id: 'barra_assistida', name: 'Barra Assistida (Elástico)', sets: 3, targetRepsOrTime: '5–8 reps', cue: 'Use o elástico mais leve que permita todas as repetições com o queixo acima da barra.' },
    ];
  }
  if (max < 5) {
    const reps = Math.max(1, Math.round(max * (isVolumeDay ? 0.5 : 0.6)));
    return [
      { ...base, sets: isVolumeDay ? 5 : 6, targetRepsOrTime: `${reps} reps` },
      ...(isVolumeDay
        ? []
        : [{ ...base, id: 'barra_negativa', name: 'Barra Negativa', sets: 2, targetRepsOrTime: '3–5 reps', cue: 'Suba com apoio e desça em 5 segundos.' }]),
    ];
  }
  const low = Math.max(3, Math.round(max * (isVolumeDay ? 0.5 : 0.7)));
  return [{ ...base, sets: isVolumeDay ? 4 : 5, targetRepsOrTime: `${low}–${low + 1} reps` }];
}

/**
 * Ajusta a ficha padrão ao atleta: nível na barra, sexo, semana do ciclo e energia do dia.
 * Fichas personalizadas só recebem o corte de séries quando o dia é "Cansado".
 */
export function adaptTemplate(template: WorkoutTemplate, ctx: StrengthContext): WorkoutTemplate {
  const cycle = strengthCycleWeek(ctx.date);
  const tired = ctx.readiness === 'CANSADO';
  const custom = Boolean(template.customized);
  const exercises = template.exercises.flatMap((ex) =>
    !custom && ex.id === 'barra_pronada'
      ? barExercises(ex, ctx, template.id === 'forca_barra_volume')
      : [ex]
  );
  return {
    ...template,
    exercises: exercises.map((ex, index) => {
      let sets = ex.sets;
      if (!custom && cycle === 2 && index < 2 && !tired) sets += 1;
      if (!custom && cycle === 3) sets -= 1;
      if (tired) sets -= 1;
      return { ...ex, sets: ex.sets <= 2 ? Math.max(1, Math.min(ex.sets, sets)) : Math.max(2, sets) };
    }),
  };
}

export function parseTargetRange(target?: string): { low: number; high: number } | null {
  const m = /(\d+)(?:\s*[–-]\s*(\d+))?\s*(?:reps|s\b)/i.exec(target ?? '');
  if (!m) return null;
  return { low: Number(m[1]), high: Number(m[2] ?? m[1]) };
}

function kg(value: number): string {
  return (Math.round(value * 10) / 10).toString().replace('.', ',');
}

/** Aumento de carga proporcional: 2,5% arredondado, entre 1 e 5 kg. */
function loadStep(weight: number): number {
  return Math.min(5, Math.max(1, Math.round((weight * 0.025) / 0.5) * 0.5));
}

function heaviestSet(sets: LoggedSet[]): LoggedSet {
  return sets.reduce((best, s) =>
    s.weightKg > best.weightKg || (s.weightKg === best.weightKg && s.repsOrSeconds > best.repsOrSeconds) ? s : best
  );
}

/** Meta do dia. `logs` vem do mais novo para o mais antigo. */
export function strengthProgressionTip(exercise: ExerciseTemplate, logs: ExerciseLog[]): string {
  const range = parseTargetRange(exercise.targetRepsOrTime);
  const last = logs[0]?.sets.filter((s) => s.repsOrSeconds > 0) ?? [];
  if (!last.length) return 'Meta: complete as séries com técnica limpa para registrar sua base.';

  if (isLowerBetter(exercise)) {
    const best = Math.min(...logs.slice(0, 4).flatMap((l) => l.sets).filter((s) => s.repsOrSeconds > 0).map((s) => s.repsOrSeconds));
    return `Meta: baixar de ${best.toFixed(2).replace('.', ',')} s (melhor recente).`;
  }

  const top = heaviestSet(last);
  const unit = exercise.isTimed ? 's' : ' reps';
  const failedTwice =
    range !== null &&
    logs.length >= 2 &&
    logs.slice(0, 2).every((l) => l.sets.length > 0 && heaviestSet(l.sets).repsOrSeconds < range.low);

  if (failedTwice) {
    return top.weightKg > 0
      ? `Duas sessões abaixo da faixa: baixe para ${kg(Math.round(top.weightKg * 1.8) / 2)} kg e recupere a técnica.`
      : `Duas sessões abaixo da faixa: faça séries menores (${Math.max(1, Math.floor(top.repsOrSeconds * 0.7))}${unit}) e some mais séries.`;
  }
  const atTop = range !== null && last.length >= Math.min(2, exercise.sets) && last.every((s) => s.repsOrSeconds >= range.high);
  if (top.weightKg > 0) {
    return atTop
      ? `Meta: suba para ${kg(top.weightKg + loadStep(top.weightKg))} kg × ${range!.low}${unit}.`
      : `Meta: ${kg(top.weightKg)} kg × ${top.repsOrSeconds + (exercise.isTimed ? 5 : 1)}${unit}.`;
  }
  if (atTop) return `Você completou a faixa: acrescente carga leve ou deixe o movimento mais difícil.`;
  return `Meta: ${top.repsOrSeconds + (exercise.isTimed ? 3 : 1)}${unit} na melhor série (última: ${top.repsOrSeconds}${unit}).`;
}

export function sessionVolumeKg(exercises: ExerciseLog[]): number {
  return exercises
    .filter((e) => !e.isTimed)
    .reduce((acc, e) => acc + e.sets.reduce((s, set) => s + Math.max(0, set.weightKg) * set.repsOrSeconds, 0), 0);
}

export function sessionTotalReps(exercises: ExerciseLog[]): number {
  return exercises
    .filter((e) => !e.isTimed)
    .reduce((acc, e) => acc + e.sets.reduce((s, set) => s + set.repsOrSeconds, 0), 0);
}
