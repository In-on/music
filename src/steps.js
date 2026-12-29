import { highpass } from './sound.js';

// 足音。ペンギンの平たい水かきが、かかと・指の順に「ぺたっ」と床をたたく音を計算で作る。毎回少しずつ違う音にする
const FLOORS = {
  // slap 水かきが当たる音の [中心の高さHz, 強さ, 短さ秒]、body 足のやわらかい重みの [始めの高さHz, 終わりの高さHz, 強さ, 短さ秒]、peel 足をはがす音
  // 床下が空いたステージと舞台裏の板: 板が少し響く
  stage: { slap: [1500, 1, .017], body: [390, 210, .62, .034], board: [[235, .20, .045], [510, .10, .025]], peel: .055, level: .50, room: .13 },
  // 客席まわりの硬い木の床: 明るくはっきり
  wood: { slap: [1850, 1.05, .015], body: [430, 235, .55, .030], board: [[320, .16, .035], [690, .09, .020]], peel: .065, level: .48, room: .14 },
  // じゅうたん: 「ぽふっ」とこもる
  carpet: { slap: [620, .55, .022], body: [300, 170, .70, .038], board: [], peel: 0, level: .46, room: .04 },
};
// 草: やわらかく「さくっ」。水: 「ぴちゃっ」
Object.assign(FLOORS, {
  grass: { slap: [2600, .30, .038], body: [230, 130, .42, .036], board: [], peel: .012, level: .34, room: .02 },
  path: { slap: [1500, .55, .022], body: [290, 160, .60, .032], board: [], peel: .02, level: .38, room: .02 },
  stump: { slap: [1350, .8, .018], body: [360, 190, .62, .036], board: [[190, .16, .040]], peel: .045, level: .44, room: .05 },
  water: { slap: [1050, 1.1, .055], body: [420, 620, .35, .050], board: [], peel: .09, level: .36, room: .05 },
});
const VOLUME = .38;              // 足音全体の大きさ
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
  const vary = (a) => 1 + (rnd() * 2 - 1) * a, TAU = 2 * Math.PI;
  // かかとが軽く「ぺ」、すぐあとに広い指が「たっ」
  for (const [at, force, high] of [[.004, .45 * vary(.2), .8], [.004 + .040 * vary(.2), 1, 1]]) {
    const i0 = Math.floor(at * sr), rise = sr * .0008;
    // 水かきの平手打ち: 中ほどの高さに山のある短い雑音
    const [hz, amp, short] = f.slap, w = TAU * Math.min(hz * high * vary(.12), sr * .2) / sr, q = .55;
    const al = Math.sin(w) / (2 * q), b0 = al / (1 + al), a1 = -2 * Math.cos(w) / (1 + al), a2 = (1 - al) / (1 + al), k = 1 / (short * vary(.2) * sr);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i + i0 < d.length && i < sr * .14; i++) {
      const x = (rnd() * 2 - 1) * Math.exp(-i * k) * Math.min(1, i / rise), y = b0 * (x - x2) - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      d[i + i0] += y * amp * force * 1.5;
    }
    // やわらかい足の重み: 高さがすっと下がる「ぽっ」
    const [from, to, heavy, long] = f.body, up = vary(.08), kb = 1 / (long * vary(.15) * sr);
    let ph = 0;
    for (let i = 0; i + i0 < d.length && i < sr * .25; i++) {
      ph += TAU * (to + (from - to) * Math.exp(-i / (sr * .014))) * up * high ** -.3 / sr;
      d[i + i0] += Math.sin(ph) * heavy * force * .5 * Math.exp(-i * kb) * Math.min(1, i / (sr * .0015));
    }
    for (const [h, a, len] of f.board) {
      const wb = TAU * h * vary(.05) / sr, kl = 1 / (len * sr);
      for (let i = 0; i + i0 < d.length; i++) d[i + i0] += Math.sin(wb * i) * a * force * Math.exp(-i * kl) * Math.min(1, i / (sr * .001));
    }
  }
  // 足をはがす、ごく小さな「きゅ」
  if (f.peel) {
    const i0 = Math.floor(sr * .15 * vary(.1)), n = Math.floor(sr * .045), base = 720 * vary(.15);
    let ph = 0;
    for (let i = 0; i < n && i + i0 < d.length; i++) {
      ph += TAU * (base + 520 * (i / n) ** 1.5) / sr;
      d[i + i0] += (Math.sin(ph) + .3 * Math.sin(ph * 2)) * f.peel * Math.sin(Math.PI * i / n) ** 2 * (.8 + .2 * rnd());
    }
  }
  const fade = Math.floor(sr * .03);
  for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
}

export class Steps {
  constructor(sound) { this.sound = sound; this.bank = {}; this.gone = 0; this.foot = 1; this.last = -1; }

  /** 歩き出す前に作っておく */
  prepare() {
    const { ctx, out } = this.sound;
    if (!ctx || this.wired === ctx) return;
    this.wired = ctx;
    // 床の低いうなりは、続けて歩くとゴーという雑音に聞こえるので取り除く。足の重みになる170Hzあたりから上は残す
    const cut = highpass(ctx, 115);
    cut[1].connect(out);
    this.bus = cut[0];
    if (this.bank.stage) return;       // 音の出口だけつなぎ直した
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
    g.gain.value = FLOORS[floor].level * VOLUME * force * (.85 + Math.random() * .3);
    room.gain.value = FLOORS[floor].room;
    src.connect(g);
    this.foot = -this.foot;       // 左右の足
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = this.foot * .18;
      g.connect(pan).connect(bus);
    } else g.connect(bus);
    g.connect(room).connect(send);
    src.start(when);
  }

  /** 跳ぶときの「ぴょんっ」と、着地の「ぽふっ」。足音より少しだけはっきり鳴らす */
  spring(floor, up, force = 1) {
    const { ctx } = this.sound;
    this.play(floor, up ? 1.3 : 1.7 * force);
    if (!ctx || !this.bus) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), long = up ? .15 : .13;
    o.type = up ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(up ? 330 : 260, t); o.frequency.exponentialRampToValueAtTime(up ? 720 : 125, t + long * .8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(up ? .055 : .10 * force, t + .012); g.gain.exponentialRampToValueAtTime(.0005, t + long);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + long + .02);
  }

  /** moved はこの間に実際に進んだ距離。壁に当たって進めない間は鳴らない */
  update(dt, pos, moved, floor = floorAt(pos)) {
    const v = moved / Math.max(dt, .001);
    if (v < .25) {
      if (this.gone > .45) this.play(floor, .5);   // 立ち止まって足をそろえる
      this.gone = 0;
      return;
    }
    if (!this.gone) this.gone = .4;                       // 歩き出しの1歩目は早めに
    this.gone += moved;
    const pace = .42 + v * .16;                           // よちよち歩き。歩幅は小さく、速いほど少し広い
    if (this.gone < pace) return;
    this.gone = .001;
    this.play(floor, Math.min(1.35, .55 + v * .21));
  }
}
