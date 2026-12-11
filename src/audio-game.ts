import { initAudio, sfx, tone, noise, mtof } from './audio';

// Original slow harbour loop: open minor chords with a far-off bell.
initAudio('sea-battle', {
  bpm: 66,
  chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 52, 55, 59], [43, 50, 55, 57]],
  lead: [[0, 0, 0, 76, 0, 0, 0, 0], [0, 0, 72, 0, 0, 0, 69, 0], [0, 0, 0, 0, 79, 0, 0, 0], [0, 74, 0, 0, 0, 71, 0, 0]],
  wave: 'sine',
  vol: 0.22,
});
export type Fx = 'launch' | 'miss' | 'hit' | 'sunk' | 'win' | 'lose' | 'place' | 'rotate' | 'illegal' | 'click';
export function play(k: Fx) {
  sfx(t => {
    switch (k) {
      case 'launch': tone(t, 900, 0.05, 0.28, 'sine', 240); break;
      case 'miss': noise(t, 0.16, 0.28, 700); noise(t + 0.05, 0.08, 0.35, 2400); tone(t, 260, 0.08, 0.2, 'sine', 90); break;
      case 'hit': noise(t, 0.4, 0.3, 240); noise(t, 0.18, 0.12, 1800); tone(t, 130, 0.3, 0.35, 'triangle', 38); break;
      case 'sunk':
        noise(t, 0.45, 0.5, 180); tone(t, 110, 0.3, 0.6, 'triangle', 30);
        noise(t + 0.22, 0.3, 0.35, 320); tone(t + 0.3, 220, 0.1, 1.1, 'sawtooth', 45);
        [0.55, 0.72, 0.86].forEach(d => tone(t + d, 380 + d * 300, 0.05, 0.12, 'sine', 900));
        break;
      case 'win': [69, 72, 76, 81, 84].forEach((m, i) => tone(t + i * 0.11, mtof(m), 0.1, 0.7, 'triangle')); break;
      case 'lose': [64, 60, 57, 52].forEach((m, i) => tone(t + i * 0.18, mtof(m), 0.09, 0.6, 'triangle')); break;
      case 'place': tone(t, 190, 0.13, 0.09, 'triangle', 110); noise(t, 0.04, 0.06, 900); break;
      case 'rotate': tone(t, 420, 0.07, 0.09, 'triangle', 640); break;
      case 'illegal': tone(t, 130, 0.08, 0.12, 'square'); break;
      case 'click': tone(t, 880, 0.05, 0.05, 'sine'); break;
    }
  });
}
export { unlock, getPrefs, setMusic, setSfx } from './audio';
