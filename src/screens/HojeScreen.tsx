import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Dumbbell,
  Play,
} from 'lucide-react';
import trackHeroImg from '../assets/images/prf_track_hero.webp';
import { NoticeCard } from '../components/Dialogs';
import { Field, INPUT_CLASS, Sheet, VdotSheet } from '../components/Sheet';
import {
  ActionButton,
  LinearProgressBar,
  MetadataLine,
  SegmentedControl,
} from '../components/UiKit';
import { parseRunWorkoutSteps } from '../domain/runStepParser';
import { avaliarTaf, resumoAvaliacao, TAF_MIN_TOTAL } from '../domain/prfTafScoring';
import { EvidencePanel } from '../components/EvidencePanel';
import { CYCLE_LABELS, strengthCycleWeek } from '../domain/strengthCoach';
import { SCHEDULE_EVIDENCE } from '../domain/trainingEvidence';
import { analyzeNextPointGain, READINESS_OPTIONS } from '../domain/tafCoachEngine';
import type {
  PlannedDaySlot,
  ReadinessLevel,
  RunWorkout,
  TafAppState,
  TafSimulado,
  WeeklySplitPreset,
  WorkoutTemplate,
} from '../domain/types';
import { pacesForVdot } from '../domain/vdotCalculator';
import { addDaysIso, daysBetween, WEEKLY_SPLIT_OPTIONS, type ExamPlan } from '../domain/weeklyPlannerEngine';

function slotTag(slot: PlannedDaySlot): string {
  switch (slot.type) {
    case 'CORRIDA_Q1':
      return 'Q1';
    case 'CORRIDA_Q2':
      return 'Q2';
    case 'CORRIDA_Q3':
      return 'Q3';
    case 'CORRIDA_REAGENDADA':
      return 'ADIADO';
    case 'FORCA_BARRA':
      return 'FORÇA';
    case 'FORT_CORRIDA':
      return 'BASE';
    case 'ESPECIFICO_TAF':
      return 'TAF';
    case 'SIMULADO':
      return 'SIMULADO';
    case 'PROVA':
      return 'PROVA';
    default:
      return 'OFF';
  }
}

