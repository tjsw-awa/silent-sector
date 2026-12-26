// BlueSea 2D · procedural WebAudio sound effects (no audio assets required).
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.55;
  }

  /** Must be called from a user gesture at least once. */
  unlock() {
    if (this.muted) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : this.volume;
  }

  tone({ freq = 440, endFreq = null, duration = 0.1, type = 'square', gain = 0.2, delay = 0 }) {
    if (this.muted || !this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (endFreq != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {}
  }

  noise({ duration = 0.08, gain = 0.25, freq = 1400, q = 0.7, delay = 0 }) {
    if (this.muted || !this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t0);
    } catch {}
  }

  shoot(weaponId = 'w_pistol') {
    if (weaponId === 'w_shotgun') {
      this.noise({ duration: 0.16, gain: 0.38, freq: 620, q: 0.5 });
      this.tone({ freq: 120, endFreq: 45, duration: 0.16, type: 'sawtooth', gain: 0.25 });
    } else if (weaponId === 'w_rifle') {
      this.noise({ duration: 0.09, gain: 0.26, freq: 900, q: 0.6 });
      this.tone({ freq: 170, endFreq: 60, duration: 0.09, type: 'square', gain: 0.16 });
    } else if (weaponId === 'w_smg') {
      this.noise({ duration: 0.055, gain: 0.18, freq: 1200, q: 0.8 });
      this.tone({ freq: 220, endFreq: 90, duration: 0.05, type: 'square', gain: 0.10 });
    } else {
      this.noise({ duration: 0.07, gain: 0.20, freq: 1500, q: 0.9 });
      this.tone({ freq: 260, endFreq: 100, duration: 0.06, type: 'square', gain: 0.12 });
    }
  }

  enemyShoot() {
    this.noise({ duration: 0.06, gain: 0.10, freq: 800, q: 0.6 });
    this.tone({ freq: 150, endFreq: 70, duration: 0.06, type: 'square', gain: 0.07 });
  }

  hit() {
    this.tone({ freq: 620, endFreq: 880, duration: 0.045, type: 'square', gain: 0.13 });
  }

  crit() {
    this.tone({ freq: 880, endFreq: 1320, duration: 0.07, type: 'square', gain: 0.16 });
  }

  hurt() {
    this.noise({ duration: 0.12, gain: 0.30, freq: 260, q: 0.4 });
    this.tone({ freq: 110, endFreq: 55, duration: 0.16, type: 'sawtooth', gain: 0.22 });
  }

  reloadStart() {
    this.tone({ freq: 240, endFreq: 180, duration: 0.08, type: 'triangle', gain: 0.12 });
  }

  reloadEnd() {
    this.tone({ freq: 300, endFreq: 460, duration: 0.08, type: 'square', gain: 0.12 });
  }

  pickup() {
    this.tone({ freq: 520, endFreq: 780, duration: 0.09, type: 'triangle', gain: 0.16 });
  }

  click() {
    this.tone({ freq: 420, endFreq: 360, duration: 0.035, type: 'square', gain: 0.08 });
  }

  empty() {
    this.tone({ freq: 180, endFreq: 140, duration: 0.05, type: 'square', gain: 0.10 });
  }

  extractTick() {
    this.tone({ freq: 700, duration: 0.04, type: 'sine', gain: 0.08 });
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, duration: 0.16, type: 'triangle', gain: 0.18, delay: i * 0.11 }));
  }

  lose() {
    [330, 262, 196, 131].forEach((f, i) => this.tone({ freq: f, duration: 0.24, type: 'sawtooth', gain: 0.14, delay: i * 0.16 }));
  }
}
