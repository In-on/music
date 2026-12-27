// 聞き間違いで濁った和音を、曲の調とまわりの響きに合う自然な和音へ直す。
// 和音として成り立っているものと、メロディー(いちばん高い音)の動きには、できるだけ触らない
const mod = (n) => ((n % 12) + 12) % 12, bit = (n) => 1 << mod(n);
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const SCALE = [0, 2, 4, 5, 7, 9, 11], SCALE_MINOR = [0, 2, 3, 5, 7, 8, 10, 11];      // 短調は、導音(半音上げた第7音)も調の音とみる
// よく使う和音の形: 長・短・減・増・sus4・sus2・6・m6・7・maj7・m7・m7♭5・dim7・mMaj7・add9・madd9・9・maj9・m9・7sus4
const SHAPES = [[0, 4, 7], [0, 3, 7], [0, 3, 6], [0, 4, 8], [0, 5, 7], [0, 2, 7], [0, 4, 7, 9], [0, 3, 7, 9], [0, 4, 7, 10], [0, 4, 7, 11], [0, 3, 7, 10], [0, 3, 6, 10], [0, 3, 6, 9], [0, 3, 7, 11], [0, 2, 4, 7], [0, 2, 3, 7], [0, 2, 4, 7, 10], [0, 2, 4, 7, 11], [0, 2, 3, 7, 10], [0, 5, 7, 10]];
const CHORDS = SHAPES.flatMap((s, i) => Array.from({ length: 12 }, (_, r) => ({ mask: s.reduce((m, n) => m | bit(r + n), 0), root: r, plain: i < 2 ? 0 : i < 3 || i === 8 || i === 10 ? .15 : .35 })));
const size = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

/** 調を推定する。list は {n: 高さの一覧, w: 重み}。戻り値は、調の音を1にした印 */
export function scaleOf(list) {
  const h = new Float64Array(12);
  for (const { n, w } of list) for (const m of n) h[mod(m)] += w;
  const mean = h.reduce((a, b) => a + b, 0) / 12;
  let best = -Infinity, mask = 0;
  for (let r = 0; r < 12; r++) for (const [p, s] of [[MAJOR, SCALE], [MINOR, SCALE_MINOR]]) {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += (h[(r + i) % 12] - mean) * (p[i] - 3.5);
    sum /= Math.hypot(...p.map((v) => v - 3.5));
    if (sum > best) { best = sum; mask = s.reduce((m, n) => m | bit(r + n), 0); }
  }
  return mask;
}

/** 同時に鳴らして濁らないか。半音でぶつかる所が無く、3種類以上の音は、よく使う和音に収まるもの */
export function smooth(n) {
  for (let i = 0; i < n.length; i++) for (let k = i + 1; k < n.length; k++) if (n[k] - n[i] === 1 || n[k] - n[i] === 13) return false;
  const mask = n.reduce((m, x) => m | bit(x), 0), kinds = size(mask);
  if (kinds === 2) return ![1, 11].includes(mod(n.at(-1) - n.find((x) => mod(x) !== mod(n.at(-1)))));
  return kinds < 3 || CHORDS.some((c) => (mask & ~c.mask) === 0);
}

/**
 * chords は {n: [低い順], power: [音ごとの確かさ], t: 拍} の一覧。濁った和音だけを直した新しい一覧と、直した数を返す。
 * keys は使ってよい音かを調べる関数
 */
export function tidy(chords, keys = () => true) {
  let fixed = 0;
  const loud = chords.flatMap((c) => c.power).sort((a, b) => a - b), usual = loud[loud.length >> 1] || 1;
  const near = (i, beats) => { const out = []; for (let k = i; k >= 0 && chords[i].t - chords[k].t <= beats; k--) out.push(k); for (let k = i + 1; k < chords.length && chords[k].t - chords[i].t <= beats; k++) out.push(k); return out; };
  const out = chords.map((c, i) => {
    if (c.n.length < 2 || smooth(c.n)) return c;
    const home = scaleOf(near(i, 16).map((k) => ({ n: chords[k].n, w: 1 }))), around = new Float64Array(12);
    // すぐ近くで鳴っている音。濁っていない和音ほど信じる
    for (const k of near(i, 2)) if (k !== i) { const w = (smooth(chords[k].n) ? 1 : .4) / (1 + Math.abs(chords[k].t - c.t)); for (const m of chords[k].n) around[mod(m)] += w; }
    const near1 = Math.max(1e-6, ...around), top = c.n.length - 1;
    let best = null;
    const pick = [], walk = (j, cost) => {
      if (best && cost >= best.cost) return;
      if (j < 0) {
        const n = pick.filter((x) => x !== null).sort((a, b) => a - b);
        if (new Set(n).size < n.length || !smooth(n)) return;
        const mask = n.reduce((m, x) => m | bit(x), 0);
        let sum = cost + (size(mask) > 2 ? Math.min(...CHORDS.filter((h) => (mask & ~h.mask) === 0).map((h) => h.plain)) : .1);
        if (!best || sum < best.cost) best = { cost: sum, n: [...n], at: [...pick] };
        return;
      }
      const sure = Math.min(1.6, c.power[j] / usual), was = c.n[j];
      for (const d of j === top ? [0] : [0, -1, 1, -2, 2, null]) {
        // 外すのも動かすのも、はっきり聞こえた音ほどしにくい。動かす先は、調とまわりの響きに合う音に限る
        const to = d === null ? null : was + d;
        let more = d === 0 ? (home & bit(was) ? 0 : .35) : d === null ? .55 + .7 * sure : .35 + .25 * Math.abs(d) + .6 * sure;
        if (d) { if (!keys(to) || !(home & bit(to)) || to >= c.n[top]) continue; more -= .3 * around[mod(to)] / near1; } else if (d === 0) more -= .3 * around[mod(was)] / near1;
        pick[j] = to;
        walk(j - 1, cost + more + .3);
      }
    };
    walk(top, 0);
    if (!best) return { ...c, n: [c.n[top]], power: [c.power[top]] };
    fixed++;
    const left = best.at.map((n, j) => [n, c.power[j]]).filter(([n]) => n !== null).sort((a, b) => a[0] - b[0]);
    return { ...c, n: left.map(([n]) => n), power: left.map(([, p]) => p) };
  });
  return { chords: out, fixed };
}
