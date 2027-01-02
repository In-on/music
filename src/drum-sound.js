// ドラムの音。録音は使わず、膜と金属の鳴り方を計算して作る
const TAU = Math.PI * 2;
/** 名前ごとの長さ(秒)と大きさ、残響へ送る量 */
export const VOICES = {
  kick: { long: .42, level: .95, room: .05 }, snare: { long: .42, level: .62, room: .20 }, tom1: { long: .62, level: .70, room: .16 }, tom2: { long: .72, level: .74, room: .16 }, floor: { long: .90, level: .80, room: .14 },
  hat: { long: .11, level: .26, room: .06 }, open: { long: .85, level: .28, room: .10 }, crash: { long: 2.4, level: .46, room: .16 }, ride: { long: 1.9, level: .34, room: .12 },
};

/** 高さ hz あたりより上だけ、または下だけを通す、2次のフィルター */
function filter(d, sr, hz, type, q = .707) {
  const w = TAU * Math.min(hz, sr * .45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, k = type === 'high' ? (1 + c) / 2 : type === 'low' ? (1 - c) / 2 : al, b = type === 'high' ? [k, -2 * k, k] : type === 'low' ? [k, 2 * k, k] : [k, 0, -k];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) { const x = d[i], y = (b[0] * x + b[1] * x1 + b[2] * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
  return d;
}
const noise = (n, rnd, fall, sr) => { const d = new Float32Array(n), k = 1 / (fall * sr); for (let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * Math.exp(-i * k); return d; };
/** 高さが from から to へ下がりながら消える音を足す */
function thump(d, sr, from, to, slide, fall, amp) { let p = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; p += TAU * (to + (from - to) * Math.exp(-t / slide)) / sr; d[i] += Math.sin(p) * amp * Math.exp(-t / fall) * Math.min(1, t / .0012); } }
function mix(d, s, amp) { for (let i = 0; i < Math.min(d.length, s.length); i++) d[i] += s[i] * amp; }

/** シンバル。整数倍でない高さの音をたくさん重ね、高い音ほど早く消す */
function metal(d, sr, rnd, count, low, high, fall, amp) {
  for (let k = 0; k < count; k++) {
    const u = (k + rnd()) / count, f = low * (high / low) ** u; if (f > sr * .45) continue;
    const c = 2 * Math.cos(TAU * f / sr), dec = Math.exp(-1 / (sr * fall * (1.25 - .85 * u) * (.7 + .6 * rnd()))), p = rnd() * TAU; let a = Math.sin(p - TAU * f / sr), b = Math.sin(p), e = amp / Math.sqrt(count) * (.5 + rnd());
    for (let i = 0; i < d.length; i++) { d[i] += b * e; const s = c * b - a; a = b; b = s; e *= dec; }
  }
}

/** 1回たたいた波形 */
export function makeDrum(name, sr, rnd = Math.random) {
  const n = Math.floor(sr * VOICES[name].long), d = new Float32Array(n), v = (a) => 1 + (rnd() * 2 - 1) * a;
  if (name === 'kick') {
    thump(d, sr, 185, 62, .022, .13, 1); thump(d, sr, 360, 124, .012, .05, .42);      // 小さなスピーカーでも聞こえるよう、倍の高さも足す
    mix(d, filter(noise(n, rnd, .006, sr), sr, 2600, 'band', .8), 1.5);
  } else if (name === 'snare') {
    thump(d, sr, 290 * v(.02), 192 * v(.01), .012, .075, .62); thump(d, sr, 460, 334 * v(.01), .010, .045, .36);
    const wire = filter(filter(noise(n, rnd, .085, sr), sr, 1500, 'high'), sr, 9500, 'low'); mix(d, wire, .95); mix(d, filter(noise(n, rnd, .010, sr), sr, 3600, 'band', .7), .9);
  } else if (name === 'tom1' || name === 'tom2' || name === 'floor') {
    const f = { tom1: 176, tom2: 132, floor: 92 }[name], long = { tom1: .17, tom2: .21, floor: .27 }[name];
    for (const [r, a, k] of [[1, 1, 1], [1.59, .36, .5], [2.14, .22, .34], [2.65, .12, .25]]) thump(d, sr, f * r * 1.45, f * r, .028, long * k, a);
    mix(d, filter(noise(n, rnd, .012, sr), sr, 1900, 'band', .6), .9);
  } else if (name === 'hat' || name === 'open') {
    const fall = name === 'hat' ? .026 : .30; metal(d, sr, rnd, 46, 3600, 14500, fall, 1); mix(d, filter(noise(n, rnd, fall * .9, sr), sr, 7000, 'high'), .8); filter(d, sr, 5200, 'high');
  } else if (name === 'crash') {
    metal(d, sr, rnd, 74, 420, 13500, .72, 1); mix(d, filter(noise(n, rnd, .30, sr), sr, 4200, 'high'), .55); mix(d, filter(noise(n, rnd, .012, sr), sr, 2500, 'band', .5), .6); filter(d, sr, 380, 'high');
  } else {
    metal(d, sr, rnd, 46, 520, 11000, .55, .55); for (const [f, a] of [[2960, .34], [4210, .24], [5480, .16]]) thump(d, sr, f, f, 1, .16, a * .5);      // 「チーン」の芯
    mix(d, filter(noise(n, rnd, .006, sr), sr, 5200, 'high'), .9); filter(d, sr, 420, 'high');
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  const fade = Math.floor(sr * Math.min(.25, VOICES[name].long * .3)); for (let i = 0; i < n; i++) d[i] *= .9 / peak * Math.min(1, (n - i) / fade);
  return d;
}

export class DrumSound {
  constructor(sound) { this.sound = sound; this.bank = {}; this.ringing = null; }

  /** 音楽室に入ったら、少しずつ作っておく */
  async prepare() {
    const { ctx } = this.sound; if (!ctx || this.making) return; this.making = true;
    for (const name of Object.keys(VOICES)) for (let k = 0; k < (name === 'crash' ? 1 : 2); k++) { if (this.bank[name]?.[k]) continue; this.one(name, k); await new Promise((ok) => setTimeout(ok)); }
    this.making = false;
  }
  one(name, k) { const { ctx } = this.sound, d = makeDrum(name, ctx.sampleRate), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); (this.bank[name] ??= [])[k] = b; return b; }

  /** force は強さ(1が標準)、pan は左右(-1〜1) */
  hit(name, force = 1, pan = 0) {
    const { ctx, out, send } = this.sound; if (!ctx) return;
    const own = this.bank[name]?.filter(Boolean) ?? [], src = ctx.createBufferSource(), g = ctx.createGain(), room = ctx.createGain(), v = VOICES[name];
    src.buffer = own.length ? own[Math.floor(Math.random() * own.length)] : this.one(name, 0); src.playbackRate.value = .985 + Math.random() * .03;
    g.gain.value = v.level * force * (.93 + Math.random() * .14); room.gain.value = v.room; src.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(out); } else g.connect(out);
    g.connect(room).connect(send); src.start();
    if (name === 'hat' || name === 'open') { const r = this.ringing; if (r?.ctx === ctx) { r.g.gain.setTargetAtTime(0, ctx.currentTime, .018); } this.ringing = name === 'open' ? { ctx, g } : null; }      // 閉じると、開いた音が止まる
  }
}
