// Opens the built page in headless Chrome over the DevTools protocol.
// Needs `google-chrome` and Node 22 or later. No packages.

import http from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.bin': 'application/octet-stream' };

export async function open({ root = 'dist', width = 1280, height = 800, hash = '' } = {}) {
  const base = path.resolve(root);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x').pathname, f = path.join(base, path.normalize(u === '/' ? '/index.html' : u));
    try {
      if (!f.startsWith(base)) throw new Error('outside');
      const body = readFileSync(f);
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'content-length': body.length }); res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const dir = mkdtempSync(path.join(tmpdir(), 'mittpunkten-page-')), url = `http://127.0.0.1:${server.address().port}/${hash}`;
  const chrome = spawn('google-chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--use-angle=gl-egl', '--ignore-gpu-blocklist', `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.once('exit', () => chrome.kill());
  const address = await new Promise((ok, no) => {
    let s = '';
    chrome.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) ok(m[0]); });
    setTimeout(() => no(new Error('chrome did not start')), 20000);
  });
  const targets = await (await fetch(`http://127.0.0.1:${new URL(address).port}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok) => { ws.onopen = ok; });
  let id = 0;
  const waiting = new Map(), log = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w[1](new Error(d.error.message)); else w[0](d.result); }
    else if (d.method === 'Runtime.exceptionThrown') log.push('exception: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    else if (d.method === 'Runtime.consoleAPICalled' && /error|warn/.test(d.params.type)) log.push(d.params.type + ': ' + d.params.args.map((a) => a.value || a.description).join(' '));
    else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') log.push('log: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  const page = {
    log, sleep,
    async eval(source) {
      const r = await send('Runtime.evaluate', { expression: source, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async until(source, ms = 20000) { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await page.eval(source)) return; throw new Error(`timed out waiting for: ${source}`); },
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async hold(code, ms) { await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code }); await sleep(ms); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code }); },
    async close() { ws.close(); chrome.kill(); server.close(); await sleep(300); try { rmSync(dir, { recursive: true, force: true }); } catch { /* chrome may still hold it */ } },
  };
  return page;
}
