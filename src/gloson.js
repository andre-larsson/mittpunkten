// What happens in the tunnel at night.
//
// The gloson is the ghost sow of southern Swedish folklore: pale, with burning
// eyes and a back like a saw. She runs at people who are out alone at night, in
// between their legs, and splits them. Who stands with crossed legs is safe.
//
// This file only has the rules, so that they can be tested without a screen.
// Places are metres along the tunnel, from the station hall towards the east.

export const START = [27, 36], CLOSE = 1.2, HELD = 0.3;      // where it begins, when she is upon you, how long the legs must have been crossed

export class Gloson {
  constructor(tunnel) { this.t = tunnel; this.reset(); }
  reset() { this.state = 'calm'; this.clock = 0; this.sow = null; this.held = 0; this.last = null; this.rest = 0; this.done = false; this.tubes = this.t.tubes.map(([, works]) => works); this.dim = 1; this.out = []; }

  // `s` is where the player is, `under` if they are down in the tunnel, `crossed` if their legs are. Gives the names of what just happened.
  step(dt, { s, under, night, crossed }) {
    const happened = [], T = this.t, go = (state) => { this.state = state; this.clock = 0; happened.push(state); }, way = this.last === null ? 0 : s - this.last; this.last = s; if (Math.abs(way) > 0.001 && Math.abs(way) < 2) this.way = Math.sign(way);
    this.clock += dt; this.held = crossed ? this.held + dt : 0; this.rest = Math.max(0, this.rest - dt);
    if (!night) { if (this.state !== 'calm' || this.done) this.reset(); return happened; }
    const alone = () => { this.sow = null; this.rest = 45; go('left'); };

    if (this.state === 'calm') {
      if (under && !this.done && !this.rest && s > START[0] && s < START[1]) {
        this.from = this.way < 0 ? 0.8 : T.end - 1.2; this.to = this.way < 0 ? T.end - 1.2 : 0.8;                 // she comes from the end that the player is heading for
        this.out = T.tubes.map(([at, works], n) => [Math.abs(at - s), n, works]).filter((q) => q[2]).sort((a, b) => b[0] - a[0]).map((q) => q[1]); this.off = 0; go('hush');
      }
    } else if (this.state === 'hush') {                        // the lamps go out, the farthest first, until one is left
      const n = Math.min(this.out.length - 1, Math.floor((this.clock - 1.4) / 0.85)); while (this.off < n) { happened.push('tube'); this.at = this.t.tubes[this.out[this.off]][0]; this.tubes[this.out[this.off++]] = 0; }
      this.dim = Math.max(0.28, 1 - this.clock / 5 * 0.72);
      if (!under) alone(); else if (this.off === this.out.length - 1 && this.clock > this.out.length * 0.85 + 1.8) { this.sow = { s: this.from, v: 0, aside: 0 }; go('eyes'); }
    } else if (this.state === 'eyes') {
      if (!under) alone(); else if (this.clock > 3.2) go('run');
    } else if (this.state === 'run') {
      const w = this.sow, d = Math.sign(this.to - this.from); w.v = Math.min(9.5, w.v + dt * 5); w.s += d * w.v * dt;
      if (!under) alone();
      else if ((w.s - s) * d > -CLOSE) { if (this.held > HELD) go('passed'); else { this.sow = null; go('caught'); } }
    } else if (this.state === 'passed') {                      // she has to go round
      const w = this.sow; if (w) { const d = Math.sign(this.to - this.from); w.s += d * w.v * dt; if ((w.s - this.to) * d > 0) this.sow = null; }
      if (!this.sow && this.clock > 4.5) { this.done = true; go('after'); }
    } else if (this.state === 'caught') {
      if (this.clock > 4) { this.rest = 20; go('woke'); }
    } else if (this.state === 'after' || this.state === 'left' || this.state === 'woke') {      // the light comes back, the nearest lamp first
      const n = Math.floor(this.clock / 0.7); while (this.out.length && this.tubes[this.out.at(-1)] && this.off > 0 && this.off > this.out.length - 1 - n) { this.off--; this.tubes[this.out[this.off]] = 1; this.at = this.t.tubes[this.out[this.off]][0]; happened.push('lit'); }
      this.dim = Math.min(1, this.dim + dt * 0.25); if (this.off === 0 && this.dim === 1) go('calm');
    }
    return happened;
  }
}
