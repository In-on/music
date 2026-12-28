// 録音したピアノの音から、いつ・どの高さの音が鳴ったかを読み取る。計算は全部この端末の中でする
import { HARMONICS } from './hear-table.js';
import { judge } from './hear-judge.js';

export const RATE = 22050;
const N = 4096, LOW = 28, HIGH = 100, TOP = 760, PARTS = 14;      // 調べる音の高さ(midi)と、見る周波数の上限(TOP 番目 = 約4.1kHz)
const freq = (m) => 440 * 2 ** ((m - 69) / 12);

/** 高速フーリエ変換(その場で書きかえる)。長さは2の累乗 */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, a = -2 * Math.PI / len, cr = Math.cos(a), ci = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let k = i; k < i + h; k++) {
        const xr = re[k + h] * wr - im[k + h] * wi, xi = re[k + h] * wi + im[k + h] * wr;
        re[k + h] = re[k] - xr; im[k + h] = im[k] - xi; re[k] += xr; im[k] += xi;
        const t = wr * cr - wi * ci; wi = wr * ci + wi * cr; wr = t;
      }
    }
  }
}

/** 長い計算の途中で、ときどき画面に手番を返す */
let since = 0;
const big = (v, i) => Math.max(v[i - 1], v[i], v[i + 1]);
const breathe = async () => { const now = performance.now(); if (now - since > 30) { await new Promise((ok) => setTimeout(ok)); since = performance.now(); } };

/** 録音の細かさを RATE にそろえる */
export async function resample(x, from) {
  if (from === RATE) return x;
  // 余分な高い音を消すための重みを、細かい位置ごとに先に作っておく
  const k = from / RATE, cut = Math.min(1, 1 / k) * .95, w = Math.ceil(10 / cut), F = 128, table = new Float32Array((F + 1) * 2 * w), out = new Float32Array(Math.floor(x.length / k));
  for (let p = 0; p <= F; p++) for (let j = 0; j < 2 * w; j++) { const t = j - w + 1 - p / F, a = Math.PI * t * cut; table[p * 2 * w + j] = cut * (t ? Math.sin(a) / a : 1) * (.5 + .5 * Math.cos(Math.PI * Math.min(1, Math.abs(t) / w))); }
  for (let i = 0; i < out.length; i++) {
    const c = i * k, a = Math.floor(c), row = Math.round((c - a) * F) * 2 * w, at = a - w + 1;
    let s = 0;
    for (let j = Math.max(0, -at), n = Math.min(2 * w, x.length - at); j < n; j++) s += x[at + j] * table[row + j];
    out[i] = s;
    if (i % 20000 === 0) await breathe();
  }
  return out;
}

const hann = new Map();
const windowOf = (n) => { if (!hann.has(n)) hann.set(n, Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * (i + .5) / n))); return hann.get(n); };

/** x の from から len 個ぶんの、周波数ごとの強さ。len が N より短ければ残りは0で埋める */
export function spectrum(x, from, len, size = N, bins = TOP) {
  const re = new Float64Array(size), im = new Float64Array(size), w = windowOf(len);
  for (let i = 0; i < len; i++) re[i] = (x[from + i] ?? 0) * w[i];
  fft(re, im);
  const out = new Float32Array(bins);
  for (let i = 0; i < bins; i++) out[i] = Math.hypot(re[i], im[i]) * 4 / len;
  return out;
}

