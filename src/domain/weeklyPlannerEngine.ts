import { estimateRunDurationMinutes, isHardRun } from './jackDanielsPlan';
import { findWeakestTest, parseDateToIso } from './prfTafScoring';
import { strengthCycleWeek } from './strengthCoach';
import { BAR_GAP_DAYS, planStrengthDays, type StrengthKind } from './strengthSchedule';
import type {
  PlannedDaySlot,
  PlannedDayType,
  RoutineTrainingBlock,
  RunWorkout,
  StrengthSession,
  TafSimulado,
  WeeklySplitPreset,
  WorkoutTemplate,
} from './types';

export const WEEKLY_SPLIT_OPTIONS: { key: WeeklySplitPreset; label: string; runDays: string[]; note: string }[] = [
  { key: 'SEG_QUA_SEX', label: 'Seg / Qua / Sex', runDays: ['seg', 'qua', 'sex'], note: 'Boa recuperação: folga no sábado e pernas no domingo.' },
  { key: 'TER_QUI_SAB', label: 'Ter / Qui / Sáb', runDays: ['ter', 'qui', 'sab'], note: 'Boa recuperação: pernas na segunda e folga no domingo.' },
  { key: 'TER_QUI_DOM', label: 'Ter / Qui / Dom', runDays: ['ter', 'qui', 'dom'], note: 'Recuperação mais apertada: as pernas ficam logo depois de uma corrida forte.' },
];

const WEEK_ORDER: [string, string][] = [
  ['seg', 'Seg'],
  ['ter', 'Ter'],
  ['qua', 'Qua'],
  ['qui', 'Qui'],
  ['sex', 'Sex'],
  ['sab', 'Sáb'],
  ['dom', 'Dom'],
];

const DAY_INDEX: Record<string, number> = Object.fromEntries(
  WEEK_ORDER.map(([key], idx) => [key, idx])
);

const DAY_LABEL: Record<string, string> = Object.fromEntries(WEEK_ORDER);

function runCodeToDayType(code: string | undefined): PlannedDayType {
  if (code === 'Q2') return 'CORRIDA_Q2';
  if (code === 'Q3') return 'CORRIDA_Q3';
  return 'CORRIDA_Q1';
}

function runCodeToOrder(code: string | undefined): number {
  if (code === 'Q2') return 1;
  if (code === 'Q3') return 2;
  return 0;
}

export function formatLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return formatLocalIsoDate(new Date(y, m - 1, d + days));
}

/** Dias corridos de `from` até `to` (negativo se `to` já passou). */
export function daysBetween(from: string, to: string): number {
  const utc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86400000);
}

export function mondayOf(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return addDaysIso(iso, -((new Date(y, m - 1, d).getDay() + 6) % 7));
}

export interface ExamPlan {
  /** Semanas até a prova, contando a atual. */
  weeksLeft: number;
  /** Semanas do plano que serão usadas, em ordem. */
  weeks: number[];
  /** Semanas do plano deixadas de fora por falta de tempo. */
  dropped: number[];
  /** Semanas sobrando antes da semana da prova. */
  spare: number;
}

/**
 * Encaixa o plano na data da prova: a última semana fica reservada para a semana da prova
 * e, se faltar tempo, saem semanas intermediárias bem distribuídas.
 */
export function planForExam(
  runs: RunWorkout[],
  examDate: string | null,
  todayIso: string
): ExamPlan | null {
  if (!examDate || examDate < todayIso) return null;
  const weeksLeft = Math.round(daysBetween(mondayOf(todayIso), mondayOf(examDate)) / 7) + 1;
  const done = runs.filter((r) => r.status === 'FEITO' || r.status === 'PARCIAL').map((r) => r.week);
  const reached = done.length ? Math.max(...done) : 0;
  const pending = [
    ...new Set(runs.filter((r) => r.status === 'PENDENTE' && r.week >= reached).map((r) => r.week)),
  ].sort((a, b) => a - b);
  if (!pending.length) return { weeksLeft, weeks: [], dropped: [], spare: 0 };
  if (weeksLeft >= pending.length) {
    return { weeksLeft, weeks: pending, dropped: [], spare: weeksLeft - pending.length };
  }
  const weeks =
    weeksLeft === 1
      ? [pending[pending.length - 1]]
      : Array.from(
          { length: weeksLeft },
          (_, i) => pending[Math.round((i * (pending.length - 1)) / (weeksLeft - 1))]
        );
  return { weeksLeft, weeks, dropped: pending.filter((w) => !weeks.includes(w)), spare: 0 };
}

