export class SafariAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorSub: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private muted = false;
  private lastChargeTick = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Electric motor hum (subtle pitched whine)
      this.motorOsc = this.ctx.createOscillator();
      this.motorSub = this.ctx.createOscillator();
      this.motorGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;

      this.motorOsc.type = 'triangle';
      this.motorOsc.frequency.value = 88;
      this.motorSub.type = 'sine';
      this.motorSub.frequency.value = 176;
      this.motorGain.gain.value = 0.0;

      this.motorOsc.connect(filter);
      this.motorSub.connect(filter);
      filter.connect(this.motorGain);
      this.motorGain.connect(this.masterGain);

      this.motorOsc.start();
      this.motorSub.start();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  updateMotor(speedAbsMs: number, active: boolean): void {
    if (!this.ctx || !this.motorOsc || !this.motorSub || !this.motorGain) return;
    const t = this.ctx.currentTime;
    const ratio = Math.min(1, speedAbsMs / 10.6);
    const baseFreq = 78 + ratio * 235;
    this.motorOsc.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.motorSub.frequency.setTargetAtTime(baseFreq * 2.02, t, 0.06);
    const vol = active && speedAbsMs > 0.25 ? 0.03 + ratio * 0.065 : 0;
    this.motorGain.gain.setTargetAtTime(vol, t, 0.08);
  }

  /** Classic Nepali City Safari double-beep horn */
  playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    for (const offset of [0, 0.16]) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(485, t + offset);
      osc2.frequency.setValueAtTime(610, t + offset);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(0.28, t + offset + 0.015);
      gain.gain.setValueAtTime(0.24, t + offset + 0.085);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.125);
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc1.start(t + offset);
      osc2.start(t + offset);
      osc1.stop(t + offset + 0.14);
      osc2.stop(t + offset + 0.14);
    }
  }

  playRideRequest(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(784, t, 0.11, 0.16, 'sine');
    this.tone(1046.5, t + 0.1, 0.18, 0.18, 'sine');
  }

  playPickup(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(523.25, t, 0.12, 0.18, 'triangle');
    this.tone(659.25, t + 0.09, 0.12, 0.18, 'triangle');
    this.tone(783.99, t + 0.18, 0.22, 0.2, 'triangle');
  }

  playDiscovery(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(659.25, t, 0.14, 0.15, 'sine');
    this.tone(880, t + 0.11, 0.16, 0.16, 'sine');
    this.tone(1174.66, t + 0.22, 0.3, 0.18, 'sine');
  }

  /** Cash-register style cheerful fare sound */
  playFareComplete(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(1046.5, t, 0.09, 0.18, 'sine');
    this.tone(1318.5, t + 0.08, 0.09, 0.18, 'sine');
    this.tone(1568, t + 0.16, 0.12, 0.2, 'sine');
    this.tone(2093, t + 0.24, 0.36, 0.22, 'triangle');
  }

  playChargeHum(progress: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = performance.now();
    if (now - this.lastChargeTick < 220) return;
    this.lastChargeTick = now;
    const t = this.ctx.currentTime;
    const freq = 260 + progress * 440;
    this.tone(freq, t, 0.18, 0.09, 'sine');
  }

  playChargeComplete(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(587.3, t, 0.12, 0.18, 'triangle');
    this.tone(880, t + 0.1, 0.26, 0.2, 'triangle');
  }

  private tone(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
