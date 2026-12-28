export type RunStatus = 'PENDENTE' | 'FEITO' | 'PARCIAL' | 'PULADO';

export interface RunWorkout {
  id: string;
  phase: string;
  week: number;
  code: string;
  prescription: string;
  status: RunStatus;
  notes: string;
  completedDate: string | null;
  durationMin: number | null;
  startMin: number | null;
  /** Dia em que o treino foi marcado como pulado (AAAA-MM-DD). */
  skippedDate?: string | null;
  /** Treino trocado por corrida leve depois de uma parada longa. */
  adaptation?: 'RETORNO' | null;
  /** Momento da última alteração (ms). Na sincronização, a mais nova vence. */
  updatedAt?: number;
}

export interface VdotPaces {
  vdot: number;
  easyFastSec: number;
  easySlowSec: number;
  easyRange: string;
  moderateRange: string;
  rep200: string;
  rep300: string;
  rep400: string;
  rep600: string;
  interval800: string;
  thresholdMile: string;
  thresholdKm: string;
}

export interface TafSimulado {
  id: number;
  data: string;
  genero: string;
  barra: number;
  abdominal: number;
  impulsao: number;
  corrida: number;
  shuttle: number;
  ptsBarra: number;
  ptsAbdominal: number;
  ptsImpulsao: number;
  ptsCorrida: number;
  ptsShuttle: number;
  totalPts: number;
  /** Provas que não foram feitas neste simulado. */
  naoRealizadas?: string[];
  updatedAt?: number;
}

export interface TafTrainingStatus {
  lastDoneDate: string | null;
}

export interface TafAvaliacao {
  apto: boolean;
  media: number;
  /** Provas com menos de 2,00 pontos: cada uma elimina sozinha. */
  abaixoDoMinimo: string[];
  faltamPts: number;
}

export interface WeakTestResult {
  name: string;
  averagePts: number;
  lastPts: number;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  sets: number;
  targetRepsOrTime: string;
  restSeconds: number;
  isTimed: boolean;
  /** Exercício contra o relógio: menos tempo é melhor (tiros, shuttle). */
  lowerIsBetter?: boolean;
  cue: string;
  /** Exercício original da ficha, quando este entrou no lugar por falta de equipamento. */
  swappedFrom?: ExerciseTemplate;
}

export interface WorkoutTemplate {
  id: string;
  title: string;
  category: string;
  targetTest: string;
  subtitle: string;
  recommendedScheduleHint: string;
  exercises: ExerciseTemplate[];
  warmup?: string;
  /** Ficha criada ou editada pelo usuário: o app não ajusta as séries sozinho. */
  customized?: boolean;
  updatedAt?: number;
}

export interface LoggedSet {
  setNumber: number;
  weightKg: number;
  repsOrSeconds: number;
  completed: boolean;
}

export interface ExerciseLog {
  exerciseId: string;
  exerciseName: string;
  isTimed: boolean;
  lowerIsBetter?: boolean;
  restSeconds: number;
  cue: string;
  sets: LoggedSet[];
  /** Repetições que ainda sobravam na última série (3 = três ou mais). Fica só no aparelho. */
  repsLeft?: number;
}

export interface StrengthSession {
  id: number;
  templateId: string;
  title: string;
  category: string;
  dateStr: string;
  durationSeconds: number;
  totalVolumeKg: number;
  exercises: ExerciseLog[];
  dateIso: string | null;
  startedAtMin: number | null;
  /** Séries previstas na ficha (para mostrar treino parcial). */
  plannedSets?: number;
  /** Exercícios em que a pessoa marcou dor. Fica só no aparelho. */
  painIds?: string[];
  updatedAt?: number;
}

export interface RoutineTrainingBlock {
  id: string;
  dayKey: string;
  dateIso: string;
  label: string;
  startMin: number;
  endMin: number;
  durationMin: number;
  note: string;
  category: string;
  source: string;
  isPlanned: boolean;
}

export type WeeklySplitPreset = 'SEG_QUA_SEX' | 'TER_QUI_SAB' | 'TER_QUI_DOM';

export type PlannedDayType =
  | 'CORRIDA_Q1'
  | 'CORRIDA_Q2'
  | 'CORRIDA_Q3'
  | 'CORRIDA_REAGENDADA'
  | 'FORCA_BARRA'
  | 'FORT_CORRIDA'
  | 'ESPECIFICO_TAF'
  | 'SIMULADO'
  | 'PROVA'
  | 'DESCANSO';

