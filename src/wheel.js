// 釣りの引き合いの画面。まわるリールの針と印、はじける星、きらきらした文字。#wheel の上に、引き合いの間だけ描く
import { Angler, SIDE } from './angling.js';

const $ = (id) => document.getElementById(id), TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), FONT = '"Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif';
const HUE = ['#ffe37a', '#ff9ecb', '#8ff0ff', '#b6ffa8', '#cdb4ff', '#ffc48a', '#ffffff'], RAIN = 'rain', INK = '#4a2360';
export const GOLD = ['#fffbe0', '#ffe05a', '#ff9b2e'], PINK = ['#fff0fa', '#ff9fd6', '#e64fa8'], SKY = ['#f0feff', '#86e6ff', '#2d9cf0'], GREY = ['#f4f6fa', '#c3cedd', '#8796ad'];
const glows = {}, glow = (col) => glows[col] ??= (() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64; const q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, col); q.addColorStop(.25, col + '99'); q.addColorStop(1, col + '00'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return c; })();

export class Wheel {
  constructor(cv = $('wheel')) { this.cv = cv; this.g = this.cv.getContext('2d'); this.ink = document.createElement('canvas'); this.bits = []; this.hoops = []; this.says = []; this.beams = []; this.shown = 0; this.lit = 9; this.time = 0; this.pop = 9; this.combo = 0; }

