import * as THREE from 'three';
import './style.css';
import { Travel } from './travel.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Gate } from './gates.js';
import { gridRef, gridBox } from './grid.js';
import { TownMap } from './map.js';
import { CLEAR, STEPS, Sliders, keptSight, sightWords } from './sight.js';
import { Night } from './night.js';
import { LIGHT } from './light.js';
import { clockTime, sunWords } from './sun.js';
import { Weather } from './weather.js';
import { windWords } from './forecast.js';
import { Year } from './year.js';
import { Shadows } from './shadows.js';
import { dateWords } from './season.js';

// Colours in the pack are the bytes meant for the screen. Nothing converts them.
THREE.ColorManagement.enabled = false;

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const settings = { fog: 140, coarse: true, lines: 240, sky: [168, 172, 172], hud: true };

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const sky = new THREE.Color(...settings.sky.map((v) => v / 255));
const scene = new THREE.Scene();
scene.background = sky;
scene.fog = new THREE.Fog(sky, 1, settings.fog);
const camera = new THREE.PerspectiveCamera(58, 4 / 3, 0.12, 2000);
camera.rotation.order = 'YXZ';

function resize() {
  const w = innerWidth, h = innerHeight;
  // Coarse: a fixed number of lines, like an old console on a television.
  const scale = settings.coarse ? settings.lines / h : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(1);
  renderer.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// The fog that the player chose is for a grey day. In clear weather one sees further, in fog and snow less.
function setFog(far) { settings.fog = far; clearFog(); sliders.show(far); }
const sliders = new Sliders(setFog);
const sight = (w) => (settings.fog >= CLEAR ? CLEAR : Math.min(Math.max(1200, settings.fog), settings.fog * w.sight));
function clearFog() {
  const far = sight(weather.now), near = far >= CLEAR ? far - 1 : far * weather.now.near, eye = player?.flying && player.above > 8 ? 1 : far > 1200 ? 0.2 : 0.12; if (scene.fog.far === far && scene.fog.near === near && camera.near === eye) return;
  scene.fog.near = near; scene.fog.far = far; camera.near = eye;       // far away, two walls close to each other can only be told apart if nothing is drawn right before the eye
  camera.far = Math.min(9000, far * 1.6 + 20); camera.updateProjectionMatrix();        // lamps shine a little further than the fog lets one see
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const weather = new Weather(scene);
let world, player, pack, travel, trip = 0, year = null, night = null, shadows = null, sheets = null, map = null, laid = null, credit = $('credit').textContent, frames = 0, fps = 0, since = 0;

function readout() {
  $('street').textContent = world.street(player.x, player.z);
  const east = Math.round(player.x), north = Math.round(-player.z);
  $('stats').textContent = [
    `${gridRef(player.x, player.z) || 'off the grid'}   ${Math.abs(east)} m ${east < 0 ? 'west' : 'east'}, ${Math.abs(north)} m ${north < 0 ? 'south' : 'north'} of the station   facing ${COMPASS[Math.round(player.heading / 45) % 8]}`,
    `${player.speed.toFixed(1)} m/s${player.fast ? `  FAST (${player.pace} m/s)` : ''}${player.flying ? `  FLYING ${Math.round(player.above)} m up` : ''}${player.ghost ? '  THROUGH WALLS' : ''}   ${scene.fog.far >= CLEAR ? 'no fog' : `fog ${Math.round(scene.fog.far)} m`}${laid ? `   photo of ${laid.year} on the ground` : ''}   ${Math.round(world.triangles / 1000)}k triangles   ${fps} fps`,
    [night.real ? `${clockTime(night.time())} on ${dateWords(year.date)} in Eslöv, ${year.season}, sun ${Math.abs(night.sun).toFixed(0)}° ${night.sun < 0 ? 'below' : 'above'} the horizon` : (year.real || year.season !== 'summer') && `${year.season}, ${dateWords(year.date)}`, weather.live ? `now in Eslöv: ${weatherWords()}` : weather.kind !== 'grey' && weather.want.words].filter(Boolean).join('   '),
    pack.places.map((p, n) => `${n + 1} ${p.name}`).join('   '),
  ].filter(Boolean).join('\n');
}
const weatherWords = () => { const w = weather.want; return [w.words, Number.isFinite(w.temperature) && `${w.temperature.toFixed(0).replace('-0', '0')} °C`, windWords(w)].filter(Boolean).join(', '); };
async function followWeather(live) {
  const came = await weather.follow(live); $('credit').textContent = credit + (weather.live ? ' · Weather: forecast by SMHI, CC BY 4.0' : '');
  if (came !== null) flash(came ? `Now in Eslöv: ${weatherWords()}` : 'The weather from SMHI did not load');
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - frame.last) / 1000 || 0);
  frame.last = now;
  if (!map?.open) player.update(dt); else player.contact = false;
  year.step(dt); weather.step(dt); clearFog();
  const far = sight(weather.want), seen = scene.fog.far > far + 1 ? Math.ceil(scene.fog.far / 50) * 50 : far;      // houses go when they are out of sight, not before
  world.update(player.x, player.z, Math.max(150, seen + 40)); world.work(8);
  for (const g of world.gates) g.update(dt, now);
  camera.position.set(player.x + player.sway * Math.cos(player.yaw), player.height, player.z - player.sway * Math.sin(player.yaw));
  camera.rotation.set(player.pitch, player.yaw, 0);
  night.update(dt, now, scene.fog.far);
  weather.show(dt, { eye: camera.position, sky, night: LIGHT.night.value, dim: night.dim, indoors: player.indoors || night.sheltered, lines: renderer.domElement.height });
  const dim = world.materials.room.userData.inside; dim.value += ((player.indoors ? 1 : 0) - dim.value) * Math.min(1, dt * 4);
  shadows.update(camera.position, scene.fog.far); renderer.render(scene, camera);
  if (map && !map.open) map.mini(player.indoors && player.y < -1);
  frames++; since += dt;
  if (since >= 0.5) { fps = Math.round(frames / since); frames = 0; since = 0; if (settings.hud) readout(); }
}

