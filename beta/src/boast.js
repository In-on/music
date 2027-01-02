import { FISH } from './angling.js';
import { Catch, seen } from './shoal.js';
import { Burst } from './burst.js';

// 持ち物から魚を取り出して、頭の上にかかげて自慢する。歩き出すと、すぐしまう
export const LONG = 5.0;
/** 掲げるときの長さ(m)。小さな魚も、遠くから見えるようにする */
const shown = (cm) => Math.max(.55, seen(cm) * 1.1);
const $ = (id) => document.getElementById(id), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (k) => k * k * (3 - 2 * k);
/** t 秒のときの形。up は魚の高さ(0 胸の前、1 頭の上)、size は魚の大きさ、hop は跳ねる高さ、sway は左右のゆれ */
export function pose(t) {
  const up = ease(clamp((t - .30) / .32)) * (1 - ease(clamp((t - LONG + .55) / .35))), size = ease(clamp(t / .22)) * (1 - ease(clamp((t - LONG + .25) / .22)));
  const jump = (a, n, h) => (t > a && t < a + n * .42 ? h * 4 * (((t - a) / .42) % 1) * (1 - ((t - a) / .42) % 1) : 0), swing = clamp((t - 1.5) / .3) * clamp((LONG - .6 - t) / .3);
  return { up, size, hop: jump(.36, 1, .24) + jump(.95, 2, .10) + jump(3.1, 3, .12), sway: Math.sin((t - 1.5) * 5.6) * swing, crouch: Math.sin(Math.PI * clamp((t - .08) / .26)) };
}

export class Boast {
  constructor({ avatar, noise, warm }) { this.avatar = avatar; this.warm = warm; this.noise = noise; this.on = false; }

  /** 図鑑で見ている間に、その魚を先に用意しておく */
  prepare(id, crown) { if (this.on) return; this.fish ??= new Catch(this.warm); this.fish.top(crown); this.fish.wear(id); }

  /** walker はいま歩いている人。cm は、いちばん大きい記録。crown は、王冠サイズを釣ったことがあるか */
  start(walker, id, cm, crown = false) {
    this.stop(); const { avatar } = this, home = avatar.root.parent, kind = FISH.find((k) => k.id === id); if (!home || !avatar.root.visible || !kind) return false;
    this.fish ??= new Catch(this.warm); this.fish.top(crown); this.fish.wear(id); this.stars ??= new Burst(60, { size: .13, color: 0xffd76a, blending: 2, fog: false }); this.drops ??= new Burst(30, { size: .06, color: 0xeaf6ff, opacity: .95 }); home.add(this.fish.root, this.stars.mesh, this.drops.mesh);
    Object.assign(this, { on: true, t: 0, held: 0, p: null, walker, cm, want: walker.want, lit: 0 }); walker.want = Math.min(walker.want, 3.1) + Math.max(0, seen(cm) - .8) * 1.1; walker.vel.x = walker.vel.z = 0;
    this.kind = kind; if (this.fish.ready) this.cheer(); else { const [b, s] = $('boast').children; b.textContent = ''; s.textContent = `${kind.name}を取り出しています…`; $('boast').hidden = false; }
    return true;
  }
  cheer() { const [b, s] = $('boast').children; b.textContent = 'じゃーん！'; s.textContent = `${this.kind.name}　${this.cm.toFixed(1)} cm`; $('boast').hidden = false; this.held = -1; this.noise.play('dab', .30, 1.05); this.noise.chime([72, 76, 79, 84], .085, .09); }
  stop() {
    if (!this.on) return;
    this.on = false; this.avatar.carry = null; this.fish.root.visible = false; for (const b of [this.stars, this.drops]) { b.mesh.visible = false; for (const q of b.bits) q.life = 0; } this.walker.want = this.want; $('boast').hidden = true;
  }

  update(dt) {
    if (!this.on) return;
    if (this.held >= 0) {                          // 魚の姿を読み込んでから始める。歩いている間は、止まるまで待つ
      this.held += dt; if (this.held > 25 || (!this.fish.wait && !this.fish.ready)) { this.stop(); this.failed?.(); return; }
      if (this.fish.wait || this.walker.speed > .5 || this.walker.air) return;
      this.cheer();
    }
    const { avatar, walker: w, fish } = this; this.t += dt; const { t } = this;
    if (t > LONG || avatar.walker !== w || !avatar.root.visible || w.speed > .5 || w.air) { this.stop(); return; }
    const p = pose(t), size = shown(this.cm), fat = Math.max(0, size - .6), reach = clamp(size / .644 * .24, .16, .40), y = .70 + (1.02 + .20 * fat) * p.up, z = .69 + .22 * fat - (.57 + .22 * fat) * p.up, x = .07 * p.sway;
    const to = w.yaw + .10 * p.sway; w.face += Math.atan2(Math.sin(to - w.face), Math.cos(to - w.face)) * (1 - Math.exp(-dt * 11));      // カメラの方を向く
    avatar.carry = { L: [x + reach + .10 * p.up, y - .05 - .05 * p.sway, z], R: [x - reach - .10 * p.up, y - .05 + .05 * p.sway, z], lean: -.05 * p.up + .10 * p.crouch, nod: -.16 * p.up, hop: p.hop, side: .07 * p.sway, up: p.up };
    this.hold = [x, y, z]; this.p = p;
  }
  /** ペンギンが動いたあとで、手の上に魚をのせる */
  place(dt) {
    if (!this.on || !this.p) return;
    const { fish, avatar, p, t } = this, o = fish.root; o.visible = p.size > .02; o.position.set(...this.hold); avatar.root.localToWorld(o.position); o.scale.setScalar(Math.max(.001, shown(this.cm) * p.size)); o.rotation.set(0, avatar.root.rotation.y, .05 + .15 * p.sway, 'YXZ'); fish.swim(dt, .10 + .16 * Math.max(0, Math.sin(t * 2.1)) ** 2, 12);
    if (this.lit === 0 && t > .60) { this.lit = 1; this.noise.play('dab', .22, 1.2); for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, v = .9 + Math.random() * .9; this.stars.add(o.position, [Math.cos(a) * v, .5 + Math.random() * 1.5, Math.sin(a) * v], .7 + Math.random() * .5); } for (let i = 0; i < 12; i++) this.drops.add(o.position, [(Math.random() - .5) * 1.4, .6 + Math.random(), (Math.random() - .5) * 1.4], .9); }
    if (p.up > .9 && Math.random() < dt * 14) this.stars.add({ x: o.position.x + (Math.random() - .5) * .7, y: o.position.y + (Math.random() - .3) * .4, z: o.position.z + (Math.random() - .5) * .4 }, [0, .35, 0], .6);
    this.stars.update(dt, 1.8, -9); this.drops.update(dt, 7, avatar.root.position.y);
  }
}