  /** 引き合いの始まり。大きさをはかる */
  open(pull) { this.shown = pull; this.beams = []; this.lit = 9; this.bits = []; this.hoops = []; this.says = []; this.combo = 0; this.pop = 9; this.size(); this.show = 0; }
  size() {
    const { cv } = this, W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio || 1), d = $('dial'); this.W = W; this.H = H; this.k = k;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    const p = $('pull'), q = $('road'); if (p.offsetWidth) this.bar = [p.offsetLeft - p.offsetWidth / 2 + q.offsetLeft, p.offsetTop + q.offsetTop + q.offsetHeight / 2, q.offsetWidth];      // 上のゲージの [左, 高さ, 長さ]
    this.R = d.offsetWidth / 2 - 18; this.x = d.offsetLeft + d.offsetWidth / 2; this.y = d.offsetTop + d.offsetHeight / 2;
  }
  clear() { this.beams = []; this.bits = []; this.hoops = []; this.says = []; this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height); $('fever').classList.remove('on'); this.drawn = false; }

  /** 初めて描く形や文字は、画面側の準備で一瞬止まる。遊ぶ前に、見えないほどうすい別の紙へひと通り描いて、先に済ませておく */
  static async rehearse() {
    const cv = document.createElement('canvas'), W = 844, H = 390, k = Math.min(2, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; cv.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;opacity:.004;pointer-events:none;z-index:99`; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
    const w = new Wheel(cv), words = [() => w.hit(.6, { best: true, combo: 9, gain: .07 }), () => w.hit(.6, { combo: 8, gain: .07 }), () => w.hit(.6, { combo: 10, gain: .07 }), () => w.hit(.3, { best: true, long: true, combo: 11, gain: .07 }), () => w.hit(.3, { long: true, combo: 12, gain: .07 }), () => w.slip(), () => w.say('すばやい！', { pal: PINK }), () => w.win('フルコンボ！'), () => w.win('つれた！')];
    // 引き合いを1回、早回しで遊ぶ。印が来たら押すだけの相手をつける
    const g = new Angler((what, d) => { if (what === 'hit') w.hit(g.dial(d.n.t), { best: d.best, combo: d.combo, long: !!d.n.long, gain: d.gain }); }); g.press(); g.release(); while (g.state !== 'bite') g.update(.05); g.press(); g.release();
    Object.assign(w, { W, H, k, x: 719, y: 269, R: 91, bar: [230, 30, 300], mute: true, size() {} }); w.open(.5);
    try {
      for (let i = 0; i < 84 && g.state === 'fight'; i++) {
        for (let q = 0; q < 4; q++) { g.update(1 / 60); if (g.state !== 'fight') break; if (!g.now) { const n = g.notes.find((o) => o.state === 'wait' && g.t >= o.t - .02); if (n) { g.press(); if (!g.now) g.release(); } } }
        if (g.state !== 'fight') break; if (i > 48 && i % 4 === 0) words[(i - 52) / 4]?.();
        w.update(1 / 15, g, [500, 200, 420, 60]); await new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 300); });
      }
    } finally { cv.remove(); }
  }

  // ---------- 知らせ ----------
  spot(turn) { const a = turn * TAU; return [this.x + Math.sin(a) * this.R, this.y - Math.cos(a) * this.R]; }
  burst(x, y, n, pow, life = .85) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = pow * (.35 + .75 * Math.random()) * 4.2; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + 8.5 * Math.random(), t: 0, life: life * (.7 + .5 * Math.random()), rot: Math.random() * 6, spin: (Math.random() - .5) * 6, col: HUE[Math.floor(Math.random() * HUE.length)] }); }
    if (this.bits.length > 260) this.bits.splice(0, this.bits.length - 260);
    this.hoops.push({ x, y, pow, t: 0, col: '#ffe37a' }, { x, y, pow, t: -.07, col: '#ff9ecb' });
  }
  /** きらきらした文字を出す */
  say(text, { pal = GOLD, size = 40, life = .8, x = Math.max(130, this.x - this.R - 90), y = this.H * .30 } = {}) { this.says = this.says.filter((s) => s.big); this.says.push({ text, pal, size, life, x, y, t: 0, seed: Math.random() * 99, big: life > 1 }); }
  /** ゲージに見せる量。飛んでいる光の分は、届いてからたまる */
  meter(dt, pull) { const want = pull - this.beams.reduce((n, b) => n + b.gain, 0); this.shown += (want - this.shown) * (1 - Math.exp(-dt * 13)); return clamp(this.shown); }
  /** リールの上の点からゲージの魚へ向かう道。k は 0〜1、bend は曲がり方 */
  path(b, k) { const [l, y, w] = this.bar, gx = l + w * clamp(this.shown), m = 1 - k, cx = b.x + (gx - b.x) * (.10 + b.bend), cy = y + (b.y - y) * (.12 - b.bend); return [m * m * b.x + 2 * m * k * cx + k * k * gx, m * m * b.y + 2 * m * k * cy + k * k * y]; }
  /** 光の線。頭に星、うしろに尾を引く */
  beam(b, from, to, wide, a) {
    const { g } = this, N = 9; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; let p = this.path(b, from);
    for (let i = 1; i <= N; i++) { const q = this.path(b, from + (to - from) * i / N), f = i / N; for (const [w, o, c] of [[5.5, .16, b.col], [2.6, .42, b.col], [1, .95, '#ffffff']]) { g.globalAlpha = a * o * f; g.strokeStyle = c; g.lineWidth = wide * w * (.35 + .65 * f); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } p = q; }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; return p;
  }
  /** 飛んでいる光をすすめる。届いたら、はじけてゲージがたまる */
  fly(dt) {
    this.beams = this.beams.filter((b) => {
      b.t += dt; if (b.t < 0) return true; const k = clamp(b.t / .46), e = k * k * (3 - 2 * k), [u, v] = this.beam(b, Math.max(0, e - .42), e, b.best ? 2.6 : 1.9, 1); this.star(u, v, b.best ? 15 : 11, this.time * 9, b.col); this.shine(u, v, 30, b.col, .8);
      if (k < 1) return true;
      this.burst(u, v, b.gain ? 12 : 4, b.gain ? 78 : 40, .6); if (b.gain) { this.lit = 0; this.reached?.(); } return false;
    });
  }
  hit(turn, { best, combo, long, gain }) {
    const [x, y] = this.spot(turn); if (this.bar) for (let i = 0; i < (long || best ? 3 : 1); i++) this.beams.push({ x, y, t: -.05 * i, bend: [0, .13, -.10][i], col: ['#ffd23a', '#ff8fd0', '#6fe0ff'][i], gain: i ? 0 : gain, best }); this.combo = combo; this.pop = 0; this.burst(x, y, long ? 26 : best ? 16 : 10, long ? 150 : best ? 115 : 80);
    const words = best ? ['キラッ！', 'さいこう！', 'すてき！'] : ['ナイス！', 'いいね！', 'その調子！']; this.say(long ? (best ? 'さいこう！' : 'ぐいぐい！') : words[combo % 3], { pal: long && best ? RAIN : [GOLD, PINK, SKY][combo % 3], size: long ? 46 : 38, life: long ? .95 : .75 });
    if (combo === 10 || combo === 20) this.say(`${combo} コンボ！`, { pal: RAIN, size: 50, life: 1.2 });
  }
  slip() { this.combo = 0; this.say('おっと！', { pal: GREY, size: 30, life: .6 }); }
  win(text) { const { W, H } = this; this.burst(W * .34, H * .5, 44, 260, 1.15); this.burst(W * .62, H * .28, 34, 230, 1.15); this.say(text, { pal: RAIN, size: 64, life: 1.5, x: W * .33, y: H * .36 }); }

  // ---------- 絵 ----------
  shine(x, y, r, col, a = 1) { const { g } = this; if (a <= 0) return; g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(a); g.drawImage(glow(col), x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  star(x, y, r, rot, col, a = 1) {
    if (a <= 0 || r <= .3) return; const { g } = this; this.shine(x, y, r * 1.8, col, a * .55); g.globalAlpha = clamp(a); g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 4; i++) { const p = rot + i * Math.PI / 2, q = p + Math.PI / 2; if (!i) g.moveTo(x + Math.cos(p) * r, y + Math.sin(p) * r); g.quadraticCurveTo(x, y, x + Math.cos(q) * r, y + Math.sin(q) * r); }
    g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r * .2, 0, TAU); g.fill(); g.globalAlpha = 1;
  }
  ring(r, w, col, a = -.25, b = .75) { const { g } = this; g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.arc(this.x, this.y, r, a * TAU, b * TAU); g.stroke(); }
  words(s) {
    const { g, k } = this, { text, size, t, life, pal } = s, on = clamp(t / .18), out = clamp((life - t) / .2), c = this.ink.getContext('2d'); let w = s.w;
    const font = `900 ${size}px ${FONT}`; if (!w) { c.font = font; w = s.w = c.measureText(text).width; }
    const bw = w + size, bh = size * 1.7, cx = bw / 2, cy = bh / 2, X = clamp(s.x, bw / 2 + 4, this.W - bw / 2 - 4), scale = 1 + 1.0 * (1 - on) ** 2 + Math.sin(on * Math.PI) * .22;
    // 色の付いた文字に、光の帯を走らせる
    if (this.ink.width < bw * k || this.ink.height < bh * k) { this.ink.width = Math.ceil(bw * k); this.ink.height = Math.ceil(bh * k); }
    c.setTransform(k, 0, 0, k, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, bw + 2, bh + 2); c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const q = pal === RAIN ? c.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0) : c.createLinearGradient(0, cy - size * .5, 0, cy + size * .5); if (pal === RAIN) for (let i = 0; i <= 8; i++) q.addColorStop(i / 8, `hsl(${Math.round(i * 45 + 360 - t * 220) % 360}, 100%, 70%)`); else pal.forEach((p, i) => q.addColorStop(i / 2, p));
    c.fillStyle = c.strokeStyle = q; c.lineWidth = size * .07; c.strokeText(text, cx, cy); c.fillText(text, cx, cy); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(255,255,255,.36)'; c.fillRect(0, 0, bw, cy - size * .1);
    const sx = (bw + size * 1.6) * clamp((t - .1) / .42) - size * .8; c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx + size * .42, 0); c.lineTo(sx + size * .02, bh); c.lineTo(sx - size * .4, bh); c.fill();
    this.shine(X, s.y, w * .62, pal === PINK ? '#ff9ecb' : pal === SKY ? '#8ff0ff' : '#ffe37a', pal === GREY ? 0 : .45 * out);
    g.save(); g.globalAlpha = out * clamp(on * 2.5); g.translate(X, s.y - 13 * (t / life) ** 2); g.scale(scale, scale); g.rotate(-.035); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = size * .34; g.strokeText(text, 0, 0); g.strokeStyle = '#fff'; g.lineWidth = size * .21; g.strokeText(text, 0, 0); g.drawImage(this.ink, 0, 0, Math.min(this.ink.width, bw * k), Math.min(this.ink.height, bh * k), -cx, -cy, Math.min(this.ink.width / k, bw), Math.min(this.ink.height / k, bh)); g.restore();
    if (pal !== GREY) for (let i = 0; i < 7; i++) { const p = (t * 1.7 + i * .37 + s.seed) % 1, z = Math.floor(t * 1.7 + i * .37 + s.seed) * 7.3 + i * 2.7 + s.seed, r = (n) => { const v = Math.sin(z + n * 5.1) * 43758.5; return v - Math.floor(v); }; this.star(X + (r(1) - .5) * w * 1.1, s.y + (r(2) - .5) * size * 1.3, (4 + size * .15 * r(3)) * Math.sin(p * Math.PI), p, HUE[i % 7], out); }
  }

  dial(game, down) {
    const { g, x, y, R } = this, now = game.dial(), l = game.level, a = now * TAU; g.lineCap = 'round';
    this.shine(x, y, R * 1.75, '#8ff0ff', .20 + (down ? .25 : 0)); g.fillStyle = 'rgba(27,20,48,.86)'; g.beginPath(); g.arc(x, y, R + 16, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); this.ring(R, 22, 'rgba(255,255,255,.15)');
    for (let i = 0; i < 6; i++) { g.globalAlpha = .15 - i * .024; g.fillStyle = '#ffe37a'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R + 11, a - Math.PI / 2 - (i + 1) * .16, a - Math.PI / 2 - i * .16); g.fill(); } g.globalAlpha = 1;      // 針の通ったあと
    g.globalAlpha = .30; this.ring(R, 23, '#4cc4ff', SIDE[0] - .25, SIDE[1] - .25); g.globalAlpha = 1;      // 右斜め下は、いつも長押し
    for (const n of game.notes) if (n.long && (n.state === 'wait' || n.state === 'held')) {
      const from = game.dial(n.t), to = game.dial(n.t + n.long), lit = n.state === 'held', s = lit ? Math.min(to - .002, now) : from, al = clamp((l.turn * .66 - (n.t - game.t)) / .3);
      // 端から端まで、玉と同じように光る。にじむ光を並べ、うすい中身、明るいふち、白い芯を重ねる
      const col = lit ? ['#8f7bff', '#ff7ad0', '#ffd23a', '#5ff0b0', '#4cc4ff'][Math.floor(this.time * 2.5) % 5] : '#4cc4ff', beat = .88 + .12 * Math.sin(this.time * 5 + n.t * 3), h = 11.5, s0 = s * TAU - Math.PI / 2, s1 = to * TAU - Math.PI / 2, at = (q, r) => [x + Math.cos(q) * r, y + Math.sin(q) * r], step = 11 / R, many = Math.max(1, Math.ceil((s1 - s0) / step));
      for (let i = 0; i <= many; i++) { const [u, v] = at(s0 + (s1 - s0) * i / many, R), wave = .75 + .25 * Math.sin(this.time * 7 - i * .7); this.shine(u, v, 40, col, al * beat * wave * (lit ? .34 : .26)); this.shine(u, v, 15, '#ffffff', al * beat * wave * (lit ? .38 : .34)); }
      g.globalCompositeOperation = 'lighter'; g.beginPath(); g.arc(x, y, R + h, s0, s1); g.arc(...at(s1, R), h, s1, s1 + Math.PI); g.arc(x, y, R - h, s1, s0, true); g.arc(...at(s0, R), h, s0 + Math.PI, s0 + TAU); g.closePath();
      g.globalAlpha = al * .16; g.fillStyle = col; g.fill(); g.globalAlpha = al * .95; g.strokeStyle = '#d6f6ff'; g.lineWidth = 1.7; g.stroke(); g.globalAlpha = al * beat * .9; this.ring(R, 3.2, '#ffffff', s - .25, to - .25); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      if (lit && Math.random() < .8) { const [u, v] = this.spot(now), q = Math.random() * TAU, sp = 60 + 130 * Math.random(); this.bits.push({ x: u, y: v, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp - 40, r: 3 + 5 * Math.random(), t: 0, life: .6, rot: q, spin: 5, col: HUE[Math.floor(Math.random() * 7)] }); }
    }
    for (const n of game.notes) if (n.state === 'wait') {
      const [u, v] = this.spot(game.dial(n.t)), near = clamp(1 - Math.abs(n.t - game.t) / .5), r = (n.long ? 14.5 : 15.5) * (1 + .12 * near), al = clamp((l.turn * (n.long ? .66 : .82) - (n.t - game.t)) / .3); const col = n.long ? '#4cc4ff' : '#ffd23a', beat = .88 + .12 * Math.sin(this.time * 5 + n.t * 3);
      // 透けて光る玉。まわりへにじむ光、うすい中身、明るいふち、まん中の光
      this.shine(u, v, r * 3.3, col, al * beat * (.70 + .30 * near)); this.shine(u, v, r * 1.7, col, al * beat * (.35 + .4 * near));
      const q = g.createRadialGradient(u, v, 0, u, v, r); for (const [k, o] of [[0, .45], [.35, .12], [.70, .10], [.90, .30], [1, .70]]) q.addColorStop(k, n.long ? `rgba(120,215,255,${o})` : `rgba(255,214,70,${o})`);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = al; g.fillStyle = q; g.beginPath(); g.arc(u, v, r, 0, TAU); g.fill(); g.strokeStyle = n.long ? '#d6f6ff' : '#fff6c8'; g.lineWidth = 1.7; g.globalAlpha = al * .95; g.stroke(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      this.shine(u, v, r * .62, '#ffffff', al * (.75 + .25 * near));
    }
    const u = x + Math.sin(a) * (R + 9), v = y - Math.cos(a) * (R + 9); for (const [w, c] of [[10, '#fff'], [5.5, '#ffb91e']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); } this.star(u, v, 13, this.time * 4, '#ffe37a');
  }

  /** line は、画面の上の [ウキ x, y, 竿先 x, y] */
  update(dt, game, line) {
    const fight = game.state === 'fight', busy = fight || this.bits.length || this.says.length || this.hoops.length || this.beams.length; if (!busy) { if (this.drawn) this.clear(); return; }
    this.drawn = true; this.time += dt; this.pop += dt; if (fight) this.size(); const { g, k, W, H } = this; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    const pow = fight ? (game.now ? 1 : clamp(game.wind / .22)) : 0; if (!this.mute) $('fever').classList.toggle('on', fight && this.combo >= 7);
    if (pow > .03 && line && !(game.leap > 0)) {                    // うまく押すと、糸が光る
      const [a, b, c, d] = line; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.strokeStyle = '#ffe9a0'; for (const [w, o] of [[11, .18], [5, .4], [2, .9]]) { g.globalAlpha = pow * o; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) { const q = (this.time * 1.6 + i / 4) % 1; this.star(a + (c - a) * q, b + (d - b) * q, 7 * pow, this.time * 5 + i, HUE[i], pow); }
    }
    if (fight) this.dial(game, game.now || game.wind > 0);
    // 押し続けている間は、細い光がゲージへ流れ続ける
    if (fight && game.now && this.bar) { const [x, y] = this.spot(game.dial()), b = { x, y, bend: 0, col: '#8fe6ff' }; this.beam(b, 0, 1, .9, .42); for (let i = 0; i < 4; i++) { const k = (this.time * 1.5 + i / 4) % 1; this.star(...this.path(b, k), 8, this.time * 6 + i, HUE[i], 1); } }
    this.fly(dt); this.lit += dt; if (this.lit < .5 && this.bar && fight) { const [l, y, w] = this.bar, a = 1 - this.lit / .5, end = l + w * clamp(this.shown); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.strokeStyle = '#ffe9a0'; for (const [q, o] of [[22, .16], [13, .32]]) { g.globalAlpha = a * o; g.lineWidth = q; g.beginPath(); g.moveTo(l, y); g.lineTo(end, y); g.stroke(); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; this.shine(end, y, 34, '#ffe37a', a); }
    this.hoops = this.hoops.filter((h) => { h.t += dt; const q = clamp(h.t / .42); if (q > 0 && q < 1) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - q) * .85; g.strokeStyle = h.col; g.lineWidth = 6 * (1 - q) + .5; g.beginPath(); g.arc(h.x, h.y, 18 + h.pow * .5 * (1 - (1 - q) ** 3), 0, TAU); g.stroke(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } return q < 1; });
    this.bits = this.bits.filter((b) => { b.t += dt; const q = b.t / b.life, s = Math.exp(-dt * 4.2); if (q >= 1) return false; b.vx *= s; b.vy = b.vy * s + 110 * dt; b.x += b.vx * dt; b.y += b.vy * dt; this.star(b.x, b.y, b.r * (1 - q) ** .7 * (.8 + .2 * Math.sin(b.t * 26 + b.rot)), b.rot + b.spin * b.t, b.col, (1 - q) * 1.4); return true; });
    if (fight && this.combo > 1) {
      const s = 1 + .45 * Math.exp(-this.pop * 14), hot = this.combo >= 7; g.save(); g.translate(Math.max(80, this.x - this.R - 84), H * .30 + 62); g.scale(s, s); g.lineJoin = 'round'; g.textBaseline = 'alphabetic'; g.textAlign = 'right'; g.font = `900 38px ${FONT}`; g.strokeStyle = INK; g.lineWidth = 9; g.strokeText(this.combo, 0, 0);
      const q = g.createLinearGradient(-44, 0, 0, 0); if (hot) for (let i = 0; i <= 4; i++) q.addColorStop(i / 4, `hsl(${Math.round(i * 60 + this.time * 240) % 360}, 100%, 72%)`); else { q.addColorStop(0, '#fff3b0'); q.addColorStop(1, '#ffb53c'); } g.fillStyle = q; g.fillText(this.combo, 0, 0); g.textAlign = 'left'; g.font = `800 18px ${FONT}`; g.lineWidth = 6; g.strokeText('コンボ', 5, -1); g.fillStyle = '#fff'; g.fillText('コンボ', 5, -1); g.restore();
    }
    this.says = this.says.filter((s) => { s.t += dt; if (s.t >= s.life) return false; this.words(s); return true; });
  }
}
