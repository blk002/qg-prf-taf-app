import {
  comebackRunCount,
  defaultJackDanielsWorkouts,
  refreshPlan,
} from '../domain/jackDanielsPlan';
import { buildSimulado, parseDateToIso } from '../domain/prfTafScoring';
import { defaultPrfTemplates, refreshTemplates } from '../domain/strengthModels';
import type {
  RemoteTafAppData,
  RoutineTrainingBlock,
  RunStatus,
  RunWorkout,
  SettingsStamps,
  StrengthSession,
  TafAppState,
  TafSimulado,
  VdotCheckpoint,
  WorkoutTemplate,
} from '../domain/types';
import { clampVdot } from '../domain/vdotCalculator';
import { daysBetween, formatLocalIsoDate } from '../domain/weeklyPlannerEngine';
import type { RemoteTafPayload } from './supabaseSync';

export const SCHEMA_VERSION = 2;

export function defaultState(): TafAppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    vdot: 34,
    vdotHistory: [],
    runWorkouts: defaultJackDanielsWorkouts(),
    strengthTemplates: defaultPrfTemplates(),
    strengthHistory: [],
    tafHistory: [],
    tafTrainingStatus: { lastDoneDate: null },
    routineBlocks: [],
    weeklySplitPreset: 'SEG_QUA_SEX',
    preferredTrainingStartMin: 390,
    todayReadiness: 'NORMAL',
    todayReadinessDate: null,
    deletedTafIds: [],
    lastSyncedAt: null,
    examDate: null,
    genero: 'masculino',
    settingsAt: {},
    deletedTemplateIds: [],
    deletedStrengthIds: [],
    deletedVdotIds: [],
    comebackHandledFor: null,
    ownerEmail: null,
    pendingSync: false,
    syncedSimIds: [],
    syncedDoneDate: null,
    exerciseSwaps: {},
    simuladoSkippedWeek: null,
    goalPts: 15,
  };
}

// ---------------------------------------------------------------------------
// Validação: um item estragado é descartado em vez de derrubar o app.
// ---------------------------------------------------------------------------

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): Dict[] => (Array.isArray(v) ? v.filter(isDict) : []);
const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
};
const numOrNull = (v: unknown): number | null => (v == null || v === '' ? null : num(v, 0));
const text = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const isoOrNull = (v: unknown): string | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && parseDateToIso(v) ? v : null;
const ids = (v: unknown): number[] =>
  Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [];
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const stamp = (v: unknown): number | undefined => (typeof v === 'number' && v > 0 ? v : undefined);

const RUN_STATUSES: RunStatus[] = ['PENDENTE', 'FEITO', 'PARCIAL', 'PULADO'];

/** Datas do histórico que a primeira versão gravou com dia e mês trocados. */
const V1_SWAPPED_DATES: Record<string, [string, string]> = {
  'II-7-Q1': ['2026-12-10', '2026-10-12'],
  'II-8-Q2': ['2026-03-11', '2026-11-03'],
  'II-8-Q3': ['2026-05-11', '2026-11-05'],
};

export function sanitizeRuns(value: unknown): RunWorkout[] {
  return list(value)
    .filter((r) => text(r.id) !== '' && typeof r.prescription === 'string')
    .map((r) => {
      const id = text(r.id);
      const status = RUN_STATUSES.includes(r.status as RunStatus) ? (r.status as RunStatus) : 'PENDENTE';
      let completedDate = isoOrNull(r.completedDate);
      let notes = text(r.notes);
      const swapped = V1_SWAPPED_DATES[id];
      if (swapped && completedDate === swapped[0] && stamp(r.updatedAt) === undefined) {
        completedDate = swapped[1];
      }
      // A primeira versão repetia a data crua no campo de observações.
      if (/^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}|---)$/.test(notes.trim())) notes = '';
      return {
        id,
        phase: text(r.phase, 'II'),
        week: num(r.week, 7),
        code: text(r.code, 'Q1'),
        prescription: text(r.prescription),
        status,
        notes,
        completedDate,
        durationMin: numOrNull(r.durationMin),
        startMin: numOrNull(r.startMin),
        skippedDate: isoOrNull(r.skippedDate),
        adaptation: r.adaptation === 'RETORNO' ? 'RETORNO' : null,
        updatedAt: stamp(r.updatedAt),
      };
    });
}

