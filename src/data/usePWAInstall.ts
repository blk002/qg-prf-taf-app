import { useCallback, useEffect, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { PlannedDaySlot } from '../domain/types';
import { formatLocalIsoDate } from '../domain/weeklyPlannerEngine';
import { isNative } from './native';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const REMINDER_ENABLED_KEY = 'qg_prf_taf_reminder_enabled_v1';
const REMINDER_LAST_FIRED_KEY = 'qg_prf_taf_reminder_last_date_v1';

// O navegador dispara este evento uma vez só, antes de qualquer tela abrir.
let installPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    installPrompt = null;
    notify();
  });
}

export function usePWAInstall() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const fn = () => refresh((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;

  const install = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = null;
    installed = installed || outcome === 'accepted';
    notify();
    return outcome === 'accepted';
  }, []);

  return {
    isInstallable: Boolean(installPrompt),
    isInstalled: isNative || installed || isStandalone,
    isIOS: /iphone|ipad|ipod/i.test(navigator.userAgent),
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

const REMINDER_TITLE = 'QG da PRF • Hora do treino';
const REMINDER_BASE_ID = 8000;
const REMINDER_DAYS = 14;

function readFlag(): boolean {
  try {
    return localStorage.getItem(REMINDER_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Notificação da versão web. No Android só funciona através do service worker. */
async function showWebNotification(body: string): Promise<boolean> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const options = { body, icon: '/pwa-192x192.png', tag: 'qg-prf-taf-reminder' };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(REMINDER_TITLE, options);
    else new Notification(REMINDER_TITLE, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Lembrete no horário de treino. No APK as próximas duas semanas ficam agendadas no
 * sistema e avisam com o app fechado; na web o aviso só sai com a página aberta.
 */
export function useTrainingReminders(
  startMin: number,
  todayWorkoutTitle: string | null,
  isDoneToday: boolean,
  weeklyPlan: PlannedDaySlot[],
  todayDayKey: string
) {
  const isSupported = isNative || (typeof window !== 'undefined' && 'Notification' in window);
  const [enabled, setEnabled] = useState(readFlag);
  const [permission, setPermission] = useState<string>(() =>
    isNative ? 'default' : isSupported ? Notification.permission : 'denied'
  );

  const save = (value: boolean) => {
    setEnabled(value);
    try {
      localStorage.setItem(REMINDER_ENABLED_KEY, String(value));
    } catch {
      // Vale só até fechar o app.
    }
  };

  const toggleEnabled = async () => {
    if (!isSupported) return { ok: false, message: 'Este navegador não mostra notificações.' };
    if (enabled) {
      save(false);
      return { ok: true, message: 'Lembrete desativado.' };
    }
    const result = isNative
      ? (await LocalNotifications.requestPermissions()).display
      : await Notification.requestPermission();
    setPermission(result);
    if (result !== 'granted') {
      return { ok: false, message: 'Sem permissão para notificar. Libere nas configurações do aparelho.' };
    }
    save(true);
    return {
      ok: true,
      message: isNative ? 'Lembrete ativado nos dias de treino.' : 'Lembrete ativado. Na versão web ele só aparece com a página aberta.',
    };
  };

  const sendTestReminder = async () => {
    const body = todayWorkoutTitle ? `Hoje: ${todayWorkoutTitle}.` : 'Este é um lembrete de teste.';
    let ok = false;
    try {
      if (isNative) {
        await LocalNotifications.schedule({
          notifications: [{ id: REMINDER_BASE_ID + 99, title: REMINDER_TITLE, body, schedule: { at: new Date(Date.now() + 2000) } }],
        });
        ok = true;
      } else {
        ok = await showWebNotification(body);
      }
    } catch {
      ok = false;
    }
    return ok ? { ok, message: 'Lembrete de teste enviado.' } : { ok, message: 'O lembrete não pôde ser enviado neste aparelho.' };
  };

  // APK: agenda os próximos dias no sistema.
  const planKey = weeklyPlan.map((s) => `${s.dayKey}:${s.type}:${s.title}`).join('|');
  useEffect(() => {
    if (!isNative) return;
    const reschedule = async () => {
      await LocalNotifications.cancel({
        notifications: Array.from({ length: REMINDER_DAYS }, (_, i) => ({ id: REMINDER_BASE_ID + i })),
      });
      if (!enabled) return;
      const order = weeklyPlan.map((s) => s.dayKey);
      const start = order.indexOf(todayDayKey);
      const now = new Date();
      const notifications = [];
      for (let i = 0; i < REMINDER_DAYS; i++) {
        const slot = weeklyPlan[(start + i) % 7];
        if (!slot || slot.type === 'DESCANSO' || slot.type === 'CORRIDA_REAGENDADA') continue;
        if (i === 0 && isDoneToday) continue;
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, startMin);
        if (at <= now) continue;
        // Só esta semana já tem o treino exato definido.
        const known = start + i < 7;
        notifications.push({
          id: REMINDER_BASE_ID + i,
          title: REMINDER_TITLE,
          body: known ? `Hoje: ${slot.title}.` : 'Abra o app para ver o treino de hoje.',
          schedule: { at, allowWhileIdle: true },
        });
      }
      if (notifications.length) await LocalNotifications.schedule({ notifications });
    };
    reschedule().catch(() => undefined);
  }, [enabled, isDoneToday, planKey, startMin, todayDayKey]);

  // Web: confere a cada minuto enquanto a página está aberta.
  useEffect(() => {
    if (isNative || !enabled || permission !== 'granted' || isDoneToday || !todayWorkoutTitle) return;
    const check = async () => {
      const now = new Date();
      const today = formatLocalIsoDate(now);
      const minute = now.getHours() * 60 + now.getMinutes();
      if (minute < startMin || minute > startMin + 30) return;
      try {
        if (localStorage.getItem(REMINDER_LAST_FIRED_KEY) === today) return;
        if (await showWebNotification(`Hoje: ${todayWorkoutTitle}.`)) {
          localStorage.setItem(REMINDER_LAST_FIRED_KEY, today);
        }
      } catch {
        // Tenta de novo no próximo minuto.
      }
    };
    void check();
    const id = window.setInterval(() => void check(), 60_000);
    return () => window.clearInterval(id);
  }, [enabled, isDoneToday, permission, startMin, todayWorkoutTitle]);

  return { isSupported, permission, enabled, toggleEnabled, sendTestReminder };
}
