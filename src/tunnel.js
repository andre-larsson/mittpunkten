// What happens in the station tunnel at night: a train passes overhead, the
// lamps go out one by one, the farthest first, and after a while they come back.
//
// This file only has the rules, so that they can be tested without a screen.
// Places are metres along the tunnel, from the station hall towards the east.

export const START = [27, 36], LONG = 7;                     // where it begins, and how many seconds the last lamp is alone

export class Blackout {
  constructor(tunnel) { this.t = tunnel; this.reset(); }
  reset() { this.state = 'calm'; this.clock = 0; this.done = false; this.tubes = this.t.tubes.map(([, works]) => works); this.dim = 1; this.out = []; this.off = 0; }
  // The lamp that is left when all the others are out, or -1.
  get last() { return this.state !== 'back' && this.off > 0 && this.off === this.out.length - 1 ? this.out.at(-1) : -1; }

  // `s` is where the player is, `under` if they are down in the tunnel. Gives the names of what just happened, `at` is where.
  step(dt, { s, under, night }) {
    const happened = [], T = this.t, go = (state) => { this.state = state; this.clock = 0; happened.push(state); }; this.clock += dt;
    if (!night) { if (this.state !== 'calm' || this.done) this.reset(); return happened; }
    if (this.state === 'calm') {
      if (under && !this.done && s > START[0] && s < START[1]) { this.out = T.tubes.map(([at, works], n) => [Math.abs(at - s), n, works]).filter((q) => q[2]).sort((a, b) => b[0] - a[0]).map((q) => q[1]); this.off = 0; this.done = true; go('hush'); }
    } else if (this.state === 'hush') {
      const n = Math.min(this.out.length - 1, Math.floor((this.clock - 1.4) / 0.85)); while (this.off < n) { happened.push('tube'); this.at = T.tubes[this.out[this.off]][0]; this.tubes[this.out[this.off++]] = 0; }
      this.dim = Math.max(0.28, 1 - this.clock / 5 * 0.72);
      if (!under || (this.off === this.out.length - 1 && this.clock > 1.4 + this.out.length * 0.85 + LONG)) go('back');
    } else {                                                   // the light comes back, the nearest lamp first
      if (this.off > 0 && this.clock > 0.7) { this.clock = 0; this.off--; this.tubes[this.out[this.off]] = 1; this.at = T.tubes[this.out[this.off]][0]; happened.push('lit'); }
      this.dim = Math.min(1, this.dim + dt * 0.25); if (this.off === 0 && this.dim === 1) go('calm');
    }
    return happened;
  }
}