/** O que já foi treinado, para a agenda respeitar a recuperação de verdade. */
export interface StrengthLog {
  sessions?: StrengthSession[];
  /** Dia marcado como feito sem registro de séries. */
  markedDone?: string | null;
  /** Segunda-feira da semana em que a pessoa dispensou o simulado. */
  simuladoSkippedWeek?: string | null;
}

/** Intervalo mínimo desde o último simulado para a agenda sugerir outro. */
const SIMULADO_GAP_DAYS = 21;
/** Corridas feitas antes do primeiro simulado sugerido: é um esforço máximo. */
const RUNS_BEFORE_SIMULADO = 3;

const BAR_EXERCISE = /^(barra_|puxada_alta)/;

function sessionHasBar(session: StrengthSession): boolean {
  // Nas fichas de barra, os substitutos também cansam as costas e os braços.
  if (['forca_barra_core', 'forca_barra_volume'].includes(session.templateId)) return true;
  return session.exercises.some((e) => BAR_EXERCISE.test(e.exerciseId) && e.sets.length > 0);
}

function sessionKind(session: StrengthSession, templates: WorkoutTemplate[]): StrengthKind | null {
  if (session.templateId === 'forca_barra_core') return 'BARRA_A';
  if (session.templateId === 'forca_barra_volume') return 'BARRA_B';
  if (['fort_corrida', 'esp_impulsao', 'esp_shuttle'].includes(session.templateId)) return 'PERNAS';
  if (sessionHasBar(session)) return 'BARRA_A';
  const target = templates.find((t) => t.id === session.templateId)?.targetTest ?? '';
  return ['Corrida', 'Impulsão', 'Shuttle Run'].includes(target) ? 'PERNAS' : null;
}

/** Dias com barra: treinos registrados e simulados. */
function barDates(sessions: StrengthSession[], tafHistory: TafSimulado[]): string[] {
  return [
    ...sessions.filter((s) => s.dateIso && sessionHasBar(s)).map((s) => s.dateIso as string),
    ...tafHistory
      .filter((s) => s.barra > 0 && !(s.naoRealizadas ?? []).includes('Barra Fixa'))
      .map((s) => parseDateToIso(s.data) ?? ''),
  ].filter(Boolean);
}

/** Quando treinar barra agora quebraria as 48 h, devolve o dia do último treino de barra. */
export function recentBarDate(
  template: WorkoutTemplate,
  sessions: StrengthSession[],
  tafHistory: TafSimulado[],
  todayIso: string
): string | null {
  if (!template.exercises.some((e) => BAR_EXERCISE.test(e.id))) return null;
  return (
    barDates(sessions, tafHistory)
      .filter((d) => {
        const gap = daysBetween(d, todayIso);
        return gap >= 0 && gap < BAR_GAP_DAYS;
      })
      .sort()
      .pop() ?? null
  );
}

