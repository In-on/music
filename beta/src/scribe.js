// 読み取った音(秒と高さ)を、譜面(拍と、配置に入る高さ)に直す
import { tidy } from './harmony.js';
import { KINDS, LENGTHS, isWhite, keysOf } from './mysongs.js';

const NEAR = .07;                 // この秒数より近い音は、同時に弾いた和音とみなす
const STEP = 1.02, DRIFT = 9;     // 途中の速さのゆれ: 2% きざみで、前後 DRIFT 段まで

/** ほとんど同時の音をまとめる */
export function gather(events) {
  const out = [];
  for (const e of events) {
    const last = out.at(-1);
    if (last && e.t - last.t < NEAR) e.midi.forEach((m, i) => { const k = last.midi.indexOf(m); if (k < 0) { last.midi.push(m); last.power.push(e.power[i]); } });
    else out.push({ t: e.t, midi: [...e.midi], power: [...e.power] });
  }
  return out;
}

// 音の間が16分音符 q 個ぶんになる「書きにくさ」
const ODD = (q) => ({ 1: .5, 2: .08, 3: .35, 4: 0, 6: .15, 8: .1, 12: .25, 16: .2 }[q] ?? (q % 4 === 0 ? .4 : q % 2 === 0 ? .55 : 1.1));

/** 音の間を、1拍 beat 秒の拍に割りふる。速さが少しずつゆれてもついていく。戻り値は {cost, q: 音の間ごとの16分音符の数} */
function follow(gaps, beat) {
  const W = 2 * DRIFT + 1, S = W * 4;                    // 状態 = 速さの段 × 拍の中の位置
  let cost = new Float64Array(S).fill(Infinity);
  for (let w = 0; w < W; w++) cost[w * 4] = Math.abs(w - DRIFT) * .02;
  const back = [];
  for (const g of gaps) {
    const next = new Float64Array(S).fill(Infinity), from = new Int32Array(S), most = Math.max(1, Math.min(32, Math.ceil(g / beat * 4 * 1.4) + 1)), least = Math.max(1, Math.min(32, Math.floor(g / beat * 4 * .65) - 1));
    for (let w = 0; w < W; w++) {
      const unit = beat * STEP ** (w - DRIFT) / 4;
      for (let q = least; q <= most; q++) {
        const miss = (g - q * unit) / (.022 + .05 * q * unit), c = Math.min(12, miss * miss * .5) + ODD(q);
        for (let v = Math.max(0, w - 2); v <= Math.min(W - 1, w + 2); v++) {
          const turn = (w - v) ** 2 * .22 + Math.abs(w - DRIFT) * .012;
          for (let p = 0; p < 4; p++) {
            const a = cost[v * 4 + p];
            if (a === Infinity) continue;
            // 拍の頭や裏に音がそろうほど、自然な読み方とみる
            const to = (p + q) % 4, all = a + c + turn + [0, .55, .18, .55][to] , i = w * 4 + to;
            if (all < next[i]) { next[i] = all; from[i] = (v * 4 + p) * 64 + q; }
          }
        }
      }
    }
    cost = next;
    back.push(from);
  }
  let i = cost.indexOf(Math.min(...cost)), speed = 0;
  const total = cost[i], q = [];
  for (let k = back.length - 1; k >= 0; k--) { const f = back[k][i]; speed += (i >> 2) - DRIFT; q.unshift(f % 64); i = Math.floor(f / 64); }
  return { cost: total, q, beat: beat * STEP ** (speed / Math.max(1, gaps.length)) };
}

/** 曲の速さと、それぞれの音の長さを読む。戻り値は {bpm, notes: [{q: 次の音までの16分音符の数, midi, power}]} */
export function rhythm(events) {
  const notes = gather(events);
  if (!notes.length) return { bpm: 96, notes: [] };
  const gaps = notes.slice(1).map((n, i) => Math.min(n.t - notes[i].t, 8));
  if (!gaps.length) return { bpm: 96, notes: [{ ...notes[0], q: 4 }] };
  let best = null;
  for (let bpm = 54; bpm < 170; bpm *= 1.045) {
    const r = follow(gaps, 60 / bpm), cost = r.cost / gaps.length + (Math.log2(bpm / 100) * .55) ** 2;
    if (!best || cost < best.cost) best = { ...r, cost };
  }
  // 長い休みの前のことが多いので、最後の音はよく出る長さにする
  const usual = [...best.q].sort((a, b) => a - b)[best.q.length >> 1], q = [...best.q, Math.max(4, usual)];
  return { bpm: 60 / best.beat, notes: notes.map(({ midi, power }, i) => ({ midi, power, q: q[i] })) };
}

/** 主役のメロディーだけにする。すぐ前後の一番高い音よりずっと低い音は、伴奏とみて外す */
function tune(notes) {
  const tops = notes.map((n) => Math.max(...n.midi)), at = [];
  let t = 0;
  for (const n of notes) { at.push(t); t += n.q; }
  const keep = notes.map((_, i) => {
    let high = tops[i];
    for (let k = i - 1; k >= 0 && at[i] - at[k] <= 8; k--) high = Math.max(high, tops[k]);
    for (let k = i + 1; k < notes.length && at[k] - at[i] <= 4; k++) high = Math.max(high, tops[k]);
    return high - tops[i] < 11;
  });
  const out = [];
  notes.forEach((n, i) => {
    if (keep[i]) out.push({ q: n.q, midi: [tops[i]], power: [n.power[n.midi.indexOf(tops[i])]] });
    else if (out.length) out.at(-1).q += n.q; else out.push({ q: n.q, midi: [], power: [] });
  });
  return out;
}

