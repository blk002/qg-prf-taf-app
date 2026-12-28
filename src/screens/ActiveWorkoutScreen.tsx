import { useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Minus, PlayCircle, Plus, Repeat, X } from 'lucide-react';
import { askConfirm, showToast, useBackClose } from '../components/Dialogs';
import { Sheet } from '../components/Sheet';
import { ActionButton, LinearProgressBar, MetadataLine } from '../components/UiKit';
import type { ActiveExerciseDraft, ActiveWorkoutState } from '../data/useTafStore';
import { ExerciseGuides } from '../domain/exerciseGuides';
import { alternativesFor, asksEffort, usesLoad } from '../domain/exerciseSwaps';
import { parseTargetRange } from '../domain/strengthCoach';
import type { ExerciseGuide } from '../domain/types';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const isPending = (ex: ActiveExerciseDraft) => !ex.pain && ex.sets.some((s) => !s.completed);

/** Valor de partida do botão + quando o campo está vazio. */
function startValue(ex: ActiveExerciseDraft): number {
  const range = /reserva/i.test(ex.target) ? null : parseTargetRange(ex.target);
  return range?.low ?? (ex.lowerIsBetter ? 12 : ex.isTimed ? 20 : 5);
}

const SMALL_BUTTON =
  'min-h-[44px] px-3 rounded-[4px] border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer';
const NEUTRAL =
  'border-[#D6D2C7] dark:border-[#2E2E38] bg-[#F3F1EC] dark:bg-[#1A1A20] text-[#111114] dark:text-[#F5F4EF]';

