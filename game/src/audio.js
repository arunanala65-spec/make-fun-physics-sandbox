// TumbleWorks sound: every effect is synthesised with WebAudio — thuds whose
// pitch follows impact weight, a noise-burst boom, UI clicks and a success
// arpeggio. No audio files, no network. Silent until the first user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return false;
      this.ctx = new AudioCtor();
      return true;
    } catch {
      return false;
    }
  }

  tone(freq, duration, type = 'sine', gain = 0.12, slideTo = null) {
    if (!this.enabled || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + duration);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  noise(duration, gain = 0.2, filterFreq = 800) {
    if (!this.enabled || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(filter).connect(amp).connect(this.ctx.destination);
    source.start(t);
  }

  thud(speed, mass) {
    const weight = Math.min(1, mass / 12);
    const freq = 140 - weight * 70 + Math.random() * 20;
    this.tone(freq, 0.12, 'sine', Math.min(0.22, 0.05 + speed * 0.0004), freq * 0.5);
    if (speed > 420) this.noise(0.09, 0.08, 600);
  }

  boom() {
    this.noise(0.55, 0.4, 420);
    this.tone(90, 0.5, 'sine', 0.3, 32);
  }

  click() { this.tone(660, 0.05, 'square', 0.05); }
  place() { this.tone(320, 0.07, 'triangle', 0.09, 210); }
  snap() { this.noise(0.06, 0.12, 1800); }
  launch() { this.tone(180, 0.28, 'sawtooth', 0.08, 720); }
  success() {
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 0.22, 'triangle', 0.12), i * 110);
    });
  }
}
