// Comments pinned to the map, in data/comments.json. The review page writes them
// through tools/review.mjs. From a terminal:
//   node tools/comments.mjs                     the open ones (add "all" for the done ones too)
//   node tools/comments.mjs reply 3 "text"      answers comment 3, the page shows it on the pin
//   node tools/comments.mjs done 3              or: reopen 3
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { gridRef } from '../src/grid.js';

const FILE = process.env.COMMENTS || 'data/comments.json';
export const read = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE)) : { next: 1, comments: [] });

// One change at a time to the file as it is now, so that the page and the terminal cannot overwrite each other.
export function change({ op, id, ...what }) {
  const all = read(), found = all.comments.find((c) => c.id === id), now = new Date().toISOString();
  if (op === 'add') {
    const { x, z, box, about, label } = what, text = String(what.text ?? '').trim();
    if (!text || !Number.isFinite(x) || !Number.isFinite(z)) throw new Error('a comment needs a text and a place');
    const square = box ? `${gridRef(box[0], box[1])} to ${gridRef(box[2], box[3])}` : gridRef(x, z);
    all.comments.push({ id: all.next++, square, x, z, ...(box && { box }), ...(about && { about }), ...(label && { label }), text, made: now });
  } else if (!found) throw new Error(`there is no comment ${id}`);
  else if (op === 'delete') all.comments = all.comments.filter((c) => c !== found);
  else if (op === 'edit') {
    if (what.text?.trim() && what.text.trim() !== found.text) Object.assign(found, { text: what.text.trim(), changed: now });
    if (what.reply) Object.assign(found, { reply: what.reply, replied: now });
    if (what.done === true) found.done = now; else if (what.done === false) delete found.done;
  } else throw new Error(`unknown change: ${op}`);
  writeFileSync(`${FILE}.new`, JSON.stringify(all, null, 1)); renameSync(`${FILE}.new`, FILE);
  return all;
}

if (process.argv[1]?.endsWith('comments.mjs')) {
  const [what, id, text] = process.argv.slice(2);
  if (what === 'reply') change({ op: 'edit', id: Number(id), reply: text });
  else if (what === 'done' || what === 'reopen') change({ op: 'edit', id: Number(id), done: what === 'done' });
  const list = read().comments.filter((c) => what === 'all' || !c.done || c.id === Number(id));
  for (const c of list) console.log(`#${c.id} ${c.square} ${c.label || ''}${c.about ? ` (${c.about})` : ''}  ${c.done ? 'done' : 'open'}, ${c.made.slice(0, 16).replace('T', ' ')} UTC  at ${c.x},${c.z}\n   ${c.text.replaceAll('\n', '\n   ')}${c.reply ? `\n   reply: ${c.reply}` : ''}`);
  if (!list.length) console.log('No open comments.');
}