/** 音が鳴り始めた時刻(秒)の一覧と、その強さ */
export async function onsets(x, { sense = 1, hush = 0, over = 1.25 } = {}) {
  const hop = 220, size = 1024, bins = 330, count = Math.max(0, Math.floor((x.length - size) / hop));
  let loud = 1e-6;
  const mags = [];
  for (let i = 0; i < count; i++) { const m = spectrum(x, i * hop, size, size, bins); mags.push(m); for (const v of m) if (v > loud) loud = v; if (i % 50 === 0) await breathe(); }
  // 高さごとの、いつも鳴っている雑音の大きさ。静かな方から2割の所をとる
  const still = new Float32Array(bins), few = mags.filter((_, i) => i % Math.ceil(count / 400) === 0);
  for (let k = 0; k < bins; k++) still[k] = few.map((m) => m[k]).sort((a, b) => a - b)[few.length * .2 | 0] ?? 0;
  const logs = mags.map((m) => m.map((v, k) => Math.log1p(v / (loud / 300 + hush * still[k])))), flux = new Float32Array(count);
  for (let i = 2; i < count; i++) {
    const a = logs[i], b = logs[i - 2];
    let s = 0;
    // 近くの高さへの小さなゆれは、新しい音に数えない
    for (let k = 4; k < bins - 1; k++) { const d = a[k] - Math.max(b[k - 1], b[k], b[k + 1]); if (d > 0) s += d; }
    flux[i] = s / bins;
  }
  const out = [], sorted = [...flux].sort((a, b) => a - b), floor = sorted[Math.floor(count * .5)] ?? 0;
  for (let i = 2; i < count - 1; i++) {
    let top = 0, sum = 0, n = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(count - 1, i + 3); k++) top = Math.max(top, flux[k]);
    for (let k = Math.max(0, i - 12); k <= Math.min(count - 1, i + 10); k++) { sum += flux[k]; n++; }
    if (flux[i] < top || flux[i] < (sum / n * over + floor * .4 + .035) / sense) continue;
    const t = (i * hop + size * .5) / RATE;
    if (!out.length || t - out.at(-1).t > .055) out.push({ t, force: flux[i] });
  }
  return out;
}

/** 音の高さ m の、周波数ごとの形。tone は倍音の明るさ、len は窓の長さ、tune は全体の高さのずれ(半音) */
function shape(m, tone, len, tune, eq, soft) {
  const f0 = freq(m + tune) * N / RATE, at = [], val = [], wide = 2 * N / len, row = HARMONICS[Math.max(0, Math.min(HARMONICS.length - 1, m - LOW))], stretch = 1e-4 * 2 ** ((m - 45) / 11);
  let sum = 0;
  for (let h = 1; h <= PARTS; h++) {
    const c = f0 * h * Math.sqrt(1 + stretch * h * h);
    if (c > TOP - 3) break;
    const a = (tone === null ? 1 / h : row[h - 1] * h ** tone) * eq[Math.round(c)];
    for (let k = Math.max(1, Math.ceil(c - wide)); k <= Math.min(TOP - 1, c + wide); k++) {
      const d = (k - c) / wide * 2, v = (a * lobe(d)) ** soft;
      if (v > 0) { at.push(k); val.push(v); sum += v; }
    }
  }
  return { at: Int16Array.from(at), val: Float32Array.from(val, (v) => v / (sum || 1)) };
}
/** ハン窓の山の形。d は中心からの距離(窓の細かさの単位、±2で0) */
const lobe = (d) => { const a = Math.abs(d); if (a >= 2) return 0; if (a < 1e-4) return 1; if (Math.abs(a - 1) < 1e-4) return .5; return Math.abs(Math.sin(Math.PI * a) / (Math.PI * a) / (1 - a * a)); };

// 音色の明るさの幅。null は、どの高さでも倍音が 1/n で弱まる明るい音
const TONES = [0, -.7, .6, null];
class Shapes {
  constructor(tune, eq, soft, tones = TONES) { this.tones = tones; this.make = (m, t, len) => shape(m, t, len, tune, eq, soft); this.kept = new Map(); }
  get(m, len) {
    const key = m * 10000 + len;
    if (!this.kept.has(key)) this.kept.set(key, this.tones.map((t) => this.make(m, t, len)));
    return this.kept.get(key);
  }
}

// 鍵盤をたたく音や部屋の雑音を引き受ける、なだらかな山
const NOISE = (() => {
  const mid = [3, 8, 15, 25, 40, 62, 95, 145, 220, 330, 500, 750], out = [];
  for (let i = 0; i < mid.length; i++) {
    const a = mid[i - 1] ?? 0, c = mid[i], b = mid[i + 1] ?? TOP + 40, at = [], val = [];
    let sum = 0;
    for (let k = Math.max(1, a); k < Math.min(TOP, b); k++) { const v = k < c ? (k - a) / (c - a) : (b - k) / (b - c); at.push(k); val.push(v); sum += v; }
    out.push({ at: Int16Array.from(at), val: Float32Array.from(val, (v) => v / sum) });
  }
  return out;
})();

