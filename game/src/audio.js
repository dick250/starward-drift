// Starward Drift — tiny WebAudio synth. Every sound is made in code from
// oscillators and noise; there are no audio files in the game folder.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      return true;
    } catch {
      return false;
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, gain = 0.05) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    src.connect(amp).connect(this.ctx.destination);
    src.start(t);
  }

  scan() { this.tone(660, 0.09, 'sine', 0.06); setTimeout(() => this.tone(990, 0.12, 'sine', 0.06), 70); }
  pickup() { this.tone(523, 0.07, 'triangle', 0.07); setTimeout(() => this.tone(784, 0.1, 'triangle', 0.07), 60); }
  relic() { [392, 523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.08), i * 90)); }
  hurt() { this.noise(0.18, 0.09); this.tone(140, 0.2, 'sawtooth', 0.05, -60); }
  warp() { this.tone(220, 0.5, 'sine', 0.07, 660); this.noise(0.4, 0.03); }
  dock() { this.tone(440, 0.1, 'sine', 0.06); setTimeout(() => this.tone(440, 0.14, 'sine', 0.06), 130); }
  deny() { this.tone(180, 0.12, 'square', 0.05); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.08), i * 130)); }
}
