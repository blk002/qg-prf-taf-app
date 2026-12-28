import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Minus, Pause, Play, Plus, RotateCcw, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { askConfirm, showToast, useBackClose } from '../components/Dialogs';
import { Field, FormError } from '../components/Sheet';
import { ActionButton, LinearProgressBar, MetadataLine, SegmentedControl } from '../components/UiKit';
import { setKeepAwake } from '../data/native';
import { notifyStepAlert, speakPtBr, stopSpeaking, unlockAudio } from '../data/voiceCoach';
import {
  buildSimulado,
  calcAbdominal,
  calcBarra,
  calcCorrida,
  calcImpulsao,
  calcShuttle,
  parseMark,
  resumoAvaliacao,
  avaliarTaf,
  TAF_INTERVALO_SEG,
  TAF_ORDEM,
  validateSimulado,
} from '../domain/prfTafScoring';
import type { Genero } from '../domain/types';
import { formatSec, zonePace } from '../domain/vdotCalculator';
import { formatLocalIsoDate } from '../domain/weeklyPlannerEngine';

type TestName = (typeof TAF_ORDEM)[number];
const STEPS = ['Início', ...TAF_ORDEM, 'Resultado'] as const;
const LAST = STEPS.length - 1;

const EXAM_DRAFT_KEY = 'qg_prf_taf_simulado_rascunho_v1';

interface ExamDraft {
  stepIdx: number;
  genero: Genero;
  data: string;
  /** Primeira e segunda tentativa de cada prova, como digitadas. */
  marks: Record<TestName, [string, string]>;
  /** Fim do intervalo obrigatório entre provas (ms). */
  restEndsAt: number | null;
}

const EMPTY_MARKS: ExamDraft['marks'] = {
  'Barra Fixa': ['', ''],
  'Shuttle Run': ['', ''],
  Impulsão: ['', ''],
  Abdominal: ['', ''],
  Corrida: ['', ''],
};

export function loadExamDraft(): ExamDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(EXAM_DRAFT_KEY) ?? 'null') as ExamDraft | null;
    return d && TAF_ORDEM.every((t) => Array.isArray(d.marks?.[t])) ? d : null;
  } catch {
    return null;
  }
}

function saveExamDraft(draft: ExamDraft | null): void {
  try {
    if (draft) localStorage.setItem(EXAM_DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(EXAM_DRAFT_KEY);
  } catch {
    // Sem espaço: o simulado segue só na memória.
  }
}

/** Cronômetro pelo relógio do aparelho. `onCross` avisa os segundos atravessados. */
function useStopwatch(limitSeconds: number | null, onCross: (second: number) => void) {
  const [ms, setMs] = useState(0);
  const [running, setRunning] = useState(false);
  const startRef = useRef(0);
  const lastRef = useRef(0);
  const crossRef = useRef(onCross);
  crossRef.current = onCross;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const limit = limitSeconds === null ? Infinity : limitSeconds * 1000;
      const now = Math.min(limit, Date.now() - startRef.current);
      const from = Math.floor(lastRef.current / 1000);
      const to = Math.floor(now / 1000);
      lastRef.current = now;
      setMs(now);
      if (now >= limit) setRunning(false);
      // Após um congelamento só o aviso mais recente interessa.
      if (to > from) crossRef.current(to);
    }, 50);
    return () => window.clearInterval(id);
  }, [running, limitSeconds]);

  return {
    ms,
    running,
    start: () => {
      startRef.current = Date.now() - lastRef.current;
      setRunning(true);
    },
    stop: (): number => {
      const now = running ? Date.now() - startRef.current : lastRef.current;
      lastRef.current = limitSeconds === null ? now : Math.min(now, limitSeconds * 1000);
      setMs(lastRef.current);
      setRunning(false);
      return lastRef.current;
    },
    reset: () => {
      lastRef.current = 0;
      setMs(0);
      setRunning(false);
    },
  };
}

