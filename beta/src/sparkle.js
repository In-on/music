const DOT = 96;                  // 星の絵の大きさ(px)
const drawn = new Map();         // 色 -> 星の絵
/** 四方に光がのびる星と、まわりのにじみ。毎回形から描くと重いので、色ごとに1度だけ描いて使い回す */
function star(color) {
  if (drawn.has(color)) return drawn.get(color);
  const c = document.createElement('canvas'), g = c.getContext('2d'), s = DOT / 2 / 1.4;
  c.width = c.height = DOT;
  g.translate(DOT / 2, DOT / 2);
  g.fillStyle = color;
  g.globalAlpha = .19;
  g.beginPath();
  g.arc(0, 0, s * .95, 0, 7);
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? s * .17 : s * 1.35, a = i * Math.PI / 4;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  drawn.set(color, c);
  return c;
}

/** 押したボタンの縁から、小さな星がこぼれるエフェクト。1枚のcanvasにまとめて描く */
export class Sparkle {
  /** light は、軽さを優先して細かさと星の数を抑える(スマホ) */
  constructor(canvas, light = false) {
    this.light = light;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bits = [];
    this.held = new Map();        // 押している間、少しずつ出し続けるボタン
    this.clean = true;
  }

  resize(w, h) {
    const k = this.k = Math.min(devicePixelRatio, this.light ? 1.25 : 2);
    this.canvas.width = Math.round(w * k);
    this.canvas.height = Math.round(h * k);
  }

  /** r: ボタンの位置と大きさ {x, y, w, h} / color: CSSの色 */
  burst(id, r, color) {
    this.held.set(id, { r, color, wait: 0 });
    for (let i = 0; i < (this.light ? 9 : 16); i++) this.emit(r, color, 1);
  }

  release(id) { this.held.delete(id); }

  emit({ x, y, w, h }, color, power) {
    if (this.bits.length > (this.light ? 110 : 260)) this.bits.shift();
    // 縁の上の1点から、外向きに飛ばす
    const t = Math.random() * 4, f = t % 1, side = Math.floor(t);
    const [px, py] = [[x + w * f, y], [x + w, y + h * f], [x + w * f, y + h], [x, y + h * f]][side];
    const a = Math.atan2(py - y - h / 2, px - x - w / 2) + (Math.random() - 0.5) * 0.9;
    const v = (25 + Math.random() * 75) * power;
    this.bits.push({
      x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, age: 0,
      life: 0.45 + Math.random() * 0.6, size: 3.5 + Math.random() * 7, spin: Math.random() * 1.6, blink: 9 + Math.random() * 12,
      color: Math.random() < 0.45 ? '#fff' : color,
    });
  }

  update(dt) {
    const { ctx, k } = this;
    for (const s of this.held.values()) {
      s.wait -= dt;
      if (s.wait <= 0) { s.wait = 0.05; this.emit(s.r, s.color, 0.6); }
    }
    if (!this.bits.length && this.clean) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.clean = !this.bits.length;
    ctx.globalCompositeOperation = 'lighter';
    this.bits = this.bits.filter((p) => (p.age += dt) < p.life);
    for (const p of this.bits) {
      const drag = Math.exp(-dt * 2.6);
      p.vx *= drag;
      p.vy = p.vy * drag + 26 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const t = p.age / p.life, fade = Math.min(1, t * 8) * (1 - t);
      const s = p.size * (0.45 + 0.55 * Math.abs(Math.sin(p.age * p.blink))) * (1.1 - 0.5 * t);
      const c = Math.cos(p.spin + p.age) * k, n = Math.sin(p.spin + p.age) * k;
      ctx.setTransform(c, n, -n, c, p.x * k, p.y * k);
      ctx.globalAlpha = Math.min(1, fade * 1.5);
      ctx.drawImage(star(p.color), -s * 1.4, -s * 1.4, s * 2.8, s * 2.8);
    }
    ctx.globalAlpha = 1;
  }

  clear() { this.held.clear(); this.bits = []; }
}