export function sanitizeSimulados(value: unknown): TafSimulado[] {
  return list(value)
    .filter((s) => typeof s.id === 'number' && Number.isFinite(s.id))
    .map((s) => ({
      // Campos do site (como o XP) são mantidos; a pontuação é sempre recalculada.
      ...(s as unknown as TafSimulado),
      ...buildSimulado(
        s.id as number,
        text(s.data),
        text(s.genero, 'masculino'),
        num(s.barra),
        num(s.abdominal),
        num(s.impulsao),
        num(s.corrida),
        num(s.shuttle)
      ),
    }));
}

function sanitizeTemplates(value: unknown): WorkoutTemplate[] {
  return list(value)
    .filter((t) => text(t.id) !== '')
    .map((t) => ({
      ...(t as unknown as WorkoutTemplate),
      title: text(t.title, 'Ficha'),
      category: text(t.category),
      targetTest: text(t.targetTest),
      subtitle: text(t.subtitle),
      recommendedScheduleHint: text(t.recommendedScheduleHint),
      exercises: list(t.exercises)
        .filter((e) => text(e.id) !== '')
        .map((e) => ({
          id: text(e.id),
          name: text(e.name, 'Exercício'),
          sets: Math.min(12, Math.max(1, Math.round(num(e.sets, 3)))),
          targetRepsOrTime: text(e.targetRepsOrTime),
          restSeconds: Math.min(600, Math.max(0, Math.round(num(e.restSeconds, 60)))),
          isTimed: Boolean(e.isTimed),
          lowerIsBetter: e.lowerIsBetter ? true : undefined,
          cue: text(e.cue),
        })),
    }))
    .filter((t) => t.exercises.length > 0);
}

export function sanitizeSessions(value: unknown): StrengthSession[] {
  return list(value)
    .filter((s) => typeof s.id === 'number')
    .map((s) => ({
      ...(s as unknown as StrengthSession),
      title: text(s.title, 'Treino de força'),
      category: text(s.category),
      dateStr: text(s.dateStr),
      durationSeconds: num(s.durationSeconds),
      totalVolumeKg: Math.max(0, num(s.totalVolumeKg)),
      dateIso: isoOrNull(s.dateIso),
      startedAtMin: numOrNull(s.startedAtMin),
      painIds: strings(s.painIds).length ? strings(s.painIds) : undefined,
      exercises: list(s.exercises).map((e) => ({
        exerciseId: text(e.exerciseId),
        exerciseName: text(e.exerciseName, 'Exercício'),
        isTimed: Boolean(e.isTimed),
        lowerIsBetter: e.lowerIsBetter ? true : undefined,
        restSeconds: num(e.restSeconds, 60),
        cue: text(e.cue),
        repsLeft: [0, 1, 2, 3].includes(e.repsLeft as number) ? (e.repsLeft as number) : undefined,
        sets: list(e.sets).map((set, i) => ({
          setNumber: num(set.setNumber, i + 1),
          weightKg: Math.max(0, num(set.weightKg)),
          repsOrSeconds: Math.max(0, num(set.repsOrSeconds)),
          completed: set.completed !== false,
        })),
      })),
    }));
}

function sanitizeBlocks(value: unknown): RoutineTrainingBlock[] {
  return list(value).filter(
    (b) => text(b.id) !== '' && text(b.dayKey) !== '' && typeof b.startMin === 'number'
  ) as unknown as RoutineTrainingBlock[];
}

