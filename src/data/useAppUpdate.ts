import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { readRelease, type AppUpdate } from '../domain/appVersion';
import { isNative } from './native';

const LATEST_URL = 'https://api.github.com/repos/blk002/qg-prf-taf-app/releases/latest';
const RECHECK_MS = 6 * 60 * 60 * 1000;

/** Procura versão nova ao abrir o app e ao voltar para ele, no máximo a cada 6 horas. */
export function useAppUpdate() {
  const [installed, setInstalled] = useState<string | null>(null);
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const lastCheck = useRef(0);

  const check = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const info = await CapacitorApp.getInfo();
      setInstalled(info.version);
      const response = await fetch(LATEST_URL, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(String(response.status));
      const found = readRelease(await response.json(), Number(info.build));
      lastCheck.current = Date.now();
      setUpdate(found);
      return {
        ok: true,
        message: found ? `Versão ${found.version} disponível.` : 'Você já está na versão mais nova.',
      };
    } catch {
      return { ok: false, message: 'Não deu para procurar atualização. Confira a internet e tente de novo.' };
    }
  }, []);

  useEffect(() => {
    if (!isNative) return;
    void check();
    const listener = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive && Date.now() - lastCheck.current > RECHECK_MS) void check();
    });
    return () => void listener.then((l) => l.remove());
  }, [check]);

  /** Abre o APK no navegador do aparelho, que baixa e oferece a instalação. */
  const download = useCallback(() => {
    if (update) window.open(update.url, '_blank');
  }, [update]);

  return { installed, update, check, download };
}
