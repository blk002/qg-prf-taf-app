import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { calculateVdot, clampVdot, validateRunTest, VDOT_MAX, VDOT_MIN } from '../domain/vdotCalculator';
import { useBackClose } from './Dialogs';
import { ActionButton, SegmentedControl } from './UiKit';

/** Folha que sobe de baixo: fecha no X, tocando fora, no voltar e no Esc. */
export function Sheet({
  eyebrow,
  title,
  onClose,
  children,
}: {
  eyebrow?: ReactNode;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  useBackClose(true, onClose);
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="animate-sheet-up w-full max-w-[460px] max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#121216] border-t sm:border-x border-[#D6D2C7] dark:border-[#26262E] rounded-t-[10px] p-5 space-y-5 sheet-bottom shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {eyebrow}
            <h2
              id={titleId}
              className="font-display text-3xl font-extrabold uppercase text-[#111114] dark:text-[#F5F4EF] leading-tight"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-[4px] border border-[#D6D2C7] dark:border-[#26262E] bg-[#F3F1EC] dark:bg-[#1A1A20] flex items-center justify-center text-[#6B6B76] dark:text-[#8A8A96] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const INPUT_CLASS =
  'w-full h-12 rounded-[4px] bg-[#F3F1EC] dark:bg-[#0A0A0C] border border-[#D6D2C7] dark:border-[#2E2E38] px-3 text-base font-mono text-[#111114] dark:text-[#F5F4EF] placeholder:text-[#6B6B76] dark:placeholder:text-[#6B6B76] dark:placeholder:text-[#8A8A96] outline-none focus:border-[#EAB308]';

export function Field({
  label,
  hint,
  className = '',
  ...input
}: { label: ReactNode; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-xs font-semibold text-[#47474F] dark:text-[#C4C4CC] block mb-1.5">
        {label}
      </label>
      <input id={id} type="text" autoComplete="off" {...input} className={INPUT_CLASS} />
      {hint && <p className="text-[11px] text-[#6B6B76] dark:text-[#8A8A96] mt-1">{hint}</p>}
    </div>
  );
}

export function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="rounded-[4px] px-4 py-2.5 text-xs font-semibold bg-[#FEF2F2] dark:bg-[#EF4444]/10 border border-[#FECACA] dark:border-[#EF4444]/30 text-[#B91C1C] dark:text-[#FCA5A5]"
    >
      {text}
    </p>
  );
}

/** Registro de VDOT por teste de corrida ou por valor direto. */
export function VdotSheet({
  currentVdot,
  onTest,
  onManual,
  onClose,
}: {
  currentVdot: number;
  onTest: (distanceMeters: number, timeSeconds: number) => number;
  onManual?: (vdot: number, note?: string) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState('TESTE');
  const [dist, setDist] = useState('');
  const [min, setMin] = useState('12');
  const [sec, setSec] = useState('00');
  const [manual, setManual] = useState(String(currentVdot));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [dist, min, sec, manual]);

  const seconds = Number(min || 0) * 60 + Number(sec || 0);
  const meters = Number(dist);
  const testError = validateRunTest(meters, seconds);
  const preview = dist && !testError ? clampVdot(calculateVdot(meters, seconds)) : null;

  const save = () => {
    if (mode === 'TESTE') {
      if (testError) return setError(testError);
      onTest(meters, seconds);
    } else {
      const v = Number(manual);
      if (!Number.isInteger(v) || v < VDOT_MIN || v > VDOT_MAX) {
        return setError(`Informe um VDOT inteiro de ${VDOT_MIN} a ${VDOT_MAX}.`);
      }
      onManual?.(v, note);
    }
    onClose();
  };

  return (
    <Sheet title="Atualizar VDOT" onClose={onClose}>
      {onManual && (
        <SegmentedControl
          options={[
            { key: 'TESTE', label: 'Por teste de corrida' },
            { key: 'MANUAL', label: 'Valor direto' },
          ]}
          selectedKey={mode}
          onSelect={(k) => {
            setMode(k);
            setError(null);
          }}
        />
      )}
      {mode === 'TESTE' ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Distância (m)" inputMode="numeric" placeholder="2400" value={dist} onChange={(e) => setDist(e.target.value)} />
            <Field label="Minutos" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />
            <Field label="Segundos" inputMode="numeric" value={sec} onChange={(e) => setSec(e.target.value)} />
          </div>
          <p className="text-sm text-[#47474F] dark:text-[#C4C4CC]">
            {preview !== null
              ? `Resultado: VDOT ${preview} (hoje: ${currentVdot}). Os treinos pendentes serão recalculados.`
              : 'Use um teste em esforço máximo, como os 12 minutos do TAF.'}
          </p>
        </>
      ) : (
        <>
          <Field label={`VDOT (${VDOT_MIN} a ${VDOT_MAX})`} inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} />
          <Field label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </>
      )}
      <FormError text={error} />
      <ActionButton text="Aplicar VDOT" onClick={save} className="w-full" />
    </Sheet>
  );
}