/** 強さの形 v を、音の形の足し合わせで表す。before は直前まで鳴っていた音(そのまま残っている分)。戻り値は {cost, power: 音ごとの強さ} */
function fit(v, notes, shapes, len, before, turns) {
  const parts = [...notes.flatMap((m) => shapes.get(m, len)), ...NOISE], n = parts.length, g = new Float64Array(n), est = new Float64Array(TOP), ratio = new Float64Array(TOP);
  let total = 0, old = 0, base = 0;
  for (let k = 1; k < TOP; k++) { total += v[k]; if (before) old += before[k]; }
  g.fill(total / n * .5);
  let keep = before ? .6 : 0;
  base = total * .012 / TOP;                      // 雑音のぶん
  const mix = () => {
    for (let k = 0; k < TOP; k++) est[k] = base + (before ? keep * before[k] : 0);
    for (let i = 0; i < n; i++) { const { at, val } = parts[i], a = g[i]; for (let j = 0; j < at.length; j++) est[at[j]] += a * val[j]; }
  };
  for (let t = 0; t < turns; t++) {
    mix();
    for (let k = 1; k < TOP; k++) ratio[k] = v[k] / est[k];
    for (let i = 0; i < n; i++) { const { at, val } = parts[i]; let s = 0; for (let j = 0; j < at.length; j++) s += val[j] * ratio[at[j]]; g[i] *= s; }
    if (before && old > 0) { let s = 0; for (let k = 1; k < TOP; k++) s += before[k] * ratio[k]; keep = Math.min(1, keep * s / old); }
    let s = 0; for (let k = 1; k < TOP; k++) s += ratio[k]; base = Math.min(total * .25 / TOP, base * s / (TOP - 1));
  }
  mix();
  let cost = 0;
  for (let k = 1; k < TOP; k++) cost += (v[k] > 0 ? v[k] * Math.log(v[k] / est[k]) : 0) - v[k] + est[k];
  return { cost: cost / (total || 1), power: notes.map((_, i) => g.subarray(i * shapes.tones.length, (i + 1) * shapes.tones.length).reduce((a, b) => a + b, 0)), total };
}

/** 全体の高さのずれ(半音、-0.5〜0.5) */
function tuning(specs) {
  let a = 0, b = 0;
  for (const s of specs) {
    let most = 0;
    for (let k = 20; k < 500; k++) most = Math.max(most, s[k]);
    for (let k = 40; k < 500; k++) if (s[k] > most * .15 && s[k] >= s[k - 1] && s[k] > s[k + 1]) {
      const l = Math.log(s[k - 1] + 1e-9), c = Math.log(s[k] + 1e-9), r = Math.log(s[k + 1] + 1e-9), d = (l - r) / (2 * (l - 2 * c + r) || 1);
      const m = 69 + 12 * Math.log2((k + d) * RATE / N / 440), p = 2 * Math.PI * m;
      a += Math.cos(p) * s[k]; b += Math.sin(p) * s[k];
    }
  }
  return Math.atan2(b, a) / (2 * Math.PI);
}

export const PARAMS = { leap: 1.7, part: .45, hush: 4, over: 1.25, grow: 1.4, sense: 2.2, rise: 2.2, apart: 7, least: 1.1, seen: 2, again: .5, faint: .4, veto: .5, swap: 1, hold: 1.05, octave: .45, sung: .25, gain: .02, clash: .02, most: 6, weak: .1, real: .6, pure: .4, soft: .8 };

/**
 * 録音 x(RATE、1ch)から音を読み取る。戻り値は {t: 秒, midi: [低い順], power, end} の一覧。
 * progress(0〜1) を呼びながら、ときどき画面に手番を返す
 */
export async function hear(x, { progress = () => {}, params = PARAMS } = {}) {
  let found = await onsets(x, params);
  // 1回目で新しい音が見つからなかった所は出だしから外し、長くなった窓でもう一度読む
  const first = await read(x, found, (v) => progress(v / 2), params);
  found = first.map(({ t, force }) => ({ t, force }));
  const maybe = [];
  await read(x, found, (v) => progress(.5 + v / 2), params, maybe);
  return choose(maybe, params);
}

/**
 * 読み取った音から、鳴っていないのに足してしまった高い音だけを、外すか、もとの低い高さに直す。出だしの数と時刻(リズム)は変えない。
 * 高い音は、音らしさ(judge)が veto 以上のときだけ残す
 */
