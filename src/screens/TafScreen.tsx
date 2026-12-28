import { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, Edit2, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import examArenaImg from '../assets/images/prf_exam_arena.webp';
import { askConfirm, showToast } from '../components/Dialogs';
import { Field, FormError, Sheet } from '../components/Sheet';
import {
  ActionButton,
  LinearProgressBar,
  SegmentedControl,
  MetadataLine,
  TafLineChart,
} from '../components/UiKit';
import { notifyStepAlert, unlockAudio } from '../data/voiceCoach';
import {
  avaliarTaf,
  buildSimulado,
  findWeakestTest,
  isoToBr,
  parseDateToIso,
  parseMark,
  resumoAvaliacao,
  sortSimulados,
  TAF_MIN_TOTAL,
  validateSimulado,
} from '../domain/prfTafScoring';
import type { TafAppState, TafSimulado } from '../domain/types';
import { formatLocalIsoDate } from '../domain/weeklyPlannerEngine';

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TafScreen({
  state,
  todayBr,
  onStartGuidedExam,
  onSaveSimulado,
  onDeleteSimulado,
}: {
  state: TafAppState;
  todayBr: string;
  onStartGuidedExam: () => void;
  onSaveSimulado: (
    editingId: number | null,
    data: string,
    genero: string,
    barra: number,
    abdominal: number,
    impulsao: number,
    corrida: number,
    shuttle: number,
    naoRealizadas?: string[]
  ) => void;
  onDeleteSimulado: (id: number) => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [editingSim, setEditingSim] = useState<TafSimulado | null>(null);

  const [timerMode, setTimerMode] = useState<'CORRIDA' | 'ABDOMINAL' | 'SHUTTLE'>('CORRIDA');
  /** Tempo decorrido em ms; o valor na tela depende do modo. */
  const [elapsedMs, setElapsedMs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const elapsedRef = useRef(0);
  const limitMs = timerMode === 'CORRIDA' ? 720000 : timerMode === 'ABDOMINAL' ? 60000 : null;

  const [dataStr, setDataStr] = useState(todayBr);
  const [genero, setGenero] = useState<string>(state.genero);
  const [barra, setBarra] = useState('');
  const [abdominal, setAbdominal] = useState('');
  const [impulsao, setImpulsao] = useState('');
  const [corrida, setCorrida] = useState('');
  const [shuttle, setShuttle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const startedAt = Date.now() - elapsedRef.current;
    const id = window.setInterval(() => {
      const now = Math.min(limitMs ?? Infinity, Date.now() - startedAt);
      elapsedRef.current = now;
      setElapsedMs(now);
      if (limitMs !== null && now >= limitMs) {
        setTimerRunning(false);
        notifyStepAlert();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [timerRunning, limitMs]);

  const switchTimerMode = (mode: 'CORRIDA' | 'ABDOMINAL' | 'SHUTTLE') => {
    setTimerRunning(false);
    setTimerMode(mode);
    elapsedRef.current = 0;
    setElapsedMs(0);
  };

  const openNewModal = () => {
    setEditingSim(null);
    setFormError(null);
    setDataStr(todayBr);
    setGenero(state.genero);
    [setBarra, setAbdominal, setImpulsao, setCorrida, setShuttle].forEach((set) => set(''));
    setShowModal(true);
  };

  const openEditModal = (sim: TafSimulado) => {
    const skipped = new Set(sim.naoRealizadas ?? []);
    const show = (name: string, value: number, digits?: number) =>
      skipped.has(name) ? '' : (digits === undefined ? String(value) : value.toFixed(digits)).replace('.', ',');
    const iso = parseDateToIso(sim.data);
    setEditingSim(sim);
    setFormError(null);
    setDataStr(iso ? isoToBr(iso) : sim.data);
    setGenero(sim.genero);
    setBarra(show('Barra Fixa', sim.barra));
    setAbdominal(show('Abdominal', sim.abdominal));
    setImpulsao(show('Impulsão', sim.impulsao, 2));
    setCorrida(show('Corrida', sim.corrida));
    setShuttle(show('Shuttle Run', sim.shuttle, 2));
    setShowModal(true);
  };

  const count = state.tafHistory.length;
  const media = count > 0 ? state.tafHistory.reduce((acc, s) => acc + s.totalPts, 0) / count : 0;
  const recorde = state.tafHistory.reduce((max, s) => Math.max(max, s.totalPts), 0);
  const ordered = sortSimulados(state.tafHistory);
  const latestSim = ordered[ordered.length - 1] ?? null;
  const latestEval = latestSim ? avaliarTaf(latestSim) : null;
  const weakest = findWeakestTest(state.tafHistory);

  const input = {
    data: dataStr,
    genero,
    barra: parseMark(barra),
    abdominal: parseMark(abdominal),
    impulsao: parseMark(impulsao),
    corrida: parseMark(corrida),
    shuttle: parseMark(shuttle),
  };
  const previewSim = buildSimulado(
    0,
    dataStr,
    genero,
    input.barra ?? 0,
    input.abdominal ?? 0,
    input.impulsao ?? 0,
    input.corrida ?? 0,
    input.shuttle ?? 0
  );
  const hasAnyMark = [barra, abdominal, impulsao, corrida, shuttle].some((v) => v.trim() !== '');

  const handleSave = () => {
    const problem = validateSimulado(input, formatLocalIsoDate(new Date()));
    if (problem) {
      setFormError(problem);
      return;
    }
    const missing = (
      [
        ['Barra Fixa', input.barra],
        ['Shuttle Run', input.shuttle],
        ['Impulsão', input.impulsao],
        ['Abdominal', input.abdominal],
        ['Corrida', input.corrida],
      ] as const
    )
      .filter(([, v]) => v === null)
      .map(([name]) => name);
    onSaveSimulado(
      editingSim?.id ?? null,
      isoToBr(parseDateToIso(dataStr)!),
      genero,
      input.barra ?? 0,
      input.abdominal ?? 0,
      input.impulsao ?? 0,
      input.corrida ?? 0,
      input.shuttle ?? 0,
      missing
    );
    setShowModal(false);
  };

  const handleDelete = async (sim: TafSimulado) => {
    const ok = await askConfirm({
      title: 'Excluir simulado?',
      body: `O simulado de ${sim.data} (${sim.totalPts.toFixed(1).replace('.', ',')} pontos) será apagado do app e do site.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    onDeleteSimulado(sim.id);
    showToast('Simulado excluído.');
  };

  const latestDisciplines = latestSim
    ? [
        {
          name: 'Barra Fixa',
          raw: `${latestSim.barra} ${latestSim.genero === 'feminino' ? 's' : 'reps'}`,
          pts: latestSim.ptsBarra,
        },
        { name: 'Abdominal', raw: `${latestSim.abdominal} reps`, pts: latestSim.ptsAbdominal },
        {
          name: 'Impulsão Horizontal',
          raw: `${latestSim.impulsao.toFixed(2).replace('.', ',')} m`,
          pts: latestSim.ptsImpulsao,
        },
        { name: 'Corrida 12 min', raw: `${latestSim.corrida} m`, pts: latestSim.ptsCorrida },
        { name: 'Shuttle Run', raw: `${latestSim.shuttle.toFixed(2).replace('.', ',')} s`, pts: latestSim.ptsShuttle },
      ]
    : [];

  return (
    <div className="space-y-7">
      {/* Official Twilight Stadium Arena Scoreboard Header */}
      <section className="relative rounded-[6px] overflow-hidden bg-[#0E0E12] border border-[#26262E] text-[#F5F4EF]">
        <img
          src={examArenaImg}
          alt="Estádio de atletismo com pista e caixa de salto sob refletores"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0A0A0C]/95 via-[#0A0A0C]/80 to-[#0A0A0C]/45"
        />
        <div className="relative z-10 p-5 space-y-5">
          <div className="space-y-3.5">
            <MetadataLine
              items={['EDITAL PRF Nº 1/2021', 'MÍNIMO 15 PTS', '2,0 POR PROVA']}
              tone="gold"
            />
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-[0.01em] text-[#F5F4EF] leading-[0.95]">
              Simulados do TAF
            </h1>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <ActionButton
                text="Simulado guiado"
                icon={<ClipboardCheck className="w-4 h-4" />}
                onClick={onStartGuidedExam}
              />
              <button
                type="button"
                onClick={openNewModal}
                className="min-h-[44px] px-4 rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-semibold text-[#F5F4EF] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Lançar marcas</span>
              </button>
            </div>
          </div>

          <div className="rounded-[4px] bg-[#0A0A0C]/80 backdrop-blur-md border border-white/15 p-4 space-y-3.5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#A1A1AA] block">
                  Último simulado
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span
                    className={`font-display text-5xl sm:text-6xl font-extrabold leading-none tabular-nums ${
                      count === 0
                        ? 'text-[#F5F4EF]'
                        : latestEval?.apto
                          ? 'text-[#22C55E]'
                          : 'text-[#EF4444]'
                    }`}
                  >
                    {latestSim ? latestSim.totalPts.toFixed(1).replace('.', ',') : '—'}
                  </span>
                  <span className="font-mono text-xs text-[#8A8A96]">/ 25 PTS</span>
                </div>
              </div>
              <div className="text-right font-mono text-xs space-y-1">
                <p className="text-[#C4C4CC]">
                  Recorde <strong className="text-[#F5F4EF] tabular-nums">{recorde.toFixed(1).replace('.', ',')}</strong>
                </p>
                <p className="text-[#C4C4CC]">
                  Média <strong className="text-[#F5F4EF] tabular-nums">{media.toFixed(1).replace('.', ',')}</strong>
                </p>
                <p className="text-[#C4C4CC]">
                  Simulados <strong className="text-[#F5F4EF] tabular-nums">{count}</strong>
                </p>
                <p className="text-[#EAB308] font-bold truncate max-w-[140px]">
                  {weakest ? `Foco: ${weakest.name}` : 'Sem dados'}
                </p>
              </div>
            </div>
            <LinearProgressBar
              value={latestSim?.totalPts ?? 0}
              max={25}
              cutoff={TAF_MIN_TOTAL}
              barColor={latestEval?.apto ? '#22C55E' : '#EAB308'}
              heightClass="h-1.5"
              onDarkSurface
            />
            <p className="text-[11px] font-mono text-[#A1A1AA]">
              {latestSim ? resumoAvaliacao(latestSim) : 'Nenhum simulado registrado ainda'}
            </p>
          </div>
        </div>
      </section>

      {/* Mobile Stacked 5-Discipline Breakdown & Curve + Matte Carbon Chronograph */}
      <div className="space-y-5">
        <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] p-4 space-y-5">
          {latestDisciplines.length > 0 ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="uppercase tracking-[0.06em] font-bold text-[#111114] dark:text-[#F5F4EF]">
                  Último simulado ({latestSim?.data})
                </span>
                <span className="text-[#6B6B76] dark:text-[#8A8A96]">0–5 PTS</span>
              </div>
              <div className="space-y-3">
                {latestDisciplines.map((d) => (
                  <div
                    key={d.name}
                    className="grid grid-cols-[8.5rem_1fr_3rem] items-center gap-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#111114] dark:text-[#F5F4EF] block truncate">
                        {d.name}
                      </span>
                      <span className="font-mono text-[11px] text-[#6B6B76] dark:text-[#8A8A96] tabular-nums">
                        {d.raw}
                      </span>
                    </div>
                    <LinearProgressBar
                      value={d.pts}
                      max={5}
                      cutoff={2}
                      barColor={d.pts >= 3 ? '#22C55E' : d.pts >= 2 ? '#EAB308' : '#EF4444'}
                    />
                    <span className="font-mono font-bold text-right text-[#111114] dark:text-[#F5F4EF] tabular-nums">
                      {d.pts.toFixed(1).replace('.', ',')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-5 text-center space-y-2">
              <p className="font-display text-2xl font-bold uppercase text-[#111114] dark:text-[#F5F4EF]">
                Aguardando primeiro simulado
              </p>
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96]">
                Faça o simulado guiado ou lance suas marcas para ver a nota das 5 provas.
              </p>
            </div>
          )}

          {state.tafHistory.length > 0 && (
            <div className="pt-4 border-t border-[#E4E0D7] dark:border-[#26262E]">
              <TafLineChart scores={ordered.map((s) => [s.data, s.totalPts, avaliarTaf(s).apto])} />
            </div>
          )}
        </section>

        {/* Matte Carbon Hardware Chronograph Instrument */}
        <section className="rounded-[4px] bg-[#111114] dark:bg-[#121216] text-[#F5F4EF] border border-[#26262E] p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <MetadataLine items={['INSTRUMENTO DE PISTA']} className="text-[#8A8A96]" />
              <h2 className="font-display text-3xl font-extrabold uppercase mt-0.5 text-[#F5F4EF]">
                Cronômetro
              </h2>
            </div>
            <span className="font-mono text-[10px] tracking-[0.08em] text-[#EAB308] font-bold">
              {timerMode === 'SHUTTLE' ? 'PROGRESSIVO' : 'REGRESSIVO'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-[4px] bg-[#0A0A0C] border border-[#26262E]">
            {[
              { key: 'CORRIDA', label: '12 min' },
              { key: 'ABDOMINAL', label: '1 min' },
              { key: 'SHUTTLE', label: 'Shuttle' },
            ].map((opt) => {
              const active = timerMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => switchTimerMode(opt.key as 'CORRIDA' | 'ABDOMINAL' | 'SHUTTLE')}
                  className={`min-h-[44px] rounded-[3px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EAB308] text-[#0A0A0C]'
                      : 'text-[#A1A1AA] hover:text-[#F5F4EF]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Recessed Obsidian LCD Readout */}
          <div className="rounded-[4px] bg-[#050507] border border-[#26262E] py-8 px-4 text-center">
            <span className="font-mono text-6xl font-bold tracking-tight text-[#F5F4EF] tabular-nums block">
              {limitMs === null
                ? (elapsedMs / 1000).toFixed(2).replace('.', ',')
                : formatTimer(Math.ceil((limitMs - elapsedMs) / 1000))}
            </span>
            <span className="text-[11px] font-mono text-[#8A8A96] mt-3 block">
              {timerMode === 'CORRIDA'
                ? 'Teste de 12 minutos · Corrida de resistência'
                : timerMode === 'ABDOMINAL'
                  ? 'Flexão abdominal · Máximo em 60 segundos'
                  : 'Ir e Vir (Shuttle Run) · Tempo cronometrado'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => switchTimerMode(timerMode)}
              aria-label="Zerar cronômetro"
              className="min-w-[48px] min-h-[48px] rounded-[4px] bg-[#1A1A20] hover:bg-[#26262E] border border-[#2E2E38] flex items-center justify-center text-[#F5F4EF] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <ActionButton
              text={timerRunning ? 'Pausar' : 'Iniciar Cronômetro'}
              icon={
                timerRunning ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )
              }
              onClick={() => {
                unlockAudio();
                if (limitMs !== null && elapsedMs >= limitMs) switchTimerMode(timerMode);
                setTimerRunning((r) => !r);
              }}
              className="flex-1"
            />
          </div>
        </section>
      </div>

      {/* Bottom Full-Width Simulados Comparison Ledger */}
      <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D6D2C7] dark:border-[#26262E] bg-[#EAE7DF] dark:bg-[#1A1A20] flex items-center justify-between">
          <h2 className="text-xs font-mono uppercase tracking-[0.08em] font-bold text-[#111114] dark:text-[#F5F4EF]">
            Histórico de simulados ({count})
          </h2>
          {count > 0 && (
            <span className="text-[11px] font-mono text-[#6B6B76] dark:text-[#8A8A96]">
              Pontuação por prova
            </span>
          )}
        </div>

        {count === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#111114] dark:text-[#F5F4EF]">
              Nenhum simulado registrado ainda
            </p>
            <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] max-w-md mx-auto">
              Lance suas marcas nas 5 provas oficiais para calcular a nota automática pela tabela PRF e descobrir onde ganhar pontos mais rápido.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <ActionButton
                text="Iniciar Simulado Guiado"
                icon={<ClipboardCheck className="w-4 h-4" />}
                onClick={onStartGuidedExam}
              />
              <ActionButton
                text="Lançar Manualmente"
                variant="secondary"
                icon={<Plus className="w-4 h-4" />}
                onClick={openNewModal}
              />
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#D6D2C7] dark:border-[#26262E] text-[10px] font-mono uppercase tracking-[0.08em] font-semibold text-[#6B6B76] dark:text-[#8A8A96]">
                  <th className="py-2.5 px-5">Data</th>
                  <th className="py-2.5 px-3">Sexo</th>
                  <th className="py-2.5 px-3 text-right">Barra</th>
                  <th className="py-2.5 px-3 text-right">Abdom.</th>
                  <th className="py-2.5 px-3 text-right">Impulsão</th>
                  <th className="py-2.5 px-3 text-right">Corrida</th>
                  <th className="py-2.5 px-3 text-right">Shuttle</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0D7] dark:divide-[#202028] text-xs">
                {[...ordered].reverse().map((sim) => {
                  const pass = avaliarTaf(sim).apto;
                  return (
                    <tr
                      key={sim.id}
                      className="hover:bg-[#F3F1EC] dark:hover:bg-[#1A1A20]/60 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono font-semibold text-[#111114] dark:text-[#F5F4EF] tabular-nums">
                        {sim.data}
                      </td>
                      <td className="py-3.5 px-3 text-[#6B6B76] dark:text-[#8A8A96]">
                        {sim.genero === 'feminino' ? 'Fem.' : 'Masc.'}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-right text-[#47474F] dark:text-[#C4C4CC] tabular-nums">
                        {sim.ptsBarra.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-right text-[#47474F] dark:text-[#C4C4CC] tabular-nums">
                        {sim.ptsAbdominal.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-right text-[#47474F] dark:text-[#C4C4CC] tabular-nums">
                        {sim.ptsImpulsao.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-right text-[#47474F] dark:text-[#C4C4CC] tabular-nums">
                        {sim.ptsCorrida.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-right text-[#47474F] dark:text-[#C4C4CC] tabular-nums">
                        {sim.ptsShuttle.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            pass
                              ? 'text-[#15803D] dark:text-[#22C55E]'
                              : 'text-[#DC2626] dark:text-[#EF4444]'
                          }`}
                        >
                          {sim.totalPts.toFixed(1).replace('.', ',')} pts
                        </span>
                        <span className="block font-mono text-[10px] uppercase text-[#6B6B76] dark:text-[#8A8A96]">
                          {pass ? 'Apto' : 'Inapto'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(sim)}
                            aria-label={`Editar simulado de ${sim.data}`}
                            className="w-11 h-11 rounded-[4px] hover:bg-[#EAE7DF] dark:hover:bg-[#24242C] inline-flex items-center justify-center text-[#47474F] dark:text-[#8A8A96] hover:text-[#111114] dark:hover:text-[#F5F4EF] cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(sim)}
                            aria-label={`Excluir simulado de ${sim.data}`}
                            className="w-11 h-11 rounded-[4px] hover:bg-[#FEF2F2] dark:hover:bg-[#EF4444]/15 inline-flex items-center justify-center text-[#47474F] dark:text-[#8A8A96] hover:text-[#DC2626] dark:hover:text-[#EF4444] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showModal && (
        <Sheet title={editingSim ? 'Editar simulado' : 'Novo simulado'} onClose={() => setShowModal(false)}>
          <div className="rounded-[4px] bg-[#111114] dark:bg-[#0A0A0C] border border-[#26262E] p-4 space-y-1 text-[#F5F4EF]">
            <span className="font-display text-3xl font-extrabold tabular-nums">
              {previewSim.totalPts.toFixed(1).replace('.', ',')} / 25
            </span>
            <p className="text-xs text-[#C4C4CC]">
              {hasAnyMark ? resumoAvaliacao(previewSim) : 'Preencha as marcas. Deixe vazia a prova que você não fez.'}
            </p>
          </div>

          <SegmentedControl
            options={[
              { key: 'masculino', label: 'Masculino' },
              { key: 'feminino', label: 'Feminino' },
            ]}
            selectedKey={genero}
            onSelect={setGenero}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data" inputMode="numeric" placeholder="DD/MM/AAAA" value={dataStr} onChange={(e) => setDataStr(e.target.value)} />
            <Field
              label={`Barra (${genero === 'feminino' ? 'segundos' : 'reps'}) · ${previewSim.ptsBarra.toFixed(1).replace('.', ',')}`}
              inputMode={genero === 'feminino' ? 'decimal' : 'numeric'}
              value={barra}
              onChange={(e) => setBarra(e.target.value)}
            />
            <Field label={`Shuttle (segundos) · ${previewSim.ptsShuttle.toFixed(1).replace('.', ',')}`} inputMode="decimal" placeholder="11,85" value={shuttle} onChange={(e) => setShuttle(e.target.value)} />
            <Field label={`Impulsão (metros) · ${previewSim.ptsImpulsao.toFixed(1).replace('.', ',')}`} inputMode="decimal" placeholder="2,10" value={impulsao} onChange={(e) => setImpulsao(e.target.value)} />
            <Field label={`Abdominal (reps) · ${previewSim.ptsAbdominal.toFixed(1).replace('.', ',')}`} inputMode="numeric" value={abdominal} onChange={(e) => setAbdominal(e.target.value)} />
            <Field label={`Corrida 12 min (m) · ${previewSim.ptsCorrida.toFixed(1).replace('.', ',')}`} inputMode="numeric" placeholder="2400" value={corrida} onChange={(e) => setCorrida(e.target.value)} />
          </div>
          <FormError text={formError} />
          <ActionButton text="Salvar simulado" onClick={handleSave} className="w-full" />
        </Sheet>
      )}
    </div>
  );
}
