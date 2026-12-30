// The walker: keys, mouse and touch in, a position and a direction out.
// At yaw 0 the player looks north, which is -z.

const EYE = 1.65, RADIUS = 0.32, WALK = 1.45, RUN = 4.5, TURN = 1.9, LOOK = 0.0022, STEEP = 1.1;
// To look around the town, not for the game: how fast one can go (F, then the wheel or + and -), flying at an easy pace and with Shift, and how high.
const FAST = [20, 40, 80, 160], GLIDE = 8, SWOOP = 16, CEILING = 1000;
// Only Chrome under Linux loses the pointer, see mouse(). Firefox must be left alone: it puts up a notice each time the mouse is taken.
const LOSES = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) && /Chrome\//.test(navigator.userAgent);

export class Player {
  constructor(canvas, world, bounds) {
    this.canvas = canvas; this.world = world; this.bounds = bounds;
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.pitch = 0; this.height = EYE;
    this.fast = false; this.gear = 1; this.flying = false; this.rolled = 0; this.ghost = false; this.speed = 0; this.resetWalk();
    this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.touches = new Map();
    this.flow = { x: 0, y: 0, at: -1e9, far: 0, nothing: 0 }; this.grabbing = false; this.grabbed = -1e9; this.stuck = 0;
    this.listen();
  }

  // Who flies there arrives as high over the ground as they were.
  resetWalk() { this.contact = false; this.drive = this.speed = this.steps = this.bob = this.sway = this.slope = this.effort = 0; }
  place({ x, z, yaw = 0 }) { this.resetWalk(); const up = this.flying ? this.above : 0; this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0; this.y = this.feet = this.world.floor(x, z, this.world.ground(x, z) + 0.3) + up; this.indoors = this.world.indoors && up < 4; }