export function choose(maybe, { veto = .5, faint = .4, swap = 1, look = judge } = {}) {
  const forces = maybe.map((e) => e.force).sort((a, b) => a - b), usual = forces[forces.length >> 1] ?? 1, tops = maybe.map((e) => ({ t: e.t, m: e.midi.at(-1) ?? null }));
  // この録音の楽器は、1オクターブ上(と、その5度上)がいつもどれくらい響くか。高さごとに、控えめな方から3割の所をとる
  const habit = [13, 14].map((k) => {
    const all = Array.from({ length: 128 }, () => []);
    for (const e of maybe) for (const c of e.list) if (e.midi.includes(c.m)) for (let d = -4; d <= 4; d++) all[c.m + d]?.push(c.f[k]);
    return all.map((v) => (v.length > 3 ? v.sort((a, b) => a - b)[Math.floor(v.length * .3)] : null));
  });
  // 響き方は鍵ごとに大きく違うことがあるので、その高さだけの値も持つ。solo は、その高さが、下に倍音の元になる音が無い所で鳴った回数
  const mine = new Map(), solo = new Map();
  for (const e of maybe) for (const c of e.list) if (e.midi.includes(c.m)) {
    if (!mine.has(c.m)) mine.set(c.m, []);
    mine.get(c.m).push(c);
    if (![12, 19, 24].some((d) => e.midi.includes(c.m - d))) solo.set(c.m, (solo.get(c.m) ?? 0) + 1);
  }
  const own = new Map([...mine].map(([m, v]) => [m, { n: v.length, at: [13, 14].map((k) => v.map((c) => c.f[k]).sort((a, b) => a - b)[Math.floor(v.length * .3)]), top: v.map((c) => c.f[13]).sort((a, b) => a - b)[Math.floor(v.length * .85)],
    lone: maybe.filter((e) => e.midi.includes(m) && !e.midi.some((q) => q > m && q !== m + 12)).length / v.length }]));
  const past = (e, m, d, k) => { const low = e.list.find((c) => c.m === m - d), o = own.get(m - d); return low && o?.n > 1 ? low.f[13 + k] - o.at[k] : 7; };
  // 倍音がほとんど無い澄んだ音なら、倍音と取り違えることも無いので、何も外さない
  const rich = maybe.flatMap((e) => e.list.filter((c) => e.midi.includes(c.m)).map((c) => c.f[13])).sort((a, b) => a - b), clear = rich[rich.length >> 1] < -3.5;
  // この録音の音色は、全体として1オクターブ上がどれくらい響くか。澄んだ音色なら、重なって聞こえる高い音は本当に弾いた音
  const color = [.25, .5, .75].map((q) => rich[Math.floor(rich.length * q)] ?? 0);
  const extra = (e, m, d, k) => { const low = e.list.find((c) => c.m === m - d), h = habit[k][m - d]; return low && h != null ? low.f[13 + k] - h : 7; };
  const powers = maybe.flatMap((e) => e.list.filter((c) => c.f[0]).map((c) => c.p)).sort((a, b) => a - b), usually = powers[powers.length >> 1];
  return maybe.map((e, i) => {
    const near = [], same = new Map(), tone = new Float32Array(12);
    let all = 1e-9, last = null;
    for (let k = i - 1; k >= 0 && e.t - maybe[k].t < 4; k--) { last ??= tops[k].m; if (e.t - maybe[k].t < 1.5 && tops[k].m !== null) near.push(tops[k].m); for (const m of maybe[k].midi) { same.set(m, (same.get(m) ?? 0) + 1); tone[m % 12]++; all++; } }
    for (let k = i + 1; k < maybe.length && maybe[k].t - e.t < 4; k++) { if (maybe[k].t - e.t < 1.5 && tops[k].m !== null) near.push(tops[k].m); for (const m of maybe[k].midi) { same.set(m, (same.get(m) ?? 0) + 1); tone[m % 12]++; all++; } }
    near.sort((a, b) => a - b);
    const mid = near.length ? near[near.length >> 1] : null, picked = [];
    // 前後の出だしで、同じ高さがどれだけ強いか。音の残りや、次の音の先取りで、同じ音が2回になるのを見分ける
    const was = i && e.t - maybe[i - 1].t < .5 ? maybe[i - 1] : null, will = maybe[i + 1]?.t - e.t < .5 ? maybe[i + 1] : null, raw = (o, m) => o?.list.find((c) => c.m === m)?.raw ?? 0;
    const sure = (c) => {
      const f = [...c.f, mid === null ? 0 : c.m - mid, last === null ? 0 : c.m - last, (same.get(c.m) ?? 0) / (near.length + 1), tone[c.m % 12] / all, e.force / usual, Math.min(2, (maybe[i + 1]?.t ?? e.t + 2) - e.t), near.length,
        ln(c.raw / (raw(was, c.m) + 1e-9)), ln(c.raw / (raw(will, c.m) + 1e-9)), Math.min(2, e.t - (maybe[i - 1]?.t ?? e.t - 2)), (was?.midi.includes(c.m) ? 1 : 0) + (will?.midi.includes(c.m) ? 2 : 0),
        extra(e, c.m, 12, 0), extra(e, c.m, 19, 1), habit[0][c.m - 12] ?? 7, habit[0][c.m] == null ? 0 : c.f[13] - habit[0][c.m],
        past(e, c.m, 12, 0), past(e, c.m, 19, 1), Math.min(12, own.get(c.m - 12)?.n ?? 0), Math.min(12, solo.get(c.m) ?? 0), (solo.get(c.m) ?? 0) / (own.get(c.m)?.n ?? 1),
        own.get(c.m - 12)?.at[0] ?? 7, own.has(c.m - 12) ? own.get(c.m - 12).top - own.get(c.m - 12).at[0] : -1, own.get(c.m - 12)?.lone ?? -1, e.midi.some((q) => q > c.m - 12 && q < c.m) ? 1 : 0, ...color];
      return look(f, e, c);
    };
    for (const c of e.list) {
      if (!c.f[0]) continue;
      if (clear || (e.midi[0] < c.m && sure(c) >= veto)) { picked.push([c.m, c.p, false]); continue; }
      if (e.midi[0] < c.m) { picked.push([c.m, c.p, true]); continue; }
      // いちばん低い音が高すぎないか。響きの元になる低い音の方が本物らしければ、その高さに直す
      const p = sure(c), base = p < veto ? e.list.filter((o) => !o.f[0] && [12, 19, 24].includes(c.m - o.m)).map((o) => [o, sure(o)]).sort((a, b) => b[1] - a[1])[0] : null;
      picked.push(base && base[1] > p * swap ? [base[0].m, c.p, false] : [c.m, c.p, false]);
    }
    picked.sort((a, b) => a[0] - b[0]);
    // ふだんよりずっと弱い、下の方の音も、ほとんどが聞き間違い。いちばん高い音(メロディー)は残す
    const left = picked.filter(([, p, wrong], i) => !wrong && (i === picked.length - 1 || p > usually * faint)), use = left.length ? left : picked.slice(0, 1);
    return { t: e.t, force: e.force, midi: use.map(([m]) => m), power: use.map(([, p]) => p) };
  }).filter((e) => e.midi.length);
}

