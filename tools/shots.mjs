// Screenshots of the built page at each named place, for a quick look at a build.
//   npm run build && npm run shots          -> shots/*.png
//   node tools/shots.mjs 600                -> the same with the fog at 600 m
//   node tools/shots.mjs years              -> the same few spots in every year, shots/years/<spot>-<year>.png
//   node tools/shots.mjs years 1957         -> only that year

import { mkdirSync } from 'node:fs';
import { open } from './browser.mjs';

const fog = Number(process.argv[2]) || 0;
mkdirSync('shots', { recursive: true });
const page = await open();
await page.until('window.kp && !document.getElementById("go").disabled');
await page.shot('shots/00-start.png');
await page.eval('document.getElementById("start").hidden = true; document.getElementById("hud").hidden = false; kp.settings.coarse = false; kp.resize(); 1');
if (process.argv[2] === 'years') {                         // [name, x, z, yaw, metres up, pitch]; 0 metres up is on foot
  const SPOTS = [['station', -45, -14, -1.8, 0, 0], ['square', -66, -92, 0.35, 0, 0], ['yard', 40, 330, 0, 60, -0.35], ['north', -30, -520, 0, 45, -0.35], ['east', 560, 60, -1.2, 60, -0.35], ['southwest', -420, 430, 2.6, 60, -0.3], ['above', 0, 60, 0, 620, -1.45],
    ['sallerup', -1650, 1080, 0.5, 45, -0.25], ['wood', 1690, 190, -1.3, 25, -0.1], ['northwest', -380, -1250, 0.7, 90, -0.35], ['graves', -290, 1360, 0, 60, -0.4], ['south', -330, 1500, 3.1, 90, -0.3], ['road', -1640, 972, -1.6, 0, 0], ['estate', -1496, -88, -1.5, 0, 0], ['west', -1250, -150, 1.5, 80, -0.3]];
  mkdirSync('shots/years', { recursive: true });
  for (const year of process.argv[3] ? [Number(process.argv[3])] : await page.eval('kp.travel.years.map((y) => y.year)')) {
    await page.eval(`kp.travelTo(kp.travel.find(${year})); 1`); await page.until(`kp.travel.now.year === ${year}`); await page.eval('document.getElementById("mini").hidden = true; document.getElementById("when").hidden = false; 1');
    for (const [name, x, z, yaw, up, pitch] of SPOTS) {
      await page.eval(`kp.setFog(${up > 100 ? 1200 : 600}); kp.player.flying = false; kp.player.place({ x: ${x}, z: ${z}, yaw: ${yaw} }); kp.player.flying = ${up > 0}; kp.player.y += ${up}; kp.player.pitch = ${pitch}; 1`);
      await page.sleep(900); await page.shot(`shots/years/${name}-${year}.png`);
    }
  }
  if (page.log.length) console.log(page.log.join('\n')); await page.close(); process.exit(0);
}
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