export interface PlannedDaySlot {
  dayKey: string;
  shortLabel: string;
  type: PlannedDayType;
  title: string;
  subtitle: string;
  estimatedMin: number;
  linkedRunId: string | null;
  linkedTemplateId: string | null;
  coachReason: string;
  runStatus?: RunStatus;
  isRescheduled?: boolean;
  rescheduledTargetDayKey?: string | null;
}

export type ReadinessLevel = 'ALTA' | 'NORMAL' | 'CANSADO';

export interface CoachGapInsight {
  testName: string;
  currentPts: number;
  nextPts: number;
  actionTip: string;
}

export interface ExerciseGuide {
  exerciseId: string;
  title: string;
  muscles: string;
  youtubeVideoId?: string;
  youtubeQuery: string;
  youtubeShortsQuery: string;
  setup: string;
  steps: string[];
  commonMistakes: string[];
}

export type RunStepType = 'WARMUP' | 'WORK' | 'RECOVERY' | 'STRIDES' | 'COOLDOWN';

export interface RunStep {
  index: number;
  title: string;
  targetLabel: string;
  durationSeconds: number;
  type: RunStepType;
  /** Bloco medido em metros: o tempo é só uma estimativa. */
  byDistance?: boolean;
}

export interface VdotCheckpoint {
  id: number;
  dateStr: string;
  vdot: number;
  source: 'manual' | 'teste';
  note?: string;
}

export type Genero = 'masculino' | 'feminino';

/** Momento (ms) da última alteração de cada configuração. */
export interface SettingsStamps {
  vdot?: number;
  split?: number;
  startMin?: number;
  exam?: number;
  genero?: number;
}

export interface TafAppState {
  schemaVersion?: number;
  vdot: number;
  vdotHistory?: VdotCheckpoint[];
  runWorkouts: RunWorkout[];
  strengthTemplates: WorkoutTemplate[];
  strengthHistory: StrengthSession[];
  tafHistory: TafSimulado[];
  tafTrainingStatus: TafTrainingStatus;
  routineBlocks: RoutineTrainingBlock[];
  weeklySplitPreset: WeeklySplitPreset;
  preferredTrainingStartMin: number;
  todayReadiness: ReadinessLevel;
  todayReadinessDate: string | null;
  deletedTafIds: number[];
  lastSyncedAt: string | null;
  examDate: string | null;
  genero: Genero;
  settingsAt: SettingsStamps;
  deletedTemplateIds: string[];
  deletedStrengthIds: number[];
  deletedVdotIds: number[];
  /** Último treino que motivou o retorno leve; evita ativar duas vezes. */
  comebackHandledFor: string | null;
  /** Conta dona dos dados deste aparelho. */
  ownerEmail: string | null;
  /** Há alterações ainda não enviadas para a nuvem. */
  pendingSync: boolean;
  /** Retrato da última sincronização, para reconhecer o que o site mudou. */
  syncedSimIds: number[];
  syncedDoneDate: string | null;
  /** Trocas lembradas: exercício da ficha → substituto. Depende do lugar, então fica só no aparelho. */
  exerciseSwaps: Record<string, string>;
  /** Segunda-feira da semana em que o simulado sugerido foi dispensado. */
  simuladoSkippedWeek: string | null;
  /** Nota desejada na prova. */
  goalPts: number;
}

export interface RemoteTafAppData {
  vdot?: number | null;
  runWorkouts?: RunWorkout[];
  strengthTemplates?: WorkoutTemplate[];
  strengthHistory?: StrengthSession[];
  routineBlocks?: RoutineTrainingBlock[];
  weeklySplitPreset?: WeeklySplitPreset | null;
  preferredTrainingStartMin?: number | null;
  deletedTafIds?: number[];
  vdotHistory?: VdotCheckpoint[];
  examDate?: string | null;
  genero?: Genero;
  settingsAt?: SettingsStamps;
  deletedTemplateIds?: string[];
  deletedStrengthIds?: number[];
  deletedVdotIds?: number[];
  comebackHandledFor?: string | null;
}

export interface SupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  userEmail: string;
  accessToken: string;
  refreshToken: string;
}