function formatStartMin(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatStepDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (s === 0) return `${m} min`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatIsoShortBr(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  return `${match[3]}/${match[2]}`;
}

const WEEK_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

export function HojeScreen({
  state,
  todayIso,
  examPlan,
  comeback,
  daysSinceRunTest,
  latestSimulado,
  nextPendingRun,
  isTodayRunHard,
  previewTemplate,
  onSetExamDate,
  onSwapEasy,
  onApplyVdot,
  onVdotTest,
  onDismissComeback,
  isDoneToday,
  todayDayKey,
  todayReadiness,
  weeklyPlan,
  onToggleDoneToday,
  onSelectReadiness,
  onSelectSplitPreset,
  onSelectTrainingStartMin,
  onStartGuidedRun,
  onOpenRunWorkout,
  onStartStrengthWorkout,
  onNavigateToRun,
  onNavigateToTaf,
  onStartSimulado,
  onSkipSimulado,
}: {
  state: TafAppState;
  todayIso: string;
  examPlan: ExamPlan | null;
  comeback: { daysOff: number; suggestedVdot: number } | null;
  daysSinceRunTest: number | null;
  latestSimulado: TafSimulado | null;
  nextPendingRun: RunWorkout | null;
  isTodayRunHard: boolean;
  previewTemplate: (tpl: WorkoutTemplate) => WorkoutTemplate;
  onSetExamDate: (iso: string | null) => void;
  onSwapEasy: (runId: string, easy: boolean) => void;
  onApplyVdot: (vdot: number) => void;
  onVdotTest: (distanceMeters: number, timeSeconds: number) => number;
  onDismissComeback: () => void;
  isDoneToday: boolean;
  todayDayKey: string;
  todayReadiness: ReadinessLevel;
  weeklyPlan: PlannedDaySlot[];
  onToggleDoneToday: () => void;
  onSelectReadiness: (level: ReadinessLevel) => void;
  onSelectSplitPreset: (preset: WeeklySplitPreset) => void;
  onSelectTrainingStartMin: (startMin: number) => void;
  onStartGuidedRun: (workout: RunWorkout) => void;
  onOpenRunWorkout: (workout: RunWorkout) => void;
  onStartStrengthWorkout: (tpl: WorkoutTemplate) => void;
  onNavigateToRun: () => void;
  onNavigateToTaf: () => void;
  onStartSimulado: () => void;
  onSkipSimulado: () => void;
}) {
  const [selectedDayKey, setSelectedDayKey] = useState(todayDayKey);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [showVdotModal, setShowVdotModal] = useState(false);
  useEffect(() => setSelectedDayKey(todayDayKey), [todayDayKey]);

  const isoOfDay = (dayKey: string) =>
    addDaysIso(todayIso, WEEK_KEYS.indexOf(dayKey) - WEEK_KEYS.indexOf(todayDayKey));
  const strengthDoneOn = (dayKey: string) =>
    state.strengthHistory.some((s) => s.dateIso === isoOfDay(dayKey));
  const daysToExam = state.examDate ? daysBetween(todayIso, state.examDate) : null;

  const selectedSlot = weeklyPlan.find((s) => s.dayKey === selectedDayKey) ?? weeklyPlan[0];
  const todaySlot = weeklyPlan.find((s) => s.dayKey === todayDayKey) ?? weeklyPlan[0];

  const totalRuns = Math.max(1, state.runWorkouts.length);
  const completedRuns = state.runWorkouts.filter(
    (r) => r.status === 'FEITO' || r.status === 'PARCIAL'
  ).length;
  const runPct = Math.round((completedRuns / totalRuns) * 100);

  const bestScore = state.tafHistory.reduce((max, s) => Math.max(max, s.totalPts), 0);
  const latestScore = latestSimulado?.totalPts ?? 0;
  const isApto = latestSimulado ? avaliarTaf(latestSimulado).apto : false;
  const paces = useMemo(() => pacesForVdot(state.vdot), [state.vdot]);
  const gapInsight = analyzeNextPointGain(state.tafHistory);
  const currentSplitLabel =
    WEEKLY_SPLIT_OPTIONS.find((o) => o.key === state.weeklySplitPreset)?.label ?? 'Seg / Qua / Sex';
  const readinessInfo =
    READINESS_OPTIONS.find((r) => r.level === todayReadiness) ?? READINESS_OPTIONS[1];

  const linkedRun = selectedSlot?.linkedRunId
    ? state.runWorkouts.find((r) => r.id === selectedSlot.linkedRunId) ?? null
    : null;
  const linkedTemplate = selectedSlot?.linkedTemplateId
    ? state.strengthTemplates.find((t) => t.id === selectedSlot.linkedTemplateId) ?? null
    : null;
  const linkedPreview = linkedTemplate ? previewTemplate(linkedTemplate) : null;

  const todayLinkedRun = todaySlot?.linkedRunId
    ? state.runWorkouts.find((r) => r.id === todaySlot.linkedRunId) ?? null
    : null;
  const todayLinkedTemplate = todaySlot?.linkedTemplateId
    ? state.strengthTemplates.find((t) => t.id === todaySlot.linkedTemplateId) ?? null
    : null;

  const runCompletedToday = useMemo(
    () =>
      state.runWorkouts.find(
        (r) => (r.status === 'FEITO' || r.status === 'PARCIAL') && r.completedDate === todayIso
      ) ?? null,
    [state.runWorkouts, todayIso]
  );
  const editableTodayRun = todayLinkedRun ?? runCompletedToday;

  const todayRunDone = Boolean(
    todayLinkedRun &&
      (todayLinkedRun.status === 'FEITO' || todayLinkedRun.status === 'PARCIAL')
  );
  const isTodaySimulado = todaySlot?.type === 'SIMULADO';
  const isTodayMissionDone = isTodaySimulado
    ? todaySlot.runStatus === 'FEITO'
    : todayLinkedRun
      ? todayRunDone
      : isDoneToday;

  const parsedSteps = useMemo(
    () => (linkedRun ? parseRunWorkoutSteps(linkedRun, paces) : []),
    [linkedRun, paces]
  );

  const isSelectedRunDone = Boolean(
    linkedRun && (linkedRun.status === 'FEITO' || linkedRun.status === 'PARCIAL')
  );

  return (
    <div className="space-y-6">
      {daysToExam !== null && daysToExam < 0 && (
        <NoticeCard
          title="A data da prova já passou"
          actions={[
            { label: 'Definir nova data', onClick: () => setShowSplitModal(true), primary: true },
            { label: 'Remover data', onClick: () => onSetExamDate(null) },
          ]}
        >
          O plano voltou à sequência normal das semanas.
        </NoticeCard>
      )}
      {comeback && (
        <NoticeCard
          title={`${comeback.daysOff} dias sem corrida registrada`}
          actions={[
            ...(comeback.suggestedVdot < state.vdot
              ? [{ label: `Usar VDOT ${comeback.suggestedVdot}`, onClick: () => onApplyVdot(comeback.suggestedVdot), primary: true }]
              : []),
            { label: 'Já estou treinando', onClick: onDismissComeback },
          ]}
        >
          Os próximos treinos viraram corridas leves, para voltar sem lesão.
          {comeback.suggestedVdot < state.vdot &&
            ` A perda estimada leva seu VDOT de ${state.vdot} para ${comeback.suggestedVdot}.`}
        </NoticeCard>
      )}
      {!comeback && (daysSinceRunTest === null || daysSinceRunTest > 35) && (
        <NoticeCard
          title={daysSinceRunTest === null ? 'Faça um teste de 12 minutos' : `Último teste de corrida há ${daysSinceRunTest} dias`}
          actions={[{ label: 'Lançar teste', onClick: () => setShowVdotModal(true), primary: true }]}
        >
          Os ritmos usam o VDOT {state.vdot}. Um teste a cada 4 ou 5 semanas mantém os treinos no seu nível.
        </NoticeCard>
      )}
      {/* Editorial Photographic Hero Stage: Today's Mission + Live Scoreboard */}
      <section className="relative rounded-[6px] overflow-hidden bg-[#0E0E12] border border-[#26262E] text-[#F5F4EF]">
        <img
          src={trackHeroImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0A0A0C]/95 via-[#0A0A0C]/80 to-[#0A0A0C]/45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0A0A0C]/90 via-transparent to-[#0A0A0C]/30"
        />

        <div className="relative z-10 p-5 space-y-5">
          {/* Today's Primary Session Headline & Direct Action */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <MetadataLine
                items={
                  isTodayMissionDone
                    ? [
                        'TREINO CONCLUÍDO',
                        todaySlot?.shortLabel ?? 'HOJE',
                        todayLinkedRun?.status === 'PARCIAL' ? 'PARCIAL' : 'OK',
                      ]
                    : [
                        'MISSÃO DE HOJE',
                        todaySlot?.shortLabel ?? 'HOJE',
                        todaySlot?.isRescheduled ? 'REAGENDADO' : slotTag(todaySlot),
                        todaySlot && todaySlot.estimatedMin > 0
                          ? `~${todaySlot.estimatedMin} MIN`
                          : 'RECUPERAÇÃO',
                      ]
                }
                tone={isTodayMissionDone ? 'light' : 'gold'}
                className={isTodayMissionDone ? '!text-[#22C55E]' : ''}
              />
              <button
                type="button"
                onClick={() => setShowSplitModal(true)}
                className="min-h-[44px] px-2.5 rounded-[4px] bg-black/50 hover:bg-black/75 border border-white/15 text-[11px] font-mono text-[#F5F4EF] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <CalendarClock className="w-3.5 h-3.5 text-[#EAB308]" />
                <span>{currentSplitLabel}</span>
                <span className="opacity-40">/</span>
                <span>{formatStartMin(state.preferredTrainingStartMin)}</span>
              </button>
            </div>

            {daysToExam !== null && daysToExam >= 0 && (
              <p className="text-sm font-semibold text-[#F5F4EF]">
                {daysToExam === 0 ? 'A prova é hoje.' : `Faltam ${daysToExam} dias para a prova.`}
                {examPlan && examPlan.dropped.length > 0 && (
                  <span className="block text-xs font-normal text-[#C4C4CC] mt-0.5">
                    Plano encurtado: {examPlan.weeks.length} de {examPlan.weeks.length + examPlan.dropped.length} semanas cabem até lá.
                  </span>
                )}
              </p>
            )}

            {isTodayMissionDone ? (
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[3px] bg-[#15803D]/25 border border-[#22C55E]/50 text-[11px] font-mono font-bold uppercase tracking-[0.06em] text-[#86EFAC]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
                  <span>
                    {todayLinkedRun?.status === 'PARCIAL'
                      ? 'Treino parcial registrado hoje'
                      : 'Missão de hoje cumprida'}
                  </span>
                </div>

                <div className="space-y-1">
                  <h1 className="font-display text-4xl font-extrabold uppercase tracking-[0.01em] text-[#F5F4EF] leading-[0.95] text-balance">
                    {todaySlot?.title ?? 'Treino Concluído'}
                  </h1>
                  <p className="text-sm text-[#C4C4CC] leading-relaxed">
                    Treino já concluído e registrado. Recupere bem para a próxima sessão da sequência.
                  </p>
                </div>

                {nextPendingRun && nextPendingRun.id !== todayLinkedRun?.id && (
                  <button
                    type="button"
                    onClick={() => onOpenRunWorkout(nextPendingRun)}
                    className="w-full text-left rounded-[4px] bg-black/55 hover:bg-black/75 border border-white/15 p-3 space-y-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.08em] text-[#EAB308]">
                      <span>
                        Próxima na sequência · Sem {nextPendingRun.week} · {nextPendingRun.code}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-xs text-[#E4E4EC] line-clamp-1">
                      {nextPendingRun.prescription}
                    </p>
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {!isTodaySimulado && <button
                    type="button"
                    onClick={onToggleDoneToday}
                    className="min-h-[44px] px-4 rounded-[4px] border bg-[#15803D]/25 border-[#22C55E]/60 text-[#86EFAC] text-xs font-mono font-bold uppercase tracking-[0.06em] inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                    <span>Desfazer</span>
                  </button>}

                  {editableTodayRun ? (
                    <button
                      type="button"
                      onClick={() => onOpenRunWorkout(editableTodayRun)}
                      className="min-h-[44px] px-4 rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-semibold text-[#F5F4EF] inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>Editar registro</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onNavigateToRun}
                      className="min-h-[44px] px-4 rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-semibold text-[#F5F4EF] inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>Ver plano</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="font-display text-4xl font-extrabold uppercase tracking-[0.01em] text-[#F5F4EF] leading-[0.95] text-balance">
                    {todaySlot?.title ?? 'Central de Treino Semanal'}
                  </h1>
                  <p className="text-sm text-[#D4D4DC] leading-relaxed">
                    {todaySlot?.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {todayLinkedRun ? (
                    <>
                      <ActionButton
                        text="Iniciar corrida guiada"
                        icon={<Play className="w-4 h-4 fill-current" />}
                        onClick={() => onStartGuidedRun(todayLinkedRun)}
                      />
                      {(todayReadiness === 'CANSADO' && isTodayRunHard) || todayLinkedRun.adaptation ? (
                        <button
                          type="button"
                          onClick={() => onSwapEasy(todayLinkedRun.id, !todayLinkedRun.adaptation)}
                          className="min-h-[44px] px-4 rounded-[4px] bg-white/10 border border-[#EAB308]/60 text-xs font-semibold text-[#F5F4EF] cursor-pointer"
                        >
                          {todayLinkedRun.adaptation ? 'Voltar ao treino original' : 'Trocar por corrida leve'}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onOpenRunWorkout(todayLinkedRun)}
                        className="min-h-[44px] px-4 rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-semibold text-[#F5F4EF] inline-flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <span>Ver no plano</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </>
                  ) : todayLinkedTemplate ? (
                    <ActionButton
                      text="Iniciar treino de força"
                      icon={<Dumbbell className="w-4 h-4" />}
                      onClick={() => onStartStrengthWorkout(todayLinkedTemplate)}
                    />
                  ) : isTodaySimulado ? (
                    <>
                      <ActionButton
                        text="Iniciar simulado guiado"
                        icon={<Play className="w-4 h-4 fill-current" />}
                        onClick={onStartSimulado}
                      />
                      <button
                        type="button"
                        onClick={onSkipSimulado}
                        className="min-h-[44px] px-4 rounded-[4px] bg-white/10 border border-white/20 text-xs font-semibold text-[#F5F4EF] cursor-pointer"
                      >
                        Pular nesta semana
                      </button>
                    </>
                  ) : (
                    <ActionButton
                      text="Abrir Plano de Corrida"
                      icon={<ArrowUpRight className="w-4 h-4" />}
                      onClick={onNavigateToRun}
                    />
                  )}

                  {!isTodaySimulado && <button
                    type="button"
                    onClick={onToggleDoneToday}
                    className="min-h-[44px] px-4 rounded-[4px] border bg-black/45 hover:bg-black/70 border-white/20 text-[#F5F4EF] text-xs font-mono font-bold uppercase tracking-[0.06em] inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Circle className="w-4 h-4 text-[#A1A1AA]" />
                    <span>Marcar como feito</span>
                  </button>}
                </div>
              </>
            )}
          </div>

          {/* Monumental Scoreboard Telemetry Panel */}
          <div className="rounded-[4px] bg-[#0A0A0C]/85 backdrop-blur-md border border-white/15 p-4 space-y-3.5">
            <button
              type="button"
              onClick={onNavigateToTaf}
              className="w-full text-left group cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#A1A1AA]">
                <span>Último simulado</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#EAB308] opacity-75 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-4xl sm:text-5xl font-extrabold text-[#F5F4EF] leading-none tabular-nums">
                  {latestSimulado ? latestScore.toFixed(1).replace('.', ',') : '—'}
                </span>
                <span className="font-mono text-xs text-[#8A8A96]">/ 25</span>
              </div>
              <LinearProgressBar
                value={latestScore}
                max={25}
                cutoff={TAF_MIN_TOTAL}
                barColor={isApto ? '#22C55E' : '#EAB308'}
                heightClass="h-1"
                onDarkSurface
              />
              <p className="text-xs text-[#C4C4CC]">
                {latestSimulado
                  ? `${resumoAvaliacao(latestSimulado)} · recorde ${bestScore.toFixed(1).replace('.', ',')}`
                  : 'Faça um simulado para saber se já passa.'}
              </p>
            </button>

            <div className="border-t border-white/10 pt-4 grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={onNavigateToRun}
                className="text-left cursor-pointer space-y-1"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#A1A1AA] block">
                  Limiar (T)
                </span>
                <span className="font-mono text-xl sm:text-2xl font-bold text-[#EAB308] tabular-nums block">
                  {paces.thresholdKm}
                </span>
                <span className="text-[11px] font-mono text-[#8A8A96]">VDOT {state.vdot}</span>
              </button>

              <button
                type="button"
                onClick={onNavigateToRun}
                className="text-left cursor-pointer space-y-1"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#A1A1AA] block">
                  Ciclo Corrida
                </span>
                <span className="font-mono text-xl sm:text-2xl font-bold text-[#F5F4EF] tabular-nums block">
                  {runPct}%
                </span>
                <span className="text-[11px] font-mono text-[#8A8A96] tabular-nums">
                  {completedRuns}/{totalRuns} treinos
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal 7-Day Track-Lane Selector Strip (Breaks away from vertical SaaS sidebar lists) */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <MetadataLine items={['SEMANA ATUAL']} />
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-[0.02em] text-[#111114] dark:text-[#F5F4EF] mt-0.5">
              Treinos da semana
            </h2>
          </div>
        </div>

        <div className="flex overflow-x-auto gap-2 pb-1 snap-x snap-mandatory">
          {weeklyPlan.map((slot) => {
            const isSelected = slot.dayKey === selectedSlot?.dayKey;
            const isToday = slot.dayKey === todayDayKey;
            const isDone =
              slot.runStatus === 'FEITO' ||
              slot.runStatus === 'PARCIAL' ||
              (Boolean(slot.linkedTemplateId) && strengthDoneOn(slot.dayKey));
            return (
              <button
                key={slot.dayKey}
                type="button"
                onClick={() => setSelectedDayKey(slot.dayKey)}
                className={`relative snap-start shrink-0 w-[132px] text-left p-3 rounded-[4px] border transition-colors cursor-pointer flex flex-col justify-between min-h-[100px] ${
                  isSelected
                    ? 'bg-[#111114] dark:bg-[#1A1A20] text-[#F5F4EF] border-[#EAB308]'
                    : 'bg-white dark:bg-[#121216] border-[#D6D2C7] dark:border-[#26262E] hover:border-[#111114]/40 dark:hover:border-[#444452] text-[#111114] dark:text-[#F5F4EF]'
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-0 h-[3px] bg-[#EAB308]"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-display text-xl font-extrabold uppercase leading-none ${
                      isSelected
                        ? 'text-[#EAB308]'
                        : isToday
                          ? 'text-[#8F6204] dark:text-[#EAB308]'
                          : 'text-[#111114] dark:text-[#F5F4EF]'
                    }`}
                  >
                    {slot.shortLabel}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-bold tracking-[0.06em] ${
                      isDone
                        ? 'text-[#22C55E]'
                        : slot.type === 'CORRIDA_REAGENDADA'
                          ? 'text-[#EAB308]'
                          : isSelected
                            ? 'text-[#C4C4CC]'
                            : 'text-[#6B6B76] dark:text-[#8A8A96]'
                    }`}
                  >
                    {slotTag(slot)}
                  </span>
                </div>

                <div className="mt-3 space-y-1">
                  <p className="text-xs font-semibold leading-snug line-clamp-2">{slot.title}</p>
                  <p
                    className={`font-mono text-[10px] tabular-nums truncate ${
                      isSelected ? 'text-[#A1A1AA]' : 'text-[#6B6B76] dark:text-[#8A8A96]'
                    }`}
                  >
                    {slot.type === 'CORRIDA_REAGENDADA'
                      ? slot.rescheduledTargetDayKey
                        ? `→ ${
                            weeklyPlan.find((s) => s.dayKey === slot.rescheduledTargetDayKey)
                              ?.shortLabel ?? 'próx.'
                          }`
                        : 'Reagendado'
                      : slot.estimatedMin > 0
                        ? `~${slot.estimatedMin}m`
                        : 'Descanso'}
                    {isToday ? ' · HOJE' : ''}
                    {isDone ? ' · feito' : slot.runStatus === 'PULADO' ? ' · pulado' : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
        <EvidencePanel
          title="Por que a semana é assim"
          evidence={SCHEDULE_EVIDENCE}
          className="border rounded-[4px] bg-white dark:bg-[#121216]"
        />
      </section>

      {/* Mobile Stacked Dossier + Readiness & Priority Coach */}
      <div className="space-y-5">
        {/* Selected Day Dossier */}
        {selectedSlot && (
          <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] p-5 space-y-4">
            <div className="space-y-3 border-b border-[#E4E0D7] dark:border-[#26262E] pb-4">
              <div className="space-y-1.5">
                <MetadataLine
                  items={[
                    selectedSlot.shortLabel,
                    selectedSlot.type === 'CORRIDA_REAGENDADA'
                      ? 'TREINO REAGENDADO'
                      : selectedSlot.estimatedMin > 0
                        ? `~${selectedSlot.estimatedMin} MIN`
                        : 'RECUPERAÇÃO ATIVA',
                    selectedSlot.dayKey === todayDayKey ? 'SESSÃO DE HOJE' : null,
                    selectedSlot.isRescheduled ? 'REAGENDADO' : null,
                    selectedSlot.runStatus === 'FEITO'
                      ? 'CONCLUÍDO'
                      : selectedSlot.runStatus === 'PARCIAL'
                        ? 'PARCIAL'
                        : selectedSlot.runStatus === 'PULADO'
                          ? 'PULADO'
                          : null,
                  ]}
                />
                <h3 className="font-display text-3xl font-extrabold uppercase tracking-[0.01em] text-[#111114] dark:text-[#F5F4EF] leading-tight">
                  {selectedSlot.title}
                </h3>
                <p className="text-sm text-[#47474F] dark:text-[#C4C4CC] leading-relaxed">
                  {selectedSlot.subtitle}
                </p>
                <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] leading-relaxed">
                  {selectedSlot.coachReason}
                </p>
              </div>
            </div>

            {linkedRun && parsedSteps.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="uppercase tracking-[0.06em] font-semibold text-[#111114] dark:text-[#F5F4EF]">
                    Estrutura da sessão ({parsedSteps.length} {parsedSteps.length === 1 ? 'bloco' : 'blocos'})
                  </span>
                  <span className="text-[#8F6204] dark:text-[#EAB308]">VDOT {state.vdot}</span>
                </div>
                <div className="divide-y divide-[#E4E0D7] dark:divide-[#202028] max-h-60 overflow-y-auto pr-1">
                  {parsedSteps.slice(0, 8).map((step) => (
                    <div
                      key={step.index}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[#6B6B76] dark:text-[#8A8A96] mr-2">
                          {String(step.index + 1).padStart(2, '0')}
                        </span>
                        <span className="font-semibold text-[#111114] dark:text-[#F5F4EF]">
                          {step.title}
                        </span>
                        <span className="text-[#6B6B76] dark:text-[#8A8A96] ml-2">
                          {step.targetLabel}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-[#47474F] dark:text-[#C4C4CC] shrink-0 tabular-nums">
                        {formatStepDuration(step.durationSeconds)}
                      </span>
                    </div>
                  ))}
                  {parsedSteps.length > 8 && (
                    <p className="pt-2.5 text-xs font-mono text-[#6B6B76] dark:text-[#8A8A96]">
                      + {parsedSteps.length - 8} no treino guiado.
                    </p>
                  )}
                </div>
              </div>
            )}

            {linkedPreview && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="uppercase tracking-[0.06em] font-semibold text-[#111114] dark:text-[#F5F4EF]">
                    Exercícios ({linkedPreview.exercises.length})
                  </span>
                  <span className="text-[#6B6B76] dark:text-[#8A8A96]">
                    {linkedPreview.targetTest}
                  </span>
                </div>
                {!linkedPreview.customized && (
                  <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96]">
                    {CYCLE_LABELS[strengthCycleWeek(new Date())]}. Metas ajustadas à sua barra, ao seu abdominal e à energia de hoje.
                  </p>
                )}
                <div className="divide-y divide-[#E4E0D7] dark:divide-[#202028]">
                  {linkedPreview.exercises.map((ex, idx) => (
                    <div
                      key={ex.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="font-medium text-[#111114] dark:text-[#F5F4EF] truncate">
                        <span className="font-mono text-[#6B6B76] dark:text-[#8A8A96] mr-2">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {ex.name}
                      </span>
                      <span className="font-mono text-[#47474F] dark:text-[#C4C4CC] shrink-0 tabular-nums">
                        {ex.sets}× {ex.targetRepsOrTime}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#E4E0D7] dark:border-[#26262E] flex flex-col gap-2.5">
              {linkedRun ? (
                isSelectedRunDone ? (
                  <div className="space-y-2.5">
                    <div className="rounded-[4px] bg-[#F0FDF4] dark:bg-[#22C55E]/10 border border-[#BBF7D0] dark:border-[#22C55E]/30 px-3.5 py-2.5 flex items-center gap-2 text-xs font-mono font-bold text-[#15803D] dark:text-[#86EFAC]">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D] dark:text-[#22C55E]" />
                      <span>
                        Treino registrado
                        {formatIsoShortBr(linkedRun.completedDate)
                          ? ` em ${formatIsoShortBr(linkedRun.completedDate)}`
                          : ''}{' '}
                        ({linkedRun.status === 'PARCIAL' ? 'Parcial' : 'Feito'})
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <ActionButton
                        text="Editar registro"
                        variant="secondary"
                        onClick={() => onOpenRunWorkout(linkedRun)}
                        className="w-full"
                      />
                      <ActionButton
                        text="Refazer com voz"
                        variant="secondary"
                        icon={<Play className="w-3.5 h-3.5 fill-current" />}
                        onClick={() => onStartGuidedRun(linkedRun)}
                        className="w-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <ActionButton
                      text="Iniciar corrida guiada por voz"
                      icon={<Play className="w-4 h-4 fill-current" />}
                      onClick={() => onStartGuidedRun(linkedRun)}
                      className="w-full"
                    />
                    <ActionButton
                      text="Abrir no plano"
                      variant="secondary"
                      onClick={() => onOpenRunWorkout(linkedRun)}
                      className="w-full"
                    />
                  </div>
                )
              ) : linkedTemplate ? (
                <ActionButton
                  text="Iniciar treino de força"
                  icon={<Dumbbell className="w-4 h-4" />}
                  onClick={() => onStartStrengthWorkout(linkedTemplate)}
                  className="w-full"
                />
              ) : selectedSlot.type === 'SIMULADO' ? (
                selectedSlot.runStatus === 'FEITO' ? (
                  <ActionButton text="Ver resultado" variant="secondary" onClick={onNavigateToTaf} className="w-full" />
                ) : (
                  <>
                    <ActionButton text="Iniciar simulado guiado" icon={<Play className="w-4 h-4 fill-current" />} onClick={onStartSimulado} className="w-full" />
                    <ActionButton text="Pular nesta semana" variant="secondary" onClick={onSkipSimulado} className="w-full" />
                  </>
                )
              ) : selectedSlot.type === 'CORRIDA_REAGENDADA' &&
                selectedSlot.rescheduledTargetDayKey ? (
                <ActionButton
                  text={`Ver treino em ${
                    weeklyPlan.find((s) => s.dayKey === selectedSlot.rescheduledTargetDayKey)
                      ?.shortLabel ?? 'próximo dia'
                  }`}
                  variant="secondary"
                  onClick={() => setSelectedDayKey(selectedSlot.rescheduledTargetDayKey!)}
                  className="w-full"
                />
              ) : (
                <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96]">
                  Dia livre de carga alta. Foque em hidratação, sono e mobilidade articular leve.
                </p>
              )}
            </div>
          </section>
        )}

        {/* Readiness Dial + Priority Gap Dossier */}
        <aside className="space-y-5">
          <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] p-5 space-y-4">
            <div className="space-y-1">
              <MetadataLine items={['PRONTIDÃO DIÁRIA']} />
              <h3 className="font-display text-2xl font-extrabold uppercase text-[#111114] dark:text-[#F5F4EF]">
                Energia de hoje
              </h3>
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] leading-relaxed">
                {readinessInfo.shortTip}
              </p>
            </div>
            <SegmentedControl
              options={READINESS_OPTIONS.map((r) => ({ key: r.level, label: r.label }))}
              selectedKey={todayReadiness}
              onSelect={(k) => onSelectReadiness(k as ReadinessLevel)}
            />
          </section>

          {gapInsight && (
            <section className="rounded-[4px] bg-[#111114] dark:bg-[#16161C] border border-[#26262E] text-[#F5F4EF] p-6 space-y-3">
              <MetadataLine
                items={['PRIORIDADE DE PONTUAÇÃO', gapInsight.testName]}
                className="text-[#EAB308]"
              />
              <p className="text-sm text-[#D4D4DC] leading-relaxed">{gapInsight.actionTip}</p>
              <button
                type="button"
                onClick={onNavigateToTaf}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.06em] text-[#EAB308] hover:underline pt-1 cursor-pointer"
              >
                <span>Ver simulados</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}
        </aside>
      </div>

      {showSplitModal && (
        <Sheet title="Prova, dias e horário" onClose={() => setShowSplitModal(false)}>
          <Field
            label="Data da prova do TAF"
            type="date"
            min={todayIso}
            value={state.examDate ?? ''}
            onChange={(e) => onSetExamDate(e.target.value || null)}
            hint={
              examPlan
                ? examPlan.dropped.length > 0
                  ? `${examPlan.weeksLeft} semanas até lá: o plano usa as mais importantes e termina com o descanso antes da prova.`
                  : `${examPlan.weeksLeft} semanas até lá: o plano cabe inteiro${examPlan.spare > 0 ? `, com ${examPlan.spare} de manutenção` : ''}.`
                : 'Se ainda não há edital, use uma data estimada ou deixe em branco.'
            }
          />
          {state.examDate && (
            <ActionButton text="Remover data" variant="secondary" onClick={() => onSetExamDate(null)} className="w-full" />
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[#111114] dark:text-[#F5F4EF]">Dias de corrida</h3>
            {WEEKLY_SPLIT_OPTIONS.map((opt) => {
              const selected = opt.key === state.weeklySplitPreset;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectSplitPreset(opt.key)}
                  className={`w-full min-h-[46px] px-4 rounded-[4px] flex items-center justify-between text-sm font-semibold border cursor-pointer ${
                    selected
                      ? 'bg-[#EAB308] border-[#CA8A04] text-[#0A0A0C]'
                      : 'bg-[#F3F1EC] dark:bg-[#1A1A20] border-[#D6D2C7] dark:border-[#26262E] text-[#111114] dark:text-[#F5F4EF]'
                  }`}
                >
                  <span className="text-left py-2">
                    {opt.label}
                    <span className={`block text-xs font-normal ${selected ? '' : 'text-[#6B6B76] dark:text-[#8A8A96]'}`}>{opt.note}</span>
                  </span>
                  {selected && <CheckCircle2 className="w-4 h-4" />}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <label htmlFor="training-time" className="text-xs font-bold text-[#111114] dark:text-[#F5F4EF] block">
              Horário de treino
            </label>
            <input
              id="training-time"
              type="time"
              value={formatStartMin(state.preferredTrainingStartMin)}
              onChange={(e) => {
                const [h, m] = e.target.value.split(':').map(Number);
                if (Number.isFinite(h) && Number.isFinite(m)) onSelectTrainingStartMin(h * 60 + m);
              }}
              className={INPUT_CLASS}
            />
          </div>
          <ActionButton text="Pronto" onClick={() => setShowSplitModal(false)} className="w-full" />
        </Sheet>
      )}

      {showVdotModal && (
        <VdotSheet currentVdot={state.vdot} onTest={onVdotTest} onClose={() => setShowVdotModal(false)} />
      )}
    </div>
  );
}
