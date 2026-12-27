// Day and night, the street lamps, and the lamps of the station tunnel. The rules of
// the tunnel are in src/tunnel.js; here they get light and sound.

import { LIGHT } from './light.js';
import { Lamps } from './lamps.js';
import { Blackout } from './tunnel.js';
import { Sound } from './sound.js';
import { sunPlace, afternoon, darkness } from './sun.js';

const BLINK = (t) => (Math.abs(Math.sin(Math.floor(t * 21) * 91.3) * 4753.5) % 1 > 0.42 ? 1 : 0.25);

export class Night {
  constructor({ scene, renderer, world, player, pack, sky, weather, year }) {
    Object.assign(this, { scene, world, player, sky, weather, year }); weather.thunder = (wait, loud) => this.sound?.thunder(wait, loud, player.indoors); this.want = 0; this.real = false; this.sun = 0; this.way = 0; this.at = null; this.dim = [1, 1, 1]; this.lamps = new Lamps(renderer, scene); this.sound = null; this.mute = false; this.stride = 0;
    this.enter(pack);
  }
  // The tunnel was not as long in every year.
  enter(pack) {
    const t = this.t = pack.tunnel; LIGHT.tunnelAt.value.set(...t.at, ...t.along); LIGHT.tunnelEnd.value = t.end;
    LIGHT.tubes.value.forEach((tube, n) => { const [s, works] = t.tubes[n] ?? [-999, 0]; tube.set(s, works, works); });
    this.event = new Blackout(t);
  }
  get dark() { return this.want === 1; }
  toggle() { this.want = this.want > 0.5 ? 0 : 1; this.real = false; }
  // The light of this very moment in Eslöv, instead of a day or a night that lasts. Without it, it stays the one that is closest.
  follow(real) { this.real = real; if (real) this.look(); else this.want = Math.round(this.want); }
  look() { ({ height: this.sun, way: this.way } = sunPlace(this.time())); this.want = darkness(this.sun); }
  time() { return this.year.moment(); }
  // The sun moves to where it should be: that of this moment, or that of an afternoon, which goes down when the night comes. A low one is red, and gives less light.
  shine(dt, night) {
    const day = this.real ? { height: this.sun, way: this.way } : afternoon(this.year.date), high = this.real ? day.height : day.height + (-14 - day.height) * night, k = Math.min(1, dt * 1.5), at = this.at ??= { high, way: day.way };
    at.high += (high - at.high) * k; at.way += ((day.way - at.way + 540) % 360 - 180) * k; const L = LIGHT, up = at.high * Math.PI / 180, to = at.way * Math.PI / 180, part = (a, b) => { const v = Math.max(0, Math.min(1, (at.high - a) / (b - a))); return v * v * (3 - 2 * v); }, tall = part(-1, 16), s = part(0, 28);
    L.sunWay.value.set(Math.sin(to) * Math.cos(up), Math.sin(up), -Math.cos(to) * Math.cos(up)); L.sunTint.value.set(...[[1.3, 1.1], [0.8, 1.04], [0.48, 0.92]].map(([a, b]) => a + (b - a) * tall)); L.sunLit.value = this.weather.now.sun * part(-0.5, 4);
    this.dim = [0.835, 0.845, 0.865].map((v) => v + (1 - v) * s); L.air.value.set(...this.weather.now.air.map((v, j) => v * this.dim[j]));
  }
  // The browser only lets sound begin after a click or a key.
  wake() { if (this.sound) { this.sound.ctx.resume?.(); return; } try { this.sound = new Sound(new AudioContext()); } catch { /* the walk goes on without sound */ } }
  silence() { this.mute = !this.mute; this.sound?.out.gain.setTargetAtTime(this.mute ? 0 : 0.7, this.sound.ctx.currentTime, 0.05); return this.mute; }

  spot(s, o) { const { at, along: [ux, uz] } = this.t; return [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o]; }
  local(x, z) { const { at, along: [ux, uz] } = this.t; return [(x - at[0]) * ux + (z - at[1]) * uz, -(x - at[0]) * uz + (z - at[1]) * ux]; }

  update(dt, now, fog) {
    if (this.real) this.look();
    const L = LIGHT, p = this.player, t = now / 1000; L.clock.value = t % 1000; L.night.value += Math.max(-dt / 5, Math.min(dt / 5, this.want - L.night.value)); const night = L.night.value, e = night * night * (3 - 2 * night);
    const { day, dark, rain, wind } = this.weather.now; this.shine(dt, night); this.sky.setRGB(...day.map((v, j) => Math.min(1, (v * this.dim[j] + (dark[j] - v * this.dim[j]) * e) / 255 + L.flash.value * 0.3))); this.scene.fog.color.copy(this.sky);
    if (this.event) this.tunnel(dt, t, night);
    this.lamps.update(dt, now, p, { night, fog, version: this.world.version, gather: () => [...this.world.tiles.values()].flatMap((q) => q.lamps ?? []) });
    if (this.sound) {
      const n = this.lamps.nearest, s = this.sound; s.listen([p.x, p.height, p.z], p.yaw); let lamp = n && !p.indoors ? n.i / (1 + (Math.hypot(n.d, Math.max(0, p.height - n.lamp.top)) / 5) ** 2) : 0;
      if (p.indoors && this.event && p.y < -1) { const [a] = this.local(p.x, p.z); lamp = Math.max(...L.tubes.value.map((q) => q.y / (1 + ((q.x - a) / 4) ** 2))) * 0.7; }
      s.mood({ night, indoors: p.indoors, lamp, rain, wind }); if (Math.floor(p.stride / 0.75) !== this.stride) { this.stride = Math.floor(p.stride / 0.75); if (!p.fast && !p.flying && p.speed > 0.4) s.step(p.indoors); }
    }
  }

  tunnel(dt, t, night) {
    const p = this.player, T = this.t, g = this.event, S = this.sound, [s] = this.local(p.x, p.z), under = p.indoors && p.y < T.floor + 1 && s > -1.5 && s < T.end + 1 && !p.ghost && !p.flying, ear = (a) => { const [x, z] = this.spot(a, 0); return [x, T.low, z]; };
    for (const what of g.step(dt, { s, under, night: this.want === 1 && night > 0.9 })) {
      if (what === 'hush') S?.train();
      else if (what === 'tube') S?.tubeOut(ear(g.at));
      else if (what === 'lit') S?.tubeOn(ear(g.at));
    }
    LIGHT.dim.value = g.dim; g.tubes.forEach((v, n) => { LIGHT.tubes.value[n].y = v * (n === g.last ? 0.75 * BLINK(t) : 1); });      // the last one will not go out
  }
}
