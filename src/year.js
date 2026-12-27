// Which day of the year it is in the game: one of four seasons, or the day of today.
// src/season.js knows what each day looks like; here the town moves towards it.

import { LIGHT } from './light.js';
import { SEASONS, ORDER, lookOf, blend, seasonOf, dateOf, onDate } from './season.js';

export class Year {
  constructor(shapes = []) { this.shapes = shapes; this.real = false; this.date = SEASONS.summer; this.want = this.now = lookOf(this.date); this.paint(); }

  get season() { return seasonOf(this.date); }
  // The next season, or the one before. The clock, if it follows that of Eslöv, goes on.
  turn(way = 1) { this.real = false; this.pick(SEASONS[ORDER[(ORDER.indexOf(this.season) + way + ORDER.length) % ORDER.length]]); }
  // The day of today. When it is turned off, it stays that day.
  follow(real) { this.real = real; if (real) this.pick(dateOf(this.time())); }
  pick(date) { this.date = date; this.want = lookOf(date); this.left = 1; }
  time() { return Date.now(); }
  // The moment that the clock of Eslöv shows now, on the day of the game.
  moment() { return this.real ? this.time() : onDate(this.time(), this.date); }

  step(dt) {
    if (this.real && (this.waited = (this.waited ?? 0) + dt) > 60) { this.waited = 0; const today = dateOf(this.time()); if (today.join() !== this.date.join()) this.pick(today); }      // midnight may have passed
    if (this.now === this.want) return;
    const k = 1 - Math.exp(-dt / 0.9); this.now = blend(this.now, this.want, k); if ((this.left *= 1 - k) < 0.004) this.now = this.want; this.paint();
  }
  paint() {
    const n = this.now, L = LIGHT; for (const k of ['leaves', 'litter', 'blossom']) L[k].value = n[k];
    for (const [k, v] of [[L.leafA, n.leafA], [L.leafB, n.leafB], [L.grassTone, n.grass], [L.hedgeTone, n.hedge]]) k.value.set(...v); n.crops.forEach((c, j) => L.crops.value[j].set(...c));
    for (const g of this.shapes) if (g.userData.full) g.setDrawRange(0, n.leaves < 1 ? Infinity : g.userData.full);      // the bare branches are only drawn when one can see them
  }
}
