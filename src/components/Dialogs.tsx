import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { pushBackHandler } from '../data/native';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };
let openConfirm: ((pending: Pending) => void) | null = null;
let openToast: ((toast: { text: string; isError: boolean }) => void) | null = null;

/** Pergunta antes de uma ação que apaga ou encerra algo. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (openConfirm) openConfirm({ ...options, resolve });
    else resolve(false);
  });
}

export function showToast(text: string, isError = false): void {
  openToast?.({ text, isError });
}

/** Fecha esta camada com o botão voltar do Android ou com Esc. */
export function useBackClose(active: boolean, onClose: () => void): void {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => ref.current());
  }, [active]);
}

export function DialogHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    openConfirm = setPending;
    openToast = setToast;
    return () => {
      openConfirm = null;
      openToast = null;
    };
  }, []);

  useEffect(() => {
    if (pending) cancelRef.current?.focus();
  }, [pending]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.isError ? 5000 : 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };
  useBackClose(Boolean(pending), () => answer(false));

  return (
    <>
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 -translate-x-1/2 bottom-24 z-[80] w-[calc(100%-2rem)] max-w-[420px] rounded-[4px] px-4 py-3 text-sm font-semibold shadow-2xl border ${
            toast.isError
              ? 'bg-[#7F1D1D] border-[#EF4444]/50 text-white'
              : 'bg-[#111114] border-[#EAB308]/60 text-[#F5F4EF]'
          }`}
        >
          {toast.text}
        </div>
      )}
      {pending && (
        <div className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-5">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="w-full max-w-[400px] rounded-[6px] bg-white dark:bg-[#16161C] border border-[#D6D2C7] dark:border-[#2E2E38] p-5 space-y-4 shadow-2xl"
          >
            <h2
              id="confirm-title"
              className="font-display text-2xl font-extrabold uppercase text-[#111114] dark:text-[#F5F4EF] leading-tight"
            >
              {pending.title}
            </h2>
            {pending.body && (
              <p className="text-sm text-[#47474F] dark:text-[#C4C4CC] leading-relaxed">{pending.body}</p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                ref={cancelRef}
                type="button"
                onClick={() => answer(false)}
                className="min-h-[46px] rounded-[4px] border border-[#D6D2C7] dark:border-[#2E2E38] text-sm font-semibold text-[#111114] dark:text-[#F5F4EF] cursor-pointer"
              >
                {pending.cancelLabel ?? 'Cancelar'}
              </button>
              <button
                type="button"
                onClick={() => answer(true)}
                className={`min-h-[46px] rounded-[4px] text-sm font-bold cursor-pointer ${
                  pending.danger ? 'bg-[#DC2626] text-white' : 'bg-[#EAB308] text-[#0A0A0C]'
                }`}
              >
                {pending.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Faixa de aviso com ações, usada nas telas. */
export function NoticeCard({
  title,
  children,
  actions = [],
  tone = 'gold',
}: {
  title: string;
  children: ReactNode;
  actions?: { label: string; onClick: () => void; primary?: boolean }[];
  tone?: 'gold' | 'red';
}) {
  return (
    <section
      className={`rounded-[4px] border p-4 space-y-3 bg-white dark:bg-[#121216] ${
        tone === 'red' ? 'border-[#DC2626]/60' : 'border-[#CA8A04]/60 dark:border-[#EAB308]/50'
      }`}
    >
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-[#111114] dark:text-[#F5F4EF]">{title}</h3>
        <div className="text-xs text-[#47474F] dark:text-[#C4C4CC] leading-relaxed">{children}</div>
      </div>
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className={`min-h-[44px] px-3.5 rounded-[4px] text-xs font-bold cursor-pointer ${
                a.primary
                  ? 'bg-[#EAB308] text-[#0A0A0C]'
                  : 'border border-[#D6D2C7] dark:border-[#2E2E38] text-[#111114] dark:text-[#F5F4EF]'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function ResumeBar({ label, onResume }: { label: string; onResume: () => void }) {
  return (
    <button
      type="button"
      onClick={onResume}
      className="w-full mb-4 min-h-[52px] rounded-[4px] bg-[#EAB308] text-[#0A0A0C] px-4 flex items-center justify-between gap-3 text-left cursor-pointer"
    >
      <span className="text-sm font-bold min-w-0 truncate">{label}</span>
      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase shrink-0">
        <Play className="w-4 h-4 fill-current" /> Retomar
      </span>
    </button>
  );
}
