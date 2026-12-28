import { isNative, nativeSpeak, nativeStopSpeaking } from './native';

export function speakPtBr(text: string): void {
  if (isNative) {
    nativeSpeak(text);
    return;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Navegador sem voz: o bipe e a vibração continuam avisando.
  }
}

export function stopSpeaking(): void {
  if (isNative) {
    nativeStopSpeaking();
    return;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // Nada tocando.
  }
}

// Um único contexto de áudio: criar um por bipe estoura o limite do navegador.
let audioCtx: AudioContext | null = null;

/** Libera o áudio. Precisa ser chamada dentro de um toque do usuário. */
export function unlockAudio(): void {
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    // Sem áudio neste aparelho.
  }
}

export function notifyStepAlert(): void {
  try {
    navigator.vibrate?.([250, 100, 250]);
  } catch {
    // Aparelho sem vibração.
  }
  unlockAudio();
  if (!audioCtx) return;
  try {
    [0, 0.28].forEach((offset) => {
      const start = audioCtx!.currentTime + offset;
      const osc = audioCtx!.createOscillator();
      const gain = audioCtx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, start);
      gain.gain.setValueAtTime(0.35, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(audioCtx!.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // Áudio bloqueado até o primeiro toque.
  }
}
