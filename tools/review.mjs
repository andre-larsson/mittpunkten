// The review page for a year layer: today's map drawn over the old photo, to
// mark what was not there and to draw what has gone since.
//   npm run review        then open http://localhost:5198
// It reads data/work/ (from tools/ortho.py and the map build) and writes
// data/years/1998.json. It listens on this computer only.

import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { read as comments, change as changeComment } from './comments.mjs';

const YEAR = 1998, PORT = Number(process.env.PORT) || 5198, layerFile = `data/years/${YEAR}.json`;
const need = ['data/work/features.json', `data/work/ortho-${YEAR}.json`, layerFile].filter((f) => !existsSync(f));
if (need.length) { console.error(`Missing: ${need.join(', ')}\nRun "npm run rollback" first. It needs the photo tiles from tools/get-ortho.sh.`); process.exit(1); }

const KEYS = ['gone', 'unsure', 'decided', 'added', 'check', 'shapes', 'roads', 'dropped'];      // what the page may change
const stamp = () => String(statSync(layerFile).mtimeMs);
const send = (res, code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
const body = (req) => new Promise((ok) => { const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => ok(Buffer.concat(parts).toString())); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x').pathname;
  try {
    if (req.method === 'POST' && url === '/layer') {
      // The page sends its lists. Everything else in the file is kept.
      const now = JSON.parse(await body(req)), file = JSON.parse(readFileSync(layerFile));
      // The page holds the whole layer. If the file changed behind its back (the guess was run again), it must not overwrite that.
      if (now.stamp !== stamp()) return send(res, 409, 'text/plain', 'the layer changed on disk: reload this page');
      for (const k of KEYS) if (k in now) file[k] = now[k];
      writeFileSync(layerFile, JSON.stringify(file, null, 1));
      return send(res, 200, 'application/json', JSON.stringify({ stamp: stamp(), keys: KEYS }));
    }
    if (url === '/comments') {
      if (req.method !== 'POST') return send(res, 200, 'application/json', JSON.stringify(comments()));
      // Only this page can send JSON here: a browser does not let another site do it.
      if (req.headers['content-type'] !== 'application/json') return send(res, 415, 'text/plain', 'send JSON');
      return send(res, 200, 'application/json', JSON.stringify(changeComment(JSON.parse(await body(req)))));
    }
    if (req.method === 'POST' && url === '/build') {
      return execFile('node', ['tools/build-map.mjs'], (err, out, errOut) => send(res, err ? 500 : 200, 'text/plain; charset=utf-8', err ? errOut || String(err) : out));
    }
    if (url === '/') return send(res, 200, 'text/html; charset=utf-8', readFileSync('tools/review/index.html'));
    if (url === '/features') return send(res, 200, 'application/json', readFileSync('data/work/features.json'));
    if (url === '/layer') return send(res, 200, 'application/json', JSON.stringify({ ...JSON.parse(readFileSync(layerFile)), stamp: stamp() }));
    // Every photo that tools/ortho.py has laid out: the old one, and a recent one if it was downloaded.
    if (url === '/photos') return send(res, 200, 'application/json', JSON.stringify(readdirSync('data/work').filter((f) => /^ortho-\d+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`data/work/${f}`)))));
    const tile = /^\/photo\/(\d{4})\/([a-z0-9_]+\.jpg)$/.exec(url);
    if (tile) return send(res, 200, 'image/jpeg', readFileSync(path.join(`data/work/ortho-${tile[1]}`, tile[2])));
    send(res, 404, 'text/plain', 'not found');
  } catch (err) { send(res, 500, 'text/plain', String(err)); }
}).listen(PORT, '127.0.0.1', () => console.log(`Review of ${YEAR}: http://localhost:${PORT}   (Ctrl+C stops it)`));
