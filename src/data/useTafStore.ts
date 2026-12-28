import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  detrainingFactor,
  estimateRunDurationMinutes,
  isHardRun,
  refreshPlan,
} from '../domain/jackDanielsPlan';
import {
  createGuidedRun,
  moveGuidedStep,
  pauseGuidedRun,
  restoreGuidedRun,
  resumeGuidedRun,
  tickGuidedRun,
  type GuidedRunState,
} from '../domain/liveTimers';
import { buildSimulado, parseDateToIso, sortSimulados } from '../domain/prfTafScoring';
import { parseRunWorkoutSteps } from '../domain/runStepParser';
import {
  adaptTemplate,
  exerciseLogs,
  painWarning,
  sessionTotalReps,
  sessionVolumeKg,
  strengthProgressionTip,
  type StrengthContext,
} from '../domain/strengthCoach';
import { applyAlternative, EXERCISE_ALTERNATIVES } from '../domain/exerciseSwaps';
import { defaultPrfTemplates, isLowerBetter } from '../domain/strengthModels';
import type {
  ExerciseLog,
  ExerciseTemplate,
  Genero,
  ReadinessLevel,
  RoutineTrainingBlock,
  RunStatus,
  RunWorkout,
  StrengthSession,
  SupabaseConfig,
  TafAppState,
  WeeklySplitPreset,
  WorkoutTemplate,
} from '../domain/types';
import { calculateVdot, clampVdot, pacesForVdot } from '../domain/vdotCalculator';
import {
  buildPlannedRoutineBlocks,
  buildWeeklyPlan,
  daysBetween,
  formatLocalIsoDate,
  mondayOf,
  planForExam,
} from '../domain/weeklyPlannerEngine';
import {
  askNotificationPermission,
  clearLiveAlerts,
  scheduleLiveAlerts,
  setKeepAwake,
  type LiveAlert,
} from './native';
import {
  applyComeback,
  cancelComeback,
  defaultState,
  lastRunDate,
  mergeRemoteAndLocal,
  normalizeState,
  readBackup,
  toRemoteAppData,
  weekdayKeyFromIso,
  type BackupPreview,
} from './stateModel';
import {
  normalizeSupabaseUrl,
  pullTafPayload,
  pushTafPayload,
  refreshSupabaseSession,
  signInSupabase,
  signOutSupabaseSession,
  SupabaseSyncError,
  type RemoteTafPayload,
} from './supabaseSync';
import { notifyStepAlert, speakPtBr, stopSpeaking, unlockAudio } from './voiceCoach';

export type { GuidedRunState } from '../domain/liveTimers';

const STATE_STORAGE_KEY = 'qg_prf_taf_state_v1';
const AUTH_STORAGE_KEY = 'qg_prf_taf_auth_v1';
const LIVE_STORAGE_KEY = 'qg_prf_taf_ao_vivo_v1';
/** Cópia do estado original antes da primeira migração. */
const PRE_MIGRATION_KEY = 'qg_prf_taf_antes_da_atualizacao';
/** Cópia feita antes de restaurar um backup. */
export const PRE_IMPORT_KEY = 'qg_prf_taf_antes_do_backup';

const ENV_SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const ENV_SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export interface SyncUiState {
  isSyncing: boolean;
  message: string | null;
  isError: boolean;
}

export interface ActiveSetDraft {
  setNumber: number;
  weightKgText: string;
  repsText: string;
  previousSummary: string;
  completed: boolean;
}

export interface ActiveExerciseDraft {
  exerciseId: string;
  exerciseName: string;
  isTimed: boolean;
  lowerIsBetter?: boolean;
  target: string;
  restSeconds: number;
  cue: string;
  progressionTip: string;
  sets: ActiveSetDraft[];
  repsLeft?: number;
  pain?: boolean;
  painNote?: string;
  swappedFrom?: ExerciseTemplate;
}

export interface ActiveWorkoutState {
  template: WorkoutTemplate;
  startedAt: number;
  elapsedSeconds: number;
  exercises: ActiveExerciseDraft[];
  restEndsAt: number | null;
  restRemainingSeconds: number;
  restTotalSeconds: number;
  isRestRunning: boolean;
  /** Exercícios trocados depois de marcar dor: a marca continua no registro. */
  swappedPainIds?: string[];
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function loadSavedAuth(): SupabaseConfig {
  let parsed: Partial<SupabaseConfig> = {};
  try {
    parsed = JSON.parse(readKey(AUTH_STORAGE_KEY) ?? '{}') as Partial<SupabaseConfig>;
  } catch {
    // Login salvo ilegível: basta entrar de novo.
  }
  return {
    supabaseUrl: ENV_SUPABASE_URL || parsed?.supabaseUrl || '',
    supabaseAnonKey: ENV_SUPABASE_ANON_KEY || parsed?.supabaseAnonKey || '',
    userEmail: parsed?.userEmail || '',
    accessToken: parsed?.accessToken || '',
    refreshToken: parsed?.refreshToken || '',
  };
}

function parseSavedState(raw: string): TafAppState {
  try {
    const parsed = JSON.parse(raw) as { schemaVersion?: number };
    if (!parsed?.schemaVersion && !readKey(PRE_MIGRATION_KEY)) writeKey(PRE_MIGRATION_KEY, raw);
    return normalizeState(parsed);
  } catch {
    // Nunca jogar fora o que não deu para ler: guarda a cópia para recuperar depois.
    writeKey(`qg_prf_taf_ilegivel_${Date.now()}`, raw);
    return defaultState();
  }
}

function loadSavedState(): TafAppState {
  const raw = readKey(STATE_STORAGE_KEY);
  const state = raw ? parseSavedState(raw) : defaultState();
  const auth = loadSavedAuth();
  // Dados da versão antiga pertencem à conta que estava conectada.
  return !state.ownerEmail && state.lastSyncedAt && auth.userEmail
    ? { ...state, ownerEmail: auth.userEmail.toLowerCase() }
    : state;
}

const accountKey = (email: string) => `${STATE_STORAGE_KEY}:${email.toLowerCase()}`;

function loadLive(): { workout: ActiveWorkoutState | null; guided: GuidedRunState | null } {
  try {
    const parsed = JSON.parse(readKey(LIVE_STORAGE_KEY) ?? '{}') as {
      workout?: ActiveWorkoutState;
      guided?: unknown;
    };
    const w = parsed.workout;
    const workout =
      w && w.template?.id && Array.isArray(w.exercises) && w.exercises.length > 0
        ? {
            ...w,
            // O tempo com o app fechado não conta como treino.
            startedAt: Date.now() - (w.elapsedSeconds || 0) * 1000,
            restEndsAt: null,
            restRemainingSeconds: 0,
            isRestRunning: false,
          }
        : null;
    return { workout, guided: restoreGuidedRun(parsed.guided) };
  } catch {
    return { workout: null, guided: null };
  }
}

const weekdayKey = (d: Date): string => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][d.getDay()];

function formatBrDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function formatWeight(kg: number): string {
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

const parseNumber = (value: string): number => {
  const n = Number(value.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function formatSyncTime(value: string | null): string {
  if (!value) return 'nunca';
  const d = new Date(value);
  if (Number.isNaN(d.getTime()) || !/^\d{4}-/.test(value)) return value;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function effectiveRoutineBlocksForSync(st: TafAppState): RoutineTrainingBlock[] {
  const completed = st.routineBlocks.filter((b) => !b.isPlanned).slice(0, 45);
  const planned = buildPlannedRoutineBlocks(
    st.weeklySplitPreset,
    st.runWorkouts,
    st.tafHistory,
    st.strengthTemplates,
    st.preferredTrainingStartMin,
    completed,
    new Date(),
    st.examDate,
    { sessions: st.strengthHistory, markedDone: st.tafTrainingStatus.lastDoneDate, simuladoSkippedWeek: st.simuladoSkippedWeek }
  );
  return [...completed, ...planned].slice(0, 60);
}

/** Exercício pronto para registrar, já com a última marca e a meta do dia. */
function draftExercise(ex: ExerciseTemplate, history: StrengthSession[], now: Date): ActiveExerciseDraft {
  const logs = exerciseLogs(history, ex.id);
  const lastSets = logs[0]?.sets ?? [];
  const timeLike = ex.isTimed || isLowerBetter(ex);
  return {
    exerciseId: ex.id,
    exerciseName: ex.name,
    isTimed: ex.isTimed,
    lowerIsBetter: isLowerBetter(ex) || undefined,
    target: ex.targetRepsOrTime,
    restSeconds: ex.restSeconds,
    cue: ex.cue,
    progressionTip: strengthProgressionTip(ex, logs),
    painNote: painWarning(history, ex.id, now) ?? undefined,
    swappedFrom: ex.swappedFrom,
    sets: Array.from({ length: ex.sets }, (_, i): ActiveSetDraft => {
      const prevSet = lastSets[i] ?? lastSets[lastSets.length - 1];
      const value = prevSet ? String(prevSet.repsOrSeconds).replace('.', ',') : '';
      return {
        setNumber: i + 1,
        weightKgText: prevSet && prevSet.weightKg > 0 ? formatWeight(prevSet.weightKg) : '',
        repsText: prevSet && prevSet.repsOrSeconds > 0 ? value : '',
        previousSummary: !prevSet
          ? '—'
          : timeLike
            ? `${value}s`
            : prevSet.weightKg > 0
              ? `${formatWeight(prevSet.weightKg)} kg × ${value}`
              : `${value} reps`,
        completed: false,
      };
    }),
  };
}

/** Último dia com treino registrado (corrida ou força). */
function latestRecordedDate(runs: RunWorkout[], sessions: StrengthSession[], today: string): string | null {
  return (
    [lastRunDate(runs), ...sessions.map((s) => s.dateIso ?? null)]
      .filter((d): d is string => Boolean(d) && (d as string) <= today)
      .sort()
      .pop() ?? null
  );
}

function runBlock(run: RunWorkout, dateIso: string, startMin: number, dur: number): RoutineTrainingBlock {
  const blockDur = Math.max(15, dur);
  const start = Math.min(startMin, 1440 - blockDur);
  return {
    id: `taf_run_${run.id}`,
    dayKey: weekdayKeyFromIso(dateIso),
    dateIso,
    label: `Corrida Sem ${run.week} · ${run.code}`,
    startMin: start,
    endMin: start + blockDur,
    durationMin: dur,
    note: `${dur} min · ${run.prescription.slice(0, 60)} (App TAF)`,
    category: 'training',
    source: 'taf_app',
    isPlanned: false,
  };
}

/** Registra ou desfaz uma corrida, mantendo rotina e dia concluído coerentes. */
export function applyRunUpdate(
  prev: TafAppState,
  workoutId: string,
  newStatus: RunStatus,
  notes: string,
  options: { durationMin?: number; completedDateIso?: string; now: Date }
): TafAppState {
  const today = formatLocalIsoDate(options.now);
  const nowMin = options.now.getHours() * 60 + options.now.getMinutes();
  const current = prev.runWorkouts.find((r) => r.id === workoutId);
  if (!current) return prev;
  const isCompleted = newStatus === 'FEITO' || newStatus === 'PARCIAL';
  const wasCompleted = current.status === 'FEITO' || current.status === 'PARCIAL';
  const chosen = parseDateToIso(options.completedDateIso ?? '');
  let date = chosen ?? (wasCompleted ? current.completedDate : null) ?? today;
  if (date > today) date = today;

  let nextRun: RunWorkout;
  let block: RoutineTrainingBlock | null = null;
  if (isCompleted) {
    const dur = Math.min(
      300,
      Math.max(1, Math.round(options.durationMin ?? current.durationMin ?? estimateRunDurationMinutes(current.prescription, prev.vdot)))
    );
    // Hora real só quando o registro é de hoje; em outro dia vale o horário habitual.
    const startMin =
      current.startMin ?? (date === today ? Math.max(0, nowMin - dur) : prev.preferredTrainingStartMin);
    nextRun = {
      ...current,
      status: newStatus,
      notes: notes.trim(),
      completedDate: date,
      durationMin: dur,
      startMin,
      skippedDate: null,
      updatedAt: options.now.getTime(),
    };
    block = runBlock(nextRun, date, startMin, dur);
  } else {
    nextRun = {
      ...current,
      status: newStatus,
      notes: notes.trim(),
      completedDate: null,
      durationMin: null,
      startMin: null,
      skippedDate: newStatus === 'PULADO' ? (current.skippedDate ?? today) : null,
      updatedAt: options.now.getTime(),
    };
  }

  const runWorkouts = refreshPlan(
    prev.runWorkouts.map((r) => (r.id === workoutId ? nextRun : r)),
    prev.vdot
  );
  const otherBlocks = prev.routineBlocks.filter((b) => b.id !== `taf_run_${workoutId}`);
  const recorded = latestRecordedDate(runWorkouts, prev.strengthHistory, today);
  const lastDone = prev.tafTrainingStatus.lastDoneDate;
  // Desfazer o treino que marcou o dia volta para o último dia realmente treinado.
  const lastDoneDate =
    wasCompleted && lastDone === current.completedDate
      ? recorded
      : [lastDone, recorded].filter((d): d is string => Boolean(d)).sort().pop() ?? null;
  return {
    ...prev,
    runWorkouts,
    routineBlocks: block ? [block, ...otherBlocks].slice(0, 60) : otherBlocks,
    tafTrainingStatus: { lastDoneDate },
  };
}

export function useTafStore() {
  const [state, setState] = useState<TafAppState>(loadSavedState);
  const [authConfig, setAuthConfig] = useState<SupabaseConfig>(loadSavedAuth);
  const [syncState, setSyncState] = useState<SyncUiState>({ isSyncing: false, message: null, isError: false });
  const [storageError, setStorageError] = useState(false);
  const [live] = useState(loadLive);
  const [activeWorkout, setActiveWorkoutState] = useState<ActiveWorkoutState | null>(live.workout);
  const [activeGuidedRun, setActiveGuidedRunState] = useState<GuidedRunState | null>(live.guided);
  /** Treino aberto na tela. Um treino restaurado começa minimizado, com o botão "Retomar". */
  const [liveScreen, setLiveScreen] = useState<'workout' | 'guided' | null>(null);
  const [todayIso, setTodayIso] = useState(() => formatLocalIsoDate(new Date()));

  // As referências são a fonte da verdade: ficam em dia mesmo antes do React redesenhar.
  const stateRef = useRef(state);
  const authRef = useRef(authConfig);
  const workoutRef = useRef(activeWorkout);
  const guidedRef = useRef(activeGuidedRun);
  const syncingRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);

  const commitState = useCallback((next: TafAppState) => {
    stateRef.current = next;
    setState(next);
    setStorageError(!writeKey(STATE_STORAGE_KEY, JSON.stringify(next)));
  }, []);

  const saveAuth = useCallback((next: SupabaseConfig) => {
    authRef.current = next;
    setAuthConfig(next);
    writeKey(AUTH_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const persistLive = useCallback(() => {
    const payload =
      workoutRef.current || guidedRef.current
        ? JSON.stringify({ workout: workoutRef.current, guided: guidedRef.current })
        : null;
    writeKey(LIVE_STORAGE_KEY, payload);
  }, []);

  const setActiveWorkout = useCallback(
    (next: ActiveWorkoutState | null, persist = true) => {
      workoutRef.current = next;
      setActiveWorkoutState(next);
      if (persist) persistLive();
    },
    [persistLive]
  );

  const setActiveGuidedRun = useCallback(
    (next: GuidedRunState | null, persist = true) => {
      guidedRef.current = next;
      setActiveGuidedRunState(next);
      if (persist) persistLive();
    },
    [persistLive]
  );

  // -------------------------------------------------------------------------
  // Sincronização
  // -------------------------------------------------------------------------

  const performSync = useCallback(
    async (silent: boolean): Promise<void> => {
      const config = authRef.current;
      if (syncingRef.current || !config.accessToken || !config.supabaseUrl) return;
      syncingRef.current = true;
      setSyncState((prev) =>
        silent
          ? { ...prev, isSyncing: true }
          : { isSyncing: true, message: 'Sincronizando dados do TAF...', isError: false }
      );

      /** Renova a sessão uma vez se o token tiver vencido. */
      const withSession = async <T,>(call: (token: string) => Promise<T>): Promise<T> => {
        try {
          return await call(authRef.current.accessToken);
        } catch (err) {
          const auth = authRef.current;
          if (!(err instanceof SupabaseSyncError) || err.statusCode !== 401) throw err;
          try {
            if (!auth.refreshToken) throw err;
            const fresh = await refreshSupabaseSession(
              auth.supabaseUrl,
              auth.supabaseAnonKey,
              auth.refreshToken,
              auth.userEmail
            );
            saveAuth({ ...auth, accessToken: fresh.accessToken, refreshToken: fresh.refreshToken, userEmail: fresh.email });
          } catch (refreshErr) {
            if (refreshErr instanceof SupabaseSyncError && refreshErr.statusCode === 401) {
              saveAuth({ ...auth, accessToken: '', refreshToken: '' });
            }
            throw refreshErr;
          }
          return call(authRef.current.accessToken);
        }
      };

      let again = false;
      try {
        const remote = await withSession((token) =>
          pullTafPayload(config.supabaseUrl, config.supabaseAnonKey, token)
        );
        if (authRef.current.userEmail !== config.userEmail) return;
        const before = stateRef.current;
        const merged = applyComeback(
          mergeRemoteAndLocal(before, remote),
          formatLocalIsoDate(new Date())
        );
        const blocks = effectiveRoutineBlocksForSync(merged);
        const appData = toRemoteAppData(merged, blocks);
        const serverTime = await withSession((token) =>
          pushTafPayload(
            config.supabaseUrl,
            config.supabaseAnonKey,
            token,
            merged.tafHistory,
            merged.tafTrainingStatus,
            appData
          )
        );
        if (authRef.current.userEmail !== config.userEmail) return;

        const synced: TafAppState = {
          ...merged,
          lastSyncedAt: serverTime ?? new Date().toISOString(),
          pendingSync: false,
          syncedSimIds: merged.tafHistory.map((s) => s.id),
          syncedDoneDate: merged.tafTrainingStatus.lastDoneDate,
        };
        // O usuário mexeu em algo durante o envio? Junta de novo e reenvia em seguida.
        again = stateRef.current !== before;
        if (again) {
          const sentPayload: RemoteTafPayload = {
            tafHistory: merged.tafHistory,
            tafTrainingStatus: merged.tafTrainingStatus,
            tafAppData: appData,
            updatedAt: serverTime,
          };
          const current: TafAppState = { ...stateRef.current, lastSyncedAt: synced.lastSyncedAt };
          commitState({
            ...mergeRemoteAndLocal(current, sentPayload),
            pendingSync: true,
            syncedSimIds: synced.syncedSimIds,
            syncedDoneDate: synced.syncedDoneDate,
          });
        } else {
          commitState(synced);
        }
        setSyncState({
          isSyncing: false,
          message: silent ? null : `Sincronizado com o QG: ${merged.tafHistory.length} simulados e ${blocks.length} blocos na Rotina.`,
          isError: false,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao sincronizar com o servidor.';
        const expired = err instanceof SupabaseSyncError && err.statusCode === 401;
        const offline = err instanceof SupabaseSyncError && err.statusCode === 0;
        setSyncState((prev) =>
          silent && offline
            ? { ...prev, isSyncing: false }
            : { isSyncing: false, message: expired ? 'Sua sessão expirou. Entre de novo na conta; os dados continuam neste aparelho.' : message, isError: true }
        );
        // Sem nuvem, o ajuste de retorno ainda precisa valer neste aparelho.
        const adjusted = applyComeback(stateRef.current, formatLocalIsoDate(new Date()));
        if (adjusted !== stateRef.current) commitState(adjusted);
      } finally {
        syncingRef.current = false;
        if (again) window.setTimeout(() => void performSync(true), 800);
      }
    },
    [commitState, saveAuth]
  );

  const triggerAutoSync = useCallback(
    (delayMs = 1200) => {
      if (!authRef.current.accessToken) return;
      if (autoSyncTimerRef.current !== null) window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = window.setTimeout(() => {
        autoSyncTimerRef.current = null;
        // Uma sincronização em andamento percebe a mudança e reenvia sozinha.
        void performSync(true);
      }, delayMs);
    },
    [performSync]
  );

  /** Toda alteração feita pelo usuário passa por aqui: salva, marca como pendente e envia. */
  const mutate = useCallback(
    (updater: (prev: TafAppState) => TafAppState) => {
      const next = updater(stateRef.current);
      if (next === stateRef.current) return;
      commitState({ ...next, pendingSync: true });
      triggerAutoSync();
    },
    [commitState, triggerAutoSync]
  );

  useEffect(() => {
    // Regrava já migrado e trata uma parada longa.
    if (authRef.current.accessToken) {
      commitState(stateRef.current);
      triggerAutoSync(800);
    } else {
      commitState(applyComeback(stateRef.current, formatLocalIsoDate(new Date())));
    }

    const wake = () => {
      setTodayIso(formatLocalIsoDate(new Date()));
      if (document.visibilityState === 'visible') triggerAutoSync(600);
    };
    const online = () => triggerAutoSync(600);
    const clock = window.setInterval(() => setTodayIso(formatLocalIsoDate(new Date())), 30000);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', online);
    return () => {
      window.clearInterval(clock);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', online);
      if (autoSyncTimerRef.current !== null) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, [commitState, triggerAutoSync]);

  // -------------------------------------------------------------------------
  // Cronômetros
  // -------------------------------------------------------------------------

  const hasWorkout = Boolean(activeWorkout);
  const guidedRunning = Boolean(activeGuidedRun?.isRunning);

  const tickWorkout = useCallback(() => {
    const w = workoutRef.current;
    if (!w) return;
    const now = Date.now();
    const elapsed = Math.floor((now - w.startedAt) / 1000);
    const rest = w.restEndsAt === null ? 0 : Math.max(0, Math.ceil((w.restEndsAt - now) / 1000));
    const restDone = w.restEndsAt !== null && rest === 0;
    if (elapsed === w.elapsedSeconds && rest === w.restRemainingSeconds && !restDone) return;
    setActiveWorkout(
      {
        ...w,
        elapsedSeconds: elapsed,
        restRemainingSeconds: rest,
        restEndsAt: restDone ? null : w.restEndsAt,
        isRestRunning: w.restEndsAt !== null && !restDone,
      },
      restDone || elapsed % 10 === 0
    );
    if (restDone) notifyStepAlert();
  }, [setActiveWorkout]);

  const tickGuided = useCallback(() => {
    const g = guidedRef.current;
    if (!g?.isRunning) return;
    const { next, events } = tickGuidedRun(g, Date.now());
    if (
      next.stepRemainingSeconds === g.stepRemainingSeconds &&
      next.totalElapsedSeconds === g.totalElapsedSeconds &&
      !events.length
    ) {
      return;
    }
    setActiveGuidedRun(next, events.length > 0 || next.totalElapsedSeconds % 10 === 0);
    for (const event of events) {
      if (event.type !== 'TEN') notifyStepAlert();
      if (!g.voiceEnabled) continue;
      if (event.type === 'TEN') speakPtBr('Dez segundos');
      if (event.type === 'STEP') speakPtBr(`${event.step.title}. ${event.step.targetLabel}`);
      if (event.type === 'DONE') speakPtBr('Treino concluído! Salve o registro.');
    }
  }, [setActiveGuidedRun]);

  useEffect(() => {
    if (!hasWorkout) return;
    const id = window.setInterval(tickWorkout, 250);
    return () => window.clearInterval(id);
  }, [hasWorkout, tickWorkout]);

  useEffect(() => {
    if (!guidedRunning) return;
    const id = window.setInterval(tickGuided, 250);
    return () => window.clearInterval(id);
  }, [guidedRunning, tickGuided]);

  useEffect(() => {
    const on = guidedRunning || (hasWorkout && liveScreen === 'workout');
    void setKeepAwake(on);
    return () => {
      if (on) void setKeepAwake(false);
    };
  }, [guidedRunning, hasWorkout, liveScreen]);

  // Com o app em segundo plano, quem avisa é a notificação do sistema.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void clearLiveAlerts();
        tickWorkout();
        tickGuided();
        if (guidedRef.current?.isRunning) void setKeepAwake(true);
        return;
      }
      persistLive();
      const alerts: LiveAlert[] = [];
      const w = workoutRef.current;
      if (w?.restEndsAt) {
        alerts.push({ at: w.restEndsAt, title: 'Descanso encerrado', body: 'Hora da próxima série.' });
      }
      const g = guidedRef.current;
      if (g?.isRunning && g.stepEndsAt !== null) {
        let at = g.stepEndsAt;
        for (let i = g.currentStepIndex + 1; i <= g.steps.length; i++) {
          const step = g.steps[i];
          alerts.push(
            step
              ? { at, title: step.title, body: step.targetLabel }
              : { at, title: 'Treino concluído!', body: 'Abra o app para salvar o registro.' }
          );
          if (step) at += step.durationSeconds * 1000;
        }
      }
      void scheduleLiveAlerts(alerts);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [persistLive, tickGuided, tickWorkout]);

  // -------------------------------------------------------------------------
  // Dados derivados
  // -------------------------------------------------------------------------

  const today = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  }, [todayIso]);
  const todayDayKey = weekdayKey(today);
  const effectiveTodayReadiness: ReadinessLevel =
    state.todayReadinessDate === todayIso ? state.todayReadiness : 'NORMAL';

  const weeklyPlan = useMemo(
    () =>
      buildWeeklyPlan(
        state.weeklySplitPreset,
        state.runWorkouts,
        state.tafHistory,
        state.strengthTemplates,
        today,
        state.examDate,
        { sessions: state.strengthHistory, markedDone: state.tafTrainingStatus.lastDoneDate, simuladoSkippedWeek: state.simuladoSkippedWeek }
      ),
    [
      state.weeklySplitPreset,
      state.runWorkouts,
      state.tafHistory,
      state.strengthTemplates,
      state.examDate,
      state.strengthHistory,
      state.tafTrainingStatus.lastDoneDate,
      state.simuladoSkippedWeek,
      today,
    ]
  );

  const examPlan = useMemo(
    () => planForExam(state.runWorkouts, state.examDate, todayIso),
    [state.runWorkouts, state.examDate, todayIso]
  );

  const todaySlot = weeklyPlan.find((s) => s.dayKey === todayDayKey);
  const todayLinkedRun = todaySlot?.linkedRunId
    ? (state.runWorkouts.find((r) => r.id === todaySlot.linkedRunId) ?? null)
    : null;
  const isDoneToday = todayLinkedRun
    ? todayLinkedRun.status === 'FEITO' || todayLinkedRun.status === 'PARCIAL'
    : state.tafTrainingStatus.lastDoneDate === todayIso;

  /** Próxima corrida da agenda; se a semana acabou, a primeira pendente do plano. */
  const nextPendingRun = useMemo(() => {
    const order = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
    const upcoming = weeklyPlan
      .filter((s) => s.linkedRunId && s.runStatus === 'PENDENTE' && order.indexOf(s.dayKey) >= order.indexOf(todayDayKey))
      .map((s) => state.runWorkouts.find((r) => r.id === s.linkedRunId))
      .find((r) => r?.status === 'PENDENTE');
    if (upcoming) return upcoming;
    return (
      state.runWorkouts.find(
        (r) => r.status === 'PENDENTE' && (!examPlan || examPlan.weeks.includes(r.week))
      ) ??
      state.runWorkouts.find((r) => r.status === 'PENDENTE') ??
      null
    );
  }, [weeklyPlan, state.runWorkouts, todayDayKey, examPlan]);

  /** Parada longa em andamento: dias sem correr e VDOT sugerido para a volta. */
  const comeback = useMemo(() => {
    const last = lastRunDate(state.runWorkouts);
    const active = state.runWorkouts.some((r) => r.status === 'PENDENTE' && r.adaptation === 'RETORNO');
    if (!active || !last || last !== state.comebackHandledFor) return null;
    const daysOff = daysBetween(last, todayIso);
    if (daysOff < 10) return null;
    return { daysOff, suggestedVdot: clampVdot(state.vdot * detrainingFactor(daysOff)) };
  }, [state.runWorkouts, state.comebackHandledFor, state.vdot, todayIso]);

  /** Dias desde o último teste de corrida (teste avulso ou simulado). */
  const daysSinceRunTest = useMemo(() => {
    const dates = [
      ...(state.vdotHistory ?? []).filter((v) => v.source === 'teste').map((v) => parseDateToIso(v.dateStr)),
      ...state.tafHistory.filter((s) => s.corrida > 0).map((s) => parseDateToIso(s.data)),
    ]
      .filter((d): d is string => Boolean(d))
      .sort();
    const last = dates[dates.length - 1];
    return last ? Math.max(0, daysBetween(last, todayIso)) : null;
  }, [state.vdotHistory, state.tafHistory, todayIso]);

  const strengthContext = useMemo<StrengthContext>(
    () => ({
      genero: state.genero,
      tafHistory: state.tafHistory,
      strengthHistory: state.strengthHistory,
      readiness: effectiveTodayReadiness,
      date: today,
      swaps: state.exerciseSwaps,
    }),
    [state.genero, state.tafHistory, state.strengthHistory, effectiveTodayReadiness, today, state.exerciseSwaps]
  );
  /** Ficha como será executada hoje: nível, semana do ciclo e energia do dia. */
  const previewTemplate = useCallback(
    (template: WorkoutTemplate) => adaptTemplate(template, strengthContext),
    [strengthContext]
  );

  // -------------------------------------------------------------------------
  // Ações
  // -------------------------------------------------------------------------

  const setTodayReadiness = useCallback(
    (level: ReadinessLevel) =>
      mutate((prev) => ({
        ...prev,
        todayReadiness: level,
        todayReadinessDate: formatLocalIsoDate(new Date()),
      })),
    [mutate]
  );

  /** Dispensa o simulado sugerido nesta semana; a corrida volta para o dia dela. */
  const skipSimulado = useCallback(
    () => mutate((prev) => ({ ...prev, simuladoSkippedWeek: mondayOf(formatLocalIsoDate(new Date())) })),
    [mutate]
  );

  const setGoalPts = useCallback((goalPts: number) => mutate((prev) => ({ ...prev, goalPts })), [mutate]);

  const setWeeklySplitPreset = useCallback(
    (preset: WeeklySplitPreset) =>
      mutate((prev) => ({
        ...prev,
        weeklySplitPreset: preset,
        settingsAt: { ...prev.settingsAt, split: Date.now() },
      })),
    [mutate]
  );

  const setPreferredTrainingStartMin = useCallback(
    (startMin: number) => {
      if (!Number.isFinite(startMin)) return;
      mutate((prev) => ({
        ...prev,
        preferredTrainingStartMin: Math.min(1320, Math.max(240, Math.round(startMin))),
        settingsAt: { ...prev.settingsAt, startMin: Date.now() },
      }));
    },
    [mutate]
  );

  const setExamDate = useCallback(
    (iso: string | null) =>
      mutate((prev) => ({
        ...prev,
        examDate: iso ? parseDateToIso(iso) : null,
        settingsAt: { ...prev.settingsAt, exam: Date.now() },
      })),
    [mutate]
  );

  const setGenero = useCallback(
    (genero: Genero) =>
      mutate((prev) =>
        prev.genero === genero
          ? prev
          : { ...prev, genero, settingsAt: { ...prev.settingsAt, genero: Date.now() } }
      ),
    [mutate]
  );

  /** Marca ou desmarca o treino de hoje. Devolve um aviso quando não dá para desmarcar. */
  const toggleTodayTafDone = useCallback((): string | null => {
    const now = new Date();
    const iso = formatLocalIsoDate(now);
    const prev = stateRef.current;
    const slot = buildWeeklyPlan(
      prev.weeklySplitPreset,
      prev.runWorkouts,
      prev.tafHistory,
      prev.strengthTemplates,
      now,
      prev.examDate,
      { sessions: prev.strengthHistory, markedDone: prev.tafTrainingStatus.lastDoneDate, simuladoSkippedWeek: prev.simuladoSkippedWeek }
    ).find((s) => s.dayKey === weekdayKey(now));
    const run = slot?.linkedRunId ? prev.runWorkouts.find((r) => r.id === slot.linkedRunId) : null;

    if (run) {
      const done = run.status === 'FEITO' || run.status === 'PARCIAL';
      mutate((st) => applyRunUpdate(st, run.id, done ? 'PENDENTE' : 'FEITO', run.notes, { now }));
      return null;
    }
    if (prev.tafTrainingStatus.lastDoneDate !== iso) {
      mutate((st) => ({ ...st, tafTrainingStatus: { lastDoneDate: iso } }));
      return null;
    }
    const recorded = latestRecordedDate(prev.runWorkouts, prev.strengthHistory, iso);
    if (recorded === iso) {
      return 'Há um treino registrado hoje. Para desfazer, exclua o registro na aba do treino.';
    }
    mutate((st) => ({ ...st, tafTrainingStatus: { lastDoneDate: recorded } }));
    return null;
  }, [mutate]);

  const updateRunWorkout = useCallback(
    (workoutId: string, newStatus: RunStatus, notes: string, durationMin?: number, completedDateIso?: string) =>
      mutate((prev) =>
        applyRunUpdate(prev, workoutId, newStatus, notes, { durationMin, completedDateIso, now: new Date() })
      ),
    [mutate]
  );

  /** Troca um treino forte por corrida leve (dia cansado), ou desfaz a troca. */
  const swapRunToEasy = useCallback(
    (runId: string, easy: boolean) =>
      mutate((prev) => ({
        ...prev,
        runWorkouts: refreshPlan(
          prev.runWorkouts.map((r) =>
            r.id === runId && r.status === 'PENDENTE'
              ? { ...r, adaptation: easy ? 'RETORNO' : null, updatedAt: Date.now() }
              : r
          ),
          prev.vdot
        ),
      })),
    [mutate]
  );

  const dismissComeback = useCallback(() => mutate((prev) => cancelComeback(prev, Date.now())), [mutate]);

  const logVdotCheckpoint = useCallback(
    (newVdot: number, source: 'manual' | 'teste' = 'manual', note?: string, dateBr?: string) => {
      const vdot = clampVdot(newVdot);
      const dateStr = dateBr ?? formatBrDate(new Date());
      mutate((prev) => {
        const history = [...(prev.vdotHistory ?? [])];
        const last = history[history.length - 1];
        const deletedVdotIds = [...prev.deletedVdotIds];
        // Vários ajustes manuais no mesmo dia viram um ponto só.
        if (last && last.dateStr === dateStr && last.source === source && !note) {
          history.pop();
          deletedVdotIds.push(last.id);
        }
        history.push({ id: Date.now(), dateStr, vdot, source, note: note?.trim() || undefined });
        return {
          ...prev,
          vdot,
          vdotHistory: history.slice(-60),
          deletedVdotIds: deletedVdotIds.slice(-200),
          runWorkouts: refreshPlan(prev.runWorkouts, vdot),
          settingsAt: { ...prev.settingsAt, vdot: Date.now() },
        };
      });
    },
    [mutate]
  );

  const updateVdot = useCallback((v: number) => logVdotCheckpoint(v, 'manual'), [logVdotCheckpoint]);

  const updateVdotFromTest = useCallback(
    (distanceMeters: number, timeSeconds: number, dateBr?: string): number => {
      const calc = clampVdot(calculateVdot(distanceMeters, timeSeconds));
      const mins = Math.floor(timeSeconds / 60);
      const secs = Math.round(timeSeconds % 60);
      logVdotCheckpoint(calc, 'teste', `${distanceMeters} m em ${mins}:${String(secs).padStart(2, '0')}`, dateBr);
      return calc;
    },
    [logVdotCheckpoint]
  );

  const deleteVdotCheckpoint = useCallback(
    (id: number) =>
      mutate((prev) => ({
        ...prev,
        vdotHistory: (prev.vdotHistory ?? []).filter((v) => v.id !== id),
        deletedVdotIds: [...prev.deletedVdotIds, id].slice(-200),
      })),
    [mutate]
  );

  const saveSimulado = useCallback(
    (
      editingId: number | null,
      data: string,
      genero: string,
      barra: number,
      abdominal: number,
      impulsao: number,
      corrida: number,
      shuttle: number,
      naoRealizadas?: string[]
    ): number => {
      const now = Date.now();
      const id = editingId ?? now;
      const scored = buildSimulado(id, data.trim() || formatBrDate(new Date()), genero, barra, abdominal, impulsao, corrida, shuttle);
      mutate((prev) => {
        const existing = prev.tafHistory.find((s) => s.id === id);
        // Mantém campos que o site grava no simulado, como o XP já concedido.
        const sim = {
          ...existing,
          ...scored,
          naoRealizadas: naoRealizadas?.length ? naoRealizadas : undefined,
          updatedAt: now,
        };
        return {
          ...prev,
          genero: genero === 'feminino' ? 'feminino' : 'masculino',
          settingsAt: { ...prev.settingsAt, genero: now },
          tafHistory: existing
            ? prev.tafHistory.map((s) => (s.id === id ? sim : s))
            : [...prev.tafHistory, sim],
          deletedTafIds: prev.deletedTafIds.filter((d) => d !== id),
        };
      });
      return id;
    },
    [mutate]
  );

  const deleteSimulado = useCallback(
    (id: number) =>
      mutate((prev) => ({
        ...prev,
        tafHistory: prev.tafHistory.filter((s) => s.id !== id),
        deletedTafIds: Array.from(new Set([...prev.deletedTafIds, id])),
      })),
    [mutate]
  );

  const saveStrengthTemplate = useCallback(
    (template: WorkoutTemplate) =>
      mutate((prev) => {
        const saved = { ...template, customized: true, updatedAt: Date.now() };
        const exists = prev.strengthTemplates.some((t) => t.id === template.id);
        return {
          ...prev,
          strengthTemplates: exists
            ? prev.strengthTemplates.map((t) => (t.id === template.id ? saved : t))
            : [...prev.strengthTemplates, saved],
          deletedTemplateIds: prev.deletedTemplateIds.filter((id) => id !== template.id),
        };
      }),
    [mutate]
  );

  const deleteStrengthTemplate = useCallback(
    (templateId: string) =>
      mutate((prev) =>
        prev.strengthTemplates.length <= 1
          ? prev
          : {
              ...prev,
              strengthTemplates: prev.strengthTemplates.filter((t) => t.id !== templateId),
              deletedTemplateIds: Array.from(new Set([...prev.deletedTemplateIds, templateId])),
            }
      ),
    [mutate]
  );

  /** Volta as fichas padrão ao original e mantém as que o usuário criou. */
  const resetStrengthTemplates = useCallback(
    () =>
      mutate((prev) => {
        const now = Date.now();
        const defaults = defaultPrfTemplates().map((t) => ({ ...t, updatedAt: now }));
        const defaultIds = new Set(defaults.map((t) => t.id));
        return {
          ...prev,
          strengthTemplates: [...defaults, ...prev.strengthTemplates.filter((t) => !defaultIds.has(t.id))],
          deletedTemplateIds: prev.deletedTemplateIds.filter((id) => !defaultIds.has(id)),
        };
      }),
    [mutate]
  );

  const deleteStrengthSession = useCallback(
    (sessionId: number) =>
      mutate((prev) => {
        const removed = prev.strengthHistory.find((s) => s.id === sessionId);
        const strengthHistory = prev.strengthHistory.filter((s) => s.id !== sessionId);
        const lastDone = prev.tafTrainingStatus.lastDoneDate;
        return {
          ...prev,
          strengthHistory,
          deletedStrengthIds: Array.from(new Set([...prev.deletedStrengthIds, sessionId])),
          routineBlocks: prev.routineBlocks.filter((b) => b.id !== `taf_str_${sessionId}`),
          tafTrainingStatus: {
            lastDoneDate:
              removed?.dateIso && removed.dateIso === lastDone
                ? latestRecordedDate(prev.runWorkouts, strengthHistory, formatLocalIsoDate(new Date()))
                : lastDone,
          },
        };
      }),
    [mutate]
  );

  const previewBackup = useCallback(
    (rawJson: string): BackupPreview => readBackup(rawJson, stateRef.current, Date.now()),
    []
  );

  const applyBackup = useCallback(
    (preview: BackupPreview) => {
      if (!preview.next) return;
      writeKey(PRE_IMPORT_KEY, JSON.stringify({ state: stateRef.current }));
      const next = preview.next;
      mutate(() => next);
    },
    [mutate]
  );

  // Treino de força ao vivo --------------------------------------------------

  const startStrengthWorkout = useCallback(
    (template: WorkoutTemplate) => {
      unlockAudio();
      void askNotificationPermission();
      const st = stateRef.current;
      const now = new Date();
      const today = formatLocalIsoDate(now);
      const adapted = adaptTemplate(template, {
        genero: st.genero,
        tafHistory: st.tafHistory,
        strengthHistory: st.strengthHistory,
        readiness: st.todayReadinessDate === today ? st.todayReadiness : 'NORMAL',
        date: now,
        swaps: st.exerciseSwaps,
      });
      const exercises = adapted.exercises.map((ex) => draftExercise(ex, st.strengthHistory, now));
      setActiveWorkout({
        template: adapted,
        startedAt: now.getTime(),
        elapsedSeconds: 0,
        exercises,
        restEndsAt: null,
        restRemainingSeconds: 0,
        restTotalSeconds: 0,
        isRestRunning: false,
      });
      setLiveScreen('workout');
    },
    [setActiveWorkout]
  );

  const patchExercise = useCallback(
    (exerciseId: string, patch: (sets: ActiveSetDraft[]) => ActiveSetDraft[]) => {
      const w = workoutRef.current;
      if (!w) return;
      setActiveWorkout({
        ...w,
        exercises: w.exercises.map((ex) => (ex.exerciseId === exerciseId ? { ...ex, sets: patch(ex.sets) } : ex)),
      });
    },
    [setActiveWorkout]
  );

  const updateActiveSetInputs = useCallback(
    (exerciseId: string, setNumber: number, weightKgText: string, repsText: string) =>
      patchExercise(exerciseId, (sets) =>
        sets.map((s) => (s.setNumber === setNumber ? { ...s, weightKgText, repsText } : s))
      ),
    [patchExercise]
  );

  const setRest = useCallback(
    (seconds: number, total: number) => {
      const w = workoutRef.current;
      if (!w) return;
      setActiveWorkout({
        ...w,
        restEndsAt: seconds > 0 ? Date.now() + seconds * 1000 : null,
        restRemainingSeconds: Math.max(0, seconds),
        restTotalSeconds: total,
        isRestRunning: seconds > 0,
      });
    },
    [setActiveWorkout]
  );

  /** Devolve um aviso se a série não puder ser concluída. */
  const toggleActiveSetCompleted = useCallback(
    (exerciseId: string, setNumber: number): string | null => {
      unlockAudio();
      const ex = workoutRef.current?.exercises.find((e) => e.exerciseId === exerciseId);
      const set = ex?.sets.find((s) => s.setNumber === setNumber);
      if (!ex || !set) return null;
      if (!set.completed && parseNumber(set.repsText) === 0) {
        return ex.isTimed || ex.lowerIsBetter
          ? 'Digite os segundos da série antes de concluir.'
          : 'Digite as repetições da série antes de concluir.';
      }
      patchExercise(exerciseId, (sets) =>
        sets.map((s) => {
          if (s.setNumber === setNumber) return { ...s, completed: !s.completed };
          // A série seguinte já começa com o que acabou de ser feito.
          return !set.completed && s.setNumber > setNumber && !s.completed
            ? { ...s, repsText: s.repsText || set.repsText, weightKgText: set.weightKgText }
            : s;
        })
      );
      if (!set.completed && ex.restSeconds > 0) setRest(ex.restSeconds, ex.restSeconds);
      return null;
    },
    [patchExercise, setRest]
  );

  const addActiveSet = useCallback(
    (exerciseId: string) =>
      patchExercise(exerciseId, (sets) => {
        const last = sets[sets.length - 1];
        return [
          ...sets,
          {
            setNumber: (last?.setNumber ?? 0) + 1,
            weightKgText: last?.weightKgText ?? '',
            repsText: last?.repsText ?? '',
            previousSummary: last?.previousSummary ?? '—',
            completed: false,
          },
        ];
      }),
    [patchExercise]
  );

  const patchDraft = useCallback(
    (exerciseId: string, patch: Partial<ActiveExerciseDraft>) => {
      const w = workoutRef.current;
      if (!w) return;
      setActiveWorkout({ ...w, exercises: w.exercises.map((ex) => (ex.exerciseId === exerciseId ? { ...ex, ...patch } : ex)) });
    },
    [setActiveWorkout]
  );

  const setActiveEffort = useCallback(
    (exerciseId: string, repsLeft: number) => patchDraft(exerciseId, { repsLeft }),
    [patchDraft]
  );

  const toggleActivePain = useCallback(
    (exerciseId: string) => {
      const ex = workoutRef.current?.exercises.find((e) => e.exerciseId === exerciseId);
      if (ex) patchDraft(exerciseId, { pain: !ex.pain });
    },
    [patchDraft]
  );

  /** Troca o exercício por um equivalente, ou volta ao original da ficha. */
  const swapActiveExercise = useCallback(
    (exerciseId: string, toId: string, remember: boolean) => {
      const w = workoutRef.current;
      const draft = w?.exercises.find((e) => e.exerciseId === exerciseId);
      if (!w || !draft || draft.sets.some((s) => s.completed)) return;
      const base = draft.swappedFrom ?? w.template.exercises.find((e) => e.id === exerciseId);
      if (!base || w.exercises.some((e) => e !== draft && e.exerciseId === toId)) return;
      const choice = EXERCISE_ALTERNATIVES[base.id]?.find((a) => a.id === toId);
      if (toId !== base.id && !choice) return;
      const next = choice ? applyAlternative(base, choice) : base;
      const oldPain = (w.swappedPainIds ?? []).filter((id) => id !== next.id);
      setActiveWorkout({
        ...w,
        swappedPainIds: draft.pain ? [...oldPain, exerciseId] : oldPain,
        exercises: w.exercises.map((e) =>
          e === draft ? draftExercise(next, stateRef.current.strengthHistory, new Date()) : e
        ),
      });
      if (!remember) return;
      mutate((prev) => {
        const { [base.id]: _old, ...rest } = prev.exerciseSwaps;
        return { ...prev, exerciseSwaps: choice ? { ...rest, [base.id]: choice.id } : rest };
      });
    },
    [mutate, setActiveWorkout]
  );

  const adjustRestTimer = useCallback(
    (deltaSeconds: number) => {
      const w = workoutRef.current;
      if (!w) return;
      const next = Math.max(0, w.restRemainingSeconds + deltaSeconds);
      setRest(next, Math.max(w.restTotalSeconds, next));
    },
    [setRest]
  );

  const skipRestTimer = useCallback(() => setRest(0, 0), [setRest]);

  const discardActiveWorkout = useCallback(() => {
    setActiveWorkout(null);
    setLiveScreen(null);
  }, [setActiveWorkout]);

  /** Salva a sessão. Sem nenhuma série concluída, não salva e devolve false. */
  const finishActiveWorkout = useCallback((): boolean => {
    const active = workoutRef.current;
    if (!active) return false;
    const logs: ExerciseLog[] = active.exercises
      .map((ex) => ({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        isTimed: ex.isTimed || Boolean(ex.lowerIsBetter),
        lowerIsBetter: ex.lowerIsBetter,
        restSeconds: ex.restSeconds,
        cue: ex.cue,
        repsLeft: ex.repsLeft,
        sets: ex.sets
          .filter((s) => s.completed)
          .map((s) => ({
            setNumber: s.setNumber,
            weightKg: parseNumber(s.weightKgText),
            repsOrSeconds: parseNumber(s.repsText),
            completed: true,
          })),
      }))
      .filter((ex) => ex.sets.length > 0);
    if (!logs.length) return false;

    const now = new Date();
    const today = formatLocalIsoDate(now);
    const volume = sessionVolumeKg(logs);
    const reps = sessionTotalReps(logs);
    const minutes = Math.max(1, Math.round(active.elapsedSeconds / 60));
    const blockMinutes = Math.max(15, minutes);
    const startMin = Math.max(0, Math.min(1440 - blockMinutes, now.getHours() * 60 + now.getMinutes() - minutes));
    const id = now.getTime();
    const painIds = [
      ...new Set([...(active.swappedPainIds ?? []), ...active.exercises.filter((ex) => ex.pain).map((ex) => ex.exerciseId)]),
    ];
    const session: StrengthSession = {
      id,
      templateId: active.template.id,
      title: active.template.title,
      category: active.template.category,
      dateStr: formatBrDate(now),
      durationSeconds: active.elapsedSeconds,
      totalVolumeKg: volume,
      exercises: logs,
      dateIso: today,
      startedAtMin: startMin,
      plannedSets: active.exercises.reduce(
        (acc, ex) => acc + (ex.pain ? ex.sets.filter((s) => s.completed).length : ex.sets.length),
        0
      ),
      painIds: painIds.length ? painIds : undefined,
      updatedAt: id,
    };
    const block: RoutineTrainingBlock = {
      id: `taf_str_${id}`,
      dayKey: weekdayKey(now),
      dateIso: today,
      label: active.template.title,
      startMin,
      endMin: startMin + blockMinutes,
      durationMin: minutes,
      note: `${minutes} min · ${volume > 0 ? `${Math.round(volume)} kg` : `${reps} repetições`} · App TAF`,
      category: 'training',
      source: 'taf_app',
      isPlanned: false,
    };
    mutate((prev) => ({
      ...prev,
      strengthHistory: [session, ...prev.strengthHistory],
      tafTrainingStatus: { lastDoneDate: today },
      routineBlocks: [block, ...prev.routineBlocks].slice(0, 60),
    }));
    discardActiveWorkout();
    return true;
  }, [discardActiveWorkout, mutate]);

  // Corrida guiada -----------------------------------------------------------

  const startGuidedRun = useCallback(
    (workout: RunWorkout) => {
      unlockAudio();
      void askNotificationPermission();
      const steps = parseRunWorkoutSteps(workout, pacesForVdot(stateRef.current.vdot));
      if (!steps.length) return;
      setActiveGuidedRun(createGuidedRun(workout, steps, Date.now()));
      setLiveScreen('guided');
      speakPtBr(`Iniciando ${workout.code}. ${steps[0].title}. ${steps[0].targetLabel}`);
    },
    [setActiveGuidedRun]
  );

  const toggleGuidedRunPlaying = useCallback(() => {
    unlockAudio();
    const g = guidedRef.current;
    if (!g) return;
    setActiveGuidedRun(g.isRunning ? pauseGuidedRun(g, Date.now()) : resumeGuidedRun(g, Date.now()));
  }, [setActiveGuidedRun]);

  const jumpGuidedStep = useCallback(
    (delta: 1 | -1) => {
      const g = guidedRef.current;
      if (!g) return;
      const next = moveGuidedStep(g, delta, Date.now());
      if (next === g) return;
      setActiveGuidedRun(next);
      const step = next.steps[next.currentStepIndex];
      if (next.voiceEnabled) speakPtBr(`${step.title}. ${step.targetLabel}`);
    },
    [setActiveGuidedRun]
  );
  const nextGuidedStep = useCallback(() => jumpGuidedStep(1), [jumpGuidedStep]);
  const previousGuidedStep = useCallback(() => jumpGuidedStep(-1), [jumpGuidedStep]);

  const toggleGuidedVoice = useCallback(() => {
    const g = guidedRef.current;
    if (!g) return;
    if (g.voiceEnabled) stopSpeaking();
    setActiveGuidedRun({ ...g, voiceEnabled: !g.voiceEnabled });
  }, [setActiveGuidedRun]);

  const discardGuidedRun = useCallback(() => {
    stopSpeaking();
    setActiveGuidedRun(null);
    setLiveScreen(null);
  }, [setActiveGuidedRun]);

  const finishGuidedRun = useCallback(
    (asPartial: boolean) => {
      const g = guidedRef.current;
      if (!g) return;
      const now = new Date();
      const mins = Math.max(1, Math.round(g.totalElapsedSeconds / 60));
      const summary = `Treino guiado: ${g.completedSteps.length}/${g.steps.length} blocos em ${mins} min (${formatBrDate(now)})`;
      mutate((prev) => {
        const run = prev.runWorkouts.find((r) => r.id === g.workout.id);
        if (!run) return prev;
        const notes = run.notes.trim() ? `${run.notes} | ${summary}` : summary;
        // Repetir um treino já feito não apaga a data e a duração do registro original.
        if (run.status === 'FEITO') {
          return {
            ...prev,
            runWorkouts: prev.runWorkouts.map((r) =>
              r.id === run.id ? { ...r, notes, updatedAt: now.getTime() } : r
            ),
            tafTrainingStatus: { lastDoneDate: formatLocalIsoDate(now) },
          };
        }
        return applyRunUpdate(prev, run.id, asPartial ? 'PARCIAL' : 'FEITO', notes, {
          durationMin: mins,
          completedDateIso: formatLocalIsoDate(now),
          now,
        });
      });
      discardGuidedRun();
    },
    [discardGuidedRun, mutate]
  );

  // Conta --------------------------------------------------------------------

  const signInAndSync = useCallback(
    async (email: string, password: string) => {
      const supabaseUrl = ENV_SUPABASE_URL || authRef.current.supabaseUrl;
      const anonKey = ENV_SUPABASE_ANON_KEY || authRef.current.supabaseAnonKey;
      if (!supabaseUrl || !anonKey) {
        setSyncState({ isSyncing: false, message: 'Este aplicativo foi gerado sem a conexão com a nuvem.', isError: true });
        return;
      }
      setSyncState({ isSyncing: true, message: 'Conectando ao QG da PRF...', isError: false });
      try {
        const url = normalizeSupabaseUrl(supabaseUrl);
        const session = await signInSupabase(url, anonKey, email, password);
        const owner = session.email.toLowerCase();
        const current = stateRef.current;
        if (current.ownerEmail && current.ownerEmail !== owner) {
          // Outra conta: guarda os dados da anterior e abre só os desta.
          writeKey(accountKey(current.ownerEmail), JSON.stringify(current));
          const saved = readKey(accountKey(owner));
          commitState({ ...(saved ? parseSavedState(saved) : defaultState()), ownerEmail: owner });
          discardActiveWorkout();
          discardGuidedRun();
        } else if (!current.ownerEmail) {
          commitState({ ...current, ownerEmail: owner });
        }
        saveAuth({
          supabaseUrl: url,
          supabaseAnonKey: anonKey.trim(),
          userEmail: session.email,
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
        });
        await performSync(false);
      } catch (err) {
        setSyncState({
          isSyncing: false,
          message: err instanceof Error ? err.message : 'Não foi possível entrar na conta.',
          isError: true,
        });
      }
    },
    [commitState, discardActiveWorkout, discardGuidedRun, performSync, saveAuth]
  );

  const syncNow = useCallback(() => {
    if (!authRef.current.accessToken) {
      setSyncState({ isSyncing: false, message: 'Entre na sua conta para sincronizar com o QG.', isError: true });
      return;
    }
    void performSync(false);
  }, [performSync]);

  const signOutSupabase = useCallback(() => {
    const auth = authRef.current;
    if (auth.accessToken) {
      void signOutSupabaseSession(auth.supabaseUrl, auth.supabaseAnonKey, auth.accessToken);
    }
    saveAuth({ ...auth, accessToken: '', refreshToken: '' });
    setSyncState({ isSyncing: false, message: 'Você saiu. Os treinos continuam salvos neste aparelho.', isError: false });
  }, [saveAuth]);

  const isLoggedIn = Boolean(authConfig.supabaseUrl && authConfig.supabaseAnonKey && authConfig.accessToken);

  return {
    state,
    authConfig,
    isLoggedIn,
    /** Já teve conta conectada, mas a sessão caiu e há dados por enviar. */
    needsLogin: !isLoggedIn && Boolean(state.ownerEmail) && state.pendingSync,
    syncState,
    storageError,
    activeWorkout,
    activeGuidedRun,
    liveScreen,
    setLiveScreen,
    todayIso,
    todayBr: formatBrDate(today),
    todayDayKey,
    isDoneToday,
    isTodayRunHard: Boolean(todayLinkedRun && isHardRun(todayLinkedRun.prescription)),
    effectiveTodayReadiness,
    weeklyPlan,
    examPlan,
    comeback,
    daysSinceRunTest,
    latestSimulado: sortSimulados(state.tafHistory).at(-1) ?? null,
    nextPendingRun,
    previewTemplate,
    setTodayReadiness,
    setWeeklySplitPreset,
    setPreferredTrainingStartMin,
    setExamDate,
    setGenero,
    toggleTodayTafDone,
    updateRunWorkout,
    swapRunToEasy,
    dismissComeback,
    updateVdot,
    updateVdotFromTest,
    logVdotCheckpoint,
    deleteVdotCheckpoint,
    saveSimulado,
    deleteSimulado,
    saveStrengthTemplate,
    deleteStrengthTemplate,
    resetStrengthTemplates,
    deleteStrengthSession,
    previewBackup,
    applyBackup,
    startStrengthWorkout,
    updateActiveSetInputs,
    toggleActiveSetCompleted,
    addActiveSet,
    setActiveEffort,
    toggleActivePain,
    swapActiveExercise,
    skipSimulado,
    setGoalPts,
    adjustRestTimer,
    skipRestTimer,
    finishActiveWorkout,
    discardActiveWorkout,
    startGuidedRun,
    toggleGuidedRunPlaying,
    nextGuidedStep,
    previousGuidedStep,
    toggleGuidedVoice,
    finishGuidedRun,
    discardGuidedRun,
    signInAndSync,
    syncNow,
    signOutSupabase,
  };
}

export type TafStore = ReturnType<typeof useTafStore>;