export function buildWeeklyPlan(
  preset: WeeklySplitPreset,
  runWorkouts: RunWorkout[],
  tafHistory: TafSimulado[],
  templates: WorkoutTemplate[],
  referenceDate: Date = new Date(),
  examDate: string | null = null,
  log: StrengthLog = {}
): PlannedDaySlot[] {
  const split = WEEKLY_SPLIT_OPTIONS.find((o) => o.key === preset) ?? WEEKLY_SPLIT_OPTIONS[0];

  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const todayIndex = (ref.getDay() + 6) % 7;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() - todayIndex);

  // Map each day of the current calendar week to its ISO date
  const dayKeyToIso: Record<string, string> = {};
  const isoToDayKey: Record<string, string> = {};
  WEEK_ORDER.forEach(([key], idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const iso = formatLocalIsoDate(d);
    dayKeyToIso[key] = iso;
    isoToDayKey[iso] = key;
  });

  const todayIso = formatLocalIsoDate(ref);
  const examPlan = planForExam(runWorkouts, examDate, todayIso);
  const finalWeek = Math.max(0, ...runWorkouts.map((r) => r.week));
  const isExamWeek = examPlan?.weeksLeft === 1;
  const pendingRuns = runWorkouts.filter((r) => {
    if (r.status !== 'PENDENTE') return false;
    if (!examPlan) return true;
    // A semana final (polimento e prova) só entra na semana da prova.
    if (r.week === finalWeek && !isExamWeek) return false;
    return examPlan.weeks.includes(r.week);
  });
  const activeWeek =
    pendingRuns[0]?.week ?? runWorkouts[runWorkouts.length - 1]?.week ?? 9;
  const activeWeekRuns = runWorkouts.filter((r) => r.week === activeWeek);

  interface AssignedRunInfo {
    run: RunWorkout;
    dayType: PlannedDayType;
    isRescheduled: boolean;
    shiftedFromLabel?: string;
  }

  const runAssignments: Record<string, AssignedRunInfo> = {};
  const usedRunIds = new Set<string>();

  // 1. Anchor runs already completed/partial on one of this calendar week's run days
  for (const run of runWorkouts) {
    const resolvedDate = run.completedDate ?? (run.status === 'PULADO' ? run.skippedDate : null);
    if (run.status === 'PENDENTE' || !resolvedDate) continue;
    const matchedDay = isoToDayKey[resolvedDate];
    if (matchedDay && split.runDays.includes(matchedDay) && !runAssignments[matchedDay]) {
      runAssignments[matchedDay] = {
        run,
        dayType: runCodeToDayType(run.code),
        isRescheduled: false,
      };
      usedRunIds.add(run.id);
    }
  }

  // 2. Anchor active-week runs completed on a non-run day of THIS week (or marked PULADO)
  //    to unoccupied past run days so the weekly timeline reflects that they are already resolved.
  const pastUnoccupiedRunDays = split.runDays.filter(
    (d) => (DAY_INDEX[d] ?? 0) < todayIndex && !runAssignments[d]
  );
  const resolvedThisWeekOrSkipped = activeWeekRuns.filter((r) => {
    if (r.status === 'PENDENTE' || usedRunIds.has(r.id)) return false;
    if (r.status === 'PULADO') return !r.skippedDate || Boolean(isoToDayKey[r.skippedDate]);
    return Boolean(r.completedDate && isoToDayKey[r.completedDate]);
  });

  resolvedThisWeekOrSkipped.forEach((run, i) => {
    const pastDay = pastUnoccupiedRunDays[i];
    if (!pastDay) return;
    runAssignments[pastDay] = {
      run,
      dayType: runCodeToDayType(run.code),
      isRescheduled: false,
    };
    usedRunIds.add(run.id);
  });

  // 3. Assign pending runs STRICTLY IN ORDER starting from today / next upcoming run day
  //    so a later workout (Q2/Q3) is NEVER prescribed while an earlier workout (Q1/Q2) is still pending.
  const upcomingUnoccupiedRunDays = split.runDays.filter(
    (d) => (DAY_INDEX[d] ?? 0) >= todayIndex && !runAssignments[d]
  );
  const missedPastRunDays = split.runDays.filter(
    (d) => (DAY_INDEX[d] ?? 0) < todayIndex && !runAssignments[d]
  );

  // Dias em que já houve treino forte de verdade (mesmo fora do dia marcado na agenda).
  const simDates = tafHistory.map((s) => parseDateToIso(s.data) ?? '').filter(Boolean);
  const hardDates = [
    ...runWorkouts
      .filter((r) => (r.status === 'FEITO' || r.status === 'PARCIAL') && r.completedDate && isHardRun(r.prescription))
      .map((r) => r.completedDate as string),
    ...simDates.filter((d) => d <= todayIso),
  ];

  // Simulado na semana leve do ciclo de força, no lugar da última corrida. A corrida só muda de dia.
  const lastRunKey = split.runDays[split.runDays.length - 1];
  const lastRunIso = dayKeyToIso[lastRunKey];
  const runsDone = runWorkouts.filter((r) => r.status === 'FEITO' || r.status === 'PARCIAL').length;
  const simuladoKey =
    strengthCycleWeek(ref) === 3 &&
    lastRunIso >= todayIso &&
    !runAssignments[lastRunKey] &&
    log.simuladoSkippedWeek !== dayKeyToIso.seg &&
    (runsDone >= RUNS_BEFORE_SIMULADO || simDates.length > 0) &&
    pendingRuns[0]?.adaptation !== 'RETORNO' &&
    simDates.every((d) => Math.abs(daysBetween(d, lastRunIso)) >= SIMULADO_GAP_DAYS) &&
    hardDates.every((d) => daysBetween(d, lastRunIso) >= 2) &&
    !(examDate && examPlan && daysBetween(lastRunIso, examDate) < 14)
      ? lastRunKey
      : null;
  const recoveryDays = new Set<string>();

  let pendingCursor = 0;
  for (const dayKey of upcomingUnoccupiedRunDays) {
    const dayIso = dayKeyToIso[dayKey];
    if (examDate && examPlan && daysBetween(dayIso, examDate) < 3) continue;
    if (dayKey === simuladoKey || simDates.includes(dayIso)) continue;
    const nextRun = pendingRuns[pendingCursor];
    if (!nextRun) break;
    // 48 h entre treinos fortes: se o último foi ontem ou hoje, este dia vira recuperação.
    if (
      isHardRun(nextRun.prescription) &&
      hardDates.some((d) => Math.abs(daysBetween(d, dayIso)) < 2)
    ) {
      recoveryDays.add(dayKey);
      continue;
    }
    pendingCursor += 1;

    const slotPos = split.runDays.indexOf(dayKey);
    const expectedPos = runCodeToOrder(nextRun.code);
    const isRescheduled =
      missedPastRunDays.length > 0 &&
      nextRun.week === activeWeek &&
      slotPos > expectedPos;
    const shiftedFromDay = split.runDays[expectedPos];

    runAssignments[dayKey] = {
      run: nextRun,
      dayType: runCodeToDayType(nextRun.code),
      isRescheduled,
      shiftedFromLabel: isRescheduled ? DAY_LABEL[shiftedFromDay] : undefined,
    };
    usedRunIds.add(nextRun.id);
  }

  // Fallback if all 54 workouts are already done (show last week's completed workouts)
  if (!examPlan && pendingRuns.length === 0 && Object.keys(runAssignments).length === 0) {
    activeWeekRuns.slice(0, 3).forEach((run, idx) => {
      const dayKey = split.runDays[idx];
      if (!dayKey) return;
      runAssignments[dayKey] = {
        run,
        dayType: runCodeToDayType(run.code),
        isRescheduled: false,
      };
    });
  }

  // Determine where the first missed pending run was moved (for helpful copy on past missed days)
  const firstPendingRun = pendingRuns[0] ?? null;
  const firstPendingTargetDayKey = firstPendingRun
    ? split.runDays.find((d) => runAssignments[d]?.run.id === firstPendingRun.id) ?? null
    : null;
  const completedTodayOrLaterDayKey = split.runDays.find(
    (d) =>
      (DAY_INDEX[d] ?? 0) >= todayIndex &&
      runAssignments[d] &&
      runAssignments[d].run.status !== 'PENDENTE'
  );

  const weakest = findWeakestTest(tafHistory)?.name ?? null;
  const nonRunKeys = WEEK_ORDER.map(([k]) => k).filter((k) => !split.runDays.includes(k));

  // Tudo em dias contados a partir da segunda desta semana.
  const mondayIso = dayKeyToIso.seg;
  const offset = (iso: string) => daysBetween(mondayIso, iso);
  const sessions = (log.sessions ?? []).filter((s) => s.dateIso && s.dateIso <= todayIso);
  const simuladoDay = simuladoKey ? [DAY_INDEX[simuladoKey]] : [];
  /** O simulado é esforço máximo nas cinco provas: o dia seguinte é folga. */
  const afterSimulado = new Set([...simDates.map(offset), ...simuladoDay].map((d) => d + 1));

  // Corridas que ainda sobram começam a semana seguinte; sem elas, assume tiros no 2º e no 3º dia.
  const nextRuns = pendingRuns.slice(pendingCursor, pendingCursor + 3);
  const nextHard = split.runDays
    .filter((_, i) => (nextRuns.length ? nextRuns[i] && isHardRun(nextRuns[i].prescription) : i > 0))
    .map((d) => DAY_INDEX[d] + 7);
  const hardRunDays = [
    ...hardDates.map(offset),
    ...Object.entries(runAssignments)
      .filter(([, a]) => a.run.status === 'PENDENTE' && isHardRun(a.run.prescription))
      .map(([day]) => DAY_INDEX[day]),
    ...nextHard,
    ...simDates.map(offset),
    ...simuladoDay,
    ...(examDate ? [offset(examDate)] : []),
  ];

  // Dia marcado como feito sem registro: vale o que estava previsto para ele.
  const markedIso = log.markedDone ?? null;
  const markedKey = markedIso ? isoToDayKey[markedIso] : undefined;
  let markedKind: StrengthKind | null = null;
  if (
    markedIso &&
    markedKey &&
    markedIso <= todayIso &&
    nonRunKeys.includes(markedKey) &&
    !sessions.some((s) => s.dateIso === markedIso) &&
    !runWorkouts.some((r) => r.completedDate === markedIso)
  ) {
    const [y, m, d] = markedIso.split('-').map(Number);
    const planned = buildWeeklyPlan(preset, runWorkouts, tafHistory, templates, new Date(y, m - 1, d), examDate, {
      sessions: sessions.filter((s) => (s.dateIso as string) < markedIso),
      simuladoSkippedWeek: log.simuladoSkippedWeek,
    }).find((s) => s.dayKey === markedKey);
    markedKind =
      planned?.type === 'FORCA_BARRA'
        ? planned.linkedTemplateId === 'forca_barra_volume'
          ? 'BARRA_B'
          : 'BARRA_A'
        : planned?.type === 'FORT_CORRIDA' || planned?.type === 'ESPECIFICO_TAF'
          ? 'PERNAS'
          : null;
  }

  const barDone = barDates(sessions, tafHistory).filter((d) => d <= todayIso).map(offset);
  const legsDone = sessions.filter((s) => sessionKind(s, templates) === 'PERNAS').map((s) => offset(s.dateIso as string));
  if (markedIso && markedKind) (markedKind === 'PERNAS' ? legsDone : barDone).push(offset(markedIso));
  const examOffset = examDate && examPlan ? offset(examDate) : null;
  const farFromExam = (day: number) => examOffset === null || examOffset - day >= 4;

  /** Melhor distribuição a partir de um dia, com o que já foi feito antes dele. */
  const strengthFrom = (fromDay: number): Map<number, StrengthKind> => {
    const before = (day: number) => day < fromDay || (fromDay === todayIndex && day === fromDay);
    const lockedToday =
      fromDay === todayIndex && (sessions.some((s) => s.dateIso === todayIso) || (markedIso === todayIso && markedKind !== null));
    const credited = new Set<StrengthKind | null>(
      sessions
        .filter((s) => offset(s.dateIso as string) >= 0 && before(offset(s.dateIso as string)))
        .map((s) => sessionKind(s, templates))
    );
    if (markedIso && markedKind && before(offset(markedIso))) credited.add(markedKind);
    const wanted: StrengthKind[] = isExamWeek ? ['BARRA_B'] : ['BARRA_A', 'PERNAS', 'BARRA_B'];
    return planStrengthDays({
      freeDays: nonRunKeys
        .map((k) => DAY_INDEX[k])
        .filter((day) => day >= fromDay && !(lockedToday && day === todayIndex) && farFromExam(day) && !afterSimulado.has(day)),
      wanted: wanted.filter((k) => !credited.has(k)),
      barDays: [...barDone.filter(before), ...simuladoDay, ...(examOffset === null ? [] : [examOffset])],
      legDays: legsDone.filter(before),
      hardRunDays,
    });
  };
  const strengthPlan = strengthFrom(todayIndex);
  const mondayPlan = todayIndex > 0 ? strengthFrom(0) : strengthPlan;

  // O dia de pernas alterna: fortalecimento em uma semana, específico (salto ou shuttle) na outra.
  const weekNumber = Math.floor(Math.round(monday.getTime() / 86400000) / 7);
  const specificId = weakest === 'Shuttle Run' || (weakest !== 'Impulsão' && weekNumber % 4 === 3) ? 'esp_shuttle' : 'esp_impulsao';
  const isSpecificWeek = weekNumber % 2 === 1;

  const strengthSlot = (dayKey: string, wantedId: string, reason: string): PlannedDaySlot => {
    const wantedTest = { fort_corrida: 'Corrida', esp_impulsao: 'Impulsão', esp_shuttle: 'Shuttle Run' }[wantedId] ?? 'Barra Fixa';
    const template =
      templates.find((t) => t.id === wantedId) ?? templates.find((t) => t.targetTest === wantedTest) ?? null;
    return {
      dayKey,
      shortLabel: DAY_LABEL[dayKey] ?? dayKey,
      type:
        wantedTest === 'Barra Fixa' ? 'FORCA_BARRA' : wantedTest === 'Corrida' ? 'FORT_CORRIDA' : 'ESPECIFICO_TAF',
      title: template?.title ?? 'Ficha de força excluída',
      subtitle: template?.subtitle ?? 'Restaure as fichas padrão na aba Treinos para voltar a ver este treino.',
      estimatedMin: template ? estimateStrengthMinutes(template) : 0,
      linkedRunId: null,
      linkedTemplateId: template?.id ?? null,
      coachReason: reason,
    };
  };

  const REASONS: Record<StrengthKind, string> = {
    BARRA_A: 'Dia principal de barra, com pelo menos 48 h desde o último treino de barra.',
    BARRA_B: 'Segundo estímulo de barra e abdominal da semana, com pelo menos um dia de folga depois do outro.',
    PERNAS: isSpecificWeek
      ? weakest === 'Shuttle Run' || weakest === 'Impulsão'
        ? `Foco em ${weakest}, sua menor nota no último simulado, a pelo menos 48 h da próxima corrida forte.`
        : 'Potência e agilidade para o TAF, a pelo menos 48 h da próxima corrida forte.'
      : 'Pernas fortes para correr melhor, a pelo menos 48 h da próxima corrida forte.',
  };
  const TEMPLATE_OF: Record<StrengthKind, string> = {
    BARRA_A: 'forca_barra_core',
    BARRA_B: 'forca_barra_volume',
    PERNAS: isSpecificWeek ? specificId : 'fort_corrida',
  };

  const strengthAssignments: Record<string, PlannedDaySlot> = {};
  nonRunKeys.forEach((dayKey) => {
    const day = DAY_INDEX[dayKey];
    const doneHere = sessions.filter((s) => s.dateIso === dayKeyToIso[dayKey]);
    if (doneHere.length || (markedKind && markedKey === dayKey)) {
      const session = doneHere[0];
      const kind = session ? sessionKind(session, templates) : markedKind;
      const base = strengthSlot(dayKey, session?.templateId ?? TEMPLATE_OF[kind ?? 'BARRA_A'], 'Treino feito neste dia.');
      strengthAssignments[dayKey] = session
        ? {
            ...base,
            type: kind === 'PERNAS' ? (session.templateId === 'fort_corrida' ? 'FORT_CORRIDA' : 'ESPECIFICO_TAF') : 'FORCA_BARRA',
            title: session.title,
          }
        : base;
      return;
    }
    const kind = strengthPlan.get(day);
    if (kind) {
      strengthAssignments[dayKey] = strengthSlot(
        dayKey,
        TEMPLATE_OF[kind],
        isExamWeek ? 'Semana da prova: só o treino leve de barra, sem pernas.' : REASONS[kind]
      );
      return;
    }
    if (day < todayIndex && mondayPlan.has(day)) {
      strengthAssignments[dayKey] = {
        ...restSlot(dayKey, 'A agenda foi refeita com os dias que restam, sem juntar dois treinos de barra.'),
        title: 'Força não registrada',
        subtitle: 'Se você treinou neste dia, o app não tem o registro das séries.',
      };
      return;
    }
    const lastBar = Math.max(...barDone.filter((d) => d <= day), -99);
    strengthAssignments[dayKey] = restSlot(
      dayKey,
      !farFromExam(day)
        ? 'Prova chegando: poupe energia. Mobilidade leve e sono.'
        : afterSimulado.has(day)
          ? 'Dia seguinte ao simulado: folga para recuperar do esforço máximo.'
          : day >= todayIndex && day - lastBar < BAR_GAP_DAYS
          ? 'Seu último treino de barra foi há menos de 48 horas. Hoje é dia de recuperar.'
          : 'O corpo se adapta ao treino durante o descanso.'
    );
  });

  return WEEK_ORDER.map(([dayKey, shortLabel]): PlannedDaySlot => {
    const dayIso = dayKeyToIso[dayKey];
    if (examDate && dayIso === examDate) {
      const examRun = runWorkouts.find((r) => r.week === finalWeek && /dia da prova/i.test(r.prescription));
      return {
        dayKey,
        shortLabel,
        type: 'PROVA',
        title: 'Dia da prova do TAF',
        subtitle: 'Barra, shuttle, impulsão, abdominal e corrida de 12 minutos, com 5 min entre as provas.',
        estimatedMin: 90,
        linkedRunId: examRun?.id ?? null,
        linkedTemplateId: null,
        coachReason: 'Aqueça 15 a 20 minutos, use o que você já testou nos treinos e respeite o seu ritmo.',
        runStatus: examRun?.status,
      };
    }
    if (examDate && examPlan && !runAssignments[dayKey]) {
      const daysToExam = daysBetween(dayIso, examDate);
      if (daysToExam < 0) return restSlot(dayKey, 'Prova concluída: descanse e volte com corridas leves.');
      if (daysToExam < 3) return restSlot(dayKey, 'Véspera de prova: descanso, hidratação e sono.');
    }
    const simuladoDone = simDates.includes(dayIso);
    const resolvedHere = runAssignments[dayKey]?.run.status;
    const trainedHere = (resolvedHere && resolvedHere !== 'PENDENTE') || sessions.some((s) => s.dateIso === dayIso);
    if (dayKey === simuladoKey || (simuladoDone && !trainedHere)) {
      return {
        dayKey,
        shortLabel,
        type: 'SIMULADO',
        title: 'Simulado do TAF',
        subtitle: 'As cinco provas na ordem oficial, com 5 min entre elas: barra, shuttle, impulsão, abdominal e corrida de 12 min.',
        estimatedMin: 75,
        linkedRunId: null,
        linkedTemplateId: null,
        coachReason: simuladoDone
          ? 'Resultado registrado. As metas de barra e abdominal já usam estas marcas.'
          : 'Esta é a semana mais leve do ciclo de força. A corrida deste dia passa para o próximo dia de corrida, sem perder a ordem.',
        runStatus: simuladoDone ? 'FEITO' : undefined,
      };
    }
    const isRunDay = split.runDays.includes(dayKey);
    if (isRunDay) {
      const assigned = runAssignments[dayKey];
      if (assigned) {
        const { run, dayType, isRescheduled, shiftedFromLabel } = assigned;
        const estimatedMin = estimateRunDurationMinutes(run.prescription);
        const baseReason = !isHardRun(run.prescription)
          ? run.adaptation === 'RETORNO'
            ? 'Corrida leve no lugar do treino forte, para recuperar ou voltar aos poucos.'
            : 'Base aeróbica: ritmo em que você consegue conversar, para ganhar volume sem fadiga.'
          : dayType === 'CORRIDA_Q3'
            ? 'Último treino forte da semana: mantenha os tempos-alvo e a postura até o fim.'
            : 'Treino forte: siga os tempos-alvo do seu VDOT, sem correr mais rápido que o pedido.';

        const coachReason = isRescheduled
          ? `Reagendado de ${shiftedFromLabel ?? 'dia anterior'}: o sistema identificou que ${run.code} ainda não foi concluído e o manteve na ordem antes de avançar. ${baseReason}`
          : baseReason;

        return {
          dayKey,
          shortLabel,
          type: dayType,
          title: `Corrida Sem ${run.week} · ${run.code}`,
          subtitle: run.prescription,
          estimatedMin,
          linkedRunId: run.id,
          linkedTemplateId: null,
          coachReason,
          runStatus: run.status,
          isRescheduled,
        };
      }

      if (recoveryDays.has(dayKey)) {
        return restSlot(dayKey, 'Seu último treino forte foi há menos de 48 horas. O próximo passa para o dia de corrida seguinte.');
      }
      if (examPlan && !pendingRuns.length) {
        return {
          dayKey,
          shortLabel,
          type: 'CORRIDA_Q1',
          title: 'Corrida de manutenção',
          subtitle:
            dayKey === split.runDays[1]
              ? '15 min leves, 6 tiros de 400 m no ritmo R com trote de 400 m e 10 min leves.'
              : '40 min em ritmo leve e 6 acelerações.',
          estimatedMin: 45,
          linkedRunId: null,
          linkedTemplateId: null,
          coachReason: 'O plano acabou antes da semana da prova. Mantenha o que ganhou até o polimento final.',
        };
      }

      // Past run day where no workout was logged -> shifted forward to preserve sequence
      const targetLabel = firstPendingTargetDayKey
        ? DAY_LABEL[firstPendingTargetDayKey]
        : DAY_LABEL[split.runDays[0]];
      const subtitle = firstPendingRun
        ? firstPendingTargetDayKey
          ? `Sem ${firstPendingRun.week} · ${firstPendingRun.code} não realizado neste dia — movido para ${targetLabel}.`
          : `Sem ${firstPendingRun.week} · ${firstPendingRun.code} aguarda o próximo dia de corrida (${targetLabel}).`
        : completedTodayOrLaterDayKey
          ? `Corrida da sequência concluída em ${DAY_LABEL[completedTodayOrLaterDayKey]}.`
          : 'Nenhuma corrida registrada neste dia.';

      return {
        dayKey,
        shortLabel,
        type: 'CORRIDA_REAGENDADA',
        title: 'Corrida reagendada',
        subtitle,
        estimatedMin: 0,
        linkedRunId: null,
        linkedTemplateId: null,
        coachReason:
          'A sequência Q1 → Q2 → Q3 é preservada automaticamente para que nenhum treino posterior seja prescrito antes de concluir o anterior.',
        rescheduledTargetDayKey: firstPendingTargetDayKey,
      };
    }

    return strengthAssignments[dayKey];
  });
}

