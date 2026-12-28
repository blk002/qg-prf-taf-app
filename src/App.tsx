import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Dumbbell, Footprints, Trophy } from 'lucide-react';
import { AppToolsModal, OfflineIndicator } from './components/PWAControls';
import { formatLocalIsoDate, recentBarDate } from './domain/weeklyPlannerEngine';
import { askConfirm, DialogHost, NoticeCard, ResumeBar, showToast } from './components/Dialogs';
import { AccountSyncModal, WorkspaceShell } from './components/UiKit';
import { useTrainingReminders } from './data/usePWAInstall';
import { installBackButton } from './data/native';
import { useAppUpdate } from './data/useAppUpdate';
import { useTafStore } from './data/useTafStore';
import { avaliarTaf, findWeakestTest, parseDateToIso } from './domain/prfTafScoring';
import type { ExerciseGuide, RunWorkout, WorkoutTemplate } from './domain/types';
import { calculateVdot, clampVdot } from './domain/vdotCalculator';
import { ActiveWorkoutScreen } from './screens/ActiveWorkoutScreen';
import { CorridaScreen } from './screens/CorridaScreen';
import { ExerciseGuideModal } from './screens/ExerciseGuideModal';
import { ForcaScreen } from './screens/ForcaScreen';
import { GuidedRunCoachScreen } from './screens/GuidedRunCoachScreen';
import { GuidedTafExamScreen, loadExamDraft } from './screens/GuidedTafExamScreen';
import { HojeScreen } from './screens/HojeScreen';
import { TafScreen } from './screens/TafScreen';

// Os gráficos pesam quase metade do app: só carregam quando o painel é aberto.
const PerformanceDashboardScreen = lazy(() => import('./screens/PerformanceDashboardScreen'));

type AppTab = 'HOJE' | 'CORRIDA' | 'FORCA' | 'TAF' | 'DESEMPENHO';

const THEME_STORAGE_KEY = 'qg_prf_taf_theme_v1';

const SECTION_TITLES: Record<AppTab, string> = {
  HOJE: 'Treino de hoje',
  CORRIDA: 'Plano de corrida',
  FORCA: 'Treinos de força',
  TAF: 'Simulados do TAF',
  DESEMPENHO: 'Seu desempenho',
};