  listen() {
    const c = this.canvas;
    addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey) this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    c.addEventListener('click', () => this.capture());
    c.addEventListener('wheel', (e) => {                      // a notch is about 100, less on a scaled display; a touchpad sends many small ones
      if (e.ctrlKey) return;
      this.rolled -= e.deltaMode ? e.deltaY * 40 : e.deltaY; if (Math.abs(this.rolled) >= 60) { this.shift(Math.sign(this.rolled)); this.rolled = 0; }
    }, { passive: true });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === c || this.grabbing) this.mouse(e.movementX, e.movementY); });

    // Touch: the left half of the screen is a stick, the right half turns the head.
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.touched = true;
      this.touches.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, move: e.clientX < innerWidth / 2 });
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      if (t.move) this.stick = { x: Math.max(-1, Math.min(1, (e.clientX - t.x0) / 60)), y: Math.max(-1, Math.min(1, (e.clientY - t.y0) / 60)) };
      else this.look((e.clientX - t.x) * 2.2, (e.clientY - t.y) * 2.2);
      t.x = e.clientX; t.y = e.clientY;
    });
    const end = (e) => { const t = this.touches.get(e.pointerId); if (t?.move) this.stick = { x: 0, y: 0 }; this.touches.delete(e.pointerId); };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }

  // Takes the mouse. Only works from a click, and some pages refuse it.
  capture() {
    if (this.touched) return;
    try { this.canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* the arrow keys still turn */ }
  }

  // On a scaled display under Linux, Chrome puts the hidden pointer back in the lower right corner of the
  // window and not in the middle. There it is stuck: one can look left but not right. A stuck pointer
  // sends moves of nothing, many in a row and in the middle of a swing. Then the view keeps turning as it did,
  // and the mouse is taken anew, which brings the pointer back to where it was clicked. Once that has happened
  // it is also done in quiet moments. A slow hand on a scaled display sends moves of nothing too, as half a
  // pixel is rounded down, but one or two at a time: those mean nothing.
  mouse(dx, dy) {
    const now = performance.now(), f = this.flow;
    if (now - this.grabbed < 250 && Math.abs(dx) + Math.abs(dy) > innerWidth * 0.2) return;      // the pointer on its way back
    if ((dx || dy) && !this.grabbing) { const k = now - f.at > 120 ? 1 : 0.4; f.x += (dx - f.x) * k; f.y += (dy - f.y) * k; f.at = now; f.far += Math.abs(dx) + Math.abs(dy); f.nothing = 0; this.look(dx, dy); return; }
    if (!LOSES) return;
    if (!this.grabbing) f.nothing++;
    const swing = Math.hypot(f.x, f.y) > 3 && now - f.at < 400;
    if (swing && (this.grabbing || f.nothing > 2)) this.look(f.x, f.y);
    if (!this.grabbing && f.far > 100 && f.nothing >= (swing ? 3 : 25)) { this.stuck++; this.regrab(); }
  }
  regrab() {
    if (this.grabbing || !this.wanted()) return;
    this.grabbing = true; const done = () => { this.grabbing = false; this.grabbed = performance.now(); this.flow.nothing = 0; this.flow.far = 0; if (!this.wanted()) document.exitPointerLock(); };
    try { document.exitPointerLock(); const p = this.canvas.requestPointerLock(); if (p?.then) p.then(done, () => { done(); this.lost(); }); else setTimeout(done, 60); } catch { done(); this.lost(); }
  }
  wanted() { return true; }                                  // is there anything to look at? the page says so
  lost() {}                                                  // the mouse could not be taken back

  look(dx, dy) {
    this.yaw -= dx * LOOK;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * LOOK));
  }

  // Faster (1) or slower (-1), for who goes fast or flies. Below the slowest is the usual pace.
  shift(way) {
    if (!this.fast && !this.flying) return;
    if (!this.fast) { if (way > 0) { this.fast = true; this.gear = 0; } } else if (this.gear + way < 0) this.fast = false; else this.gear = Math.min(FAST.length - 1, this.gear + way);
    this.shifted();
  }
  shifted() {}                                               // the page can say how fast it is now
  get pace() { const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); return this.fast ? FAST[this.gear] : this.flying ? (run ? SWOOP : GLIDE) : run ? RUN : WALK; }

  // Up in the air, or back on the ground: then on a spot outside the walls, as one can come down in the middle of a house.
  fly() {
    this.flying = !this.flying; if (this.flying || this.ghost || this.indoors || this.y < this.world.ground(this.x, this.z) - 1) return;
    [this.x, this.z] = this.world.openSpot(this.x, this.z, 0.4);
  }
  get above() { return Math.max(0, this.y - this.world.ground(this.x, this.z)); }

  update(dt) {
    if (this.stuck && this.flow.far > 250 && performance.now() - this.flow.at > 250 && document.pointerLockElement === this.canvas) this.regrab();
    const k = this.keys, on = (...codes) => codes.some((c) => k.has(c));
    this.yaw += ((on('ArrowLeft', 'KeyQ') ? 1 : 0) - (on('ArrowRight', 'KeyE') ? 1 : 0)) * TURN * dt;
    let ahead = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) - this.stick.y;
    let side = (on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0) + this.stick.x;
    const len = Math.hypot(ahead, side);
    if (len > 1) { ahead /= len; side /= len; }
    this.contact = false;
    if (this.flying) { this.resetWalk(); this.soar(ahead, side, (on('Space') ? 1 : 0) - (on('KeyC') ? 1 : 0), dt); return; }
    // Ease into motion, stop on release. The grade follows the last half metre.
    const target = this.pace;
    this.drive = !len || this.fast ? 0 : Math.min(target, this.drive + dt * target / 0.25);
    const pace = this.fast ? target : this.drive / (1 + Math.max(0, this.slope) * 1.6);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let x = this.x + (-sin * ahead + cos * side) * pace * dt, z = this.z + (-cos * ahead - sin * side) * pace * dt;
    if (!this.ghost) { [x, z] = this.world.push(x, z, RADIUS, this.y); [x, z] = this.climb(x, z); }
    const b = this.bounds;
    x = Math.max(b.west, Math.min(b.east, x)); z = Math.max(b.north, Math.min(b.south, z));
    const moved = Math.hypot(x - this.x, z - this.z);
    this.speed = dt > 0 ? moved / dt : 0;
    const previous = this.y;
    this.x = x; this.z = z; this.y = this.world.floor(x, z, this.y); this.indoors = this.world.indoors;
    this.feet += (this.y - this.feet) * Math.min(1, dt * 14);                        // the eyes follow softly
    if (!len || this.fast || this.speed < 0.02) this.slope = 0;
    else this.slope += (Math.max(-0.5, Math.min(0.5, (this.y - previous) / moved)) - this.slope) * Math.min(1, moved * 2);
    const moving = !this.fast && len && this.speed > 0.02;
    this.effort += ((moving ? Math.min(1, this.speed / RUN) : 0) - this.effort) * dt * 0.55;
    const run = Math.min(1, Math.max(0, (this.speed - WALK) / (RUN - WALK)));
    if (moving) {
      const before = Math.floor(this.steps);
      this.steps += moved / (0.72 + 0.63 * run);
      this.contact = Math.floor(this.steps) !== before;
    }
    const phase = this.steps * Math.PI, amount = moving ? Math.min(1, this.speed / WALK) : 0;
    this.sway += (Math.cos(phase) * 0.018 * amount - this.sway) * Math.min(1, dt * 16);
    this.bob = moving ? (0.018 + run * 0.009) * (1 - Math.cos(2 * phase)) * amount : this.bob * Math.exp(-dt * 20);
    this.height = this.feet + EYE + this.bob;
  }

  // Flying goes where one looks, through walls and roofs, but not into the ground. Space and C go straight up and down.
  soar(ahead, side, up, dt) {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), level = Math.cos(this.pitch) * ahead, dx = -sin * level + cos * side, dy = Math.sin(this.pitch) * ahead + up, dz = -cos * level - sin * side;
    const step = this.pace * dt / Math.max(1, Math.hypot(dx, dy, dz)), b = this.bounds, x = Math.max(b.west, Math.min(b.east, this.x + dx * step)), z = Math.max(b.north, Math.min(b.south, this.z + dz * step));
    const floor = this.world.floor(x, z, this.y), y = Math.max(floor, Math.min(CEILING, this.y + dy * step));
    this.speed = dt > 0 ? Math.hypot(x - this.x, y - this.y, z - this.z) / dt : 0;
    this.x = x; this.z = z; this.y = this.feet = y; this.height = y + EYE; this.indoors = this.world.indoors && y - floor < 4;      // high over the station is not in it
  }

  // Nobody walks up a wall, or over the edge of one. If the way is too steep, the part of the step along x or along z may still do.
  climb(x, z) {
    const w = this.world, here = w.floor(this.x, this.z, this.y), ok = (a, b) => {
      const l = Math.hypot(a - this.x, b - this.z); if (l < 1e-6) return true;
      const reach = Math.max(l, 0.5), rise = w.floor(this.x + (a - this.x) / l * reach, this.z + (b - this.z) / l * reach, this.y) - here;
      if (Math.abs(rise) < STEEP * reach) return true;
      return rise < 0 && Math.abs(w.floor(this.x - (a - this.x) / l * reach, this.z - (b - this.z) / l * reach, this.y + 2) - here) > STEEP * reach;      // already on a steep bank: down is always open
    };
    return ok(x, z) ? [x, z] : ok(x, this.z) ? [x, this.z] : ok(this.x, z) ? [this.x, z] : [this.x, this.z];
  }

  // Compass heading in degrees: 0 is north, 90 is east.
  get heading() { return ((-this.yaw * 180 / Math.PI) % 360 + 360) % 360; }
}