// Goes to a grid square ("N15-37") or a street, facing the middle of the square. False if there is no such place.
function goTo(text) {
  const box = gridBox(text), at = box ? { x: (box[0] + box[2]) / 2, z: (box[1] + box[3]) / 2 } : world.findStreet(text);
  if (!at) return false;
  world.prepare(at.x, at.z);
  const [x, z] = world.openSpot(at.x, at.z), far = Math.hypot(at.x - x, at.z - z) > 1;
  player.place({ x, z, yaw: far ? Math.atan2(x - at.x, z - at.z) : player.yaw });
  return true;
}
// Goes to a place from the list on the map: one to start from, a street, or anything with a name, which one then looks at.
function visit(to) {
  closeMap(); if (to.street) goTo(to.street); else { world.prepare(to.x, to.z); player.place(to.place ?? world.viewSpot(to.x, to.z)); } flash(to.name);
}
// Lays the aerial photo of the next year on the ground, starting with that of the year of the game. After the last one the ground is as it was.
async function nextPhoto() {
  if (!map?.photos.length) { flash('There are no photos here. "npm run photos" makes them.'); return; }
  const first = map.photos.findIndex((p) => p.year === travel.now.year), order = map.photos.map((_, n) => map.photos[(n + Math.max(0, first)) % map.photos.length]), next = order[order.indexOf(laid) + 1] ?? null; laid = next;
  if (!next) { world.setPhoto(null); flash('The ground as the game paints it'); return; }
  flash(`Loading the photo of ${next.year}…`);
  try {
    const image = await map.picture(next).ready; if (laid !== next) return;
    const texture = new THREE.Texture(image); texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = 4; texture.needsUpdate = true;
    const old = world.photo?.texture; world.setPhoto({ texture, west: next.west, north: next.north, wide: next.wide, high: next.high }); old?.dispose(); flash(`The ground as it was photographed in ${next.year}`);
  } catch { laid = null; flash('The photo did not load'); }
}
// Takes the photo away again.
function noPhoto() { laid = null; const old = world.photo?.texture; if (old) { world.setPhoto(null); old.dispose(); } }

