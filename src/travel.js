// Travelling in time: which years there are, and the town of each. A year has a folder
// of its own, public/map/<year>/, and public/map/years.json lists them. Both come from
// data/years/index.json through tools/build-map.mjs, so a new year needs nothing here.

import { loadPack } from './pack.js';

const KEEP = 2;                                              // towns to keep at hand, so that one can go back and forth. One takes 40 to 60 MB

export class Travel {
  // `years` are the lines of index.json, the oldest first.
  constructor({ years, start }) { this.years = years; this.start = this.find(start); this.now = null; this.kept = new Map(); this.rows = []; }
  static async open() { return new Travel(await json('./map/years.json')); }

  find(year) { return this.years.find((y) => y.year === Number(year)) ?? null; }
  // The year after this one (1) or before it (-1), or null where time ends.
  beside(way) { return this.years[this.years.indexOf(this.now) + way] ?? null; }

  // The town of a year: { about, pack, plan, file }. `plan` is null if the map did not load, and the walk goes on without it. `file(name)` fetches another file of that year.
  async fetch(about, progress) {
    const file = (name) => json(`./map/${about.year}/${name}`); let town = this.kept.get(about.year);
    if (!town) { const [pack, plan] = await Promise.all([loadPack(`./map/${about.year}/eslov.bin`, progress), file('plan.json').catch((err) => { console.warn('no map:', err.message); return null; })]); town = { about, pack, plan, file }; }
    this.kept.delete(about.year); this.kept.set(about.year, town); for (const year of [...this.kept.keys()].slice(0, -KEEP)) this.kept.delete(year);
    return town;
  }

  // Fills an element with a button for every year. `mark` shows which one it is, or will be.
  buttons(el, go) {
    this.rows.push(el); el.replaceChildren(...this.years.map((about) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = about.year; b.addEventListener('click', () => { b.blur(); go(about); }); return b; }));
  }
  mark(about) { for (const el of this.rows) [...el.children].forEach((b, n) => b.setAttribute('aria-pressed', this.years[n] === about)); }
}

async function json(url) { const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`); return res.json(); }
