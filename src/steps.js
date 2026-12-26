import { highpass } from './sound.js';

// 足音。革靴(ローファー)の硬いかかとが「コツッ」と重く当たり、つま先が続く音を計算で作る。毎回少しずつ違う音にする
const FLOORS = {
  // 床下が空いたステージと舞台裏の板: 低く響く
  stage: { modes: [[122, 1, .05], [178, 1.15, .046], [262, .95, .036], [420, .55, .022], [810, .34, .012], [1480, .24, .008], [2450, .13, .005]], tap: .8, bright: 5200, rub: .03, level: .42, room: .13 },
  // 客席まわりの硬い木の床
  wood: { modes: [[138, 1, .042], [205, 1.1, .038], [330, .8, .027], [560, .5, .017], [1020, .36, .010], [1850, .26, .007], [2900, .14, .004]], tap: .85, bright: 6000, rub: .03, level: .42, room: .14 },
  // じゅうたん: 打つ音がこもり、布のこすれが混じる
  carpet: { modes: [[112, 1, .040], [168, .8, .034], [250, .35, .022]], tap: .1, bright: 1000, rub: .08, level: .40, room: .04 },
};
const KINDS = 6;                 // 床ごとに作っておく数

/** 足もとの床。layout.json には当たり判定しかないので、敷物の範囲は blender/build.py と揃える */
export function floorAt({ x, y, z }) {
  if (y > 0.05) return x > -8.75 && x < -6.45 && z > -10.75 && z < -9.15 ? 'carpet' : 'stage';
  if (Math.abs(x) < 4.62 && z > -4 && z < 7) return 'carpet';
  if (Math.abs(x) < 0.85 && z > 9.2) return 'carpet';
  return 'wood';
}

/** 1歩ぶんの波形。d に書き込む */
export function makeStep(d, sr, f, rnd = Math.random) {
  const vary = (a) => 1 + (rnd() * 2 - 1) * a;
  // かかと、少し遅れてつま先
  for (const [at, force, dull] of [[.004, 1, 1], [.004 + .105 * vary(.15), .4 * vary(.25), .8]]) {
    const i0 = Math.floor(at * sr);
    for (const [hz, amp, decay] of f.modes) {
      const w = 2 * Math.PI * hz * vary(.05) / sr, a = amp * force * vary(.3) * .5, k = 1 / (decay * vary(.2) * sr), rise = sr * .0012;
      for (let i = 0; i + i0 < d.length; i++) d[i + i0] += a * Math.sin(w * i) * Math.exp(-i * k) * Math.min(1, i / rise);
    }
    // 靴底が当たる短い音
    const c = 1 - Math.exp(-2 * Math.PI * f.bright * dull * vary(.15) / sr);
    let l1 = 0, l2 = 0, low = 0;
    for (let i = 0; i < sr * .04 && i + i0 < d.length; i++) {
      l1 += ((rnd() * 2 - 1) - l1) * c; l2 += (l1 - l2) * c; low += (l2 - low) * .03;
      d[i + i0] += (l2 - low) * f.tap * force * 1.6 * Math.exp(-i / (sr * .0055)) * Math.min(1, i / (sr * .0006));
    }
  }
  // かかとからつま先へ体重が移る間のこすれ
  let hi = 0, lo = 0;
  const len = Math.floor(sr * .19);
  for (let i = 0; i < len && i < d.length; i++) {
    const r = rnd() * 2 - 1;
    hi += (r - hi) * .22; lo += (hi - lo) * .05;
    d[i] += (hi - lo) * f.rub * Math.sin(Math.PI * i / len) ** 2 * (.7 + .3 * Math.sin(i / sr * 160));
  }
  const fade = Math.floor(sr * .03);
  for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
}

export class Steps {
  constructor(sound) { this.sound = sound; this.bank = {}; this.gone = 0; this.foot = 1; this.last = -1; }

  /** 歩き出す前に作っておく */
  prepare() {
    const { ctx, out } = this.sound;
    if (!ctx || this.bank.stage) return;
    // 床の低いうなりは、続けて歩くとゴーという雑音に聞こえるので取り除く。靴の重みになる120Hzあたりから上は残す
    const cut = highpass(ctx, 115);
    cut[1].connect(out);
    this.bus = cut[0];
    for (const [name, f] of Object.entries(FLOORS)) {
      this.bank[name] = Array.from({ length: KINDS }, () => {
        const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .42), ctx.sampleRate);
        makeStep(b.getChannelData(0), ctx.sampleRate, f);
        return b;
      });
    }
  }

  play(floor, force = 1, when = 0) {
    const { ctx, send } = this.sound, { bus } = this;
    if (!ctx || !this.bank[floor]) return;
    let k = Math.floor(Math.random() * (KINDS - 1));
    if (k >= this.last) k++;      // 同じ音を続けない
    this.last = k;
    const src = ctx.createBufferSource(), g = ctx.createGain(), room = ctx.createGain();
    src.buffer = this.bank[floor][k];
    src.playbackRate.value = .95 + Math.random() * .1;
    g.gain.value = FLOORS[floor].level * force * (.85 + Math.random() * .3);
    room.gain.value = FLOORS[floor].room;
    src.connect(g);
    this.foot = -this.foot;       // 左右の足
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = this.foot * .14;
      g.connect(pan).connect(bus);
    } else g.connect(bus);
    g.connect(room).connect(send);
    src.start(when);
  }

  /** moved はこの間に実際に進んだ距離。壁に当たって進めない間は鳴らない */
  update(dt, pos, moved) {
    const v = moved / Math.max(dt, .001);
    if (v < .25) {
      if (this.gone > .45) this.play(floorAt(pos), .5);   // 立ち止まって足をそろえる
      this.gone = 0;
      return;
    }
    if (!this.gone) this.gone = .4;                       // 歩き出しの1歩目は早めに
    this.gone += moved;
    const pace = .42 + v * .2;                            // 速いほど歩幅が広い
    if (this.gone < pace) return;
    this.gone = .001;
    this.play(floorAt(pos), Math.min(1.35, .55 + v * .21));
  }
}