// Puts the player into the town of another year: on the same spot if one can stand there, with the same light, season and weather.
function enter(town) {
  const { bounds } = town.pack, { yaw, pitch } = player, spot = [Math.max(bounds.west + 2, Math.min(bounds.east - 2, player.x)), Math.max(bounds.north + 2, Math.min(bounds.south - 2, player.z))], out = Math.hypot(spot[0] - player.x, spot[1] - player.z) > 1;
  noPhoto(); pack = town.pack; travel.now = town.about; travel.mark(town.about);
  world.enter(pack); player.bounds = bounds; world.update(...spot, 250); settle(town);
  const [x, z] = player.ghost || player.flying ? spot : world.openSpot(...spot); player.place({ x, z, yaw }); player.pitch = pitch;
  return out;
}
// What stands in the town besides houses, and what is told about it.
function settle(town) {
  const { about, plan } = town;
  world.gates = pack.gates.map((g) => new Gate(scene, world, g)); $('about').textContent = about.says; $('status').textContent = `Eslöv, ${about.year}.`;
  night.enter(pack); map = plan ? sheets : null; map?.enter(town); if (!map) $('mini').hidden = true;      // the map is an extra: without it the walk goes on
}
// The way there: the screen goes dark until the other town is ready. Whoever changes their mind on the way ends up in the last year they chose.
async function travelTo(about) {
  if (!about || (about === travel.now && !trip)) return;
  const mine = ++trip, walking = $('start').hidden, tell = (text) => { if (walking) flash(text, 60); else $('status').textContent = text; }; travel.mark(about); tell(`Eslöv, ${about.year}…`); if (walking) black(1, 0.35); else ways(false);
  let town = null;
  try { [town] = await Promise.all([travel.fetch(about, (got, total) => { if (mine === trip) tell(loading(about, got, total)); }), new Promise((done) => { setTimeout(done, walking ? 400 : 0); })]); } catch (err) { console.warn(err); }
  if (mine !== trip) return;
  trip = 0; const out = town && about !== travel.now && enter(town); black(0, 0.8); ways(true); travel.mark(travel.now);
  if (!town) { tell(`Eslöv of ${about.year} did not load`); if (walking) flash(`Eslöv of ${about.year} did not load`); } else if (walking) flash(`Eslöv, ${about.year}${out ? '. The old photo ends here, so you were moved in' : ''}`);
}
const loading = (about, got, total) => (total ? `Loading Eslöv of ${about.year}… ${Math.round(got / total * 100)}%` : `Loading Eslöv of ${about.year}… ${(got / 1048576).toFixed(1)} MB`);
const ways = (on) => { for (const id of ['go', 'gonight', 'gonow']) $(id).disabled = !on; };

let flashed = 0;
function flash(text, seconds = 3) { $('flash').textContent = text; clearTimeout(flashed); flashed = setTimeout(() => { $('flash').textContent = ''; }, seconds * 1000); }
function black(v, seconds) { $('black').style.transition = `opacity ${seconds}s`; $('black').style.opacity = v; }
// Words for what happens in the town. Nothing uses them since the gloson went.
let saying = 0;
// eslint-disable-next-line no-unused-vars
function say(text, seconds) { $('say').textContent = text; clearTimeout(saying); if (seconds) saying = setTimeout(() => { $('say').textContent = ''; }, seconds * 1000); }
function openMap() { document.exitPointerLock?.(); player.keys.clear(); map.show(); }
function closeMap() { map.hide(); player.keys.clear(); }
$('mapclose').addEventListener('click', closeMap);

