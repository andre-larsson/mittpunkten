// The walker: keys, mouse and touch in, a position and a direction out.
// At yaw 0 the player looks north, which is -z.

const EYE = 1.65, RADIUS = 0.32, WALK = 2.4, RUN = 5.5, FAST = 40, TURN = 1.9, LOOK = 0.0022, STEEP = 1.1;
// Only Chrome under Linux loses the pointer, see mouse(). Firefox must be left alone: it puts up a notice each time the mouse is taken.
const LOSES = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) && /Chrome\//.test(navigator.userAgent);

export class Player {
  constructor(canvas, world, bounds) {
    this.canvas = canvas; this.world = world; this.bounds = bounds;
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.pitch = 0; this.height = EYE;
    this.fast = false; this.ghost = false; this.speed = 0; this.stride = 0;
    this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.touches = new Map();
    this.flow = { x: 0, y: 0, at: -1e9, far: 0, nothing: 0 }; this.grabbing = false; this.grabbed = -1e9; this.stuck = 0;
    this.listen();
  }

  place({ x, z, yaw = 0 }) { this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0; this.y = this.feet = this.world.floor(x, z, this.world.ground(x, z) + 0.3); this.indoors = this.world.indoors; }

  listen() {
    const c = this.canvas;
    addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey) this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    c.addEventListener('click', () => this.capture());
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

  update(dt) {
    if (this.stuck && this.flow.far > 250 && performance.now() - this.flow.at > 250 && document.pointerLockElement === this.canvas) this.regrab();
    const k = this.keys, on = (...codes) => codes.some((c) => k.has(c));
    this.yaw += ((on('ArrowLeft', 'KeyQ') ? 1 : 0) - (on('ArrowRight', 'KeyE') ? 1 : 0)) * TURN * dt;
    let ahead = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) - this.stick.y;
    let side = (on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0) + this.stick.x;
    const len = Math.hypot(ahead, side);
    if (len > 1) { ahead /= len; side /= len; }
    const pace = this.fast ? FAST : on('ShiftLeft', 'ShiftRight') ? RUN : WALK;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let x = this.x + (-sin * ahead + cos * side) * pace * dt, z = this.z + (-cos * ahead - sin * side) * pace * dt;
    if (!this.ghost) { [x, z] = this.world.push(x, z, RADIUS, this.y); [x, z] = this.climb(x, z); }
    const b = this.bounds;
    x = Math.max(b.west, Math.min(b.east, x)); z = Math.max(b.north, Math.min(b.south, z));
    const moved = Math.hypot(x - this.x, z - this.z);
    this.speed = dt > 0 ? moved / dt : 0;
    this.stride += moved;
    this.x = x; this.z = z; this.y = this.world.floor(x, z, this.y); this.indoors = this.world.indoors;
    this.feet += (this.y - this.feet) * Math.min(1, dt * 14);                        // the eyes follow softly
    // A small bob at walking pace: one step is about 0.75 m.
    this.height = this.feet + EYE + (this.fast ? 0 : Math.sin(this.stride / 0.75 * Math.PI) * 0.03 * Math.min(1, this.speed / WALK));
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