const RULES: Record<TestName, { male: string; female: string }> = {
  'Barra Fixa': {
    male: 'Pegada pronada, mãos na largura dos ombros. Estenda os cotovelos embaixo e passe o queixo da barra sem balançar. Mínimo: 3 repetições. Máximo: 9.',
    female: 'Isometria: queixo acima da barra, sem encostar, com o corpo na vertical. O tempo para quando o queixo chega à barra.',
  },
  'Shuttle Run': {
    male: 'Linhas a 9,14 m e dois blocos. Busque um bloco por vez e coloque-o no chão atrás da linha. Pisar na linha ou jogar o bloco anula a tentativa.',
    female: 'Linhas a 9,14 m e dois blocos. Busque um bloco por vez e coloque-o no chão atrás da linha. Pisar na linha ou jogar o bloco anula a tentativa.',
  },
  Impulsão: {
    male: 'Saia parado, com os dois pés, sem pisar na linha. Vale a marca mais próxima da linha: se apoiar a mão atrás, conta a mão.',
    female: 'Saia parado, com os dois pés, sem pisar na linha. Vale a marca mais próxima da linha: se apoiar a mão atrás, conta a mão.',
  },
  Abdominal: {
    male: '1 minuto. Mãos nos ombros opostos, joelhos a 90° e pés presos. Os cotovelos tocam os joelhos e as escápulas voltam ao solo.',
    female: '1 minuto. Mãos nos ombros opostos, joelhos a 90° e pés presos. Os cotovelos tocam os joelhos e as escápulas voltam ao solo.',
  },
  Corrida: {
    male: '12 minutos em uma tentativa. Pode caminhar, mas não sair da pista nem receber ajuda. Anote os metros no apito final.',
    female: '12 minutos em uma tentativa. Pode caminhar, mas não sair da pista nem receber ajuda. Anote os metros no apito final.',
  },
};

