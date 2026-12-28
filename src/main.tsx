import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { keepFocusedFieldVisible } from './data/keyboard';
import { isNative, saveTextFile } from './data/native';
// Fontes no pacote: o app abre igual sem internet.
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import './index.css';

/** Se uma tela quebrar, o app mostra como recuperar em vez de ficar em branco. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    const raw = localStorage.getItem('qg_prf_taf_state_v1');
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="font-display text-3xl font-extrabold uppercase">O app encontrou um erro</h1>
        <p className="text-sm max-w-sm">Seus treinos continuam salvos neste aparelho. Baixe uma cópia e abra o app de novo.</p>
        <p className="text-xs font-mono max-w-sm break-words opacity-70">{this.state.error.message}</p>
        <div className="flex gap-3">
          {raw && (
            <button
              type="button"
              className="min-h-[44px] px-4 rounded-[4px] border text-sm font-semibold cursor-pointer"
              onClick={() => void saveTextFile('qg-prf-taf-backup-emergencia.json', raw, 'application/json')}
            >
              Baixar cópia
            </button>
          )}
          <button
            type="button"
            className="min-h-[44px] px-4 rounded-[4px] bg-[#EAB308] text-[#0A0A0C] text-sm font-bold cursor-pointer"
            onClick={() => window.location.reload()}
          >
            Abrir de novo
          </button>
        </div>
      </div>
    );
  }
}

// O cache offline é da versão web. No APK os arquivos já vêm no pacote, e um service
// worker antigo seguraria a versão velha depois de atualizar.
if ('serviceWorker' in navigator) {
  if (isNative) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((list) => list.forEach((r) => void r.unregister()))
      .catch(() => undefined);
  } else if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    });
  }
}

keepFocusedFieldVisible();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