function sanitizeVdotHistory(value: unknown): VdotCheckpoint[] {
  return list(value)
    .filter((v) => typeof v.id === 'number' && typeof v.vdot === 'number')
    .map((v) => ({
      id: v.id as number,
      dateStr: text(v.dateStr),
      vdot: clampVdot(v.vdot as number),
      source: v.source === 'teste' ? 'teste' : 'manual',
      note: text(v.note) || undefined,
    }));
}

function sanitizeStamps(value: unknown): SettingsStamps {
  if (!isDict(value)) return {};
  return {
    vdot: stamp(value.vdot),
    split: stamp(value.split),
    startMin: stamp(value.startMin),
    exam: stamp(value.exam),
    genero: stamp(value.genero),
  };
}

const SPLITS = ['SEG_QUA_SEX', 'TER_QUI_SAB', 'TER_QUI_DOM'];

/** Transforma qualquer estado salvo (inclusive da versão antiga) em um estado válido e atual. */
export function normalizeState(raw: unknown): TafAppState {
  const base = defaultState();
  if (!isDict(raw)) return base;
  const vdot = clampVdot(num(raw.vdot, base.vdot));
  const deletedTemplateIds = strings(raw.deletedTemplateIds);
  const tafHistory = sanitizeSimulados(raw.tafHistory);
  const status = isDict(raw.tafTrainingStatus) ? raw.tafTrainingStatus : {};
  const isV1 = num(raw.schemaVersion, 1) < 2;
  return {
    ...base,
    vdot,
    vdotHistory: sanitizeVdotHistory(raw.vdotHistory),
    runWorkouts: refreshPlan(sanitizeRuns(raw.runWorkouts), vdot),
    strengthTemplates: refreshTemplates(sanitizeTemplates(raw.strengthTemplates), deletedTemplateIds),
    strengthHistory: sanitizeSessions(raw.strengthHistory),
    tafHistory,
    tafTrainingStatus: { lastDoneDate: isoOrNull(status.lastDoneDate) },
    routineBlocks: sanitizeBlocks(raw.routineBlocks).map((b) => {
      const swapped = V1_SWAPPED_DATES[b.id.replace('taf_run_', '')];
      return isV1 && swapped && b.dateIso === swapped[0] ? { ...b, dateIso: swapped[1] } : b;
    }),
    weeklySplitPreset: SPLITS.includes(text(raw.weeklySplitPreset))
      ? (raw.weeklySplitPreset as TafAppState['weeklySplitPreset'])
      : base.weeklySplitPreset,
    preferredTrainingStartMin: num(raw.preferredTrainingStartMin, base.preferredTrainingStartMin),
    todayReadiness:
      raw.todayReadiness === 'ALTA' || raw.todayReadiness === 'CANSADO' ? raw.todayReadiness : 'NORMAL',
    todayReadinessDate: isoOrNull(raw.todayReadinessDate),
    deletedTafIds: ids(raw.deletedTafIds),
    lastSyncedAt: text(raw.lastSyncedAt) || null,
    examDate: isoOrNull(raw.examDate),
    genero:
      raw.genero === 'feminino' || raw.genero === 'masculino'
        ? raw.genero
        : tafHistory[tafHistory.length - 1]?.genero === 'feminino'
          ? 'feminino'
          : 'masculino',
    settingsAt: sanitizeStamps(raw.settingsAt),
    deletedTemplateIds,
    deletedStrengthIds: ids(raw.deletedStrengthIds),
    deletedVdotIds: ids(raw.deletedVdotIds),
    comebackHandledFor: isoOrNull(raw.comebackHandledFor),
    ownerEmail: text(raw.ownerEmail) || null,
    // Quem vem da versão antiga reenvia tudo uma vez, já corrigido.
    pendingSync: isV1 ? true : Boolean(raw.pendingSync),
    syncedSimIds: ids(raw.syncedSimIds),
    syncedDoneDate: isoOrNull(raw.syncedDoneDate),
    exerciseSwaps: isDict(raw.exerciseSwaps)
      ? Object.fromEntries(Object.entries(raw.exerciseSwaps).filter((e): e is [string, string] => typeof e[1] === 'string'))
      : {},
    simuladoSkippedWeek: isoOrNull(raw.simuladoSkippedWeek),
    goalPts: Math.min(25, Math.max(15, num(raw.goalPts, 15))),
  };
}

