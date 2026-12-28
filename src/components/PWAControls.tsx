import React, { useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Printer,
  RefreshCw,
  Share,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { isNative, saveTextFile } from '../data/native';
import type { BackupPreview } from '../data/stateModel';
import type { useAppUpdate } from '../data/useAppUpdate';
import { useOnlineStatus, usePWAInstall } from '../data/usePWAInstall';
import { sortSimulados } from '../domain/prfTafScoring';
import type { TafAppState } from '../domain/types';
import { askConfirm, showToast } from './Dialogs';
import { Sheet } from './Sheet';
import { ActionButton } from './UiKit';

function formatTimeFromMin(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Separador ";" e vírgula decimal: abre certo no Excel em português. */
function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value).replace('.', ',');
  // Texto que começa com esses sinais seria executado como fórmula pela planilha.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildCsvReport(state: TafAppState): string {
  const row = (...cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(';');
  return (
    '\uFEFF' +
    [
      row('SIMULADOS DO TAF'),
      row('Data', 'Sexo', 'Barra', 'Pts barra', 'Abdominal', 'Pts abdominal', 'Impulsão (m)', 'Pts impulsão', 'Corrida 12 min (m)', 'Pts corrida', 'Shuttle (s)', 'Pts shuttle', 'Total (25)'),
      ...sortSimulados(state.tafHistory).map((s) =>
        row(s.data, s.genero, s.barra, s.ptsBarra, s.abdominal, s.ptsAbdominal, s.impulsao, s.ptsImpulsao, s.corrida, s.ptsCorrida, s.shuttle, s.ptsShuttle, s.totalPts)
      ),
      '',
      row('CORRIDAS'),
      row('Semana', 'Treino', 'Situação', 'Data', 'Duração (min)', 'Prescrição', 'Observações'),
      ...state.runWorkouts
        .filter((r) => r.status !== 'PENDENTE')
        .map((r) => row(r.week, r.code, r.status, r.completedDate ?? r.skippedDate, r.durationMin, r.prescription, r.notes)),
      '',
      row('FORÇA'),
      row('Data', 'Ficha', 'Exercício', 'Série', 'Carga (kg)', 'Reps ou segundos'),
      ...state.strengthHistory.flatMap((s) =>
        s.exercises.flatMap((e) =>
          e.sets.map((set) => row(s.dateStr, s.title, e.exerciseName, set.setNumber, set.weightKg, set.repsOrSeconds))
        )
      ),
    ].join('\r\n')
  );
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Instalar aplicativo"
        title="Instalar aplicativo offline"
        className={
          compact
            ? 'min-w-[40px] min-h-[40px] rounded-[4px] border border-[#CA8A04]/50 dark:border-[#EAB308]/50 bg-[#EAB308]/15 text-[#8F6204] dark:text-[#EAB308] flex items-center justify-center cursor-pointer transition-colors hover:bg-[#EAB308]/25'
            : 'w-full min-h-[40px] px-3 rounded-[4px] bg-[#EAB308]/15 hover:bg-[#EAB308]/25 border border-[#EAB308]/40 flex items-center justify-between text-xs font-semibold text-[#111114] dark:text-[#F5F4EF] transition-colors cursor-pointer'
        }
      >
        {compact ? (
          <Download className="w-4 h-4" />
        ) : (
          <>
            <span className="inline-flex items-center gap-2.5">
              <Download className="w-4 h-4 text-[#8F6204] dark:text-[#EAB308]" />
              <span>Instalar App</span>
            </span>
            <span className="font-mono text-[10px] text-[#8F6204] dark:text-[#EAB308]">PWA</span>
          </>
        )}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Instalar no iOS"
          title="Instalar no iPhone / iPad"
          className={
            compact
              ? 'min-w-[40px] min-h-[40px] rounded-[4px] border border-[#D6D2C7] dark:border-[#26262E] bg-white dark:bg-[#121216] text-[#111114] dark:text-[#F5F4EF] flex items-center justify-center cursor-pointer'
              : 'w-full min-h-[40px] px-3 rounded-[4px] border border-[#D6D2C7] dark:border-[#26262E] flex items-center justify-between text-xs font-semibold text-[#111114] dark:text-[#F5F4EF] transition-colors cursor-pointer'
          }
        >
          {compact ? (
            <Smartphone className="w-4 h-4 text-[#8F6204] dark:text-[#EAB308]" />
          ) : (
            <>
              <span className="inline-flex items-center gap-2.5">
                <Smartphone className="w-4 h-4 text-[#8F6204] dark:text-[#EAB308]" />
                <span>Instalar no iOS</span>
              </span>
              <span className="font-mono text-[10px] text-[#6B6B76] dark:text-[#8A8A96]">Safari</span>
            </>
          )}
        </button>

        {showIOSGuide && (
          <Sheet title="Instalar no iPhone ou iPad" onClose={() => setShowIOSGuide(false)}>
              <ol className="space-y-2.5 text-sm text-[#47474F] dark:text-[#C4C4CC]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[#8F6204] dark:text-[#EAB308] mt-0.5">
                    01.
                  </span>
                  <span>
                    Toque no botão <strong>Compartilhar</strong>{' '}
                    <Share className="w-3.5 h-3.5 inline text-[#8F6204] dark:text-[#EAB308]" /> na
                    barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[#8F6204] dark:text-[#EAB308] mt-0.5">
                    02.
                  </span>
                  <span>
                    Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[#8F6204] dark:text-[#EAB308] mt-0.5">
                    03.
                  </span>
                  <span>
                    Confirme em <strong>Adicionar</strong> para usar em tela cheia offline.
                  </span>
                </li>
              </ol>
              <ActionButton
                text="Entendi"
                variant="secondary"
                onClick={() => setShowIOSGuide(false)}
                className="w-full"
              />
          </Sheet>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-[4px] bg-[#111114] border border-[#EAB308]/60 px-3.5 py-2 text-[11px] font-mono font-semibold text-[#F5F4EF] shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#EAB308] shrink-0" />
      <span>SEM INTERNET · SALVANDO NO APARELHO</span>
    </div>
  );
}

export function AppToolsModal({
  state,
  reminderEnabled,
  reminderSupported,
  reminderPermission,
  onToggleReminder,
  onSendTestReminder,
  onPreviewBackup,
  onApplyBackup,
  onClose,
  appUpdate,
}: {
  state: TafAppState;
  appUpdate: ReturnType<typeof useAppUpdate>;
  reminderEnabled: boolean;
  reminderSupported: boolean;
  reminderPermission: string;
  onToggleReminder: () => Promise<{ ok: boolean; message: string }>;
  onSendTestReminder: () => Promise<{ ok: boolean; message: string }>;
  onPreviewBackup: (rawJson: string) => BackupPreview;
  onApplyBackup: (preview: BackupPreview) => void;
  onClose: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const exportFile = async (kind: 'backup' | 'csv') => {
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (kind === 'backup') {
        const { ownerEmail: _owner, ...data } = state;
        await saveTextFile(
          `qg-prf-taf-backup-${stamp}.json`,
          JSON.stringify({ exportedAt: new Date().toISOString(), app: 'QG da PRF • TAF', version: 2, state: data }, null, 2),
          'application/json;charset=utf-8'
        );
      } else {
        await saveTextFile(`qg-prf-taf-relatorio-${stamp}.csv`, buildCsvReport(state), 'text/csv;charset=utf-8');
      }
      setFeedback({ ok: true, message: 'Arquivo pronto.' });
    } catch {
      setFeedback({ ok: false, message: 'O arquivo não foi salvo. Tente de novo.' });
    }
  };

  const restoreBackup = async (text: string) => {
    const preview = onPreviewBackup(text);
    if (!preview.ok) {
      setFeedback({ ok: false, message: preview.message });
      return;
    }
    const ok = await askConfirm({
      title: 'Restaurar este backup?',
      body: `Depois de restaurar você terá: ${preview.message}. Os dados atuais serão trocados, no app e na nuvem. Uma cópia deles fica guardada neste aparelho.`,
      confirmLabel: 'Restaurar',
      danger: true,
    });
    if (!ok) return;
    onApplyBackup(preview);
    showToast('Backup restaurado.');
    onClose();
  };

  const handlePrintPdf = () => {
    onClose();
    window.setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void restoreBackup(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setFeedback({ ok: false, message: 'Erro ao ler o arquivo selecionado.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <Sheet title="Lembrete, backup e app" onClose={onClose}>
        {feedback && (
          <div
            className={`rounded-[4px] px-4 py-3 text-xs font-medium border ${
              feedback.ok
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] dark:bg-[#22C55E]/10 dark:border-[#22C55E]/30 dark:text-[#86EFAC]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-[#EF4444]/10 dark:border-[#EF4444]/30 dark:text-[#FCA5A5]'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {!isNative && (
        <section className="rounded-[4px] bg-[#F3F1EC] dark:bg-[#1A1A20] border border-[#D6D2C7] dark:border-[#26262E] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#111114] dark:text-[#F5F4EF]">
                Instalar no aparelho
              </h3>
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] mt-0.5">
                {isInstalled
                  ? 'Aplicativo instalado em modo tela cheia com cache offline ativo.'
                  : isInstallable
                    ? 'Instale na tela inicial para abrir instantaneamente e treinar sem internet.'
                    : isIOS
                      ? 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.'
                      : 'Cache offline ativo. Use o menu do navegador para instalar na área de trabalho.'}
              </p>
            </div>
            {isInstalled && (
              <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#22C55E] shrink-0" />
            )}
          </div>
          {!isInstalled && isInstallable && (
            <ActionButton
              text="Instalar agora"
              icon={<Download className="w-4 h-4" />}
              onClick={async () => {
                const accepted = await install();
                if (accepted) {
                  setFeedback({ ok: true, message: 'Aplicativo instalado com sucesso.' });
                }
              }}
              className="w-full"
            />
          )}
        </section>
        )}

        {isNative && (
          <section className="rounded-[4px] bg-[#F3F1EC] dark:bg-[#1A1A20] border border-[#D6D2C7] dark:border-[#26262E] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#111114] dark:text-[#F5F4EF]">Versão do app</h3>
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] mt-0.5">
                Instalada: <strong className="font-mono text-[#111114] dark:text-[#F5F4EF]">{appUpdate.installed ?? '...'}</strong>
                {appUpdate.update && `. Disponível: ${appUpdate.update.version}`}
              </p>
            </div>
            <ActionButton
              text={appUpdate.update ? `Atualizar para ${appUpdate.update.version}` : 'Procurar atualização'}
              variant={appUpdate.update ? undefined : 'secondary'}
              icon={appUpdate.update ? <Download className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
              onClick={async () => {
                if (appUpdate.update) appUpdate.download();
                else setFeedback(await appUpdate.check());
              }}
              className="w-full"
            />
          </section>
        )}

        {/* Section 2: Training Reminders */}
        <section className="rounded-[4px] bg-[#F3F1EC] dark:bg-[#1A1A20] border border-[#D6D2C7] dark:border-[#26262E] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#111114] dark:text-[#F5F4EF]">
                Lembrete de treino
              </h3>
              <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] mt-0.5">
                Horário configurado:{' '}
                <strong className="font-mono text-[#111114] dark:text-[#F5F4EF]">
                  {formatTimeFromMin(state.preferredTrainingStartMin)}
                </strong>{' '}
                (altere em Hoje, no botão de dias e horário)
              </p>
              {reminderSupported && reminderPermission === 'denied' && (
                <p className="text-[11px] text-[#DC2626] dark:text-[#EF4444] mt-1">
                  Notificações bloqueadas. Libere nas configurações do aparelho ou do navegador.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await onToggleReminder();
                setFeedback(res);
              }}
              className={`min-h-[40px] px-3.5 rounded-[4px] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                reminderEnabled
                  ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                  : 'bg-white dark:bg-[#121216] border border-[#D6D2C7] dark:border-[#2E2E38] text-[#111114] dark:text-[#F5F4EF]'
              }`}
            >
              {reminderEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{reminderEnabled ? 'Ativo' : 'Ativar'}</span>
            </button>
          </div>
          {reminderEnabled && (
            <button
              type="button"
              onClick={async () => setFeedback(await onSendTestReminder())}
              className="text-xs font-mono font-semibold text-[#8F6204] dark:text-[#EAB308] hover:underline cursor-pointer"
            >
              Enviar notificação de teste agora
            </button>
          )}
        </section>

        {/* Section 3: Backup & Report Export */}
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[#111114] dark:text-[#F5F4EF]">
              Backup e relatório
            </h3>
            <p className="text-xs text-[#6B6B76] dark:text-[#8A8A96] mt-0.5">
              Guarde simulados, corridas, VDOT e fichas em um arquivo seu.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <ActionButton
              text="Exportar Backup (.json)"
              variant="secondary"
              icon={<Download className="w-4 h-4 text-[#8F6204] dark:text-[#EAB308]" />}
              onClick={() => void exportFile('backup')}
            />
            <ActionButton
              text="Restaurar Backup"
              variant="secondary"
              icon={<FileUp className="w-4 h-4 text-[#47474F] dark:text-[#C4C4CC]" />}
              onClick={() => fileInputRef.current?.click()}
            />
            <ActionButton
              text="Exportar Planilha (.csv)"
              variant="secondary"
              icon={<FileSpreadsheet className="w-4 h-4 text-[#15803D] dark:text-[#22C55E]" />}
              onClick={() => void exportFile('csv')}
            />
            {!isNative && (
              <ActionButton
                text="Imprimir esta tela"
                variant="navy"
                icon={<Printer className="w-4 h-4" />}
                onClick={handlePrintPdf}
              />
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </section>
    </Sheet>
  );
}