function restSlot(dayKey: string, reason: string): PlannedDaySlot {
  return {
    dayKey,
    shortLabel: DAY_LABEL[dayKey] ?? dayKey,
    type: 'DESCANSO',
    title: 'Descanso & Recuperação',
    subtitle: 'Mobilidade leve, hidratação e sono reparador',
    estimatedMin: 0,
    linkedRunId: null,
    linkedTemplateId: null,
    coachReason: reason,
  };
}

/** Aquecimento + descanso + cerca de 40 s por série. */
export function estimateStrengthMinutes(template: WorkoutTemplate): number {
  const seconds = template.exercises.reduce((acc, e) => acc + e.sets * (e.restSeconds + 40), 0);
  return Math.max(15, Math.round((seconds + (template.warmup ? 360 : 0)) / 300) * 5);
}

export function buildPlannedRoutineBlocks(
  preset: WeeklySplitPreset,
  runWorkouts: RunWorkout[],
  tafHistory: TafSimulado[],
  templates: WorkoutTemplate[],
  preferredStartMin = 390,
  completedBlocks: RoutineTrainingBlock[] = [],
  referenceDate: Date = new Date(),
  examDate: string | null = null,
  log: StrengthLog = {}
): RoutineTrainingBlock[] {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const mondayOffset = (ref.getDay() + 6) % 7;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() - mondayOffset);

  const weeklyPlan = buildWeeklyPlan(preset, runWorkouts, tafHistory, templates, ref, examDate, log);
  const completedDates = new Set(
    completedBlocks.filter((b) => !b.isPlanned).map((b) => b.dateIso)
  );

  const result: RoutineTrainingBlock[] = [];
  weeklyPlan.forEach((slot, index) => {
    if (
      slot.type === 'DESCANSO' ||
      slot.type === 'CORRIDA_REAGENDADA' ||
      slot.estimatedMin <= 0
    ) {
      return;
    }
    if (slot.runStatus && slot.runStatus !== 'PENDENTE') return;

    const d = new Date(monday);
    d.setDate(monday.getDate() + index);
    const dateIso = formatLocalIsoDate(d);
    if (completedDates.has(dateIso)) return;

    const dur = Math.min(240, Math.max(15, slot.estimatedMin));
    const startMin = Math.min(1440 - dur, Math.max(0, preferredStartMin));
    result.push({
      // O horário faz parte do id: assim o site reposiciona o bloco quando ele muda aqui.
      id: `taf_plan_${slot.dayKey}_${startMin}`,
      dayKey: slot.dayKey,
      dateIso,
      label: slot.title,
      startMin,
      endMin: Math.min(1440, startMin + dur),
      durationMin: dur,
      note: `Planejado · ~${dur} min · ${slot.subtitle.slice(0, 48)} (App TAF)`,
      category: 'training',
      source: 'taf_app',
      isPlanned: true,
    });
  });

  return result;
}