export function GuidedTafExamScreen({
  todayBr,
  genero: defaultGenero,
  vdot,
  onComplete,
  onMinimize,
  onDiscard,
}: {
  todayBr: string;
  genero: Genero;
  vdot: number;
  onComplete: (
    data: string,
    genero: string,
    barra: number,
    abdominal: number,
    impulsao: number,
    corrida: number,
    shuttle: number,
    naoRealizadas: string[]
  ) => void;
  onMinimize: () => void;
  onDiscard: () => void;
}) {
  const [draft, setDraft] = useState<ExamDraft>(
    () => loadExamDraft() ?? { stepIdx: 0, genero: defaultGenero, data: todayBr, marks: EMPTY_MARKS, restEndsAt: null }
  );
  const [voice, setVoice] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [secondFor, setSecondFor] = useState<TestName | null>(null);
  const { stepIdx, genero, marks } = draft;
  const isMale = genero === 'masculino';
  const test = stepIdx > 0 && stepIdx < LAST ? TAF_ORDEM[stepIdx - 1] : null;

  useEffect(() => saveExamDraft(draft), [draft]);
  useEffect(() => {
    void setKeepAwake(true);
    return () => {
      void setKeepAwake(false);
      stopSpeaking();
    };
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stepIdx]);
  useBackClose(true, onMinimize);

  const say = (text: string) => {
    if (voice) speakPtBr(text);
  };

  const limit = test === 'Abdominal' ? 60 : test === 'Corrida' ? 720 : null;
  const watch = useStopwatch(limit, (second) => {
    if (limit === null) return;
    const left = limit - second;
    if (left === 0) {
      notifyStepAlert();
      say(test === 'Corrida' ? 'Fim dos doze minutos! Anote a distância.' : 'Tempo!');
    } else if (test === 'Corrida') {
      const lines: Record<number, string> = {
        540: 'Três minutos. Faltam nove.',
        360: 'Metade da prova.',
        180: 'Faltam três minutos.',
        60: 'Último minuto!',
      };
      if (lines[left]) say(lines[left]);
    } else if (left === 30) say('Trinta segundos');
    else if (left === 10) say('Dez segundos');
  });

  // Intervalo entre provas
  const restLeft = draft.restEndsAt === null ? 0 : Math.max(0, Math.ceil((draft.restEndsAt - now) / 1000));
  useEffect(() => {
    if (draft.restEndsAt === null) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (draft.restEndsAt !== null && Date.now() >= draft.restEndsAt) {
        setDraft((d) => ({ ...d, restEndsAt: null }));
        notifyStepAlert();
        say('Intervalo encerrado. Próxima prova.');
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [draft.restEndsAt, voice]);

  const score = (name: TestName, value: number): number =>
    name === 'Barra Fixa'
      ? calcBarra(value, isMale)
      : name === 'Shuttle Run'
        ? value > 0
          ? calcShuttle(value, isMale)
          : 0
        : name === 'Impulsão'
          ? calcImpulsao(value, isMale)
          : name === 'Abdominal'
            ? calcAbdominal(value, isMale)
            : calcCorrida(value, isMale);

  /** Marca que vale: a segunda tentativa só existe quando a primeira não atingiu o mínimo. */
  const finalMark = (name: TestName): number | null => {
    const first = parseMark(marks[name][0]);
    const second = parseMark(marks[name][1]);
    if (first === null || name === 'Corrida' || score(name, first) > 0 || second === null) return first;
    return score(name, second) > 0 ? second : first;
  };

  const values = Object.fromEntries(TAF_ORDEM.map((t) => [t, finalMark(t)])) as Record<TestName, number | null>;
  const missing = TAF_ORDEM.filter((t) => values[t] === null);
  const result = buildSimulado(
    0,
    draft.data,
    genero,
    values['Barra Fixa'] ?? 0,
    values.Abdominal ?? 0,
    values['Impulsão'] ?? 0,
    values.Corrida ?? 0,
    values['Shuttle Run'] ?? 0
  );

  const setMark = (name: TestName, attempt: 0 | 1, value: string) =>
    setDraft((d) => {
      const pair: [string, string] = [...d.marks[name]];
      pair[attempt] = value;
      return { ...d, marks: { ...d.marks, [name]: pair } };
    });

  const go = (next: number, withRest = false) => {
    watch.reset();
    stopSpeaking();
    setError(null);
    setNow(Date.now());
    setDraft((d) => ({
      ...d,
      stepIdx: Math.max(0, Math.min(LAST, next)),
      restEndsAt: withRest ? Date.now() + TAF_INTERVALO_SEG * 1000 : next >= LAST ? null : d.restEndsAt,
    }));
  };

  const validate = (): string | null =>
    validateSimulado(
      {
        data: draft.data,
        genero,
        barra: values['Barra Fixa'],
        abdominal: values.Abdominal,
        impulsao: values['Impulsão'],
        corrida: values.Corrida,
        shuttle: values['Shuttle Run'],
      },
      formatLocalIsoDate(new Date())
    );

  const next = async () => {
    unlockAudio();
    if (test) {
      if (watch.running) {
        showToast('Pare o cronômetro antes de avançar.', true);
        return;
      }
      if (
        values[test] === null &&
        !(await askConfirm({
          title: 'Avançar sem marca?',
          body: `${test} ficará como "não realizada". Na prova real isso elimina.`,
          confirmLabel: 'Avançar',
          cancelLabel: 'Voltar',
        }))
      ) {
        return;
      }
    }
    // O intervalo só vale entre provas, e quando a prova acabou de ser feita.
    go(stepIdx + 1, stepIdx > 0 && stepIdx < LAST - 1 && test !== null && values[test] !== null);
  };

  const finish = () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    saveExamDraft(null);
    onComplete(
      draft.data,
      genero,
      result.barra,
      result.abdominal,
      result.impulsao,
      result.corrida,
      result.shuttle,
      missing
    );
  };

  const discard = async () => {
    const started = TAF_ORDEM.some((t) => marks[t][0] !== '');
    if (
      started &&
      !(await askConfirm({
        title: 'Descartar simulado?',
        body: 'As marcas deste simulado serão apagadas. Para continuar depois, use a seta para minimizar.',
        confirmLabel: 'Descartar',
        cancelLabel: 'Continuar',
        danger: true,
      }))
    ) {
      return;
    }
    saveExamDraft(null);
    onDiscard();
  };

  const attemptPanel = (attempt: 0 | 1): ReactNode => {
    if (!test) return null;
    const value = marks[test][attempt];
    const parsed = parseMark(value);
    const pts = parsed === null || Number.isNaN(parsed) ? 0 : score(test, parsed);
    const isCounter = test === 'Abdominal' || (test === 'Barra Fixa' && isMale);
    const isTimeMark = test === 'Shuttle Run' || (test === 'Barra Fixa' && !isMale);
    const label =
      test === 'Impulsão'
        ? 'Distância (m)'
        : test === 'Corrida'
          ? 'Distância (m)'
          : isTimeMark
            ? 'Tempo (s)'
            : 'Repetições válidas';
    return (
      <div key={attempt} className="space-y-4">
        {limit !== null || isTimeMark ? (
          <div className="rounded-[4px] bg-[#050507] border border-[#26262E] p-5 text-center space-y-4 text-[#F5F4EF]">
            <span role="timer" className="font-mono text-6xl font-bold tabular-nums block">
              {limit !== null ? formatSec(Math.ceil(limit - watch.ms / 1000)) : (watch.ms / 1000).toFixed(2).replace('.', ',')}
            </span>
            {test === 'Corrida' && (
              <p className="text-xs text-[#A1A1AA]">
                Ritmo para o seu VDOT {vdot}: cerca de {formatSec(zonePace('I', vdot))}/km
              </p>
            )}
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={watch.reset}
                aria-label="Zerar cronômetro"
                className="min-w-[52px] min-h-[52px] rounded-[4px] bg-[#1A1A20] border border-[#2E2E38] flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
              <ActionButton
                text={watch.running ? (isTimeMark ? 'Parar' : 'Pausar') : watch.ms > 0 ? 'Continuar' : 'Iniciar'}
                icon={watch.running ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                className="flex-1 min-h-[52px]"
                onClick={() => {
                  unlockAudio();
                  if (!watch.running) {
                    setDraft((d) => ({ ...d, restEndsAt: null }));
                    say('Valendo!');
                    watch.start();
                    return;
                  }
                  const elapsed = watch.stop() / 1000;
                  if (isTimeMark) {
                    setMark(test, attempt, elapsed.toFixed(test === 'Shuttle Run' ? 2 : 1).replace('.', ','));
                  }
                }}
              />
            </div>
          </div>
        ) : null}

        {isCounter ? (
          <div className="flex items-center justify-between gap-3 rounded-[4px] bg-[#F3F1EC] dark:bg-[#0A0A0C] border border-[#D6D2C7] dark:border-[#26262E] p-4">
            <button
              type="button"
              aria-label="Tirar uma repetição"
              onClick={() => setMark(test, attempt, String(Math.max(0, (parsed || 0) - 1)))}
              className="w-14 h-14 rounded-[4px] border border-[#D6D2C7] dark:border-[#2E2E38] flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-5 h-5" />
            </button>
            <div className="w-28">
              <Field
                label={label}
                inputMode="numeric"
                value={value}
                placeholder="—"
                onChange={(e) => setMark(test, attempt, e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <button
              type="button"
              aria-label="Somar uma repetição"
              onClick={() => setMark(test, attempt, String((parsed || 0) + 1))}
              className="w-20 h-20 rounded-[6px] bg-[#EAB308] text-[#0A0A0C] flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-7 h-7 stroke-[2.5]" />
            </button>
          </div>
        ) : (
          <Field
            label={label}
            inputMode={test === 'Corrida' ? 'numeric' : 'decimal'}
            placeholder={test === 'Impulsão' ? '2,10' : test === 'Corrida' ? '2400' : 'Use o cronômetro ou digite'}
            value={value}
            onChange={(e) => setMark(test, attempt, e.target.value)}
          />
        )}
        <p className="text-sm font-semibold">
          Nota: <span className="font-mono">{pts.toFixed(1).replace('.', ',')}</span> de 5,0
          {parsed !== null && pts < 2 && (
            <span className="text-[#B91C1C] dark:text-[#FCA5A5]"> · abaixo do mínimo de 2,0</span>
          )}
        </p>
      </div>
    );
  };

  const first = test ? parseMark(marks[test][0]) : null;
  const allowSecond = test !== null && test !== 'Corrida' && first !== null && score(test, first) === 0;
  const showSecond = test !== null && (secondFor === test || marks[test][1] !== '');
  const verdict = avaliarTaf(result);

  return (
    <div className="min-h-dvh bg-[#F3F1EC] dark:bg-[#0A0A0C] text-[#111114] dark:text-[#F5F4EF] flex flex-col">
      <header className="sticky top-0 z-20 safe-top bg-[#111114] dark:bg-[#0A0A0C] text-[#F5F4EF] border-b border-[#26262E]">
        <div className="max-w-[460px] mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <MetadataLine items={[`ETAPA ${stepIdx + 1}/${STEPS.length}`, isMale ? 'MASCULINO' : 'FEMININO']} className="text-[#A1A1AA]" />
            <h1 className="font-display text-xl font-extrabold uppercase truncate leading-none mt-0.5">
              {stepIdx === 0 ? 'Simulado do TAF' : STEPS[stepIdx]}
            </h1>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { label: voice ? 'Desativar voz' : 'Ativar voz', icon: voice ? <Volume2 className="w-4 h-4 text-[#EAB308]" /> : <VolumeX className="w-4 h-4" />, run: () => setVoice((v) => !v) },
              { label: 'Minimizar simulado', icon: <ChevronDown className="w-5 h-5" />, run: onMinimize },
              { label: 'Descartar simulado', icon: <X className="w-4 h-4" />, run: () => void discard() },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={b.run}
                aria-label={b.label}
                className="min-w-[44px] min-h-[44px] rounded-[4px] bg-white/10 flex items-center justify-center cursor-pointer"
              >
                {b.icon}
              </button>
            ))}
          </div>
        </div>
        <div className="max-w-[460px] mx-auto px-4 pb-3">
          <LinearProgressBar value={stepIdx} max={LAST} heightClass="h-1" onDarkSurface />
        </div>
      </header>

      <div className="flex-1 w-full max-w-[460px] mx-auto px-4 py-5 space-y-5">
        {restLeft > 0 && (
          <div className="rounded-[4px] bg-[#111114] dark:bg-[#16161C] border border-[#EAB308]/60 p-4 flex items-center justify-between gap-3 text-[#F5F4EF]">
            <div className="flex items-center gap-3">
              <Timer className="w-5 h-5 text-[#EAB308]" />
              <div>
                <span className="text-xs block text-[#C4C4CC]">Intervalo entre provas</span>
                <span role="timer" className="font-mono text-2xl font-bold tabular-nums">{formatSec(restLeft)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, restEndsAt: null }))}
              className="min-h-[44px] px-4 rounded-[4px] bg-[#EAB308] text-[#0A0A0C] text-xs font-bold cursor-pointer"
            >
              Pular
            </button>
          </div>
        )}

        <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] p-5 space-y-5">
          {stepIdx === 0 && (
            <>
              <p className="text-sm leading-relaxed text-[#47474F] dark:text-[#C4C4CC]">
                As cinco provas na ordem oficial, com 5 minutos entre elas. Para passar: 2,0 em cada prova e 15 pontos no total.
                Regras do Edital PRF nº 1/2021; confira o edital do seu concurso.
              </p>
              <SegmentedControl
                options={[
                  { key: 'masculino', label: 'Masculino' },
                  { key: 'feminino', label: 'Feminino' },
                ]}
                selectedKey={genero}
                onSelect={(k) =>
                  setDraft((d) => ({
                    ...d,
                    genero: k as Genero,
                    // Repetições e segundos não se misturam.
                    marks: { ...d.marks, 'Barra Fixa': k === d.genero ? d.marks['Barra Fixa'] : ['', ''] },
                  }))
                }
              />
              <Field label="Data (DD/MM/AAAA)" inputMode="numeric" value={draft.data} onChange={(e) => setDraft((d) => ({ ...d, data: e.target.value }))} />
              <ol className="space-y-2 text-sm list-decimal list-inside text-[#47474F] dark:text-[#C4C4CC]">
                {TAF_ORDEM.map((t) => (
                  <li key={t}>{t}{t === 'Corrida' ? ' (12 min, uma tentativa)' : ''}</li>
                ))}
              </ol>
            </>
          )}

          {test && (
            <>
              <p className="text-sm leading-relaxed text-[#47474F] dark:text-[#C4C4CC]">{RULES[test][isMale ? 'male' : 'female']}</p>
              {!showSecond && attemptPanel(0)}
              {!showSecond && allowSecond && !watch.running && (
                <ActionButton
                  text="Fazer a 2ª tentativa"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    watch.reset();
                    setSecondFor(test);
                  }}
                />
              )}
              {showSecond && (
                <>
                  <div className="flex items-end gap-3">
                    <Field
                      className="flex-1"
                      label="1ª tentativa"
                      inputMode="decimal"
                      value={marks[test][0]}
                      onChange={(e) => setMark(test, 0, e.target.value)}
                    />
                    <span className="pb-3 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">não atingiu o mínimo</span>
                  </div>
                  <h2 className="text-sm font-bold">2ª tentativa</h2>
                  {attemptPanel(1)}
                </>
              )}
            </>
          )}

          {stepIdx === LAST && (
            <>
              <div>
                <p className="font-display text-5xl font-extrabold tabular-nums">
                  {result.totalPts.toFixed(1).replace('.', ',')}
                  <span className="text-lg"> / 25</span>
                </p>
                <p className={`text-sm font-bold mt-1 ${verdict.apto ? 'text-[#15803D] dark:text-[#22C55E]' : 'text-[#B91C1C] dark:text-[#FCA5A5]'}`}>
                  {resumoAvaliacao(result)}
                </p>
              </div>
              <ul className="divide-y divide-[#E4E0D7] dark:divide-[#26262E]">
                {TAF_ORDEM.map((t, i) => (
                  <li key={t}>
                    <button type="button" onClick={() => go(i + 1)} className="w-full min-h-[48px] flex items-center justify-between gap-3 text-sm text-left cursor-pointer">
                      <span className="font-semibold">{t}</span>
                      <span className="font-mono tabular-nums">
                        {values[t] === null ? 'não realizada' : String(values[t]).replace('.', ',')} · {score(t, values[t] ?? 0).toFixed(1).replace('.', ',')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <FormError text={error} />
            </>
          )}
        </section>
      </div>

      <div className="sticky bottom-0 bg-[#F3F1EC] dark:bg-[#0A0A0C] border-t border-[#D6D2C7] dark:border-[#26262E] px-4 pt-3 bar-bottom">
        <div className="max-w-[460px] mx-auto grid grid-cols-2 gap-3">
          <ActionButton text="Voltar" variant="secondary" disabled={stepIdx === 0} icon={<ArrowLeft className="w-4 h-4" />} onClick={() => go(stepIdx - 1)} />
          {stepIdx === LAST ? (
            <ActionButton text="Salvar simulado" icon={<Check className="w-4 h-4" />} onClick={finish} />
          ) : (
            <ActionButton text={stepIdx === 0 ? 'Começar' : 'Avançar'} icon={<ArrowRight className="w-4 h-4" />} onClick={() => void next()} />
          )}
        </div>
      </div>
    </div>
  );
}