// ---------------------------------------------------------------------------
// Retorno depois de parada
// ---------------------------------------------------------------------------

export function lastRunDate(runs: RunWorkout[]): string | null {
  return (
    runs
      .filter((r) => (r.status === 'FEITO' || r.status === 'PARCIAL') && r.completedDate)
      .map((r) => r.completedDate as string)
      .sort()
      .pop() ?? null
  );
}

/** Depois de uma parada longa, os próximos treinos pendentes viram corridas leves. */
export function applyComeback(state: TafAppState, todayIso: string): TafAppState {
  const last = lastRunDate(state.runWorkouts);
  if (!last || last === state.comebackHandledFor || last > todayIso) return state;
  let left = comebackRunCount(daysBetween(last, todayIso));
  if (left === 0) return state;
  const marked = state.runWorkouts.map((r) => {
    if (r.status !== 'PENDENTE' || left === 0) return r;
    left -= 1;
    return { ...r, adaptation: 'RETORNO' as const };
  });
  return { ...state, comebackHandledFor: last, runWorkouts: refreshPlan(marked, state.vdot) };
}

export function cancelComeback(state: TafAppState, now: number): TafAppState {
  const runs = state.runWorkouts.map((r) =>
    r.status === 'PENDENTE' && r.adaptation ? { ...r, adaptation: null, updatedAt: now } : r
  );
  return {
    ...state,
    comebackHandledFor: lastRunDate(state.runWorkouts) ?? state.comebackHandledFor,
    runWorkouts: refreshPlan(runs, state.vdot),
  };
}

// ---------------------------------------------------------------------------
// Mesclagem com a nuvem
// ---------------------------------------------------------------------------

/**
 * Junta duas listas por id. A alteração mais nova vence. Sem data dos dois lados:
 * `tie` decide. Mesma data e conteúdo diferente significa que o site mexeu: vence a nuvem.
 */
function mergeById<T extends { updatedAt?: number }, K>(
  local: T[],
  remote: T[],
  key: (item: T) => K,
  tie: (local: T, remote: T) => T
): T[] {
  const result = new Map<K, T>(remote.map((item) => [key(item), item]));
  for (const item of local) {
    const other = result.get(key(item));
    if (!other) {
      result.set(key(item), item);
      continue;
    }
    const a = item.updatedAt ?? 0;
    const b = other.updatedAt ?? 0;
    result.set(key(item), a > b ? item : b > a ? other : tie(item, other));
  }
  return [...result.values()];
}

const union = <T>(a: T[], b: T[] | undefined): T[] => [...new Set([...a, ...(b ?? [])])];