// 倍音の [半音いくつ上か, 何番目か]
const OVERTONES = [[12, 2], [19, 3], [24, 4], [28, 5], [31, 6], [36, 8]];
const ln = (v) => Math.max(-7, Math.min(7, Math.log(v + 1e-9)));
/** 候補の音 m の手がかり。first: 大まかな強さ、jump: 打つ前と後の強さ、midi: これまでの決まりで選んだ音 */
function clues(m, { s, v, after, prior, first, jump, midi, ringing, tune, shapes, params }) {
  const bin = (q, h) => Math.round(freq(q + tune) * h * N / RATE), amp = (w, q, h) => { const c = bin(q, h); return c > 1 && c < TOP - 2 ? big(w, c) : 0; };
  const top = Math.max(...first.values(), 1e-9), p0 = first.get(m) ?? 0, [a, b, most] = jump.get(m) ?? [0, 0, 1], picked = midi.find(([q]) => q === m);
  let up = 0, peak = 0, loud = 0;
  for (let h = 1; h <= 6; h++) peak = Math.max(peak, amp(after, m, h));
  for (let h = 1; h <= 6; h++) { const now = amp(after, m, h); if (now > peak * .15) up = Math.max(up, now / (amp(prior, m, h) + 1e-7)); }
  for (let k = 2; k < TOP - 1; k++) if (s.v[k] > loud) loud = s.v[k];
  // 低い音の倍音の並びの中で、どれだけ飛び出しているか
  let out = 6, which = 0, rel = 6, odd = 0, held = 0;
  for (const [d, h] of OVERTONES) {
    const q = m - d;
    if (q < LOW) break;
    const here = midi.some(([o]) => o === q), rang = ringing.has(q), pq = first.get(q) ?? 0;
    if (!here && !rang && pq < p0 * .3) continue;
    const o = ln(amp(s.v, m, 1) / (Math.sqrt(amp(s.v, q, h - 1) * amp(s.v, q, h + 1)) + 1e-9));
    if (o >= out) continue;
    let x = 0, y = 0;
    for (let g = 1; g <= 7; g++) if (g % h) { x += amp(after, q, g); y += amp(prior, q, g); }
    out = o; which = h; rel = ln(p0 / (pq + 1e-9)); odd = ln(x / (y + 1e-9)); held = here ? 2 : rang ? 1 : 0;
  }
  const { at, val } = shapes.get(m, s.L)[0], end = freq(m + tune) * 6.5 * N / RATE, w = picked?.[1] ?? p0;
  let want = 1e-9, is = 0;
  for (let j = 0; j < at.length && at[j] < end; j++) { const q = w * val[j]; want += q; is += Math.min(q, v[at[j]]); }
  const high = midi.at(-1)?.[0] ?? m;
  return [picked ? 1 : 0, ln(p0 / top), ln(picked ? picked[1] / top : 0), ln(a / (b + most * .02 + 1e-9)), ln(a / (most + 1e-9)), ln(up), ln(amp(after, m, 1) / (amp(prior, m, 1) + 1e-7)), out, which, rel, odd, held,
    ln(amp(s.v, m, 1) / loud), ln(amp(s.v, m, 2) / (amp(s.v, m, 1) + 1e-9)), ln(amp(s.v, m, 3) / (amp(s.v, m, 1) + 1e-9)), is / want, m, m - high, s.t - (ringing.get(m)?.t ?? s.t - 9),
    ln((first.get(m + 12) ?? 0) / (p0 + 1e-9)), ln((first.get(m - 12) ?? 0) / (p0 + 1e-9)), ln(Math.max(first.get(m - 1) ?? 0, first.get(m + 1) ?? 0) / (p0 + 1e-9)), midi.length, s.L / N, ln(amp(after, m, 1) / (peak + 1e-9))];
}

