import { useEffect, useState } from 'react';

const SOUND_PREF_KEY = 'meci_sound_enabled';
const SOUND_EVENT = 'meci-sound-pref-changed';
const HAPTIC_PREF_KEY = 'meci_haptic_enabled';
const HAPTIC_EVENT = 'meci-haptic-pref-changed';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }

  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }

  return sharedAudioCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage restrictions
  }
  window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: enabled }));
}

export function useSoundEnabled(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setEnabledState(typeof detail === 'boolean' ? detail : isSoundEnabled());
    };
    window.addEventListener(SOUND_EVENT, handler);
    return () => window.removeEventListener(SOUND_EVENT, handler);
  }, []);

  const update = (next: boolean) => {
    setSoundEnabled(next);
    setEnabledState(next);
  };

  return [enabled, update];
}

export function isHapticEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(HAPTIC_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setHapticEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HAPTIC_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage restrictions
  }
  window.dispatchEvent(new CustomEvent(HAPTIC_EVENT, { detail: enabled }));
}

export function useHapticEnabled(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() => isHapticEnabled());

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setEnabledState(typeof detail === 'boolean' ? detail : isHapticEnabled());
    };
    window.addEventListener(HAPTIC_EVENT, handler);
    return () => window.removeEventListener(HAPTIC_EVENT, handler);
  }, []);

  const update = (next: boolean) => {
    setHapticEnabled(next);
    setEnabledState(next);
  };

  return [enabled, update];
}

export function triggerHaptic(pattern: number | number[], force = false): void {
  if (typeof navigator === 'undefined') return;
  if (!force && !isHapticEnabled()) return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore browsers where Vibration API is restricted
  }
}

interface ToneNote {
  freq: number;
  startOffsetSec: number;
  durationSec: number;
  type?: OscillatorType;
  peakGain?: number;
  slideToFreq?: number;
}

function playSequence(notes: ToneNote[]): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const baseTime = ctx.currentTime + 0.01;

  for (const note of notes) {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? 'triangle';
      const start = baseTime + note.startOffsetSec;
      const end = start + note.durationSec;
      const peak = note.peakGain ?? 0.14;

      osc.frequency.setValueAtTime(note.freq, start);
      if (note.slideToFreq) {
        osc.frequency.exponentialRampToValueAtTime(note.slideToFreq, end);
      }

      // Warm ADSR envelope preventing audio clicks/pops
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    } catch {
      // ignore oscillator scheduling issues
    }
  }
}

/** Crisp tactile click when tapping an MCQ option or poll option */
export function playOptionSelect(): void {
  triggerHaptic(12);
  playSequence([
    { freq: 523.25, slideToFreq: 659.25, startOffsetSec: 0, durationSec: 0.075, type: 'sine', peakGain: 0.1 },
  ]);
}

/** Uplifting two-note chime when locking in / submitting a question answer */
export function playQuestionSubmit(): void {
  triggerHaptic([16, 26, 22]);
  playSequence([
    { freq: 523.25, startOffsetSec: 0, durationSec: 0.11, type: 'triangle', peakGain: 0.12 },
    { freq: 783.99, startOffsetSec: 0.075, durationSec: 0.18, type: 'triangle', peakGain: 0.14 },
  ]);
}

/** Celebratory ascending major-triad sparkle arpeggio for a correct answer */
export function playCorrectAnswer(): void {
  triggerHaptic([24, 38, 32, 34, 55]);
  playSequence([
    { freq: 523.25, startOffsetSec: 0, durationSec: 0.14, type: 'triangle', peakGain: 0.13 }, // C5
    { freq: 659.25, startOffsetSec: 0.07, durationSec: 0.15, type: 'triangle', peakGain: 0.14 }, // E5
    { freq: 783.99, startOffsetSec: 0.14, durationSec: 0.17, type: 'triangle', peakGain: 0.15 }, // G5
    { freq: 1046.5, startOffsetSec: 0.21, durationSec: 0.34, type: 'sine', peakGain: 0.16 }, // C6
    { freq: 1318.5, startOffsetSec: 0.27, durationSec: 0.3, type: 'sine', peakGain: 0.08 }, // E6 shimmer
  ]);
}

/** Gentle, encouraging soft descending cue when an answer is incorrect */
export function playIncorrectAnswer(): void {
  triggerHaptic([32, 30, 32]);
  playSequence([
    { freq: 349.23, startOffsetSec: 0, durationSec: 0.14, type: 'sine', peakGain: 0.1 }, // F4
    { freq: 293.66, startOffsetSec: 0.11, durationSec: 0.22, type: 'sine', peakGain: 0.09 }, // D4
  ]);
}

/** Confident completion chime when submitting the full quiz */
export function playQuizSubmitted(): void {
  triggerHaptic([22, 34, 30, 34, 60]);
  playSequence([
    { freq: 392.0, startOffsetSec: 0, durationSec: 0.13, type: 'triangle', peakGain: 0.13 }, // G4
    { freq: 523.25, startOffsetSec: 0.08, durationSec: 0.14, type: 'triangle', peakGain: 0.14 }, // C5
    { freq: 659.25, startOffsetSec: 0.16, durationSec: 0.16, type: 'triangle', peakGain: 0.15 }, // E5
    { freq: 783.99, startOffsetSec: 0.24, durationSec: 0.32, type: 'sine', peakGain: 0.16 }, // G5
  ]);
}

/** Triumphant victory fanfare for high quiz scores and certificate downloads */
export function playCelebrationFanfare(): void {
  triggerHaptic([30, 42, 30, 42, 85]);
  playSequence([
    { freq: 523.25, startOffsetSec: 0, durationSec: 0.15, type: 'triangle', peakGain: 0.13 }, // C5
    { freq: 659.25, startOffsetSec: 0.09, durationSec: 0.15, type: 'triangle', peakGain: 0.14 }, // E5
    { freq: 783.99, startOffsetSec: 0.18, durationSec: 0.18, type: 'triangle', peakGain: 0.15 }, // G5
    { freq: 1046.5, startOffsetSec: 0.28, durationSec: 0.48, type: 'triangle', peakGain: 0.16 }, // C6
    { freq: 783.99, startOffsetSec: 0.28, durationSec: 0.45, type: 'sine', peakGain: 0.09 }, // G5 harmony
    { freq: 1318.5, startOffsetSec: 0.36, durationSec: 0.44, type: 'sine', peakGain: 0.1 }, // E6 sparkle
  ]);
}
