// Screenshots of the built page at each named place, for a quick look at a build.
//   npm run build && npm run shots          -> shots/*.png
//   node tools/shots.mjs 600                -> the same with the fog at 600 m

import { mkdirSync } from 'node:fs';
import { open } from './browser.mjs';

const fog = Number(process.argv[2]) || 0;
mkdirSync('shots', { recursive: true });
const page = await open();
await page.until('window.kp && !document.getElementById("go").disabled');
await page.shot('shots/00-start.png');
await page.eval('document.getElementById("start").hidden = true; document.getElementById("hud").hidden = false; kp.settings.coarse = false; kp.resize(); 1');
if (fog) await page.eval(`kp.setFog(${fog}); 1`);
const places = await page.eval('kp.pack.places.map((p) => p.name)');
for (const [n, name] of places.entries()) {
  await page.eval(`kp.player.place(kp.pack.places[${n}]); 1`);
  await page.sleep(700);
  await page.shot(`shots/${String(n + 1).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-zåäö0-9]+/g, '-')}.png`);
}
// A short walk in coarse pixels: forward for two seconds from the start.
await page.eval('kp.settings.coarse = true; kp.resize(); kp.player.place(kp.pack.spawn); 1');
const before = await page.eval('[kp.player.x, kp.player.z]');
await page.hold('KeyW', 2000);
const after = await page.eval('[kp.player.x, kp.player.z]');
console.log(`walked ${Math.hypot(after[0] - before[0], after[1] - before[1]).toFixed(1)} m in 2 s`);
await page.shot('shots/90-walk-coarse.png');
await page.eval('kp.settings.coarse = false; kp.resize(); 1');
// From above, to see the layout: a view that the game itself never shows.
await page.eval('kp.setFog(1200); kp.player.place({ x: 80, z: 60, yaw: 0 }); kp.player.update = function () { this.height = 260; this.pitch = -1.15; }; 1');
await page.sleep(900);
await page.shot('shots/99-above.png');
console.log(page.log.length ? page.log.join('\n') : `no errors, ${places.length + 2} pictures in shots/`);
await page.close();
