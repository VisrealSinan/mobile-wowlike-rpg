type SfxKind =
  | 'hit'
  | 'crit'
  | 'cast'
  | 'heal'
  | 'interrupt'
  | 'loot'
  | 'levelup'
  | 'quest'
  | 'coin'
  | 'death';

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  endFreq?: number,
  delay = 0
): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(kind: SfxKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'hit':
        playTone(180, 0.08, 'triangle', 0.08, 70);
        break;
      case 'crit':
        playTone(320, 0.12, 'sawtooth', 0.1, 140);
        playTone(540, 0.14, 'triangle', 0.08, 680, 0.03);
        break;
      case 'cast':
        playTone(380, 0.14, 'sine', 0.07, 620);
        break;
      case 'heal':
        playTone(523, 0.16, 'sine', 0.08, 659);
        playTone(659, 0.2, 'sine', 0.07, 784, 0.07);
        break;
      case 'interrupt':
        playTone(640, 0.09, 'square', 0.08, 220);
        playTone(880, 0.12, 'triangle', 0.07, 1100, 0.05);
        break;
      case 'loot':
        playTone(587, 0.12, 'triangle', 0.09, 784);
        playTone(880, 0.18, 'sine', 0.08, 1174, 0.06);
        break;
      case 'coin':
        playTone(1200, 0.08, 'sine', 0.06, 1650);
        playTone(1650, 0.12, 'sine', 0.05, 1800, 0.04);
        break;
      case 'quest':
        playTone(440, 0.15, 'triangle', 0.09);
        playTone(554, 0.15, 'triangle', 0.09, undefined, 0.1);
        playTone(659, 0.28, 'triangle', 0.1, undefined, 0.2);
        break;
      case 'levelup':
        [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
          playTone(f, 0.34, 'triangle', 0.11, f * 1.01, idx * 0.09);
        });
        break;
      case 'death':
        playTone(260, 0.25, 'sawtooth', 0.07, 110);
        playTone(170, 0.35, 'triangle', 0.07, 75, 0.16);
        break;
    }
  } catch {
    // Ignore audio context autoplay errors
  }
}