async function read(x, found, progress, params, maybe = null) {
  const specs = [];
  const len = (n) => (n >= 4096 ? 4096 : n >= 3072 ? 3072 : n >= 2048 ? 2048 : 1400);
  const at = found.map((o, i) => {
    const from = Math.floor((o.t - .005) * RATE), next = i + 1 < found.length ? Math.floor((found[i + 1].t - .02) * RATE) : x.length, L = len(next - from);
    const v = spectrum(x, from, L);
    if (next - from > L * 1.6) { const b = spectrum(x, from + (L >> 1), L); for (let k = 0; k < TOP; k++) v[k] = (v[k] + b[k]) / 2; }
    const before = spectrum(x, Math.max(0, from - L - 330), L);
    return { ...o, L, v, before, from, next };
  });
  // 会場やスピーカーのくせをならす: 全体で弱い高さの所を持ち上げる
  const mean = new Float64Array(TOP), eq = new Float32Array(TOP);
  for (const s of at) for (let k = 0; k < TOP; k++) mean[k] += s.v[k] / (at.length || 1);
  let sum = 0;
  for (let k = 1; k < TOP; k++) sum += mean[k];
  for (let k = 0; k < TOP; k++) {
    const w = 12 + k * .25, a = Math.max(1, Math.floor(k - w)), b = Math.min(TOP - 1, Math.ceil(k + w));
    let s = 0;
    for (let j = a; j <= b; j++) s += mean[j];
    eq[k] = (s / (b - a + 1) + sum / TOP * .03) ** -.35;
  }
  let loudest = 0;
  for (const s of at) {
    let e = 0;
    for (let k = 1; k < TOP; k++) e += s.v[k];
    loudest = Math.max(loudest, e);
    if (s.L === N) specs.push(s.v);
  }
  const tune = specs.length ? tuning(specs) : 0, shapes = new Shapes(tune, eq, params.soft); const out = [], ringing = new Map(), usual = at.map((s) => s.force).sort((a, b) => a - b)[at.length >> 1] ?? 0;
  for (let i = 0; i < at.length; i++) {
    const s = at[i], v = s.v.map((a, k) => (a * eq[k]) ** params.soft), before = s.before.map((a, k) => (a * eq[k]) ** params.soft);
    // 前から鳴っていた分は、直前の音に残っている強さで決める
    let notes = Array.from({ length: HIGH - LOW + 1 }, (_, k) => LOW + k), r = fit(v, notes, shapes, s.L, before, 30);
    // 強い候補だけを残し、無くても形があまり変わらない音を1つずつ外していく
    const order = notes.map((m, k) => [m, r.power[k]]).sort((a, b) => b[1] - a[1]).slice(0, 11).filter(([, p]) => p > r.total * .008).map(([m]) => m);
    notes = order;
    r = fit(v, notes, shapes, s.L, before, 30);
    const first = new Map(notes.map((m, k) => [m, r.power[k]]));
    while (notes.length) {
      let least = null;
      for (let k = 0; k < notes.length; k++) {
        const rest = notes.filter((_, j) => j !== k), q = fit(v, rest, shapes, s.L, before, 18), m = notes[k];
        // もっと強い音と半音でぶつかる音は、はっきり聞こえたときだけ残す
        const need = params.gain + (notes.some((o, j) => Math.abs(o - m) === 1 && r.power[j] > r.power[k]) ? params.clash : 0), spare = q.cost - r.cost - need;
        if (!least || spare < least.spare) least = { q, rest, spare };
      }
      if (least.spare > 0 && notes.length <= params.most) break;
      notes = least.rest;
      r = fit(v, notes, shapes, s.L, before, 18);
    }
    const peak = v.reduce((a, b) => Math.max(a, b), 0), top = Math.max(...r.power, 0), midi = notes.map((m, k) => [m, r.power[k]]).filter(([, p]) => p > top * params.weak && p > r.total * .02).filter(([m, p]) => {
      // その音の低い方の倍音が、本当に鳴っているか。別の音の倍音をつなぎ合わせただけの音は外す
      const { at, val } = shapes.get(m, s.L)[0], end = freq(m + tune) * 6.5 * N / RATE;
      let want = 0, is = 0;
      for (let j = 0; j < at.length && at[j] < end; j++) { const w = p * val[j]; want += w; is += Math.min(w, v[at[j]]); }
      // 澄んだ音は倍音がほとんど無い。いちばん低い成分がはっきり鳴っていれば本物とみる
      const c = Math.round(freq(m + tune) * N / RATE);
      return is > want * params.real || Math.max(v[c - 1], v[c], v[c + 1]) > peak * params.pure;
    }).sort((a, b) => a[0] - b[0]);
    // 高い音が、低い音の倍音を聞き間違えたものでないか
    // ただし、これを外すとメロディーが急に落ちるときは、伴奏と重なったメロディーとみて残す
    const tops = out.slice(-5).map((e) => e.midi.at(-1)).sort((a, b) => a - b), last = tops[tops.length >> 1], sung = (k) => tops.length > 1 && k === midi.length - 1 && s.t - out.at(-1).t < 1.5 && Math.abs(midi[k][0] - last) <= 6 && last - midi[k - 1][0] >= 6;
    for (let k = midi.length - 1; k > 0; k--) if (midi.slice(0, k).some(([m, p]) => [12, 19, 24, 28, 31].includes(midi[k][0] - m) && midi[k][1] < p * (midi[k][0] - m === 12 && sung(k) ? params.sung : m > 61 && midi[k][0] - m > 12 ? .7 : params.octave))) midi.splice(k, 1);
    // 同じ音の打ち直し。まだ鳴っている音の倍音が、いっせいに強くなったかを見る
    const quick = 1200, after = spectrum(x, s.from + 60, quick), prior = spectrum(x, Math.max(0, s.from - quick - 110), quick);
    for (const [m, e] of ringing) if (s.t - e.t > 2.5) ringing.delete(m);
    // 打つ直前と直後を、鳴っていそうな音ごとの強さに分けて比べる。倍音が重なっていても見分けられる
    const held = [...new Set([...ringing.keys(), ...midi.map(([m]) => m)])], jump = new Map();
    if ([...ringing.keys()].some((m) => !midi.some(([q]) => q === m))) {
      const [a, b] = [after, prior].map((w) => fit(w.map((u, k) => (u * eq[k]) ** params.soft), held, shapes, quick, null, 25).power), top = Math.max(...a);
      held.forEach((m, k) => jump.set(m, a[k] > top * params.part ? a[k] / (b[k] + top * .02) : 0));
    }
    for (const [m, e] of ringing) {
      if (midi.some(([q]) => q === m)) continue;
      if (jump.get(m) > params.leap) { midi.push([m, e.power]); continue; }
      const up = [];
      let got = 0;
      for (let h = 1; h <= 6; h++) {
        const c = freq(m + tune) * h * N / RATE;
        if (c > TOP - 4) break;
        if (midi.some(([q]) => { for (let j = 1; j <= 8; j++) if (Math.abs(freq(q + tune) * j * N / RATE - c) < params.apart) return true; return false; })) continue;
        const k = Math.round(c), a = Math.max(after[k - 1], after[k], after[k + 1]), b = Math.max(prior[k - 1], prior[k], prior[k + 1]);
        if (a < e.loud * .05) continue;
        up.push(a / (b + 1e-7));
        got = Math.max(got, a);
      }
      up.sort((a, b) => a - b);
      if (up.length && up[up.length >> 1] > params.rise && up[0] > params.least && up.length >= params.seen && got > e.loud * .3) midi.push([m, e.power]);
    }
    // いま鳴り始めた音なら、どれかの倍音がはっきり強くなる。前の音の残りや雑音は外す
    for (let k = midi.length - 1; k >= 0; k--) {
      let up = 0, most = 0;
      for (let h = 1; h <= 6; h++) { const c = Math.round(freq(midi[k][0] + tune) * h * N / RATE); if (c < TOP - 4) most = Math.max(most, big(after, c)); }
      for (let h = 1; h <= 6; h++) { const c = Math.round(freq(midi[k][0] + tune) * h * N / RATE); if (c < TOP - 4 && big(after, c) > most * .15) up = Math.max(up, big(after, c) / (big(prior, c) + 1e-7)); }
      if (up < params.grow) midi.splice(k, 1);
    }
    // はっきりした出だしなのに新しい音が無ければ、直前と同じ音を続けて弾いたとみる
    if (!midi.length && s.force > usual * params.again && out.length && s.t - out.at(-1).t < 1.2) for (const [k, m] of out.at(-1).midi.entries()) {
      const c = Math.round(freq(m + tune) * N / RATE);
      let a = 0, b = 0;
      for (let h = 1; h <= 4 && c * h < TOP - 4; h++) { a += big(after, c * h); b += big(prior, c * h); }
      if (a > b * params.hold) midi.push([m, out.at(-1).power[k]]);
    }
    midi.sort((a, b) => a[0] - b[0]);
    if (maybe) {
      const list = [...new Set([...first.keys(), ...ringing.keys(), ...midi.map(([m]) => m)])], both = new Map();
      const [a, b] = [after, prior].map((w) => fit(w.map((u, k) => (u * eq[k]) ** params.soft), list, shapes, quick, null, 25).power), most = Math.max(...a, 1e-9), weak = midi.length ? Math.min(...midi.map(([, p]) => p)) : first.values().next().value ?? 1;
      list.forEach((m, k) => both.set(m, [a[k], b[k], most]));
      const all = { s, v, after, prior, first, jump: both, midi, ringing, tune, shapes, params };
      maybe.push({ t: s.t, force: s.force, midi: midi.map(([m]) => m), list: list.map((m) => ({ m, raw: first.get(m) ?? 0, p: midi.find(([q]) => q === m)?.[1] ?? first.get(m) ?? weak, f: clues(m, all) })) });
    }
    for (const [m, p] of midi) {
      let loud = 0;
      for (let h = 1; h <= 6; h++) { const k = Math.round(freq(m + tune) * h * N / RATE); if (k < TOP - 1) loud = Math.max(loud, after[k - 1], after[k], after[k + 1]); }
      ringing.set(m, { t: s.t, loud, power: p });
    }
    if (midi.length) out.push({ t: s.t, midi: midi.map(([m]) => m), power: midi.map(([, p]) => p), force: s.force });
    progress((i + 1) / at.length);
    await breathe();
  }
  progress(1);
  return out;
}