/** 曲全体を何半音ずらせば、配置の鍵盤に一番よく入るか */
export function shift(notes, layout) {
  const { low, high } = KINDS[layout], top = high + 60, bottom = low + 60;
  // メロディーの高さを一番大事にする。伴奏だけの所の低い音は、メロディーとは数えない
  const tops = notes.map((n) => Math.max(...n.midi)), sung = tops.map((m, i) => Math.max(...tops.slice(Math.max(0, i - 4), i + 5)) - m < 12);
  let best = 0, least = Infinity;
  for (let by = -36; by <= 36; by++) {
    if (layout === 'full' && by % 12) continue;            // 黒鍵のある配置では、元の調のまま
    let bad = Math.abs(by) * .0004 * notes.length + (by % 12 ? .01 * notes.length : 0);
    for (const [i, n] of notes.entries()) n.midi.forEach((m) => {
      const x = m + by, lead = m === tops[i] && sung[i] ? 4 : 1;
      if (x > top || x < bottom) bad += lead * (x > top ? 1.2 : .7);
      if (layout === 'simple' && !isWhite(x - 60)) bad += lead;
    });
    if (bad < least) { least = bad; best = by; }
  }
  return best;
}

/** 音を配置の鍵盤に入れる。多すぎる音は、メロディーと低音と強い音を残して外す */
function seat({ midi, power }, by, layout, tight) {
  const { low, high } = KINDS[layout], most = layout === 'simple' ? 3 : 5, lead = Math.max(...midi), base = Math.min(...midi);
  const order = midi.map((m, i) => ({ m, p: m === lead ? Infinity : m === base ? 1e9 : power[i] })).sort((a, b) => b.p - a.p), got = [];
  for (const { m } of order) {
    let n = m + by - 60;
    while (n > high) n -= 12;
    while (n < low) n += 12;
    if (layout === 'simple' && !isWhite(n)) {
      // 白鍵だけの配置に無いメロディーの音は、となりの白鍵へ。同時に鳴る音と同じか、半音でぶつからない方を選ぶ
      if (m !== lead) continue;
      const rub = (x) => Math.max(0, ...midi.filter((o) => o !== m).map((o) => { const d = (((o + by - 60 - x) % 12) + 12) % 12; return d === 1 || d === 11 ? 2 : d ? 1 : 0; })), down = rub(n - 1) - rub(n + 1);
      n = n + 1 > high || down < 0 || (!down && by < 0) ? n - 1 : n + 1;
    }
    // 伴奏が、範囲に入れるためにメロディーより上に出たり、となりとぶつかったりしたら外す
    if (got.length && (n > got[0].n || got.some((g) => Math.abs(g.n - n) < (tight ? 1 : 2)))) continue;
    if (got.length < most) got.push({ n, p: power[midi.indexOf(m)] });
  }
  got.sort((a, b) => a.n - b.n);
  return { n: got.map((g) => g.n), power: got.map((g) => g.p) };
}

/**
 * 譜面のページにする。chords: 和音も入れるか、grain: 音符の長さを何倍で書くか(2 なら8分が4分になる)、
 * clear: 濁った和音を自然な和音に直すか。戻り値は {bpm, pages, moved: 高さをずらした半音, fixed: 直した和音の数}
 */
export function write({ bpm, notes }, { layout, beat, chords = true, grain = 1, clear = true }) {
  const list = (chords ? notes : tune(notes)).map((n) => ({ ...n })), by = shift(list.filter((n) => n.midi.length), layout), most = 2 * beat, pages = [[]];
  let left = most;
  const add = (d, n) => {
    while (d > 0) {
      if (left <= 0) { pages.push([]); left = most; }
      // 書ける長さのうち、入る中で一番長いもの。余りは休符にする
      const fit = LENGTHS.filter((l) => l <= d && l <= left).at(-1);
      pages.at(-1).push({ d: fit, n });
      d -= fit; left -= fit; n = [];
    }
  };
  let rest = 0, t = 0;
  const seats = list.map((n) => { const s = { ...(n.midi.length ? seat(n, by, layout, clear) : { n: [], power: [] }), t }; t += n.q / 4 * grain; return s; });
  const keys = new Set(keysOf(layout)), { chords: ready, fixed } = clear ? tidy(seats, (n) => keys.has(n)) : { chords: seats, fixed: 0 };
  for (const [i, n] of list.entries()) {
    const d = Math.max(.25, Math.min(n.q / 4 * grain, 8)) + rest, r = Math.round(d * 4) / 4;
    rest = d - r;
    add(r, ready[i].n);
  }
  return { bpm: Math.max(40, Math.min(200, Math.round(bpm * grain))), pages, moved: by, fixed };
}
