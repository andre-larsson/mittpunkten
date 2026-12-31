// The list on the map of all that has a name, to go there at once: the places to start from, the landmarks
// and works of art, schools and shops, and, when somebody searches, the streets.

import { gridRef } from './grid.js';
import { make } from './score.js';

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), byName = (a, b) => a.name.localeCompare(b.name, 'sv') || a.where.localeCompare(b.where, 'sv');

// The groups of the list: [heading, [{ name, where, x, z, ... }]]. `marks` are the names on the map, and those from number `named` on are of single things that were made by hand.
export function groupPlaces({ places, marks, named, streets, street }) {
  const where = (x, z) => street(x, z, 90) || gridRef(x, z), start = places.map((p) => ({ name: p.name, where: where(p.x, p.z), x: p.x, z: p.z, place: p }));
  const rest = marks.map(([name, x, z], n) => ({ name, where: where(x, z), x, z, own: n >= named })).filter((m) => !start.some((s) => s.name === m.name && Math.hypot(s.x - m.x, s.z - m.z) < 150)).sort(byName);
  return [['Places to start from', start], ['Landmarks and works of art', rest.filter((m) => m.own)], ['Schools, shops and services', rest.filter((m) => !m.own)], ['Streets', [...new Set(streets)].map((name) => ({ name, where: '', street: name })).sort(byName)]];
}
// Those that somebody looks for. Without a word it is all but the streets, which are too many to read.
export function findPlaces(groups, text) {
  const q = plain(text.trim()); if (!q) return groups.slice(0, 3).filter(([, list]) => list.length);
  return groups.map(([title, list]) => [title, list.filter((p) => plain(p.name).includes(q) || (!p.street && plain(p.where).includes(q)))]).filter(([, list]) => list.length);
}

export class PlaceList {
  // `go(place)` puts the player there.
  constructor(el, go) {
    Object.assign(this, { el, go, groups: [] }); this.input = Object.assign(make('input'), { type: 'search', placeholder: 'Search, also for a street', autocomplete: 'off', spellcheck: false }); this.input.setAttribute('aria-label', 'Search for a place or a street');
    this.rows = make('div', '', 'rows'); el.replaceChildren(make('h2', 'Go to a place'), this.input, this.rows);
    this.input.addEventListener('input', () => this.fill());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Escape') return; e.stopPropagation(); if (e.key === 'Enter' && this.first) this.go(this.first); });      // the letters are not for the map
  }
  get open() { return !this.el.hidden; }
  enter(town) { this.groups = groupPlaces(town); this.input.value = ''; this.fill(); }
  toggle(on = !this.open) { this.el.hidden = !on; if (on && matchMedia('(hover: hover)').matches) this.input.focus(); }
  fill() {
    const found = findPlaces(this.groups, this.input.value); this.first = found[0]?.[1][0] ?? null; this.rows.replaceChildren(); this.rows.scrollTop = 0;
    for (const [title, list] of found) {
      const ul = make('ul'); for (const p of list) { const li = make('li'), b = make('button'); b.type = 'button'; b.append(make('b', p.name), make('span', p.where)); b.addEventListener('click', () => this.go(p)); li.append(b); ul.append(li); }
      this.rows.append(make('h3', title), ul);
    }
    if (!found.length) this.rows.append(make('p', 'Nothing here has that name.'));
  }
}