function readouts(on) { settings.hud = on; for (const id of ['hud', 'when', 'sight']) $(id).hidden = !on; }
function closeGoTo() { $('goto').hidden = true; $('goto').classList.remove('wrong'); $('goto').blur(); }
$('goto').addEventListener('keydown', (e) => {
  e.stopPropagation();                                       // the letters are not for walking
  if (e.key === 'Escape') closeGoTo();
  else if (e.key === 'Enter') { if (goTo($('goto').value)) closeGoTo(); else $('goto').classList.add('wrong'); }
  else $('goto').classList.remove('wrong');
});

addEventListener('keydown', (e) => {
  if (!player || e.repeat || !$('start').hidden) return;
  if (map?.open) { if (e.code === 'KeyM' || e.code === 'Escape') closeMap(); else if (e.code === 'Enter') map.travel(); return; }
  const digit = /^Digit([1-9])$/.exec(e.code);
  if (digit && pack.places[digit[1] - 1]) player.place(pack.places[digit[1] - 1]);
  else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
    const n = STEPS.indexOf(settings.fog) + (e.code === 'BracketLeft' ? -1 : 1);
    setFog(STEPS[Math.max(0, Math.min(STEPS.length - 1, n))]); flash(settings.fog >= CLEAR ? 'No fog' : `You see ${sightWords(settings.fog)}`);
  } else if (e.code === 'KeyP') { settings.coarse = !settings.coarse; resize(); }
  else if (e.code === 'KeyB') { const w = world.gates.some((g) => g.want) ? 0 : 1; for (const g of world.gates) g.want = w; }
  else if (e.code === 'KeyM' && map && !e.ctrlKey && !e.metaKey) openMap();
  else if (e.code === 'KeyV') $('mini').hidden = !$('mini').hidden;
  else if (e.code === 'KeyO') nextPhoto();
  else if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey) { const to = travel.beside(e.shiftKey ? 1 : -1); if (to) travelTo(to); else flash(e.shiftKey ? 'There is no later year yet' : 'There is no earlier year yet'); }
  else if (e.code === 'KeyL') { night.toggle(); flash(night.dark ? 'It is getting dark' : 'It is getting light'); }
  else if (e.code === 'KeyT' && !e.ctrlKey && !e.metaKey) { const now = !night.real; year.follow(now); night.follow(now); flash(now ? `${clockTime(night.time())} on ${dateWords(year.date)} in Eslöv, ${sunWords(night.sun)}` : `The clock stands still, by ${night.dark ? 'night' : 'day'}`); }
  else if (e.code === 'KeyJ' && !e.ctrlKey && !e.metaKey) { year.turn(e.shiftKey ? -1 : 1); flash(`${year.season[0].toUpperCase()}${year.season.slice(1)}, ${dateWords(year.date)}`); }
  else if (e.code === 'KeyY' && !e.ctrlKey && !e.metaKey) { weather.turn(e.shiftKey ? -1 : 1); followWeather(false); flash(`Weather: ${weather.want.words}`); }
  else if (e.code === 'KeyU' && !e.ctrlKey && !e.metaKey) { if (weather.live) flash('The weather stays as it is'); else flash('Asking SMHI for the weather…'); followWeather(!weather.live); }
  else if (e.code === 'KeyK') flash(night.silence() ? 'Sound off' : 'Sound on');
  else if (e.code === 'KeyF') { player.fast = !player.fast; player.shifted(); }
  else if ((e.key === '+' || e.key === '=' || e.key === '-') && !e.ctrlKey && !e.metaKey) player.shift(e.key === '-' ? -1 : 1);
  else if (e.code === 'KeyX' && !e.ctrlKey && !e.metaKey) { player.fly(); flash(player.flying ? 'Flying: Space up, C down, the wheel for the speed' : 'Back on the ground'); }
  else if (e.code === 'KeyN') player.ghost = !player.ghost;
  else if (e.code === 'KeyH') readouts(!settings.hud);
  else if (e.code === 'KeyR') player.place(pack.spawn);
  else if (e.code === 'KeyI' && !e.ctrlKey && !e.metaKey) $('help').hidden = !$('help').hidden;
  else if (e.code === 'Escape') $('help').hidden = true;
  else if (e.code === 'KeyG' && $('start').hidden && !e.ctrlKey && !e.metaKey) {
    e.preventDefault(); document.exitPointerLock?.(); player.keys.clear();
    readouts(true); $('goto').hidden = false; $('goto').focus(); $('goto').select();
  }
});

