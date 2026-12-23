let context: AudioContext | null = null;
export function sound(kind: 'roll' | 'step' | 'win') {
  try {
    context ??= new AudioContext();
    void context.resume();
    const ctx = context;
    const notes = kind === 'win' ? [523, 659, 784, 1047] : kind === 'roll' ? [330, 440] : [660];
    notes.forEach((freq, i) => {
      const oscillator = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = ctx.currentTime + i * 0.09;
      oscillator.type = 'triangle';
      oscillator.frequency.value = freq;
      gain.gain.setValueAtTime(0.035, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(t);
      oscillator.stop(t + 0.1);
    });
  } catch {
    /* Sound is optional when the browser blocks Web Audio. */
  }
}
