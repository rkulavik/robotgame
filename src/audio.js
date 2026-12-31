// Procedural Web Audio API synthesizer — zero external audio files required

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastStepTime = 0;
    this.lastWarnTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _noiseBuffer(duration = 0.25) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playStep(heavy = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStepTime < 0.26) return;
    this.lastStepTime = now;

    // Metallic floor tap
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = heavy ? 85 : 130;
    osc.frequency.setValueAtTime(base + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.08);
    gain.gain.setValueAtTime(heavy ? 0.14 : 0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playAnchorLock() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Pneumatic hiss (pin firing + rubber collar inflating)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.28);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.24);
    filter.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    noise.connect(filter).connect(nGain).connect(this.ctx.destination);
    noise.start(now);

    // 2. Heavy steel pin clunk
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    gain.gain.setValueAtTime(0.16, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now + 0.05);
    osc.stop(now + 0.25);

    // 3. Confirmation lock tone (emerald lock-in chime)
    const tone = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(520, now + 0.14);
    tone.frequency.setValueAtTime(780, now + 0.21);
    tGain.gain.setValueAtTime(0.09, now + 0.14);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    tone.connect(tGain).connect(this.ctx.destination);
    tone.start(now + 0.14);
    tone.stop(now + 0.38);
  }

  playAnchorUnlock() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Pressure release whoosh
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(900, now + 0.18);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(filter).connect(nGain).connect(this.ctx.destination);
    noise.start(now);

    // Retract chirp
    const tone = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(600, now);
    tone.frequency.exponentialRampToValueAtTime(300, now + 0.16);
    tGain.gain.setValueAtTime(0.07, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    tone.connect(tGain).connect(this.ctx.destination);
    tone.start(now);
    tone.stop(now + 0.19);
  }

  playPickup() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.13);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 900;
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(filt).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playPlace(mass = 200) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const weight = Math.min(1, mass / 600);

    // Heavy metallic thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 - weight * 35, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.24);
    gain.gain.setValueAtTime(0.24 + weight * 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    // Crisp latch click
    const click = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    click.type = 'sine';
    click.frequency.setValueAtTime(440, now + 0.04);
    click.frequency.exponentialRampToValueAtTime(660, now + 0.09);
    cGain.gain.setValueAtTime(0.06, now + 0.04);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    click.connect(cGain).connect(this.ctx.destination);
    click.start(now + 0.04);
    click.stop(now + 0.13);
  }

  playRotate() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playError() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.setValueAtTime(125, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playWarning(intensity = 0.8) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const interval = intensity > 0.92 ? 0.28 : 0.55;
    if (now - this.lastWarnTime < interval) return;
    this.lastWarnTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(intensity > 0.92 ? 780 : 540, now);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playTopple() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Big metal crash noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.7);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1200, now);
    filt.frequency.exponentialRampToValueAtTime(180, now + 0.65);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    noise.connect(filt).connect(nGain).connect(this.ctx.destination);
    noise.start(now);

    // Deep impact boom
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.62);

    // Power-down whine
    const down = this.ctx.createOscillator();
    const dGain = this.ctx.createGain();
    down.type = 'sine';
    down.frequency.setValueAtTime(420, now + 0.12);
    down.frequency.exponentialRampToValueAtTime(90, now + 0.72);
    dGain.gain.setValueAtTime(0.09, now + 0.12);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
    down.connect(dGain).connect(this.ctx.destination);
    down.start(now + 0.12);
    down.stop(now + 0.76);
  }

  playVictory() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  playSlipScreech() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Brief rubber squeak/grind when grommet begins sliding in the metal hole
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280 + Math.random() * 80, now);
    osc.frequency.linearRampToValueAtTime(195, now + 0.14);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 820;
    filt.Q.value = 4.2;
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(filt).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playPinPopOut() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Sharp metallic snap / yank out of floor hole!
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.18);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.2, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    noise.connect(nGain).connect(this.ctx.destination);
    noise.start(now);
  }
}

export const sound = new SoundEngine();