function Stepper({
  label,
  value,
  step,
  start,
  decimals = false,
  onChange,
}: {
  label: string;
  value: string;
  step: number;
  start: number;
  decimals?: boolean;
  onChange: (value: string) => void;
}) {
  const move = (delta: number) => {
    const current = Number(value.replace(',', '.'));
    if (!value.trim() || !Number.isFinite(current)) return onChange(String(start).replace('.', ','));
    const next = Math.max(0, Math.round((current + delta) * 100) / 100);
    onChange(String(next).replace('.', ','));
  };
  const button =
    'w-16 h-16 shrink-0 rounded-[4px] bg-[#111114] dark:bg-[#26262E] text-[#F5F4EF] flex items-center justify-center cursor-pointer active:bg-[#CA8A04]';
  return (
    <div>
      <p className="text-xs font-semibold text-[#47474F] dark:text-[#C4C4CC] mb-1.5">{label}</p>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Diminuir ${label}`} onClick={() => move(-step)} className={button}>
          <Minus className="w-6 h-6" />
        </button>
        <input
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          aria-label={label}
          value={value}
          placeholder="0"
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value)}
          className="h-16 min-w-0 flex-1 rounded-[4px] bg-[#F3F1EC] dark:bg-[#0A0A0C] border border-[#D6D2C7] dark:border-[#2E2E38] text-center text-3xl font-mono font-bold tabular-nums outline-none focus:border-[#EAB308]"
        />
        <button type="button" aria-label={`Aumentar ${label}`} onClick={() => move(step)} className={button}>
          <Plus className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}

export function ActiveWorkoutScreen({
  activeWorkout,
  onUpdateSet,
  onToggleSetDone,
  onAddSet,
  onSetEffort,
  onTogglePain,
  onSwapExercise,
  onAdjustRest,
  onSkipRest,
  onOpenExerciseGuide,
  onMinimize,
  onDiscard,
  onFinish,
}: {
  activeWorkout: ActiveWorkoutState;
  onUpdateSet: (exerciseId: string, setNumber: number, weightText: string, repsText: string) => void;
  onToggleSetDone: (exerciseId: string, setNumber: number) => string | null;
  onAddSet: (exerciseId: string) => void;
  onSetEffort: (exerciseId: string, repsLeft: number) => void;
  onTogglePain: (exerciseId: string) => void;
  onSwapExercise: (exerciseId: string, toId: string, remember: boolean) => void;
  onAdjustRest: (deltaSeconds: number) => void;
  onSkipRest: () => void;
  onOpenExerciseGuide: (guide: ExerciseGuide) => void;
  onMinimize: () => void;
  onDiscard: () => void;
  onFinish: () => boolean;
}) {
  const { exercises } = activeWorkout;
  const [index, setIndex] = useState(() => Math.max(0, exercises.findIndex(isPending)));
  const [showSwap, setShowSwap] = useState(false);
  const [remember, setRemember] = useState(true);

  // Séries que faltam em exercício com dor não contam como pendentes.
  const doneSets = exercises.reduce((acc, e) => acc + e.sets.filter((s) => s.completed).length, 0);
  const totalSets = exercises.reduce(
    (acc, e) => acc + (e.pain ? e.sets.filter((s) => s.completed).length : e.sets.length),
    0
  );
  const hasPain = exercises.some((e) => e.pain);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [index]);
  useBackClose(true, onMinimize);

  const ex = exercises[Math.min(index, exercises.length - 1)];
  const current = ex.pain ? undefined : ex.sets.find((s) => !s.completed);
  const doneHere = ex.sets.filter((s) => s.completed);
  const order = exercises.map((_, i) => (index + 1 + i) % exercises.length);
  const nextIndex = order.find((i) => i !== index && isPending(exercises[i]));
  const baseId = ex.swappedFrom?.id ?? ex.exerciseId;
  const options = alternativesFor(baseId, exercises.map((e) => e.exerciseId));
  const canSwap = doneHere.length === 0 && (options.length > 0 || Boolean(ex.swappedFrom));
  const bodyweight = /^(barra_|flexao_|remada_invertida|gluteo_|ponte_|elevacao_|flexora_)/.test(ex.exerciseId);
  const valueLabel = ex.isTimed || ex.lowerIsBetter ? 'Segundos' : 'Repetições';
  const showEffort = doneHere.length > 0 && !current && asksEffort(ex);

  const handleDiscard = async () => {
    const ok =
      doneSets === 0 ||
      (await askConfirm({
        title: 'Descartar treino?',
        body: `${doneSets} séries concluídas serão perdidas. Para continuar depois, use a seta para minimizar.`,
        confirmLabel: 'Descartar',
        cancelLabel: 'Continuar',
        danger: true,
      }));
    if (ok) onDiscard();
  };

  const handleFinish = async () => {
    if (doneSets === 0) {
      showToast(
        hasPain
          ? 'Nenhuma série foi concluída, então não há treino para salvar. Use o X para sair.'
          : 'Conclua pelo menos uma série para salvar o treino.',
        true
      );
      return;
    }
    if (
      doneSets < totalSets &&
      !(await askConfirm({
        title: 'Salvar treino parcial?',
        body: `Você concluiu ${doneSets} de ${totalSets} séries. Só as concluídas entram no registro.`,
        confirmLabel: 'Salvar',
        cancelLabel: 'Voltar',
      }))
    ) {
      return;
    }
    if (onFinish()) showToast('Treino salvo.');
  };

  const toggle = (setNumber: number) => {
    const warning = onToggleSetDone(ex.exerciseId, setNumber);
    if (warning) showToast(warning, true);
  };

  const swapTo = (toId: string) => {
    onSwapExercise(ex.exerciseId, toId, remember);
    setShowSwap(false);
    showToast('Exercício trocado.');
  };

  return (
    <div className="min-h-dvh bg-[#F3F1EC] dark:bg-[#0A0A0C] text-[#111114] dark:text-[#F5F4EF] flex flex-col">
      <header className="sticky top-0 z-20 bg-[#111114] dark:bg-[#0A0A0C] text-[#F5F4EF] border-b border-[#26262E] safe-top">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <MetadataLine
              items={[`TEMPO ${formatElapsed(activeWorkout.elapsedSeconds)}`, `${doneSets}/${totalSets} SÉRIES`]}
              className="text-[#A1A1AA]"
            />
            <h1 className="font-display text-xl font-extrabold uppercase truncate leading-none mt-1">
              {activeWorkout.template.title}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onMinimize}
              aria-label="Minimizar treino"
              className="min-w-[44px] min-h-[44px] rounded-[4px] bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void handleDiscard()}
              aria-label="Descartar treino"
              className="min-w-[44px] min-h-[44px] rounded-[4px] bg-white/10 hover:bg-[#DC2626] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="max-w-2xl mx-auto px-4 pb-3 space-y-2.5">
          <LinearProgressBar value={doneSets} max={Math.max(1, totalSets)} barColor="#EAB308" heightClass="h-1" />
          <nav aria-label="Exercícios do treino" className="flex gap-1.5">
            {exercises.map((e, i) => {
              const finished = !isPending(e);
              return (
                <button
                  key={e.exerciseId}
                  type="button"
                  aria-label={`${e.exerciseName}${e.pain ? ', com dor' : finished ? ', concluído' : ''}`}
                  aria-current={i === index ? 'step' : undefined}
                  onClick={() => setIndex(i)}
                  className={`flex-1 min-w-0 h-11 rounded-[4px] border font-mono text-sm font-bold flex items-center justify-center cursor-pointer ${
                    i === index
                      ? 'bg-[#EAB308] border-[#EAB308] text-[#0A0A0C]'
                      : e.pain
                        ? 'border-[#EF4444] text-[#FCA5A5]'
                        : finished
                          ? 'border-[#22C55E]/60 text-[#22C55E]'
                          : 'border-white/20 text-[#C4C4CC]'
                  }`}
                >
                  {e.pain ? <AlertTriangle className="w-4 h-4" /> : finished ? <Check className="w-4 h-4 stroke-[3]" /> : i + 1}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 space-y-4 pb-52">
        {activeWorkout.template.warmup && doneSets === 0 && index === 0 && (
          <p className="rounded-[4px] border border-[#D6D2C7] dark:border-[#26262E] bg-white dark:bg-[#121216] p-4 text-sm leading-relaxed text-[#47474F] dark:text-[#C4C4CC]">
            <strong className="text-[#111114] dark:text-[#F5F4EF]">Aquecimento. </strong>
            {activeWorkout.template.warmup}
          </p>
        )}

        <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] p-4 space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-3xl font-extrabold uppercase leading-none">{ex.exerciseName}</h2>
            <p className="text-base font-bold">
              {ex.sets.length} × {ex.target}
            </p>
            {ex.swappedFrom && (
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96]">No lugar de {ex.swappedFrom.name}.</p>
            )}
            <p className="text-sm font-semibold text-[#8F6204] dark:text-[#EAB308]">{ex.progressionTip}</p>
            <p className="text-sm text-[#47474F] dark:text-[#C4C4CC] leading-relaxed">{ex.cue}</p>
          </div>

          {ex.painNote && !ex.pain && (
            <p className="rounded-[4px] border border-[#EAB308]/60 bg-[#FEFCE8] dark:bg-[#EAB308]/10 p-3 text-sm">{ex.painNote}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenExerciseGuide(ExerciseGuides.forExercise(ex.exerciseId, ex.exerciseName, ex.cue))}
              className={`${SMALL_BUTTON} ${NEUTRAL}`}
            >
              <PlayCircle className="w-4 h-4" /> Como fazer
            </button>
            {canSwap && (
              <button type="button" onClick={() => {
                  // Troca por dor é só de hoje; por falta de equipamento, vale para as próximas.
                  setRemember(!ex.pain);
                  setShowSwap(true);
                }} className={`${SMALL_BUTTON} ${NEUTRAL}`}>
                <Repeat className="w-4 h-4" /> Trocar
              </button>
            )}
            <button
              type="button"
              aria-pressed={Boolean(ex.pain)}
              onClick={() => onTogglePain(ex.exerciseId)}
              className={`${SMALL_BUTTON} ${ex.pain ? 'border-[#DC2626] bg-[#DC2626] text-white' : NEUTRAL}`}
            >
              <AlertTriangle className="w-4 h-4" /> {ex.pain ? 'Dor marcada' : 'Senti dor'}
            </button>
          </div>

          {ex.pain && (
            <p
              role="status"
              className="rounded-[4px] border border-[#FECACA] dark:border-[#EF4444]/40 bg-[#FEF2F2] dark:bg-[#EF4444]/10 p-3 text-sm leading-relaxed"
            >
              <strong>Pare este exercício por hoje.</strong> Continue só com o que não dói. Se a dor for forte, vier com inchaço
              ou estalo, ou não passar em alguns dias, procure um médico ou fisioterapeuta.
            </p>
          )}

          {doneHere.length > 0 && (
            <ul className="space-y-1.5">
              {doneHere.map((s) => (
                <li key={s.setNumber}>
                  <button
                    type="button"
                    aria-label={`Corrigir série ${s.setNumber}`}
                    onClick={() => toggle(s.setNumber)}
                    className="w-full min-h-[44px] px-3 rounded-[4px] bg-[#F0FDF4] dark:bg-[#22C55E]/15 flex items-center justify-between text-sm font-mono cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#15803D] dark:text-[#22C55E]" /> Série {s.setNumber}
                    </span>
                    <span className="tabular-nums">
                      {s.weightKgText.trim() ? `${s.weightKgText} kg × ` : ''}
                      {s.repsText} {ex.isTimed || ex.lowerIsBetter ? 's' : 'reps'}
                    </span>
                    <span className="text-xs underline">Corrigir</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {current && (
            <div className="space-y-4 border-t border-[#E4E0D7] dark:border-[#26262E] pt-4">
              <p className="flex items-baseline justify-between gap-3">
                <strong className="text-lg">
                  Série {current.setNumber} de {ex.sets.length}
                </strong>
                <span className="text-xs text-[#6B6B76] dark:text-[#8A8A96]">
                  {current.previousSummary === '—' ? 'Primeira vez' : `Última vez: ${current.previousSummary}`}
                </span>
              </p>
              <Stepper
                label={valueLabel}
                value={current.repsText}
                step={ex.lowerIsBetter ? 0.1 : ex.isTimed ? 5 : 1}
                start={startValue(ex)}
                decimals={ex.isTimed || ex.lowerIsBetter}
                onChange={(v) => onUpdateSet(ex.exerciseId, current.setNumber, current.weightKgText, v)}
              />
              {(usesLoad(ex) || current.weightKgText.trim() !== '') && (
                <Stepper
                  label={bodyweight ? 'Carga extra (kg)' : 'Carga (kg)'}
                  value={current.weightKgText}
                  step={bodyweight ? 1 : 2.5}
                  start={bodyweight ? 1 : 10}
                  decimals
                  onChange={(v) => onUpdateSet(ex.exerciseId, current.setNumber, v, current.repsText)}
                />
              )}
            </div>
          )}

          {showEffort && (
            <fieldset className="border-t border-[#E4E0D7] dark:border-[#26262E] pt-4">
              <legend className="sr-only">Esforço</legend>
              <p className="text-base font-bold mb-1">Na última série, quantas repetições ainda sobravam?</p>
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] mb-3">A meta do próximo treino usa esta resposta.</p>
              <div className="grid grid-cols-4 gap-2">
                {['0', '1', '2', '3+'].map((label, value) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={ex.repsLeft === value}
                    onClick={() => onSetEffort(ex.exerciseId, value)}
                    className={`h-14 rounded-[4px] border text-xl font-mono font-bold cursor-pointer ${
                      ex.repsLeft === value ? 'bg-[#EAB308] border-[#CA8A04] text-[#0A0A0C]' : NEUTRAL
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {!current && !ex.pain && (
            <button type="button" onClick={() => onAddSet(ex.exerciseId)} className={`${SMALL_BUTTON} ${NEUTRAL} w-full`}>
              <Plus className="w-4 h-4" /> Adicionar série
            </button>
          )}
        </section>

        {nextIndex !== undefined && (
          <button type="button" onClick={() => void handleFinish()} className="w-full min-h-[44px] text-sm font-semibold underline cursor-pointer">
            Encerrar treino agora
          </button>
        )}
      </main>

      <div className="fixed bottom-0 inset-x-0 z-20 bg-[#F3F1EC]/95 dark:bg-[#0A0A0C]/95 backdrop-blur-md border-t border-[#D6D2C7] dark:border-[#26262E] px-4 pt-3 bar-bottom">
        <div className="max-w-2xl mx-auto space-y-2.5">
          {activeWorkout.isRestRunning && (
            <div className="rounded-[4px] bg-[#111114] dark:bg-[#16161C] border border-[#EAB308]/60 p-3 flex items-center justify-between gap-2 text-[#F5F4EF]">
              <div>
                <span className="text-xs text-[#EAB308] block">Descanso</span>
                <span role="timer" className="font-mono text-2xl font-bold tabular-nums">
                  {formatElapsed(activeWorkout.restRemainingSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {[-15, 15].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => onAdjustRest(delta)}
                    className="min-h-[44px] px-2.5 rounded-[4px] bg-[#1A1A20] border border-[#2E2E38] text-xs font-mono font-bold cursor-pointer"
                  >
                    {delta > 0 ? '+15s' : '-15s'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onSkipRest}
                  className="min-h-[44px] px-3 rounded-[4px] bg-[#EAB308] text-[#0A0A0C] text-xs font-bold cursor-pointer"
                >
                  Pular
                </button>
              </div>
            </div>
          )}
          {current ? (
            <ActionButton
              text={`Concluir série ${current.setNumber} de ${ex.sets.length}`}
              onClick={() => toggle(current.setNumber)}
              className="w-full min-h-[56px]"
            />
          ) : nextIndex !== undefined ? (
            <ActionButton
              text={`Próximo: ${exercises[nextIndex].exerciseName}`}
              onClick={() => setIndex(nextIndex)}
              className="w-full min-h-[56px]"
            />
          ) : (
            <ActionButton
              text={`Concluir treino (${doneSets}/${totalSets} séries)`}
              onClick={() => void handleFinish()}
              className="w-full min-h-[56px]"
            />
          )}
        </div>
      </div>

      {showSwap && (
        <Sheet title="Trocar exercício" onClose={() => setShowSwap(false)}>
          <p className="text-sm text-[#47474F] dark:text-[#C4C4CC]">
            {ex.pain ? 'Só escolha uma opção que não cause dor. Na dúvida, pule este exercício.' : 'Opções com objetivo parecido.'}
            {baseId.startsWith('barra_') && ' Nenhuma substitui a barra por completo: treine na barra sempre que puder, porque é ela que cai na prova.'}
          </p>
          <div className="space-y-2">
            {ex.swappedFrom && (
              <button
                type="button"
                onClick={() => swapTo(ex.swappedFrom!.id)}
                className={`w-full min-h-[56px] px-4 py-2 rounded-[4px] border text-left cursor-pointer ${NEUTRAL}`}
              >
                <span className="block font-semibold">Voltar para {ex.swappedFrom.name}</span>
                <span className="block text-xs">Exercício original da ficha</span>
              </button>
            )}
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => swapTo(o.id)}
                className={`w-full min-h-[56px] px-4 py-2 rounded-[4px] border text-left cursor-pointer ${NEUTRAL}`}
              >
                <span className="block font-semibold">{o.name}</span>
                <span className="block text-xs">
                  Precisa de: {o.needs.toLowerCase()} · {o.target}
                </span>
              </button>
            ))}
          </div>
          <label className="min-h-[44px] flex items-center gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-5 h-5 accent-[#EAB308]"
            />
            Usar também nos próximos treinos
          </label>
        </Sheet>
      )}
    </div>
  );
}