// `saved` is what the page kept from before a reload by its host, if anything.
async function start(saved = {}) {
  // A link can carry a spot and a year: #N15-37, or #year=1973&x=120&z=-40&yaw=90 (metres east and south of the station, compass degrees).
  const q = new URLSearchParams(location.hash.slice(1)); let town;
  try {
    travel = await Travel.open(); const about = travel.find(q.get('year') ?? saved.year) ?? travel.start;
    town = await travel.fetch(about, (got, total) => { $('status').textContent = loading(about, got, total); });
  } catch (err) {
    $('status').textContent = `The map did not load (${err.message}). Run "npm run map" first.`;
    return;
  }
  pack = town.pack; travel.now = town.about;
  world = new World(scene, pack, renderer);
  player = new Player(canvas, world, pack.bounds);
  player.wanted = () => !map?.open && $('goto').hidden && $('start').hidden; player.lost = () => flash('Click to look around with the mouse'); player.shifted = () => flash(player.fast ? `${player.pace} m/s` : 'The usual pace');
  player.place(q.has('x') ? { x: Number(q.get('x')), z: Number(q.get('z')), yaw: -Number(q.get('yaw') || 0) * Math.PI / 180 } : pack.spawn);
  if (location.hash && !q.has('x') && !q.has('year')) goTo(decodeURIComponent(location.hash.slice(1)));
  if (Number.isFinite(saved.x) && Number.isFinite(saved.z)) player.place(saved);
  shadows = new Shadows(renderer, scene, world); year = new Year(world.shapes); weather.cold = () => year.season === 'winter';
  night = new Night({ scene, renderer, world, player, pack, sky, weather, year });
  for (const id of ['sight', 'sightstart']) sliders.add($(id)); setFog(STEPS.includes(saved.fog) ? saved.fog : keptSight() ?? settings.fog);
  hot?.snapshot?.(() => ({ year: travel.now.year, x: player.x, z: player.z, yaw: player.yaw, fog: settings.fog }));
  $('credit').textContent = credit = 'Map data © OpenStreetMap contributors, ODbL · Aerial photos, laser scans and building register © Lantmäteriet, CC BY 4.0';
  const photos = await fetch('./map/photos.json').then((r) => r.json()).catch(() => []);
  sheets = new TownMap(photos, { map: $('map'), sheet: $('sheet'), mini: $('mini'), years: $('years'), go: $('mapgo'), under: $('mapunder'), note: $('mapnote'), score: $('mapscore'), card: $('mapplace'), list: $('maplist') }, () => player, (x, z) => { world.prepare(x, z); const [a, b] = world.openSpot(x, z); player.place({ x: a, z: b, yaw: player.yaw }); }, visit);
  $('help').append($('start').querySelector('table').cloneNode(true));      // the keys, to look at on the way
  settle(town); for (const id of ['when', 'whenever']) travel.buttons($(id), travelTo); travel.mark(town.about);
  for (const [id, light] of [['go', 0], ['gonight', 1], ['gonow', 'real']]) { $(id).disabled = false; $(id).addEventListener('click', (e) => { if (light === 'real') { year.follow(true); night.follow(true); followWeather(true); } else night.want = light; night.wake(); $('start').hidden = true; readouts(settings.hud); $('mini').hidden = !map; if (e.pointerType !== 'touch') player.capture(); }); }
  window.kp = { get pack() { return pack; }, travel, travelTo, light: LIGHT, world, player, settings, setFog, resize, renderer, camera, goTo, night, weather, year, shadows, get map() { return map; }, nextPhoto };
  requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
if (hot?.ready) hot.ready((data) => start(data || {})); else start(hot?.data ?? {});
