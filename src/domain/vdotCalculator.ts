import type { VdotPaces } from './types';

export const VDOT_MIN = 20;
export const VDOT_MAX = 65;

export function clampVdot(value: number): number {
  if (!Number.isFinite(value)) return 34;
  return Math.min(VDOT_MAX, Math.max(VDOT_MIN, Math.round(value)));
}

export function calculateVdot(distanceMeters: number, timeSeconds: number): number {
  if (!(distanceMeters > 0) || !(timeSeconds > 0)) return 34;
  const timeMin = timeSeconds / 60;
  const velocity = distanceMeters / timeMin;
  const vo2 = -4.6 + 0.182258 * velocity + 0.000104 * velocity * velocity;
  const fraction =
    0.8 +
    0.1894393 * Math.exp(-0.012778 * timeMin) +
    0.2989558 * Math.exp(-0.1932605 * timeMin);
  return Math.min(85, Math.max(VDOT_MIN, vo2 / fraction));
}

/** Confere se um teste de corrida faz sentido. Devolve o erro ou null. */
export function validateRunTest(distanceMeters: number, timeSeconds: number): string | null {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 800 || distanceMeters > 42200) {
    return 'Informe a distância em metros, entre 800 e 42200.';
  }
  if (!Number.isFinite(timeSeconds) || timeSeconds < 120 || timeSeconds > 6 * 3600) {
    return 'Informe o tempo do teste (mínimo de 2 minutos).';
  }
  const secPerKm = timeSeconds / (distanceMeters / 1000);
  if (secPerKm < 140) return 'Ritmo rápido demais para ser real. Confira distância e tempo.';
  if (secPerKm > 900) return 'Ritmo de caminhada. Confira distância e tempo.';
  return null;
}

function paceForFraction(vdot: number, fraction: number): number {
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.6 + vdot * fraction);
  const velocity = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  return 60000 / velocity;
}

/** Ritmo de maratona previsto (s/km), achado por busca na própria fórmula do VDOT. */
function marathonPace(vdot: number): number {
  let fast = 6000;
  let slow = 40000;
  while (slow - fast > 0.5) {
    const mid = (fast + slow) / 2;
    if (calculateVdot(42195, mid) > vdot) fast = mid;
    else slow = mid;
  }
  return fast / 42.195;
}

type Zone = 'E_FAST' | 'E_SLOW' | 'M' | 'T' | 'I' | 'R';

/**
 * Ritmo de cada zona em s/km. As frações foram ajustadas à calculadora oficial V.O2.
 * Abaixo de VDOT 39 a calculadora usa um VDOT corrigido (2/3 do valor + 13).
 */
export function zonePace(zone: Zone, vdot: number): number {
  const corrected = vdot < 39 ? (vdot * 2) / 3 + 13 : vdot;
  const middle = (corrected + vdot) / 2;
  switch (zone) {
    case 'E_FAST':
      return paceForFraction(corrected, 0.7);
    case 'E_SLOW':
      return paceForFraction(corrected, 0.62);
    case 'M':
      return marathonPace(vdot);
    case 'T':
      return paceForFraction(middle, 0.88);
    case 'I':
      return paceForFraction(corrected, 0.975);
    default:
      // Em VDOT muito baixo as duas curvas se cruzam; o tiro curto nunca é mais lento que o longo.
      return Math.min(paceForFraction(middle, 1.06), paceForFraction(corrected, 0.975) * 0.98);
  }
}

export function secondsForDistance(meters: number, zone: Zone, vdot: number): number {
  return Math.round((zonePace(zone, clampVdot(vdot)) * meters) / 1000);
}

export function formatSec(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function pacesForVdot(rawVdot: number): VdotPaces {
  const vdot = clampVdot(rawVdot);
  const easyFastSec = Math.round(zonePace('E_FAST', vdot));
  const easySlowSec = Math.round(zonePace('E_SLOW', vdot));
  const rep = (m: number) => formatSec(secondsForDistance(m, 'R', vdot));
  return {
    vdot,
    easyFastSec,
    easySlowSec,
    easyRange: `${formatSec(easyFastSec)}–${formatSec(easySlowSec)}/km`,
    moderateRange: `${formatSec(zonePace('M', vdot))}/km`,
    rep200: rep(200),
    rep300: rep(300),
    rep400: rep(400),
    rep600: rep(600),
    interval800: formatSec(secondsForDistance(800, 'I', vdot)),
    thresholdMile: formatSec(secondsForDistance(1609.34, 'T', vdot)),
    thresholdKm: `${formatSec(zonePace('T', vdot))}/km`,
  };
}
