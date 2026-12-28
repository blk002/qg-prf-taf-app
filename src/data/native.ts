import { KeepAwake } from '@capacitor-community/keep-awake';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';

export const isNative = Capacitor.isNativePlatform();

const ignore = () => undefined;

/** Voz do aparelho: o WebView do Android não tem speechSynthesis. */
export function nativeSpeak(text: string): void {
  void TextToSpeech.stop()
    .catch(ignore)
    .then(() => TextToSpeech.speak({ text, lang: 'pt-BR', rate: 1, category: 'playback' }))
    .catch(ignore);
}

export function nativeStopSpeaking(): void {
  void TextToSpeech.stop().catch(ignore);
}

let webLock: { release: () => Promise<void> } | null = null;

/** Mantém a tela ligada durante o treino. */
export async function setKeepAwake(on: boolean): Promise<void> {
  try {
    if (isNative) {
      await (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
      return;
    }
    const wakeLock = (navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    }).wakeLock;
    if (on && wakeLock) webLock = await wakeLock.request('screen');
    else if (webLock) {
      await webLock.release();
      webLock = null;
    }
  } catch {
    // Sem suporte: a contagem continua certa, porque usa o relógio.
  }
}

export interface LiveAlert {
  at: number;
  title: string;
  body: string;
}

const LIVE_ALERT_BASE_ID = 7000;
const LIVE_ALERT_MAX = 60;
let scheduledCount = 0;

export async function askNotificationPermission(): Promise<void> {
  if (!isNative) return;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'prompt' || status.display === 'prompt-with-rationale') {
      await LocalNotifications.requestPermissions();
    }
  } catch {
    // Sem permissão, os avisos ficam só com o app aberto.
  }
}

/** Avisos para quando o app fica em segundo plano no meio do treino. */
export async function scheduleLiveAlerts(alerts: LiveAlert[]): Promise<void> {
  if (!isNative) return;
  await clearLiveAlerts();
  const future = alerts.filter((a) => a.at > Date.now() + 500).slice(0, LIVE_ALERT_MAX);
  if (!future.length) return;
  scheduledCount = future.length;
  try {
    await LocalNotifications.schedule({
      notifications: future.map((a, i) => ({
        id: LIVE_ALERT_BASE_ID + i,
        title: a.title,
        body: a.body,
        schedule: { at: new Date(a.at), allowWhileIdle: true },
      })),
    });
  } catch {
    scheduledCount = 0;
  }
}

export async function clearLiveAlerts(): Promise<void> {
  if (!isNative || scheduledCount === 0) return;
  const count = scheduledCount;
  scheduledCount = 0;
  try {
    await LocalNotifications.cancel({
      notifications: Array.from({ length: count }, (_, i) => ({ id: LIVE_ALERT_BASE_ID + i })),
    });
  } catch {
    // Nada a cancelar.
  }
}

/** Entrega um arquivo de texto: compartilhar no Android, baixar no navegador. */
export async function saveTextFile(fileName: string, content: string, mime: string): Promise<void> {
  if (isNative) {
    const written = await Filesystem.writeFile({
      path: fileName,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: fileName, files: [written.uri] });
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Botão voltar: a camada aberta por último fecha primeiro.
// ---------------------------------------------------------------------------

type BackHandler = () => void;
const backStack: BackHandler[] = [];

export function pushBackHandler(handler: BackHandler): () => void {
  backStack.push(handler);
  return () => {
    const index = backStack.lastIndexOf(handler);
    if (index >= 0) backStack.splice(index, 1);
  };
}

/** `onRoot` roda quando não há nada aberto. Devolve true se tratou o voltar. */
export function installBackButton(onRoot: () => boolean): () => void {
  const handle = (): boolean => {
    const top = backStack[backStack.length - 1];
    if (top) {
      top();
      return true;
    }
    return onRoot();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && backStack.length) handle();
  };
  window.addEventListener('keydown', onKey);
  const listener = isNative
    ? CapacitorApp.addListener('backButton', () => {
        if (!handle()) void CapacitorApp.minimizeApp();
      })
    : null;
  return () => {
    window.removeEventListener('keydown', onKey);
    void listener?.then((l) => l.remove());
  };
}