export function mergeRemoteAndLocal(local: TafAppState, remote: RemoteTafPayload): TafAppState {
  const app: RemoteTafAppData = isDict(remote.tafAppData) ? remote.tafAppData : {};
  const neverSynced = local.lastSyncedAt === null;
  /** A nuvem já tem dados do app? Se não, ausências não significam exclusão. */
  const remoteHasApp = Array.isArray(app.runWorkouts) && app.runWorkouts.length > 0;
  const remoteStamps = sanitizeStamps(app.settingsAt);

  const setting = <T,>(name: keyof SettingsStamps, mine: T, theirs: T | null | undefined): T => {
    if (theirs === null || theirs === undefined) return mine;
    const a = local.settingsAt[name] ?? 0;
    const b = remoteStamps[name] ?? 0;
    if (a === b) return neverSynced ? theirs : mine;
    return a > b ? mine : theirs;
  };

  const vdot = clampVdot(setting('vdot', local.vdot, app.vdot));

  // Simulados. Se um id já sincronizado sumiu da nuvem, ele foi excluído no site.
  const remoteSims = sanitizeSimulados(remote.tafHistory);
  const remoteSimIds = new Set(remoteSims.map((s) => s.id));
  const removedOnSite = remoteHasApp
    ? local.syncedSimIds.filter((id) => !remoteSimIds.has(id))
    : [];
  const localSimIds = new Set(local.tafHistory.map((s) => s.id));
  // Um simulado restaurado aqui depois da exclusão (backup) volta a valer.
  const restored = new Set(
    local.tafHistory.filter((s) => (s.updatedAt ?? 0) > 0 && !local.deletedTafIds.includes(s.id) && !local.syncedSimIds.includes(s.id)).map((s) => s.id)
  );
  const deletedTafIds = union(union(local.deletedTafIds, ids(app.deletedTafIds)), removedOnSite).filter(
    (id) => !(restored.has(id) && localSimIds.has(id))
  );
  const deletedSims = new Set(deletedTafIds);
  const tafHistory = mergeById(local.tafHistory, remoteSims, (s) => s.id, (_, theirs) => theirs)
    .filter((s) => !deletedSims.has(s.id))
    .sort((a, b) => a.id - b.id);

  // Corridas
  const runs = mergeById(local.runWorkouts, sanitizeRuns(app.runWorkouts), (r) => r.id, (mine, theirs) => {
    if (mine.status === 'PENDENTE' && theirs.status !== 'PENDENTE') return theirs;
    if (theirs.status === 'PENDENTE' && mine.status !== 'PENDENTE') return mine;
    if (neverSynced) return theirs;
    return !mine.notes.trim() && theirs.notes.trim() ? { ...mine, notes: theirs.notes } : mine;
  });
  const runWorkouts = refreshPlan(runs, vdot);

  // Fichas: em aparelho novo, a versão da nuvem vence os padrões locais.
  const remoteTemplates = sanitizeTemplates(app.strengthTemplates);
  const mergedTemplates = mergeById(local.strengthTemplates, remoteTemplates, (t) => t.id, (mine, theirs) =>
    neverSynced || (!mine.customized && theirs.customized) ? theirs : mine
  );
  const deletedTemplateIds = union(local.deletedTemplateIds, strings(app.deletedTemplateIds)).filter(
    // Ficha recriada ou restaurada depois da exclusão volta a valer.
    (id) => !local.strengthTemplates.some((t) => t.id === id && t.updatedAt) || local.deletedTemplateIds.includes(id)
  );
  const strengthTemplates = refreshTemplates(
    mergedTemplates.filter((t) => !deletedTemplateIds.includes(t.id)),
    deletedTemplateIds
  );

  const deletedStrengthIds = union(local.deletedStrengthIds, ids(app.deletedStrengthIds));
  const strengthHistory = mergeById(
    local.strengthHistory,
    sanitizeSessions(app.strengthHistory),
    (s) => s.id,
    (mine) => mine
  )
    .filter((s) => !deletedStrengthIds.includes(s.id))
    .sort((a, b) => b.id - a.id);

  const deletedVdotIds = union(local.deletedVdotIds, ids(app.deletedVdotIds));
  const vdotById = new Map<number, VdotCheckpoint>();
  [...sanitizeVdotHistory(app.vdotHistory), ...(local.vdotHistory ?? [])].forEach((v) =>
    vdotById.set(v.id, v)
  );
  const vdotHistory = [...vdotById.values()]
    .filter((v) => !deletedVdotIds.includes(v.id))
    .sort((a, b) => a.id - b.id)
    .slice(-60);

  // Dia concluído: vale quem mudou desde a última sincronização; se os dois, a data mais recente.
  const mineDone = local.tafTrainingStatus.lastDoneDate;
  const theirsDone = isoOrNull(remote.tafTrainingStatus?.lastDoneDate);
  const baseDone = local.syncedDoneDate;
  const lastDoneDate =
    !neverSynced && mineDone === baseDone
      ? theirsDone
      : !neverSynced && theirsDone === baseDone
        ? mineDone
        : ([mineDone, theirsDone].filter((d): d is string => Boolean(d)).sort().pop() ?? null);

  // Blocos concluídos da rotina
  const doneRunIds = new Set(
    runWorkouts.filter((r) => r.status === 'FEITO' || r.status === 'PARCIAL').map((r) => `taf_run_${r.id}`)
  );
  const isValidBlock = (b: RoutineTrainingBlock) =>
    !b.isPlanned &&
    (!b.id.startsWith('taf_run_') || doneRunIds.has(b.id)) &&
    !deletedStrengthIds.some((id) => b.id === `taf_str_${id}`);
  const blocks = new Map<string, RoutineTrainingBlock>();
  [...sanitizeBlocks(app.routineBlocks), ...local.routineBlocks]
    .filter(isValidBlock)
    .forEach((b) => blocks.set(b.id, b));
  const routineBlocks = [...blocks.values()]
    .map((b) => {
      const run = runWorkouts.find((r) => b.id === `taf_run_${r.id}`);
      return run?.completedDate && run.completedDate !== b.dateIso
        ? { ...b, dateIso: run.completedDate, dayKey: weekdayKeyFromIso(run.completedDate) }
        : b;
    })
    .sort((a, b) =>
      `${b.dateIso}_${String(b.startMin).padStart(4, '0')}`.localeCompare(
        `${a.dateIso}_${String(a.startMin).padStart(4, '0')}`
      )
    )
    .slice(0, 45);

  const latestStamp = (name: keyof SettingsStamps) =>
    Math.max(local.settingsAt[name] ?? 0, remoteStamps[name] ?? 0) || undefined;
  const examChosen =
    (remoteStamps.exam ?? 0) > (local.settingsAt.exam ?? 0) ? isoOrNull(app.examDate) : local.examDate;

  return {
    ...local,
    vdot,
    vdotHistory,
    runWorkouts,
    strengthTemplates,
    strengthHistory,
    tafHistory,
    tafTrainingStatus: { lastDoneDate },
    routineBlocks,
    weeklySplitPreset: setting('split', local.weeklySplitPreset, app.weeklySplitPreset),
    preferredTrainingStartMin: setting('startMin', local.preferredTrainingStartMin, app.preferredTrainingStartMin),
    genero: setting('genero', local.genero, app.genero),
    examDate: examChosen,
    settingsAt: {
      vdot: latestStamp('vdot'),
      split: latestStamp('split'),
      startMin: latestStamp('startMin'),
      exam: latestStamp('exam'),
      genero: latestStamp('genero'),
    },
    deletedTafIds,
    deletedTemplateIds,
    deletedStrengthIds,
    deletedVdotIds,
    comebackHandledFor:
      [local.comebackHandledFor, isoOrNull(app.comebackHandledFor)]
        .filter((d): d is string => Boolean(d))
        .sort()
        .pop() ?? null,
  };
}

