class TurboSound {
  static readonly FANFARE = [523, 659, 784, 1047];
  private context: AudioContext | null = null;
  private engine: { low: OscillatorNode; high: OscillatorNode; volume: GainNode } | null = null;

  wake(): void {
    try {
      if (!this.context) this.context = new AudioContext();
      if (this.context.state === "suspended") this.context.resume();
    } catch (error) { this.context = null; }
  }

  beep(frequency: number, seconds: number, type: OscillatorType, volume: number, delay = 0): void {
    if (!this.context) return;
    const start = this.context.currentTime + delay, tone = this.context.createOscillator(), gain = this.context.createGain();
    tone.type = type; tone.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    tone.connect(gain); gain.connect(this.context.destination); tone.start(start); tone.stop(start + seconds);
  }

  fanfare(): void { TurboSound.FANFARE.forEach((frequency, i) => this.beep(frequency, 0.35, "triangle", 0.1, i * 0.13)); }

  boost(nearTopSpeed: boolean): void {
    if (nearTopSpeed) this.beep(220, 0.35, "sawtooth", 0.07);
    this.beep(660, 0.12, "sawtooth", 0.08); this.beep(990, 0.25, "sawtooth", 0.08, 0.08);
  }

  wall(): void { this.beep(80, 0.18, "square", 0.12); }

  bump(strength: number): void { this.beep(150, 0.16, "square", Math.min(0.15, 0.05 + strength * 0.01)); this.beep(70, 0.22, "sawtooth", 0.07); }

  lap(): void { this.beep(880, 0.12, "square", 0.08); this.beep(1175, 0.2, "square", 0.08, 0.12); }

  startEngine(): void {
    if (!this.context || this.engine) return;
    const low = this.context.createOscillator(), high = this.context.createOscillator(), filter = this.context.createBiquadFilter(), volume = this.context.createGain();
    low.type = "sawtooth"; high.type = "square"; filter.type = "lowpass"; filter.frequency.value = 520; volume.gain.value = 0;
    low.connect(filter); high.connect(filter); filter.connect(volume); volume.connect(this.context.destination); low.start(); high.start();
    this.engine = { low, high, volume };
  }

  engineAt(ratio: number, running: boolean): void {
    if (!this.engine || !this.context) return;
    const now = this.context.currentTime, frequency = 60 + ratio * 260;
    this.engine.low.frequency.setTargetAtTime(frequency, now, 0.06);
    this.engine.high.frequency.setTargetAtTime(frequency / 2, now, 0.06);
    this.engine.volume.gain.setTargetAtTime(running ? 0.03 + ratio * 0.03 : 0, now, 0.1);
  }
}
