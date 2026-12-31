// How far one sees: a slider on the first page and one in the corner of the game. The keys [ and ] move both.

export const CLEAR = 10000;                                  // metres: no fog at all, further than from one end of the town to the other
export const STEPS = [25, 40, 60, 90, 140, 220, 350, 600, 1200, 2000, 3000, CLEAR];
export const sightWords = (far) => (far >= CLEAR ? 'no fog' : `${far} m`);
const KEEP = 'mittpunkten-sight';

// What was chosen the last time, or null. Some pages may not keep anything.
export function keptSight() { try { const far = Number(localStorage.getItem(KEEP)); return STEPS.includes(far) ? far : null; } catch { return null; } }

export class Sliders {
  // `choose(far)` is called when somebody moves one of them.
  constructor(choose) { this.choose = choose; this.all = []; }
  add(el) {
    const input = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: STEPS.length - 1, step: 1 }), out = document.createElement('output'), word = document.createElement('span'); word.textContent = 'You see';
    el.replaceChildren(word, input, out); el.title = 'How far you see, up to the whole town without fog. The far steps need a good graphics card.';
    input.addEventListener('input', () => this.choose(STEPS[input.value])); input.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); });      // these keys are for the slider and not for walking
    input.addEventListener('pointerup', () => input.blur()); this.all.push([input, out]);
  }
  show(far) {
    for (const [input, out] of this.all) { input.value = STEPS.indexOf(far); out.textContent = sightWords(far); input.setAttribute('aria-valuetext', sightWords(far)); }
    try { localStorage.setItem(KEEP, far); } catch { /* it is forgotten when the page closes */ }
  }
}
