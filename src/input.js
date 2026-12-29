const LOOK_MOUSE = 0.0021, LOOK_TOUCH = 0.0052, STICK = 50;

/** キーボード・マウス・タッチを「移動量」「視点」「操作ボタン」にまとめる */
export class Input {
  constructor(canvas, stick, on) {
    this.canvas = canvas;
    this.stick = stick;
    this.knob = stick.firstElementChild;
    this.on = on;                 // {look, act, leave, key, touchKey, point}
    this.enabled = false;
    this.down = new Set();
    this.touch = { x: 0, y: 0, run: false };
    this.ptr = new Map();         // pointerId -> {kind, x, y}

    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') { on.leave(); return; }
      if (e.repeat) return;
      if (on.key(e.code, true)) { if (e.code === 'Space') e.preventDefault(); return; }      // 選ばれているボタンまで押さない
      this.down.add(e.code);
      if (e.code === 'KeyE') on.act();
      if (e.code === 'Space') on.jump?.();
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => { on.key(e.code, false); this.down.delete(e.code); });
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.pdown(e));
    canvas.addEventListener('pointermove', (e) => this.pmove(e));
    canvas.addEventListener('wheel', (e) => { if (this.enabled) { e.preventDefault(); on.zoom?.(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0025)); } }, { passive: false });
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
    const [x, y, width] = this.on.point(e);      // 横に回した画面の中での位置
    const p = { kind: 'look', x, y, touch: e.pointerType !== 'mouse' };
    if (this.on.touchKey(e.pointerId, x, y)) p.kind = 'key';
    else if (this.on.playing()) p.kind = 'look';
    else if (p.touch && x < width * 0.45 && ![...this.ptr.values()].some((q) => q.kind === 'move')) {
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
    const [x, y] = this.on.point(e);
    if (p.kind === 'key') { this.on.touchKey(e.pointerId, x, y); return; }
    if (p.kind === 'move') {
      let dx = x - p.ox, dy = y - p.oy;
      const d = Math.hypot(dx, dy);
      this.touch.run = d > STICK * 1.35;
      if (d > STICK) { dx *= STICK / d; dy *= STICK / d; }
      this.touch.x = dx / STICK;
      this.touch.y = -dy / STICK;
      this.knob.style.transform = `translate(${dx}px,${dy}px)`;
      return;
    }
    // 2本の指を広げる・つまむと、近づく・離れる
    const pair = [...this.ptr.values()].filter((q) => q.kind === 'look' && q.touch);
    if (pair.length === 2) {
      const [a, b] = pair, before = Math.hypot(a.x - b.x, a.y - b.y); p.x = x; p.y = y;
      this.on.zoom?.(before / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)));
      return;
    }
    const k = p.touch ? LOOK_TOUCH : LOOK_MOUSE * 1.6;
    // なぞった方向を向く(右へなぞると右を向く)
    this.on.look((x - p.x) * k, (y - p.y) * k);
    p.x = x; p.y = y;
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
