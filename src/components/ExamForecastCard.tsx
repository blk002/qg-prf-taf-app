import { useMemo } from 'react';
import { FORECAST_MIN_SIMS, forecastExam, type TestForecast } from '../domain/examForecast';
import type { TafAppState } from '../domain/types';
import { SegmentedControl } from './UiKit';

const GOALS = [15, 18, 20, 22.5, 25];
const br = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

const STATUS = {
  NO_CAMINHO: { label: 'No caminho', text: 'Mesmo o valor mais baixo da estimativa alcança a sua meta.', color: 'text-[#15803D] dark:text-[#22C55E]' },
  POSSIVEL: { label: 'Possível, sem folga', text: 'A meta está dentro da margem, mas não garantida.', color: 'text-[#8F6204] dark:text-[#EAB308]' },
  ABAIXO: { label: 'Abaixo da meta', text: 'No ritmo atual, a meta ainda não é alcançada.', color: 'text-[#B91C1C] dark:text-[#FCA5A5]' },
};

function mark(test: TestForecast, value: number, female: boolean): string {
  switch (test.key) {
    case 'barra':
      return female ? `${Math.floor(value)} s` : `${Math.floor(value)} reps`;
    case 'abdominal':
      return `${Math.floor(value)} reps`;
    case 'impulsao':
      return `${br(value, 2)} m`;
    case 'corrida':
      return `${Math.round(value)} m`;
    default:
      return `${br(value, 2)} s`;
  }
}

/** Compara a tendência dos simulados com a nota desejada no dia da prova. */
export function ExamForecastCard({
  state,
  todayIso,
  onSetGoal,
}: {
  state: TafAppState;
  todayIso: string;
  onSetGoal: (pts: number) => void;
}) {
  const examDate = state.examDate && state.examDate >= todayIso ? state.examDate : null;
  const forecast = useMemo(
    () => (examDate ? forecastExam(state.tafHistory, state.genero, examDate, state.goalPts) : null),
    [examDate, state.tafHistory, state.genero, state.goalPts]
  );
  const female = state.genero === 'feminino';

  return (
    <section className="rounded-[4px] bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#26262E] p-4 space-y-4 text-[#111114] dark:text-[#F5F4EF]">
      <div>
        <h2 className="font-display text-2xl font-extrabold uppercase">Previsão para a prova</h2>
        <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] mt-0.5">Nota que você quer fazer, de 15 (mínimo) a 25.</p>
      </div>
      <SegmentedControl
        options={GOALS.map((g) => ({ key: String(g), label: String(g).replace('.', ',') }))}
        selectedKey={String(state.goalPts)}
        onSelect={(k) => onSetGoal(Number(k))}
      />
      {!forecast && (
        <p className="text-sm text-[#47474F] dark:text-[#C4C4CC]">
          Defina a data da prova na aba Hoje, no botão dos dias de corrida.
        </p>
      )}
      {forecast?.kind === 'FALTAM_SIMULADOS' && (
        <p className="text-sm text-[#47474F] dark:text-[#C4C4CC]">
          A previsão precisa de {FORECAST_MIN_SIMS} simulados com todas as provas.{' '}
          {forecast.missing === 1 ? 'Falta 1.' : `Faltam ${forecast.missing}.`}
        </p>
      )}
      {forecast?.kind === 'POUCO_TEMPO' && (
        <p className="text-sm text-[#47474F] dark:text-[#C4C4CC]">
          Seus simulados estão muito próximos para mostrar uma tendência. Faça outro daqui a {forecast.daysMissing} dias ou mais.
        </p>
      )}
      {forecast?.kind === 'PREVISAO' && (
        <>
          <div>
            <p className={`font-display text-3xl font-extrabold uppercase leading-none ${STATUS[forecast.status].color}`}>
              {STATUS[forecast.status].label}
            </p>
            <p className="text-sm mt-2">
              Entre {br(forecast.total.low)} e {br(forecast.total.high)} pontos. {STATUS[forecast.status].text}
            </p>
            {forecast.status !== 'NO_CAMINHO' && (
              <p className="text-sm font-semibold mt-1">Prova que mais pede atenção: {forecast.focus}.</p>
            )}
          </div>
          <ul className="divide-y divide-[#E4E0D7] dark:divide-[#202028]">
            {forecast.tests.map((t) => (
              <li key={t.key} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <span>
                  {t.name}
                  <span className="block text-xs text-[#6B6B76] dark:text-[#8A8A96] tabular-nums">
                    {mark(t, t.last, female)} → {mark(t, t.expected, female)}
                  </span>
                </span>
                <span className={`font-mono text-right tabular-nums shrink-0 ${t.pts.low < 2 ? 'text-[#B91C1C] dark:text-[#FCA5A5]' : ''}`}>
                  {t.pts.low === t.pts.high ? br(t.pts.mid) : `${br(t.pts.low)} a ${br(t.pts.high)}`} pts
                  {t.pts.low < 2 && <span className="block text-xs">risco de eliminação</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] leading-relaxed">
            É uma estimativa pela tendência dos seus simulados, não uma garantia. Sono, clima e nervosismo mudam o resultado.
          </p>
        </>
      )}
    </section>
  );
}
