import { sortSimulados } from './prfTafScoring';
import { applySavedSwaps } from './exerciseSwaps';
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
  'Semana 3 do ciclo: +1 série nos dois exercícios principais',
  'Semana 4 do ciclo: menos séries, com a mesma qualidade',
];

export interface StrengthContext {
  genero: Genero;
  tafHistory: TafSimulado[];
  strengthHistory: StrengthSession[];
  readiness: ReadinessLevel;
  date: Date;
  /** Trocas lembradas por falta de equipamento. */
  swaps?: Record<string, string>;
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

/** Fração do máximo usada no dia principal; serve também para estimar o máximo novo. */
const BAR_HEAVY = 0.7;
const BAR_EASY = 0.5;
const ABS_VOLUME = 0.6;

/** Acima disto a prova já vale 5,0 com folga: a ficha só mantém. */
const BAR_KEEP = { masculino: 11, feminino: 33 };
const ABS_KEEP = { masculino: 63, feminino: 50 };

/**
 * Máximo que as séries completas indicam: quem faz todas as séries de uma faixa
 * calculada como fração do máximo já tem um máximo maior que o registrado.
 */
function impliedMax(logs: ExerciseLog[], fraction: number, minSets: number): number {
  return logs.slice(0, 4).reduce((best, l) => {
    // Série levada ao limite não prova que o máximo subiu.
    if (l.repsLeft === 0) return best;
    const reps = l.sets.map((s) => s.repsOrSeconds).filter((r) => r > 0);
    return reps.length >= minSets ? Math.max(best, Math.round(Math.min(...reps) / fraction)) : best;
  }, 0);
}

export function trainingBarMax(ctx: StrengthContext): number | null {
  const id = ctx.genero === 'feminino' ? 'barra_isometria' : 'barra_pronada';
  const implied = impliedMax(exerciseLogs(ctx.strengthHistory, id), BAR_HEAVY, 4);
  const max = currentBarMax(ctx);
  return max === null ? implied || null : Math.max(max, implied);
}

/** Máximo de abdominais em 1 min: último simulado ou o que as séries já indicam. */
export function trainingAbsMax(ctx: StrengthContext): number | null {
  const female = ctx.genero === 'feminino';
  const sims = sortSimulados(ctx.tafHistory).filter(
    (s) => (s.genero === 'feminino') === female && !(s.naoRealizadas ?? []).includes('Abdominal') && s.abdominal > 0
  );
  const sim = sims[sims.length - 1]?.abdominal ?? 0;
  if (!sim) return null;
  return Math.max(sim, impliedMax(exerciseLogs(ctx.strengthHistory, 'abdominal_prf'), ABS_VOLUME, 3));
}

const ASSISTED = {
  id: 'barra_assistida',
  name: 'Barra Assistida (Elástico)',
  cue: 'Use o elástico mais leve que permita todas as repetições com o queixo acima da barra.',
};
const NEGATIVE = {
  id: 'barra_negativa',
  name: 'Barra Negativa',
  targetRepsOrTime: '3–5 reps',
  cue: 'Suba com apoio de um banco e desça em 5 segundos, até esticar os braços.',
};

function barExercises(base: ExerciseTemplate, ctx: StrengthContext, isVolumeDay: boolean): ExerciseTemplate[] {
  const max = trainingBarMax(ctx);
  const fraction = isVolumeDay ? BAR_EASY : BAR_HEAVY;
  if (ctx.genero === 'feminino') {
    const hold: ExerciseTemplate = {
      ...base,
      id: 'barra_isometria',
      name: 'Isometria na Barra (Prova Feminina)',
      isTimed: true,
      cue: 'Queixo acima da barra sem encostar, cotovelos totalmente dobrados e corpo na vertical.',
    };
    // A prova é isométrica no alto; a barra com elástico dá força no resto do movimento.
    const assisted = { ...base, ...ASSISTED, sets: 3, targetRepsOrTime: '5–8 reps', restSeconds: 90 };
    if (max === null || max < 5) {
      return [
        { ...hold, sets: 4, targetRepsOrTime: '3–8s', cue: 'Suba com apoio de um banco e segure com o queixo acima da barra, sem encostar.' },
        isVolumeDay ? { ...assisted, sets: 2 } : assisted,
        ...(isVolumeDay ? [] : [{ ...base, ...NEGATIVE, sets: 2, restSeconds: 90 }]),
      ];
    }
    const seconds = Math.max(4, Math.round(max * fraction));
    const keep = max >= BAR_KEEP.feminino;
    return [
      { ...hold, sets: keep ? 3 : isVolumeDay ? 4 : 5, targetRepsOrTime: `${seconds}–${seconds + 3}s` },
      ...(isVolumeDay || keep ? [] : [{ ...assisted, sets: 2 }]),
    ];
  }
  if (max === null) {
    return [{ ...base, targetRepsOrTime: isVolumeDay ? 'Metade do seu máximo' : 'Pare com 2 reps na reserva' }];
  }
  if (max < 1) {
    return [
      { ...base, ...ASSISTED, sets: isVolumeDay ? 3 : 4, targetRepsOrTime: '5–8 reps', restSeconds: 90 },
      { ...base, ...NEGATIVE, sets: isVolumeDay ? 2 : 3, restSeconds: 90 },
    ];
  }
  if (max < 5) {
    const reps = Math.max(1, Math.round(max * fraction));
    return [
      { ...base, sets: isVolumeDay ? 5 : 6, targetRepsOrTime: isVolumeDay ? `${reps} reps` : `${reps}–${reps + 1} reps` },
      ...(isVolumeDay ? [] : [{ ...base, ...ASSISTED, sets: 2, targetRepsOrTime: '6–8 reps', restSeconds: 90 }]),
    ];
  }
  const low = Math.max(3, Math.round(max * fraction));
  const sets = max >= BAR_KEEP.masculino ? 3 : isVolumeDay ? 4 : 5;
  return [{ ...base, sets, targetRepsOrTime: `${low}–${low + 1} reps` }];
}

function absExercise(base: ExerciseTemplate, ctx: StrengthContext): ExerciseTemplate {
  const max = trainingAbsMax(ctx);
  if (max === null) return base;
  const sets = max >= ABS_KEEP[ctx.genero] ? Math.min(2, base.sets) : base.sets;
  if (base.id === 'abdominal_ritmo') {
    // Metade do máximo de 1 min, um pouco mais rápido.
    const low = Math.max(4, Math.round(max / 2) + 1);
    return { ...base, sets, targetRepsOrTime: `${low}–${low + 2} reps em 30s` };
  }
  const low = Math.max(5, Math.round(max * ABS_VOLUME));
  return { ...base, sets, targetRepsOrTime: `${low}–${low + 3} reps` };
}

/** Os dois exercícios que ganham série na semana 3. */
function mainExerciseIds(templateId: string, exercises: ExerciseTemplate[]): string[] {
  const bar = exercises.find((e) => e.id.startsWith('barra_'))?.id ?? '';
  switch (templateId) {
    case 'forca_barra_core':
      return [bar, 'abdominal_prf'];
    case 'forca_barra_volume':
      return [bar, 'abdominal_ritmo'];
    case 'fort_corrida':
      return ['agachamento_forca', 'terra_romeno'];
    default:
      return exercises.slice(0, 2).map((e) => e.id);
  }
}

/**
 * Ajusta a ficha padrão ao atleta: nível na barra e no abdominal, sexo, semana do ciclo e energia do dia.
 * Fichas personalizadas só recebem o corte de séries quando o dia é "Cansado".
 */
export function adaptTemplate(template: WorkoutTemplate, ctx: StrengthContext): WorkoutTemplate {
  const cycle = strengthCycleWeek(ctx.date);
  const tired = ctx.readiness === 'CANSADO';
  const custom = Boolean(template.customized);
  const exercises = template.exercises.flatMap((ex) => {
    if (custom) return [ex];
    if (ex.id === 'barra_pronada') return barExercises(ex, ctx, template.id === 'forca_barra_volume');
    if (ex.id === 'abdominal_prf' || ex.id === 'abdominal_ritmo') return [absExercise(ex, ctx)];
    return [ex];
  });
  const main = custom ? [] : mainExerciseIds(template.id, exercises);
  const adjusted = exercises.map((ex) => {
    let sets = ex.sets;
    if (cycle === 2 && main.includes(ex.id) && !tired) sets += 1;
    if (!custom && cycle === 3) sets -= 1;
    if (tired) sets -= 1;
    return { ...ex, sets: ex.sets <= 2 ? Math.max(1, Math.min(ex.sets, sets)) : Math.max(2, sets) };
  });
  return { ...template, exercises: applySavedSwaps(adjusted, ctx.swaps ?? {}) };
}

const PAIN_MEMORY_DAYS = 28;

/** Aviso quando a pessoa marcou dor neste exercício na última vez, nas últimas 4 semanas. */
export function painWarning(history: StrengthSession[], exerciseId: string, today: Date): string | null {
  const seen = [...history]
    .sort((a, b) => b.id - a.id)
    .filter((s) => s.dateIso && (s.painIds?.includes(exerciseId) || s.exercises.some((e) => e.exerciseId === exerciseId)));
  const painless = seen.findIndex((s) => !s.painIds?.includes(exerciseId));
  const streak = painless === -1 ? seen.length : painless;
  if (streak === 0) return null;
  const [y, m, d] = (seen[0].dateIso as string).split('-').map(Number);
  const age = (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(y, m - 1, d)) / 86400000;
  if (age > PAIN_MEMORY_DAYS) return null;
  const when = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  return streak >= 2
    ? `Você marcou dor aqui ${streak} vezes seguidas. Deixe este exercício de lado e procure um médico ou fisioterapeuta.`
    : `Você marcou dor aqui em ${when}. Se ainda dói, não faça. Se passou, comece mais leve e pare se voltar.`;
}

/** Exercícios cuja faixa o próprio app recalcula pelo máximo do atleta. */
const AUTO_RANGE_IDS = new Set(['barra_pronada', 'barra_isometria', 'abdominal_prf', 'abdominal_ritmo']);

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

  const left = logs[0].repsLeft;
  if (AUTO_RANGE_IDS.has(exercise.id) && range && last.every((s) => s.weightKg <= 0)) {
    if (left === 0) return `Da última vez você foi até o limite. Hoje pare com 2 reps sobrando, mesmo que faça menos.`;
    return `Meta: ${exercise.targetRepsOrTime} em todas as séries, parando antes da falha. A faixa acompanha a sua evolução.`;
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
  const same = top.weightKg > 0 ? `${kg(top.weightKg)} kg × ${top.repsOrSeconds}${unit}` : `${top.repsOrSeconds}${unit}`;
  if (left === 0) return `Da última vez não sobrou nenhuma: repita ${same} e tente terminar com 2 sobrando.`;
  if (left === 1 && atTop) return `Repita ${same}. Suba só quando sobrarem 2 no fim.`;
  const easy = left === 3 && range !== null && last.every((s) => s.repsOrSeconds >= range.low);
  if (top.weightKg > 0) {
    return atTop || easy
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
