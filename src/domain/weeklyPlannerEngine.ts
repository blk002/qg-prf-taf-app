import { estimateRunDurationMinutes, isHardRun } from './jackDanielsPlan';
import { findWeakestTest } from './prfTafScoring';
import type {
  PlannedDaySlot,
  PlannedDayType,
  RoutineTrainingBlock,
  RunWorkout,
  TafSimulado,
  WeeklySplitPreset,
  WorkoutTemplate,
} from './types';

export const WEEKLY_SPLIT_OPTIONS: { key: WeeklySplitPreset; label: string; runDays: string[] }[] = [
  { key: 'SEG_QUA_SEX', label: 'Seg / Qua / Sex', runDays: ['seg', 'qua', 'sex'] },
  { key: 'TER_QUI_SAB', label: 'Ter / Qui / Sáb', runDays: ['ter', 'qui', 'sab'] },
  { key: 'TER_QUI_DOM', label: 'Ter / Qui / Dom', runDays: ['ter', 'qui', 'dom'] },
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

function mondayOf(iso: string): string {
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

export function buildWeeklyPlan(
  preset: WeeklySplitPreset,
  runWorkouts: RunWorkout[],
  tafHistory: TafSimulado[],
  templates: WorkoutTemplate[],
  referenceDate: Date = new Date(),
  examDate: string | null = null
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
  const hardDates = runWorkouts
    .filter((r) => (r.status === 'FEITO' || r.status === 'PARCIAL') && r.completedDate && isHardRun(r.prescription))
    .map((r) => r.completedDate as string);
  const recoveryDays = new Set<string>();

  let pendingCursor = 0;
  for (const dayKey of upcomingUnoccupiedRunDays) {
    const dayIso = dayKeyToIso[dayKey];
    if (examDate && examPlan && isExamWeek && daysBetween(dayIso, examDate) < 3) continue;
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
  const restKey = nonRunKeys.includes('dom') ? 'dom' : nonRunKeys[nonRunKeys.length - 1];
  const strengthKeys = nonRunKeys.filter((k) => k !== restKey);

  // Pernas e saltos vão no dia mais longe do próximo treino forte; os outros dois são de barra.
  const isHardDay = (key: string | undefined) =>
    Boolean(key && runAssignments[key] && isHardRun(runAssignments[key].run.prescription));
  const gapToHard = (key: string): number => {
    const start = DAY_INDEX[key];
    for (let gap = 1; gap <= 6; gap++) {
      // Depois de domingo, assume treino leve na abertura da semana seguinte e forte no 2º dia.
      const next = WEEK_ORDER[start + gap]?.[0];
      if (next ? isHardDay(next) : WEEK_ORDER[(start + gap) % 7][0] === split.runDays[1]) return gap;
    }
    return 7;
  };
  const legsKey =
    [...strengthKeys].sort((x, y) => gapToHard(y) - gapToHard(x) || DAY_INDEX[y] - DAY_INDEX[x])[0] ?? null;
  const legsAllowed = legsKey !== null && gapToHard(legsKey) >= 2;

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

  const strengthAssignments: Record<string, PlannedDaySlot> = {};
  let barDays = 0;
  strengthKeys.forEach((dayKey) => {
    if (examDate && examPlan && isExamWeek) {
      const daysToExam = daysBetween(dayKeyToIso[dayKey], examDate);
      strengthAssignments[dayKey] =
        daysToExam >= 4
          ? strengthSlot(dayKey, 'forca_barra_volume', 'Semana da prova: só o treino leve de barra, sem pernas.')
          : restSlot(dayKey, 'Semana da prova: poupe energia. Mobilidade leve e sono.');
      return;
    }
    if (dayKey === legsKey && legsAllowed) {
      strengthAssignments[dayKey] = isSpecificWeek
        ? strengthSlot(
            dayKey,
            specificId,
            weakest === 'Shuttle Run' || weakest === 'Impulsão'
              ? `Foco em ${weakest}, sua menor nota no último simulado. Longe dos tiros da semana.`
              : 'Potência e agilidade para o TAF, longe dos tiros da semana.'
          )
        : strengthSlot(dayKey, 'fort_corrida', 'Pernas fortes para correr sem dor, longe dos tiros da semana.');
      return;
    }
    barDays += 1;
    strengthAssignments[dayKey] =
      barDays === 1
        ? strengthSlot(dayKey, 'forca_barra_core', 'Dia principal de barra. Os poucos saltos mantêm a técnica sem cansar as pernas.')
        : strengthSlot(dayKey, 'forca_barra_volume', 'Segundo estímulo de barra e abdominal da semana, sem cansar as pernas.');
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
    if (examDate && examPlan && isExamWeek && !runAssignments[dayKey]) {
      const daysToExam = daysBetween(dayIso, examDate);
      if (daysToExam < 0) return restSlot(dayKey, 'Prova concluída: descanse e volte com corridas leves.');
      if (daysToExam < 3) return restSlot(dayKey, 'Véspera de prova: descanso, hidratação e sono.');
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

    if (dayKey === restKey) {
      return restSlot(dayKey, 'O corpo se adapta ao treino durante o descanso.');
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
  examDate: string | null = null
): RoutineTrainingBlock[] {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const mondayOffset = (ref.getDay() + 6) % 7;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() - mondayOffset);

  const weeklyPlan = buildWeeklyPlan(preset, runWorkouts, tafHistory, templates, ref, examDate);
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