export function App() {
  const store = useTafStore();
  const appUpdate = useAppUpdate();
  const [updateDismissed, setUpdateDismissed] = useState(0);
  const [currentTab, setCurrentTab] = useState<AppTab>('HOJE');
  const [selectedRunWorkout, setSelectedRunWorkout] = useState<RunWorkout | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showAppToolsModal, setShowAppToolsModal] = useState(false);
  const [isGuidedExamActive, setIsGuidedExamActive] = useState(false);
  const [hasExamDraft, setHasExamDraft] = useState(() => loadExamDraft() !== null);
  const [activeGuide, setActiveGuide] = useState<ExerciseGuide | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0A0A0C' : '#F3F1EC');
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark((prev) => !prev);

  const todaySlotTitle = useMemo(() => {
    const slot = store.weeklyPlan.find((s) => s.dayKey === store.todayDayKey);
    if (!slot || slot.type === 'DESCANSO' || slot.type === 'CORRIDA_REAGENDADA') return null;
    return slot.title;
  }, [store.weeklyPlan, store.todayDayKey]);

  const reminders = useTrainingReminders(
    store.state.preferredTrainingStartMin,
    todaySlotTitle,
    store.isDoneToday,
    store.weeklyPlan,
    store.todayDayKey
  );

  // Voltar do Android: fecha o que estiver aberto, depois vai para Hoje, depois minimiza.
  useEffect(
    () =>
      installBackButton(() => {
        if (currentTab === 'HOJE') return false;
        setCurrentTab('HOJE');
        return true;
      }),
    [currentTab]
  );

  const confirmReplaceLive = async (): Promise<boolean> => {
    if (!store.activeGuidedRun && !store.activeWorkout) return true;
    const ok = await askConfirm({
      title: 'Há um treino em andamento',
      body: 'Começar outro descarta o treino aberto. Para guardar o que já fez, toque em Retomar e salve.',
      confirmLabel: 'Descartar e começar',
      cancelLabel: 'Voltar',
      danger: true,
    });
    if (ok) {
      store.discardGuidedRun();
      store.discardActiveWorkout();
    }
    return ok;
  };

  const startRun = async (run: RunWorkout) => {
    if (await confirmReplaceLive()) store.startGuidedRun(run);
  };
  const startStrength = async (template: WorkoutTemplate) => {
    const today = formatLocalIsoDate(new Date());
    const lastBar = recentBarDate(template, store.state.strengthHistory, store.state.tafHistory, today);
    if (lastBar) {
      const ok = await askConfirm({
        title: `Você fez barra ${lastBar === today ? 'hoje' : 'ontem'}`,
        body: 'O ideal é esperar 48 horas entre treinos de barra. Hoje prefira descansar ou fazer uma ficha sem barra.',
        confirmLabel: 'Treinar mesmo assim',
        cancelLabel: 'Voltar',
      });
      if (!ok) return;
    }
    if (await confirmReplaceLive()) store.startStrengthWorkout(template);
  };

  /** Depois de um simulado com corrida, oferece recalcular os ritmos dos treinos. */
  const offerVdotUpdate = async (meters: number, dateBr: string) => {
    if (meters < 1000) return;
    // Um simulado antigo lançado depois não descreve o condicionamento de hoje.
    const iso = parseDateToIso(dateBr) ?? '';
    if (store.state.tafHistory.some((s) => (parseDateToIso(s.data) ?? '') > iso)) return;
    const next = clampVdot(calculateVdot(meters, 12 * 60));
    if (next === store.state.vdot) return;
    const ok = await askConfirm({
      title: `Atualizar VDOT para ${next}?`,
      body: `Você correu ${meters} m em 12 minutos. Seu VDOT atual é ${store.state.vdot}. Os treinos pendentes passam a usar os novos ritmos.`,
      confirmLabel: 'Atualizar',
      cancelLabel: 'Manter',
    });
    if (ok) {
      store.updateVdotFromTest(meters, 12 * 60, dateBr);
      showToast(`VDOT ${next} aplicado.`);
    }
  };

  /** Ficha sugerida: a de hoje ou a próxima da agenda; sem agenda, a da prova mais fraca. */
  const recommended = useMemo(() => {
    const templates = store.state.strengthTemplates;
    const order = store.weeklyPlan.map((s) => s.dayKey);
    const slot = store.weeklyPlan.find(
      (s) => s.linkedTemplateId && order.indexOf(s.dayKey) >= order.indexOf(store.todayDayKey)
    );
    const planned = slot && templates.find((t) => t.id === slot.linkedTemplateId);
    if (slot && planned) {
      return {
        template: planned,
        reason: slot.dayKey === store.todayDayKey ? 'TREINO DE HOJE' : `PRÓXIMO: ${slot.shortLabel}`,
      };
    }
    const weakest = findWeakestTest(store.state.tafHistory)?.name;
    const template = templates.find((t) => t.targetTest === weakest) ?? templates[0];
    return { template, reason: weakest ? `SUA MENOR NOTA: ${weakest}` : 'SUGESTÃO' };
  }, [store.weeklyPlan, store.todayDayKey, store.state.tafHistory, store.state.strengthTemplates]);

  const sidebarStats = useMemo(
    () => ({
      latestScore: store.latestSimulado?.totalPts ?? null,
      latestApto: store.latestSimulado ? avaliarTaf(store.latestSimulado).apto : false,
      vdot: store.state.vdot,
      completedRuns: store.state.runWorkouts.filter((r) => r.status === 'FEITO' || r.status === 'PARCIAL').length,
      totalRuns: store.state.runWorkouts.length,
      isDoneToday: store.isDoneToday,
    }),
    [store.latestSimulado, store.state.runWorkouts, store.state.vdot, store.isDoneToday]
  );

  const navTabs = [
    { key: 'HOJE', label: 'Hoje', icon: <CalendarDays className="w-[18px] h-[18px]" /> },
    { key: 'CORRIDA', label: 'Corrida', icon: <Footprints className="w-[18px] h-[18px]" /> },
    { key: 'FORCA', label: 'Treinos', icon: <Dumbbell className="w-[18px] h-[18px]" /> },
    { key: 'TAF', label: 'TAF', icon: <Trophy className="w-[18px] h-[18px]" /> },
    {
      key: 'DESEMPENHO',
      label: 'Desempenho',
      mobileLabel: 'Painel',
      icon: <BarChart3 className="w-[18px] h-[18px]" />,
    },
  ];

  return (
    <>
      {isGuidedExamActive ? (
        <GuidedTafExamScreen
          todayBr={store.todayBr}
          vdot={store.state.vdot}
          genero={store.state.genero}
          onComplete={(data, genero, barra, abdominal, impulsao, corrida, shuttle, missing) => {
            store.saveSimulado(null, data, genero, barra, abdominal, impulsao, corrida, shuttle, missing);
            setIsGuidedExamActive(false);
            setHasExamDraft(false);
            setCurrentTab('TAF');
            showToast('Simulado salvo.');
            void offerVdotUpdate(corrida, data);
          }}
          onMinimize={() => {
            setIsGuidedExamActive(false);
            setHasExamDraft(true);
          }}
          onDiscard={() => {
            setIsGuidedExamActive(false);
            setHasExamDraft(false);
          }}
        />
      ) : store.activeGuidedRun && store.liveScreen === 'guided' ? (
        <GuidedRunCoachScreen
          guided={store.activeGuidedRun}
          onTogglePlay={store.toggleGuidedRunPlaying}
          onNextStep={store.nextGuidedStep}
          onPreviousStep={store.previousGuidedStep}
          onToggleVoice={store.toggleGuidedVoice}
          onFinish={(asPartial) => {
            store.finishGuidedRun(asPartial);
            showToast('Corrida registrada.');
          }}
          onMinimize={() => store.setLiveScreen(null)}
          onDiscard={store.discardGuidedRun}
        />
      ) : store.activeWorkout && store.liveScreen === 'workout' ? (
        <ActiveWorkoutScreen
          activeWorkout={store.activeWorkout}
          onUpdateSet={store.updateActiveSetInputs}
          onToggleSetDone={store.toggleActiveSetCompleted}
          onAddSet={store.addActiveSet}
          onSetEffort={store.setActiveEffort}
          onTogglePain={store.toggleActivePain}
          onSwapExercise={store.swapActiveExercise}
          onAdjustRest={store.adjustRestTimer}
          onSkipRest={store.skipRestTimer}
          onOpenExerciseGuide={setActiveGuide}
          onMinimize={() => store.setLiveScreen(null)}
          onDiscard={store.discardActiveWorkout}
          onFinish={store.finishActiveWorkout}
        />
      ) : (
        <WorkspaceShell
          tabs={navTabs}
          selectedKey={currentTab}
          onSelect={(k) => setCurrentTab(k as AppTab)}
          sectionTitle={SECTION_TITLES[currentTab]}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          isLoggedIn={store.isLoggedIn}
          userEmail={store.authConfig.userEmail}
          isSyncing={store.syncState.isSyncing}
          reminderEnabled={reminders.enabled}
          sidebarStats={sidebarStats}
          onOpenAccount={() => setShowAccountModal(true)}
          onOpenAppTools={() => setShowAppToolsModal(true)}
        >
          {store.activeGuidedRun && (
            <ResumeBar
              label={`Corrida ${store.activeGuidedRun.workout.code} ${store.activeGuidedRun.isRunning ? 'em andamento' : 'pausada'}`}
              onResume={() => store.setLiveScreen('guided')}
            />
          )}
          {store.activeWorkout && (
            <ResumeBar
              label={`${store.activeWorkout.template.title} em andamento`}
              onResume={() => store.setLiveScreen('workout')}
            />
          )}
          {hasExamDraft && <ResumeBar label="Simulado em andamento" onResume={() => setIsGuidedExamActive(true)} />}
          {appUpdate.update && appUpdate.update.build !== updateDismissed && (
            <div className="mb-4">
              <NoticeCard
                title={`Nova versão disponível: ${appUpdate.update.version}`}
                actions={[
                  { label: 'Atualizar', onClick: appUpdate.download, primary: true },
                  { label: 'Depois', onClick: () => setUpdateDismissed(appUpdate.update?.build ?? 0) },
                ]}
              >
                O navegador baixa o arquivo. Quando terminar, abra e confirme a instalação. Seus dados continuam aqui.
              </NoticeCard>
            </div>
          )}
          {store.storageError && (
            <div className="mb-4">
              <NoticeCard
                tone="red"
                title="O aparelho está sem espaço para salvar"
                actions={[{ label: 'Exportar backup', onClick: () => setShowAppToolsModal(true), primary: true }]}
              >
                As últimas mudanças podem se perder ao fechar o app. Exporte um backup e libere espaço.
              </NoticeCard>
            </div>
          )}
          {store.needsLogin && (
            <div className="mb-4">
              <NoticeCard
                title="Há treinos que ainda não foram para a nuvem"
                actions={[{ label: 'Entrar na conta', onClick: () => setShowAccountModal(true), primary: true }]}
              >
                Você está desconectado. Tudo continua salvo neste aparelho.
              </NoticeCard>
            </div>
          )}

          {currentTab === 'HOJE' && (
            <HojeScreen
              state={store.state}
              isDoneToday={store.isDoneToday}
              todayDayKey={store.todayDayKey}
              todayReadiness={store.effectiveTodayReadiness}
              weeklyPlan={store.weeklyPlan}
              todayIso={store.todayIso}
              examPlan={store.examPlan}
              comeback={store.comeback}
              daysSinceRunTest={store.daysSinceRunTest}
              latestSimulado={store.latestSimulado}
              nextPendingRun={store.nextPendingRun}
              isTodayRunHard={store.isTodayRunHard}
              previewTemplate={store.previewTemplate}
              onSetExamDate={store.setExamDate}
              onSwapEasy={store.swapRunToEasy}
              onApplyVdot={(v) => {
                store.updateVdot(v);
                showToast(`VDOT ${v} aplicado.`);
              }}
              onVdotTest={store.updateVdotFromTest}
              onDismissComeback={store.dismissComeback}
              onToggleDoneToday={() => {
                const warning = store.toggleTodayTafDone();
                if (warning) showToast(warning, true);
              }}
              onSelectReadiness={store.setTodayReadiness}
              onSelectSplitPreset={store.setWeeklySplitPreset}
              onSelectTrainingStartMin={store.setPreferredTrainingStartMin}
              onStartGuidedRun={(run) => void startRun(run)}
              onOpenRunWorkout={(run) => {
                setSelectedRunWorkout(run);
                setCurrentTab('CORRIDA');
              }}
              onStartStrengthWorkout={(tpl) => void startStrength(tpl)}
              onNavigateToRun={() => setCurrentTab('CORRIDA')}
              onNavigateToTaf={() => setCurrentTab('TAF')}
              onStartSimulado={() => setIsGuidedExamActive(true)}
              onSkipSimulado={() => {
                store.skipSimulado();
                showToast('Simulado dispensado nesta semana. A corrida voltou para o dia dela.');
              }}
            />
          )}

          {currentTab === 'CORRIDA' && (
            <CorridaScreen
              state={store.state}
              todayIso={store.todayIso}
              examPlan={store.examPlan}
              nextRun={store.nextPendingRun}
              onSwapEasy={store.swapRunToEasy}
              selectedWorkoutForEdit={selectedRunWorkout}
              onSelectWorkout={setSelectedRunWorkout}
              onStartGuidedRun={(run) => void startRun(run)}
              onSaveWorkout={store.updateRunWorkout}
              onUpdateVdot={store.updateVdot}
              onCalculateVdotFromTest={store.updateVdotFromTest}
            />
          )}

          {currentTab === 'FORCA' && (
            <ForcaScreen
              state={store.state}
              recommendedTemplate={recommended.template}
              recommendedReason={recommended.reason}
              previewTemplate={store.previewTemplate}
              onDeleteSession={store.deleteStrengthSession}
              onStartWorkout={(tpl) => void startStrength(tpl)}
              onOpenExerciseGuide={setActiveGuide}
              onSaveTemplate={store.saveStrengthTemplate}
              onDeleteTemplate={store.deleteStrengthTemplate}
              onResetTemplates={store.resetStrengthTemplates}
            />
          )}

          {currentTab === 'TAF' && (
            <TafScreen
              state={store.state}
              todayBr={store.todayBr}
              onStartGuidedExam={() => setIsGuidedExamActive(true)}
              onSaveSimulado={(editingId, data, ...marks) => {
                store.saveSimulado(editingId, data, ...marks);
                showToast('Simulado salvo.');
                if (editingId === null) void offerVdotUpdate(marks[4], data);
              }}
              onDeleteSimulado={store.deleteSimulado}
            />
          )}

          {currentTab === 'DESEMPENHO' && (
            <Suspense fallback={<p className="py-16 text-center text-sm">Carregando gráficos...</p>}>
            <PerformanceDashboardScreen
              state={store.state}
              isDark={isDark}
              todayIso={store.todayIso}
              onSetGoal={store.setGoalPts}
              onLogVdot={store.logVdotCheckpoint}
              onDeleteVdot={store.deleteVdotCheckpoint}
              onCalculateVdotFromTest={store.updateVdotFromTest}
              onNavigateToTaf={() => setCurrentTab('TAF')}
              onNavigateToRun={() => setCurrentTab('CORRIDA')}
              onNavigateToForca={() => setCurrentTab('FORCA')}
            />
            </Suspense>
          )}
        </WorkspaceShell>
      )}

      <OfflineIndicator />

      {showAccountModal && (
        <AccountSyncModal
          authConfig={store.authConfig}
          isLoggedIn={store.isLoggedIn}
          syncState={store.syncState}
          lastSyncedAt={store.state.lastSyncedAt}
          onClose={() => setShowAccountModal(false)}
          onSignInAndSync={store.signInAndSync}
          onSyncNow={store.syncNow}
          onSignOut={store.signOutSupabase}
        />
      )}

      {showAppToolsModal && (
        <AppToolsModal
          state={store.state}
          appUpdate={appUpdate}
          reminderEnabled={reminders.enabled}
          reminderSupported={reminders.isSupported}
          reminderPermission={reminders.permission}
          onToggleReminder={reminders.toggleEnabled}
          onSendTestReminder={reminders.sendTestReminder}
          onPreviewBackup={store.previewBackup}
          onApplyBackup={store.applyBackup}
          onClose={() => setShowAppToolsModal(false)}
        />
      )}

      {activeGuide && (
        <ExerciseGuideModal guide={activeGuide} onClose={() => setActiveGuide(null)} />
      )}

      <DialogHost />
    </>
  );
}

export default App;
