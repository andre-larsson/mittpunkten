// All sound is made here, from noise and simple tones. There are no recordings.
// `ctx` is an AudioContext, or an OfflineAudioContext when a sound is tested.

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 0.7;
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; this.out.connect(press); press.connect(ctx.destination);
    const n = ctx.sampleRate * 2, b = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // The tunnel answers: an echo that dies out in a second and a half.
    const m = Math.floor(ctx.sampleRate * 1.6), hall = ctx.createBuffer(2, m, ctx.sampleRate); for (const c of [0, 1]) { const q = hall.getChannelData(c); for (let i = 0; i < m; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / m) ** 3.2; }
    this.echo = ctx.createConvolver(); this.echo.buffer = hall; this.wet = ctx.createGain(); this.wet.gain.value = 0; this.echo.connect(this.wet); this.wet.connect(this.out);
    this.dry = ctx.createGain(); this.dry.gain.value = 3; this.dry.connect(this.out); this.dry.connect(this.echo);
    this.wind = this.bed(this.hiss(true), 'lowpass', 260, 0.6); this.low = this.bed(this.hiss(true), 'lowpass', 90, 0.8); this.rain = this.bed(this.hiss(true), 'bandpass', 2600, 0.35);
    const hum = ctx.createGain(); for (const [f, v] of [[100, 0.5], [200, 0.32], [300, 0.2], [500, 0.08], [700, 0.04]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(hum); o.start(); }
    this.hum = this.bed(hum, 'bandpass', 420, 0.5);
  }
  hiss(loop = false, at = 0) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = loop; s.start(at, Math.random()); return s; }
  bed(source, type, f, q) { const w = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); w.type = type; w.frequency.value = f; w.Q.value = q; g.gain.value = 0; source.connect(w); w.connect(g); g.connect(this.out); return g; }
  level(bed, v, slow = 0.4) { bed.gain.setTargetAtTime(v, this.ctx.currentTime, slow); }
  // Where a sound comes from, or right here.
  place(at) { if (!at) return this.dry; const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 5; p.rolloffFactor = 1; p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2]; p.connect(this.dry); return p; }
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
  // Every frame: is it night, is the player indoors, how close is the nearest lamp and how hard does it rain (0 to 1), and the wind in m/s.
  mood({ night, indoors, lamp, rain = 0, wind = 4 }) { this.level(this.wind, indoors ? 0.02 : Math.max(0.03, 0.1 + night * 0.07 + (wind - 4) * 0.018)); this.level(this.rain, rain * (indoors ? 0.02 : 0.14)); this.level(this.low, indoors ? 0.12 : 0.05); this.level(this.hum, lamp * 0.05, 0.08); this.level(this.wet, indoors ? 0.5 : 0.03, 0.2); }

  step(indoors) { const v = 0.8 + Math.random() * 0.4; this.puff({ f0: indoors ? 1500 : 900, f1: 380, q: 0.8, long: 0.075, loud: 0.2 * v }); this.tone({ f0: 120, f1: 62, long: 0.07, loud: 0.11 * v }); }
  // After a flash: a crack if it was close, and a long roll.
  thunder(wait, loud, indoors) { const v = loud * (indoors ? 0.5 : 1); if (loud > 0.7) this.puff({ f0: 1400, f1: 300, q: 0.6, long: 0.5, loud: 0.5 * v, wait }); for (const [w, l] of [[0, 1], [0.7, 0.7], [1.6, 0.5]]) this.puff({ f0: 150, f1: 45, q: 0.7, long: 2.6 + Math.random() * 1.5, loud: 1.3 * v * l, wait: wait + w + Math.random() * 0.3, rise: 0.12, type: 'lowpass' }); }
  tubeOut(at) { this.puff({ f0: 3600, f1: 1800, q: 3, long: 0.06, loud: 2, at }); this.tone({ f0: 1900, f1: 1500, long: 0.5, loud: 0.2, at }); }
  tubeOn(at) { for (const w of [0, 0.13, 0.3]) this.tone({ f0: 2300, f1: 2050, long: 0.09, loud: 0.1, wait: w, at }); }
  train() { this.puff({ f0: 60, f1: 85, q: 0.7, long: 6.5, loud: 1.5, rise: 2.6, type: 'lowpass' }); for (let n = 0; n < 14; n++) for (const d of [0, 0.13]) this.puff({ f0: 240, f1: 110, q: 1.2, long: 0.16, loud: 0.34 * Math.sin((n + 1) / 15 * Math.PI), wait: 0.6 + n * 0.38 + d }); }      // over your head
}
