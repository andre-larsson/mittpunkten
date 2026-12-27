// The card that tells what a name on the map of the town stands for: what it was, how sure that is, and
// where it is said. tools/places.mjs writes the text to public/map/1998/places.json, first for the names of
// what places are for and then for the places to start from, in the order that the map draws them in.

import { gridRef } from './grid.js';
import { heading, make, rows } from './score.js';

export class PlaceCard {
  // `load()` fetches the text, the first time that somebody asks.
  constructor(el, load) { this.el = el; this.load = load; this.told = null; this.asked = -1; }

  hide() { this.el.hidden = true; this.asked = -1; }
  async show(n) {
    this.asked = n;
    try { this.told ??= await this.load(); } catch { if (this.asked === n) this.fill([make('p', 'The text about this place did not load.')]); return; }
    if (this.asked !== n || !this.told.places[n]) return;    // somebody has asked for another one in the meantime
    const { levels, questions } = this.told, p = this.told.places[n], parts = [heading(p.name, undefined, 'h2'), make('p', gridRef(...p.at)), ...p.what.map((text) => make('p', text, 'text'))];
    if (p.score) { const [total, ...answers] = p.score; parts.push(heading('Confidence Score', total), rows(questions, answers.map(([l, why]) => [l / 3 * 100, levels[l], why]))); }
    if (p.links.length) {
      const list = make('ul'); for (const [title, url] of p.links) { const li = make('li'); if (url) { const a = make('a', title); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a); } else li.textContent = title; list.append(li); }
      parts.push(heading('Sources'), list);
    }
    this.fill(parts);
  }
  fill(parts) {
    const close = make('button', 'Close', 'close'); close.type = 'button'; close.setAttribute('aria-label', 'Close this card'); close.addEventListener('click', () => this.hide());
    const head = parts[0].classList.contains('head') ? parts[0] : null; this.el.replaceChildren(...parts); if (head) head.append(close); else this.el.prepend(close); this.el.hidden = false; this.el.scrollTop = 0;
  }
}
