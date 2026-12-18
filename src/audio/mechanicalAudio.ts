// compound-microscope-3d/src/audio/mechanicalAudio.ts

/**
 * Quiet, physically inspired procedural mechanical sound synthesizer using Web Audio API.
 * Produces crisp turret ball-detent clicks, subtle fine-focus ticks, and power rocker snaps.
 */
export class MechanicalAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private lastTickTime = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.08);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.16));
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  /**
   * Precision steel ball bearing seating into bronze 90-degree V-groove detent.
   */
  public playDetentClick(intensity = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.25, intensity)) * 0.22;

    // 1) Crisp metallic contact transient (high-band filtered micro-burst)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(3400, now);
    band.Q.setValueAtTime(3.2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vol * 0.85, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.03);

    // 2) Short precision brass/steel ring (very subtle, rapidly damped)
    const ring = ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(2480, now);
    ring.frequency.exponentialRampToValueAtTime(1650, now + 0.018);

    const ringGain = ctx.createGain();
    ringGain.gain.setValueAtTime(vol * 0.28, now);
    ringGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.024);

    ring.connect(ringGain);
    ringGain.connect(ctx.destination);
    ring.start(now);
    ring.stop(now + 0.028);

    // 3) Damped solid turret body thud
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(220, now);
    body.frequency.exponentialRampToValueAtTime(92, now + 0.032);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(vol * 0.48, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);

    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.042);
  }

  /**
   * Whisper-quiet fine graduation tick for diopter or micrometer steps.
   */
  public playMicroTick(pitchHz = 1850, gainScale = 0.06): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastTickTime < 0.032) return;
    this.lastTickTime = now;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitchHz, now);
    osc.frequency.exponentialRampToValueAtTime(pitchHz * 0.55, now + 0.012);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainScale, now);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.015);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  /**
   * Tactile rocker power switch snap.
   */
  public playSwitchClick(on: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 980 : 720, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 380 : 260, now + 0.016);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.022);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.025);
  }
}
