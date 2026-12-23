// The walker: keys, mouse and touch in, a position and a direction out.
// At yaw 0 the player looks north, which is -z.

const EYE = 1.65, RADIUS = 0.32, WALK = 2.4, RUN = 5.5, FAST = 40, TURN = 1.9, LOOK = 0.0022;

export class Player {
  constructor(canvas, world, bounds) {
    this.canvas = canvas; this.world = world; this.bounds = bounds;
    this.x = 0; this.z = 0; this.yaw = 0; this.pitch = 0; this.height = EYE;
    this.fast = false; this.ghost = false; this.speed = 0; this.stride = 0;
    this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.touches = new Map();
    this.listen();
  }

  place({ x, z, yaw = 0 }) { this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0; }

  listen() {
    const c = this.canvas;
    addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey) this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    c.addEventListener('click', () => this.capture());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === c) this.look(e.movementX, e.movementY); });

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

  look(dx, dy) {
    this.yaw -= dx * LOOK;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * LOOK));
  }

  update(dt) {
    const k = this.keys, on = (...codes) => codes.some((c) => k.has(c));
    this.yaw += ((on('ArrowLeft', 'KeyQ') ? 1 : 0) - (on('ArrowRight', 'KeyE') ? 1 : 0)) * TURN * dt;
    let ahead = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) - this.stick.y;
    let side = (on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0) + this.stick.x;
    const len = Math.hypot(ahead, side);
    if (len > 1) { ahead /= len; side /= len; }
    const pace = this.fast ? FAST : on('ShiftLeft', 'ShiftRight') ? RUN : WALK;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let x = this.x + (-sin * ahead + cos * side) * pace * dt, z = this.z + (-cos * ahead - sin * side) * pace * dt;
    if (!this.ghost) [x, z] = this.world.push(x, z, RADIUS);
    const b = this.bounds;
    x = Math.max(b.west, Math.min(b.east, x)); z = Math.max(b.north, Math.min(b.south, z));
    const moved = Math.hypot(x - this.x, z - this.z);
    this.speed = dt > 0 ? moved / dt : 0;
    this.stride += moved;
    this.x = x; this.z = z;
    // A small bob at walking pace: one step is about 0.75 m.
    this.height = EYE + (this.fast ? 0 : Math.sin(this.stride / 0.75 * Math.PI) * 0.03 * Math.min(1, this.speed / WALK));
  }

  // Compass heading in degrees: 0 is north, 90 is east.
  get heading() { return ((-this.yaw * 180 / Math.PI) % 360 + 360) % 360; }
}
