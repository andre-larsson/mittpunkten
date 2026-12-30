// Day and night, the street lamps, and the lamps of the station tunnel. The rules of
// the tunnel are in src/tunnel.js; here they get light and sound.

import { LIGHT } from './light.js';
import { Lamps } from './lamps.js';
import { Blackout } from './tunnel.js';
import { Sound } from './sound.js';
import { Streets, distance, footing } from './surroundings.js';
import { clockTime, sunPlace, afternoon, darkness } from './sun.js';

const BLINK = (t) => (Math.abs(Math.sin(Math.floor(t * 21) * 91.3) * 4753.5) % 1 > 0.42 ? 1 : 0.25);

export class Night {
  constructor({ scene, renderer, world, player, pack, sky, weather, year }) {
    Object.assign(this, { scene, world, player, sky, weather, year }); weather.thunder = (wait, loud) => this.sound?.thunder(wait, loud, player.indoors); this.want = 0; this.real = false; this.sun = 0; this.way = 0; this.at = null; this.dim = [1, 1, 1]; this.lamps = new Lamps(renderer, scene); this.sound = null; this.mute = false; this.sampleAt = 0;
    this.enter(pack);
  }
  // The tunnel was not as long in every year.
  enter(pack) {
    this.sampleAt = 0; this.version = -1;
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
    if (this.version !== this.world.version) {
      this.version = this.world.version; this.streets = new Streets(this.world.tiles.values()); this.sampleAt = 0;
    }
    this.lamps.update(dt, now, p, { night, fog, version: this.version, streets: this.streets,
      gather: () => [...this.world.tiles.values()].flatMap((q) => [...(q.lamps ?? []), ...(q.shops ?? [])]) });

    const sample = t >= this.sampleAt || !this.ground;
    if (sample || p.contact) {
      this.ground = footing(this.world, p); this.sheltered = this.ground.sheltered;
    }
    if (sample) {
      this.sampleAt = t + 0.16;
      const edges = this.streets.nearby(p.x, p.z, 22);
      let walls = 0;
      for (let n = 0; n < 12; n++) {
        const a = n * Math.PI / 6;
        walls += 1 - distance(edges, p.x, p.z, Math.cos(a), Math.sin(a), 22) / 22;
      }
      this.court = walls / 12;
      if (this.real) {
        const [h, m] = clockTime(this.time()).split(':').map(Number), hour = h + m / 60;
        L.home.value = 0.12 + 0.88 * Math.min(1, Math.max(0, (hour - 4) / 3), (24 - hour) / 3);
      } else L.home.value = 1;
      if (this.sound) this.sources(t, rain, wind);
    }
    const tunnel = p.indoors && p.y < this.t.floor + 1;
    const shade = tunnel ? 1 - L.dim.value : p.indoors ? 0 : night * Math.min(1, (this.lamps.nearest?.d ?? 20) / 18);
    const target = 1 + 0.32 * shade;
    L.exposure.value += (target - L.exposure.value) * (1 - Math.exp(-dt / (target > L.exposure.value ? 4 : 0.55)));
    if (this.sound) {
      const s = this.sound, outside = !this.sheltered;
      s.listen([p.x, p.height, p.z], p.yaw);
      s.mood({ night, indoors: p.indoors, rain, wind, sheltered: this.sheltered, court: this.court, tunnel, effort: p.effort });
      if (p.contact) s.step(this.ground.floor, p.speed > 2, outside ? L.wet.value : 0, outside ? L.white.value : 0);
    }
  }

  sources(t, rain, wind) {
    const p = this.player, s = this.sound, n = this.lamps.nearest;
    const blocked = ([x, , z]) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      return p.indoors || (d > 0 && distance(this.streets.nearby(p.x, p.z, d), p.x, p.z, dx / d, dz / d, d) < d - 0.15);
    };
    const lamp = n && n.d < 30 ? [n.lamp.x, n.lamp.top, n.lamp.z] : null;
    if (p.indoors && p.y < -1) {
      const [a] = this.local(p.x, p.z);
      const tube = LIGHT.tubes.value.reduce((best, q) => q.y && Math.abs(q.x - a) < Math.abs(best.x - a) ? q : best, { x: Infinity, y: 0 });
      const [x, z] = this.spot(tube.y ? tube.x : a, 0);
      s.locate(s.hum, [x, this.t.low, z], 0.009 * tube.y, false);
    } else s.locate(s.hum, lamp, (n?.i ?? 0) * 0.015, lamp && blocked(lamp));
    const transformer = this.world.pack.substations?.find(([x, , z]) => Math.hypot(x - p.x, z - p.z) < 100);
    s.locate(s.transformer, transformer, 0.095, transformer && blocked(transformer));
    const [x, z] = this.spot(23, 0), d = Math.hypot(x - p.x, z - p.z), rail = [x, this.t.top, z];
    s.locate(s.rail, d < 160 ? rail : null, (0.11 + 0.07 * Math.sin(t * 0.23)) * Math.min(1, (160 - d) / 55), d < 160 && blocked(rail));
    s.locate(s.roof, this.sheltered && !p.indoors ? [p.x, p.height + 2, p.z] : null, rain * 0.032, false);
    if (wind > 3 && t > s.rattle) {
      s.rattle = t + 5 + Math.random() * 14;
      const at = this.streets.signs.find(([x, , z]) => Math.hypot(x - p.x, z - p.z) < 22);
      if (at) for (const wait of [0, 0.09]) s.tone({ f0: 830, f1: 760, long: 0.15, loud: blocked(at) ? 0.002 : 0.018, wait, at });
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
