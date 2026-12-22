const LOOK_MOUSE = 0.0021, LOOK_TOUCH = 0.0052, STICK = 50;

/** キーボード・マウス・タッチを「移動量」「視点」「操作ボタン」にまとめる */
export class Input {
  constructor(canvas, stick, on) {
    this.canvas = canvas;
    this.stick = stick;
    this.knob = stick.firstElementChild;
    this.on = on;                 // {look, act, leave, key, touchKey}
    this.enabled = false;
    this.down = new Set();
    this.touch = { x: 0, y: 0, run: false };
    this.ptr = new Map();         // pointerId -> {kind, x, y}

    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') { on.leave(); return; }
      if (e.repeat) return;
      if (on.key(e.code, true)) return;
      this.down.add(e.code);
      if (e.code === 'KeyE') on.act();
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => { on.key(e.code, false); this.down.delete(e.code); });
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.pdown(e));
    canvas.addEventListener('pointermove', (e) => this.pmove(e));
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => this.pup(e));
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  lock() {
    // 使えない環境では、ドラッグで見まわす方式のまま続ける
    try { this.canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* 同上 */ }
  }

  unlock() { if (this.locked) document.exitPointerLock(); }

  reset() {
    this.down.clear();
    for (const id of [...this.ptr.keys()]) this.pup({ pointerId: id });
    this.on.blur();
  }

  pdown(e) {
    if (!this.enabled) return;
    if (!this.locked) this.canvas.setPointerCapture?.(e.pointerId);
    const p = { kind: 'look', x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
    if (this.on.touchKey(e.pointerId, e.clientX, e.clientY)) p.kind = 'key';
    else if (this.on.playing()) p.kind = 'look';
    else if (p.touch && e.clientX < innerWidth * 0.45 && ![...this.ptr.values()].some((q) => q.kind === 'move')) {
      p.kind = 'move';
      p.ox = p.x; p.oy = p.y;
      this.stick.style.left = p.x + 'px';
      this.stick.style.top = p.y + 'px';
      this.stick.classList.add('on');
    } else if (!p.touch && !this.locked) this.lock();
    this.ptr.set(e.pointerId, p);
  }

  pmove(e) {
    if (!this.enabled) return;
    if (this.locked) { this.on.look(e.movementX * LOOK_MOUSE, e.movementY * LOOK_MOUSE); return; }
    const p = this.ptr.get(e.pointerId);
    if (!p) return;
    if (p.kind === 'key') { this.on.touchKey(e.pointerId, e.clientX, e.clientY); return; }
    if (p.kind === 'move') {
      let dx = e.clientX - p.ox, dy = e.clientY - p.oy;
      const d = Math.hypot(dx, dy);
      this.touch.run = d > STICK * 1.35;
      if (d > STICK) { dx *= STICK / d; dy *= STICK / d; }
      this.touch.x = dx / STICK;
      this.touch.y = -dy / STICK;
      this.knob.style.transform = `translate(${dx}px,${dy}px)`;
      return;
    }
    const k = p.touch ? LOOK_TOUCH : LOOK_MOUSE * 1.6;
    // 指やドラッグは景色をつかんで動かす向き
    this.on.look(-(e.clientX - p.x) * k, -(e.clientY - p.y) * k);
    p.x = e.clientX; p.y = e.clientY;
  }

  pup(e) {
    const p = this.ptr.get(e.pointerId);
    this.ptr.delete(e.pointerId);
    if (p?.kind === 'key') this.on.touchKey(e.pointerId, null);
    if (p?.kind === 'move') {
      Object.assign(this.touch, { x: 0, y: 0, run: false });
      this.knob.style.transform = '';
      this.stick.classList.remove('on');
    }
  }

  axes() {
    const d = this.down, h = (a, b) => (d.has(a) || d.has(b) ? 1 : 0);
    return {
      x: h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft') + this.touch.x,
      z: h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown') + this.touch.y,
      run: d.has('ShiftLeft') || d.has('ShiftRight') || this.touch.run,
    };
  }
}