export function toRemoteAppData(state: TafAppState, routineBlocks: RoutineTrainingBlock[]): RemoteTafAppData {
  return {
    vdot: state.vdot,
    vdotHistory: state.vdotHistory,
    runWorkouts: state.runWorkouts,
    strengthTemplates: state.strengthTemplates,
    // Dor e esforço são dados de saúde: não saem do aparelho.
    strengthHistory: state.strengthHistory.map(({ painIds: _pain, ...s }) => ({
      ...s,
      exercises: s.exercises.map(({ repsLeft: _left, ...e }) => e),
    })),
    routineBlocks,
    weeklySplitPreset: state.weeklySplitPreset,
    preferredTrainingStartMin: state.preferredTrainingStartMin,
    examDate: state.examDate,
    genero: state.genero,
    settingsAt: state.settingsAt,
    deletedTafIds: state.deletedTafIds,
    deletedTemplateIds: state.deletedTemplateIds,
    deletedStrengthIds: state.deletedStrengthIds,
    deletedVdotIds: state.deletedVdotIds,
    comebackHandledFor: state.comebackHandledFor,
  };
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

export interface BackupPreview {
  ok: boolean;
  message: string;
  next?: TafAppState;
}

/**
 * Lê um backup e devolve o estado que resultaria dele, sem aplicar. Seções ausentes ou
 * vazias mantêm o que já existe no aparelho; itens inválidos são descartados.
 */
export function readBackup(rawJson: string, current: TafAppState, now: number): BackupPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, message: 'Não foi possível ler o JSON. Verifique o arquivo.' };
  }
  const source = isDict(parsed) && isDict(parsed.state) ? parsed.state : parsed;
  if (!isDict(source)) return { ok: false, message: 'Arquivo JSON inválido para o QG da PRF.' };

  const runs = sanitizeRuns(source.runWorkouts);
  const sims = sanitizeSimulados(source.tafHistory);
  const templates = sanitizeTemplates(source.strengthTemplates);
  const sessions = sanitizeSessions(source.strengthHistory);
  if (!runs.length && !sims.length && !templates.length && !sessions.length) {
    return { ok: false, message: 'O arquivo não tem treinos nem simulados. Nada foi alterado.' };
  }

  const fresh = normalizeState({ ...source, schemaVersion: SCHEMA_VERSION });
  const touch = <T extends { updatedAt?: number }>(items: T[]): T[] =>
    items.map((item) => ({ ...item, updatedAt: now }));
  const vdot = source.vdot === undefined ? current.vdot : fresh.vdot;
  const next: TafAppState = {
    ...current,
    vdot,
    vdotHistory: fresh.vdotHistory?.length ? fresh.vdotHistory : current.vdotHistory,
    runWorkouts: refreshPlan(runs.length ? touch(fresh.runWorkouts) : current.runWorkouts, vdot),
    tafHistory: sims.length ? touch(sims) : current.tafHistory,
    strengthTemplates: templates.length ? touch(fresh.strengthTemplates) : current.strengthTemplates,
    strengthHistory: sessions.length ? touch(sessions) : current.strengthHistory,
    routineBlocks: fresh.routineBlocks.length ? fresh.routineBlocks : current.routineBlocks,
    tafTrainingStatus: fresh.tafTrainingStatus.lastDoneDate
      ? fresh.tafTrainingStatus
      : current.tafTrainingStatus,
    weeklySplitPreset: source.weeklySplitPreset ? fresh.weeklySplitPreset : current.weeklySplitPreset,
    preferredTrainingStartMin:
      source.preferredTrainingStartMin === undefined
        ? current.preferredTrainingStartMin
        : fresh.preferredTrainingStartMin,
    examDate: fresh.examDate ?? current.examDate,
    exerciseSwaps: { ...current.exerciseSwaps, ...fresh.exerciseSwaps },
    goalPts: source.goalPts === undefined ? current.goalPts : fresh.goalPts,
    settingsAt: { ...current.settingsAt, vdot: now, split: now, startMin: now },
  };
  const simIds = new Set(next.tafHistory.map((s) => s.id));
  const sessionIds = new Set(next.strengthHistory.map((s) => s.id));
  const templateIds = new Set(next.strengthTemplates.map((t) => t.id));
  next.deletedTafIds = current.deletedTafIds.filter((id) => !simIds.has(id));
  next.syncedSimIds = current.syncedSimIds.filter((id) => current.tafHistory.some((s) => s.id === id));
  next.deletedStrengthIds = current.deletedStrengthIds.filter((id) => !sessionIds.has(id));
  next.deletedTemplateIds = current.deletedTemplateIds.filter((id) => !templateIds.has(id));
  const done = next.runWorkouts.filter((r) => r.status === 'FEITO' || r.status === 'PARCIAL').length;
  return {
    ok: true,
    message: `${next.tafHistory.length} simulados, ${done} corridas feitas, ${next.strengthHistory.length} sessões de força e ${next.strengthTemplates.length} fichas`,
    next,
  };
}

export function weekdayKeyFromIso(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][new Date(y, m - 1, d).getDay()];
}

export function todayIsoDate(): string {
  return formatLocalIsoDate(new Date());
}
