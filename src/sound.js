// All sound is made here, from noise and simple tones. There are no recordings.
// `ctx` is an AudioContext, or an OfflineAudioContext when a sound is tested.

// Attack frequency, end frequency, duration and weight of the heel strike.
const soles = {
  asphalt: [940, 340, 0.095, 1], paving: [1550, 520, 0.085, 1.15], stone: [2050, 690, 0.09, 1.2],
  gravel: [3200, 850, 0.19, 0.7], grass: [680, 260, 0.18, 0.5], snow: [1750, 400, 0.23, 0.45],
  metal: [3000, 780, 0.1, 1], wood: [760, 260, 0.105, 1.3], water: [630, 1850, 0.21, 0.4],
};

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 0.7;
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; this.out.connect(press); press.connect(ctx.destination);
    const n = ctx.sampleRate * 2, b = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // The tunnel answers: an echo that dies out in a second and a half.
    const m = Math.floor(ctx.sampleRate * 1.6), hall = ctx.createBuffer(2, m, ctx.sampleRate); for (const c of [0, 1]) { const q = hall.getChannelData(c); for (let i = 0; i < m; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / m) ** 3.2; }
    this.echo = ctx.createConvolver(); this.echo.buffer = hall; this.wet = ctx.createGain(); this.wet.gain.value = 0; this.echo.connect(this.wet); this.wet.connect(this.out);
    this.dry = ctx.createGain(); this.dry.gain.value = 3; this.dry.connect(this.out); this.dry.connect(this.echo);
    const delay = ctx.createDelay(); delay.delayTime.value = 0.067;
    this.bounce = ctx.createGain(); this.bounce.gain.value = 0; this.dry.connect(delay); delay.connect(this.bounce); this.bounce.connect(this.out);
    this.wind = this.bed(this.hiss(true), 'lowpass', 260, 0.6); this.low = this.bed(this.hiss(true), 'lowpass', 90, 0.8); this.rain = this.bed(this.hiss(true), 'bandpass', 2600, 0.35);
    const hum = ctx.createGain(); for (const [f, v] of [[100, 0.5], [200, 0.32], [300, 0.2], [500, 0.08], [700, 0.04]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(hum); o.start(); }
    this.hum = this.local(hum, 420);
    this.transformer = this.local(hum, 150);
    this.rail = this.local(this.hiss(true), 125);
    this.roof = this.local(this.hiss(true), 3800);
    this.breath = this.bed(this.hiss(true), 'bandpass', 810, 0.7);
    this.rattle = 0;
  }
  local(source, hz) {
    const gain = this.bed(source, 'bandpass', hz, 0.65), filter = this.ctx.createBiquadFilter(), pan = this.place([0, 0, 0]);
    gain.disconnect(); gain.connect(filter); filter.connect(pan);
    return { gain, filter, pan };
  }
  locate({ gain, filter, pan }, at, volume, blocked) {
    this.level(gain, at ? volume * (blocked ? 0.32 : 1) : 0, 0.12);
    if (!at) return;
    filter.frequency.setTargetAtTime(blocked ? 280 : 12000, this.ctx.currentTime, 0.12);
    if (pan.positionX) [pan.positionX, pan.positionY, pan.positionZ].forEach((a, i) => a.setTargetAtTime(at[i], this.ctx.currentTime, 0.04));
    else pan.setPosition(...at);
  }
  hiss(loop = false, at = 0) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = loop; s.start(at, Math.random()); return s; }
  bed(source, type, f, q) { const w = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); w.type = type; w.frequency.value = f; w.Q.value = q; g.gain.value = 0; source.connect(w); w.connect(g); g.connect(this.out); return g; }
  level(bed, v, slow = 0.4) { bed.gain.setTargetAtTime(v, this.ctx.currentTime, slow); }
  // Where a sound comes from, or right here.
  place(at) { if (!at) return this.dry; const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 5; p.rolloffFactor = 1; if (p.positionX) { p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2]; } else p.setPosition(...at); p.connect(this.dry); return p; }
  // One puff of noise: from f0 to f1 hertz, `long` seconds, starting after `wait`.
  puff({ f0, f1 = f0, q = 1, long, loud, wait = 0, rise = 0.004, type = 'bandpass', at = null }) {
    const t = this.ctx.currentTime + wait, s = this.hiss(true, t), w = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); w.type = type; w.Q.value = q; w.frequency.setValueAtTime(f0, t); w.frequency.exponentialRampToValueAtTime(f1, t + long);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + long); s.connect(w); w.connect(g); g.connect(this.place(at)); s.stop(t + long + 0.05);
  }
  tone({ f0, f1 = f0, long, loud, wait = 0, rise = 0.004, type = 'sine', at = null }) {
    const t = this.ctx.currentTime + wait, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + long);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g); g.connect(this.place(at)); o.start(t); o.stop(t + long + 0.05);
  }
  listen([x, y, z], yaw) {
    const l = this.ctx.listener, set = (p, v) => (p ? p.setTargetAtTime(v, this.ctx.currentTime, 0.02) : null);
    if (l.positionX) { set(l.positionX, x); set(l.positionY, y); set(l.positionZ, z); set(l.forwardX, -Math.sin(yaw)); set(l.forwardZ, -Math.cos(yaw)); set(l.forwardY, 0); } else { l.setPosition(x, y, z); l.setOrientation(-Math.sin(yaw), 0, -Math.cos(yaw), 0, 1, 0); }
  }
  mood({ night, indoors, rain, wind, sheltered, court, tunnel, effort }) {
    this.level(this.wind, indoors ? 0.02 : Math.max(0.03, 0.1 + night * 0.07 + (wind - 4) * 0.018) * (1 - 0.55 * court));
    this.level(this.rain, rain * (indoors ? 0.02 : sheltered ? 0.045 : 0.14));
    this.level(this.low, indoors ? 0.12 : 0.05);
    this.level(this.wet, tunnel ? 0.54 : indoors ? 0.23 : 0.025 + court * 0.09, 0.2);
    this.level(this.bounce, tunnel ? 0.22 : indoors ? 0.11 : court * 0.16, 0.18);
    this.level(this.breath, effort * effort * (0.046 + 0.035 * Math.sin(this.ctx.currentTime * 3.4)), 0.08);
  }

  step(surface, running, wet, snow) {
    const floor = snow > 0.35 && surface !== 'water' ? 'snow' : surface;
    const [f0, f1, long, weight] = soles[floor], v = (0.85 + Math.random() * 0.3) * (running ? 1.45 : 1);
    this.puff({ f0: f0 * (0.92 + Math.random() * 0.16), f1, q: 0.8, long, loud: 0.21 * v });
    this.tone({ f0: running ? 145 : 115, f1: 58, long: 0.09, loud: 0.1 * v * weight });
    if (floor === 'metal' || floor === 'wood') this.tone({ f0: floor === 'metal' ? 770 : 185, long: 0.24, loud: 0.05 * v });
    if (floor === 'gravel' || floor === 'snow' || floor === 'grass') {
      for (let i = 0; i < 5; i++) this.puff({ f0: f0 * (0.7 + Math.random()), long: long * 0.36, wait: Math.random() * 0.11, loud: 0.085 * v });
    } else if (wet > 0.1 || floor === 'water') {
      this.puff({ f0: 850, f1: 4100, long: 0.19, rise: 0.026, wait: 0.025, loud: v * (floor === 'water' ? 0.35 : wet * 0.14) });
    }
  }

  // After a flash: a crack if it was close, and a long roll.
  thunder(wait, loud, indoors) { const v = loud * (indoors ? 0.5 : 1); if (loud > 0.7) this.puff({ f0: 1400, f1: 300, q: 0.6, long: 0.5, loud: 0.5 * v, wait }); for (const [w, l] of [[0, 1], [0.7, 0.7], [1.6, 0.5]]) this.puff({ f0: 150, f1: 45, q: 0.7, long: 2.6 + Math.random() * 1.5, loud: 1.3 * v * l, wait: wait + w + Math.random() * 0.3, rise: 0.12, type: 'lowpass' }); }
  tubeOut(at) { this.puff({ f0: 3600, f1: 1800, q: 3, long: 0.06, loud: 2, at }); this.tone({ f0: 1900, f1: 1500, long: 0.5, loud: 0.2, at }); }
  tubeOn(at) { for (const w of [0, 0.13, 0.3]) this.tone({ f0: 2300, f1: 2050, long: 0.09, loud: 0.1, wait: w, at }); }
  train() { this.puff({ f0: 60, f1: 85, q: 0.7, long: 6.5, loud: 1.5, rise: 2.6, type: 'lowpass' }); for (let n = 0; n < 14; n++) for (const d of [0, 0.13]) this.puff({ f0: 240, f1: 110, q: 1.2, long: 0.16, loud: 0.34 * Math.sin((n + 1) / 15 * Math.PI), wait: 0.6 + n * 0.38 + d }); }      // over your head
}
