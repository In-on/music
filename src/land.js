// 音楽の草原の地形と、物の置き場所。見た目(meadow.js)と歩行(walker.js)の両方がここを使う。three.js には頼らない。
// ピアノは音楽ホールと同じ座標に置くので、弾く姿やカメラや鍵盤の動きをそのまま使える
export const C = { x: -.2, z: -7.05 };           // 舞台の中心
export const TOP = .5, GROUND = -.3, WATER = -.62;   // 舞台の上、草原、水面の高さ
export const STUMP = 3.35, REACH = 41;           // 舞台の半径、歩ける広さ

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** なめらかな雑音 0〜1 */
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

/** 通る点から、なめらかな曲線を作る */
function curve(pts, each = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < each; k++) { const t = k / each; out.push([0, 1].map((n) => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3))); }
  }
  out.push(pts.at(-1));
  return out;
}
/** 曲線からの距離 */
function away(line, u, w) {
  let best = 1e9;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay, t = Math.max(0, Math.min(1, ((u - ax) * dx + (w - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, (u - ax - dx * t) ** 2 + (w - ay - dy * t) ** 2);
  }
  return Math.sqrt(best);
}

// ここから下の数字は、舞台の中心から 右(u)・手前(w) へ何メートルか
export const CLIFF = { u: 18, w: -39, turn: -.42 };
const front = (d) => [CLIFF.u + Math.sin(CLIFF.turn) * d, CLIFF.w + Math.cos(CLIFF.turn) * d];
export const POND = { at: front(4.6), r: 5.2 };
export const STREAM = curve([POND.at, [18.5, -27], [23, -18], [22, -9], [20, 0], [22.5, 9], [19, 19], [22, 30], [19, 44], [23, 62]]);
export const PATHS = [
  curve([[.7, 4.3], [.6, 8], [-2.6, 15], [-3.6, 22], [-7.5, 28.5], [-11.5, 36], [-12, 50]]),
  curve([[.4, 7.6], [7, 9.4], [14, 6.6], [19.9, 3.4], [25.5, 1.6], [31, 5], [39, 5]]),
];
export const GATE = { u: -9.6, w: 32.4, turn: .5 };
export const BRIDGE = { u: 20.55, w: 3.05, turn: .3 };
export const MILL = { u: 17, w: -72 };

export const pathAway = (u, w) => Math.min(...PATHS.map((p) => away(p, u, w)));
export const streamAway = (u, w) => Math.min(away(STREAM, u, w), Math.hypot(u - POND.at[0], w - POND.at[1]) - POND.r + .9);

/** 地面の高さ。x z は世界の座標 */
export function height(x, z) {
  const u = x - C.x, w = z - C.z, r = Math.hypot(u, w), a = Math.atan2(w, u);
  let h = GROUND + smooth(5, 17, r) * (.20 * Math.sin(u * .16 + 1.2) * Math.cos(w * .13) + .13 * Math.sin(u * .33 + w * .27) + .10 * (noise(u * .5, w * .5) - .5));
  h += smooth(36, 88, r) * (8.5 + 4.5 * Math.sin(a * 3 + 1.1) + 2.2 * Math.sin(a * 7)) + smooth(33, 46, r) * (.5 + 1.8 * noise(u * .11 + 9, w * .11)) + smooth(45, 80, r) * 3 * (noise(u * .06, w * .06 + 4) - .5);
  h += 13 * Math.exp(-(((u - MILL.u) ** 2 + (w - MILL.w) ** 2) / 330));
  // 岩山の裏は、岩山の上の高さまで上げる
  const du = u - CLIFF.u, dw = w - CLIFF.w, s = Math.sin(CLIFF.turn), c = Math.cos(CLIFF.turn), lx = du * c - dw * s, lz = du * s + dw * c, e = Math.abs(lx) / 23;
  if (lz < 0) h = mix(h, Math.max(h, 14.2 * (1 - .55 * Math.min(1.2, e) ** 2.2)), smooth(-7.5, -14, lz) * (1 - smooth(.95, 1.5, e)));
  // 小川と滝つぼ
  const d = away(STREAM, u, w), p = Math.hypot(u - POND.at[0], w - POND.at[1]), wob = .5 * (noise(u * .9, w * .9) - .5);
  h = mix(WATER - .42, h, smooth(.55 + wob, 2.5 + wob, d));
  return mix(WATER - .75, h, smooth(POND.r - 2.2, POND.r + .7, p + wob));
}

/** 場所の性質。path 道、wet 水ぎわ、wood 森の中、lawn 草の生えぐあい(どれも 0〜1) */
export function ground(x, z) {
  const u = x - C.x, w = z - C.z, r = Math.hypot(u, w), rough = (noise(u * 1.7, w * 1.7) - .5) * .7 + (noise(u * 5, w * 5) - .5) * .3;
  const path = (1 - smooth(.35, .95, pathAway(u, w) + rough)) * .92, d = streamAway(u, w), wet = 1 - smooth(1.0, 2.1, d + rough * .6), wood = smooth(31, 40, r + rough * 4 + 4 * (noise(u * .15, w * .15) - .5));
  const lawn = Math.min(1, smooth(.0, .45, 1 - path - .3)) * (1 - smooth(.35, .8, wet)) * (r < STUMP + .45 ? 0 : 1) * (1 - .55 * wood);
  return { path, wet, wood, lawn };
}

/** 物の置き場所と当たり判定を決める。同じ種なので、いつも同じ草原になる */
export function plan() {
  const rnd = random(20261229), at = (u, w) => [C.x + u, C.z + w], things = {}, solids = [], lamps = [], used = [];
  /** 1つ置く。r は当たる太さ、tall は当たる高さ、room はほかの物を近づけない広さ */
  const put = (kind, u, w, o = {}) => {
    const [x, z] = at(u, w), size = o.size ?? 1, y = o.y ?? height(x, z) - (o.sink ?? 0);
    (things[kind] ??= []).push({ x, y, z, turn: o.turn ?? rnd() * Math.PI * 2, size, tilt: o.tilt ?? 0 });
    if (o.r) solids.push({ x, z, r: o.r * size, y0: y - 1, y1: y + (o.tall ?? 9) * size });
    if (o.room) used.push([u, w, o.room * size]);
    return y;
  };
  const free = (u, w, r) => used.every(([a, b, c]) => (a - u) ** 2 + (b - w) ** 2 > (c + r) ** 2);
  used.push([0, 0, STUMP + 1.6], [GATE.u, GATE.w, 3.2], [BRIDGE.u, BRIDGE.w, 3.4], [.6, 11, 2.6]);

  // 舞台と階段
  put('stump', 0, 0, { y: TOP, turn: 0 });
  put('steps', .8, STUMP + .05, { y: TOP, turn: 0 });
  solids.push({ x: C.x, z: C.z, r: STUMP - .02, y0: -2, y1: TOP });
  for (const [top, w, half] of [[-.60, 1.22, 1.15], [-.40, .80, 1.07], [-.20, .38, 1.0]]) solids.push({ box: true, x0: C.x + .8 - half, x1: C.x + .8 + half, z0: C.z + STUMP + .05 + w - .29, z1: C.z + STUMP + .05 + w + .29, y0: -2, y1: TOP + top });
  // 大きな木。舞台の左手前と右、奥
  for (const [u, w, size, turn] of [[-9.2, 1.6, 1.12, 2.2], [13.8, -4.6, .98, .4], [-19, -13.5, 1.05, 4], [8.5, 23, 1, 1.2], [29.5, 14, 1.05, 5.2]]) put('oak', u, w, { size, turn, r: .72, room: 3.2, sink: .1 });
  // 灯り。light は、まわりを照らす光を置くか
  const lamp = (u, w, up, light = 1) => { const [x, z] = at(u, w); lamps.push({ x, y: up, z, light }); };
  for (const [u, w] of [[-2.35, 1.55], [2.62, .95]]) { put('lantern', u, w, { y: TOP, r: .13, tall: .46, size: 1.05 }); lamp(u, w, TOP + .19, 2); }
  for (const [u, w, size] of [[3.75, 1.35, 1.15], [-3.4, 3.35, 1.1]]) { const y = put('lantern', u, w, { r: .13, tall: .46, size, sink: .01 }); lamp(u, w, y + .2); }
  for (const [u, w, turn] of [[2.5, 9.6, 2.9], [-4.9, 18.6, .2], [-6.2, 28.3, .4], [9.6, 10.5, 1.2], [17.2, 6.3, 2.6], [27.2, 3.0, 2.2]]) {
    const y = put('lamp_post', u, w, { turn, r: .1, tall: 2, room: .8, sink: .02 }); lamp(u + .42 * Math.cos(turn), w - .42 * Math.sin(turn), y + 1.26);
  }
  // 門と橋
  const gy = height(...at(GATE.u, GATE.w)), gs = Math.sin(GATE.turn), gc = Math.cos(GATE.turn);
  put('gate', GATE.u, GATE.w, { y: gy, turn: GATE.turn });
  for (const s of [-1, 1]) { const [x, z] = at(GATE.u + s * 1.5 * gc, GATE.w - s * 1.5 * gs); solids.push({ x, z, r: .34, y0: -2, y1: 5 }); lamp(GATE.u + s * gc + .12 * gs, GATE.w - s * gs + .12 * gc, gy + 2.45, s < 0 ? 1 : 0); }
  const bs = Math.sin(BRIDGE.turn), bc = Math.cos(BRIDGE.turn), by = GROUND - .02;
  put('bridge', BRIDGE.u, BRIDGE.w, { y: by, turn: BRIDGE.turn });
  const bridge = { ...Object.fromEntries(['x', 'z'].map((k, i) => [k, at(BRIDGE.u, BRIDGE.w)[i]])), s: bs, c: bc, y: by };
  for (const s of [-1, 1]) for (let l = -2.15; l < 2.2; l += .16) { const [x, z] = at(BRIDGE.u + l * bc + s * .64 * bs, BRIDGE.w - l * bs + s * .64 * bc); solids.push({ x, z, r: .07, y0: by - 1, y1: by + 1 }); }

  // 柵。ところどころ切れて、草に埋もれながら続く
  const fence = (pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(len / 1.9);
      for (let k = 0; k < n; k++) {
        const u = a[0] + (b[0] - a[0]) * k / n, w = a[1] + (b[1] - a[1]) * k / n, [x, z] = at(u, w), [x2, z2] = at(a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n), y = height(x, z);
        put('fence', u, w, { turn: Math.atan2(-(z2 - z), x2 - x), size: len / n / 1.9, tilt: Math.atan2(height(x2, z2) - y, len / n) });
        for (let q = 0; q < 1; q += .14) solids.push({ x: x + (x2 - x) * q, z: z + (z2 - z) * q, r: .1, y0: y - 1, y1: y + .84 });
      }
      if (i === pts.length - 2) put('fence_end', b[0], b[1], { r: .1, tall: .84 });
    }
  };
  fence([[-13, -8.5], [-7.5, -11.8], [-1.5, -12.6]]); fence([[3.2, -12.8], [9.5, -11.4], [13.6, -9.6]]);
  fence([[5.5, 12.6], [10.8, 13.4], [15.2, 12]]); fence([[-9.8, 8.8], [-8.6, 13.6], [-8.8, 18.4]]); fence([[-22, 3], [-18.4, 7.6]]); fence([[27, -8], [30.5, -3.6]]);

  // 腰かけ。舞台を囲むように
  for (const [k, u, w, turn, size = 1] of [['seat_big', -5.3, 3.6, 1], ['seat', -4.4, 5.3, 2], ['seat', -6.3, 5.0, 4, 1.1], ['seat_big', 5.6, 2.9, 3], ['seat', 6.9, 4.2, 1], ['seat', 24.6, 6, 1]]) put(k, u, w, { turn, size, r: k === 'seat' ? .31 : .52, tall: k === 'seat' ? .34 : .46, room: .5, sink: .02 });
  for (const [k, u, w, turn] of [['bench', -4.2, 8.6, .55], ['bench', 5.0, 7.7, -.5], ['bench', 30, 8.4, .2], ['bench', 13.6, -23.2, -.35], ['logpile', 8.7, 5.6, 1], ['logpile', -12, 12.4, 2.4], ['bench', -13.4, -3.2, 1.3]]) {
    const y = put(k, u, w, { turn, sink: .02 }), top = k === 'bench' ? .37 : .36; used.push([u, w, 1]);
    for (let l = -.75; l <= .76; l += .25) { const [x, z] = at(u + l * Math.cos(turn), w - l * Math.sin(turn)); solids.push({ x, z, r: .21, y0: y - 1, y1: y + top }); }
  }
  // 岩。水ぎわと木のそばに多い
  const rocks = [['rock_b', -7.0, 3.6, 1], ['rock_a', -11.4, 3.4, 1.1], ['rock_a', 4.6, 4.3, .55], ['rock_c', -2.4, 4.4, .9], ['rock_c', 3.0, 5.2, .7], ['rock_b', 12.4, -2.2, .9], ['rock_a', 15.6, -6.4, 1.2], ['rock_c', 11.5, 10.8, 1.2]];
  for (let i = 6; i < STREAM.length - 14; i += 2) {
    const [a, b] = STREAM[i], [c, d] = STREAM[i + 1], l = Math.hypot(c - a, d - b), s = rnd() < .5 ? -1 : 1, o = 1.1 + rnd() * 1.5, u = a - (d - b) / l * s * o, w = b + (c - a) / l * s * o;
    if (Math.hypot(u - BRIDGE.u, w - BRIDGE.w) > 3 && pathAway(u, w) > 1.4) rocks.push([['rock_a', 'rock_b', 'rock_c'][Math.floor(rnd() * 3)], u, w, .5 + rnd() * .9]);
  }
  for (let k = 0; k < 16; k++) { const a = CLIFF.turn + (k / 15 - .5) * 2.6, q = POND.r + .2 + rnd() * 1.4, u = POND.at[0] + Math.sin(a + Math.PI * (k % 2)) * q, w = POND.at[1] + Math.cos(a) * q * .9; if (away(STREAM, u, w) > 1.6) rocks.push([k % 3 ? 'rock_a' : 'rock_b', u, w, .8 + rnd()]); }
  for (const [k, u, w, size] of rocks) put(k, u, w, { size, sink: .12 * size, r: { rock_a: .56, rock_b: .72, rock_c: .34 }[k], tall: { rock_a: .40, rock_b: .56, rock_c: .16 }[k], room: .6 });

  // 森。草原をかこむ近い木、その奥の遠い木
  for (let k = 0, n = 0; k < 4000 && n < 92; k++) {
    const a = rnd() * Math.PI * 2, r = 32.5 + rnd() ** 1.4 * 17, u = Math.cos(a) * r, w = Math.sin(a) * r;
    const [x, z] = at(u, w), lx = (u - CLIFF.u) * Math.cos(CLIFF.turn) - (w - CLIFF.w) * Math.sin(CLIFF.turn), lz = (u - CLIFF.u) * Math.sin(CLIFF.turn) + (w - CLIFF.w) * Math.cos(CLIFF.turn);
    if (!free(u, w, 1.7) || streamAway(u, w) < 3 || pathAway(u, w) < 2.4 || (Math.abs(lx) < 24 && lz < 5) || (Math.abs(lx) < 9 && lz < 15)) continue;
    n++;
    put(['tree_a', 'tree_b', 'tree_c'][Math.floor(rnd() * 3)], u, w, { size: .85 + rnd() * .5, r: .42, room: 1.5, sink: .05 });
  }
  for (const [k, u, w, size] of [['tree_b', -14.5, -17, 1], ['tree_a', -23.5, -5, 1.1], ['tree_b', -22, 13, .95], ['tree_a', -15.5, 22, 1.05], ['tree_c', -10.5, -22.5, 1], ['tree_b', 27.5, -14.5, 1.05], ['tree_a', 13, 29, 1], ['tree_b', -1.2, -25.5, .9]]) put(k, u, w, { size, r: .42, room: 1.6, sink: .05 });
  for (let k = 0, n = 0; k < 6000 && n < 420; k++) {
    const a = rnd() * Math.PI * 2, r = 47 + rnd() ** .8 * 78, u = Math.cos(a) * r, w = Math.sin(a) * r, lx = (u - CLIFF.u) * Math.cos(CLIFF.turn) - (w - CLIFF.w) * Math.sin(CLIFF.turn), lz = (u - CLIFF.u) * Math.sin(CLIFF.turn) + (w - CLIFF.w) * Math.cos(CLIFF.turn);
    if (streamAway(u, w) < 5 || pathAway(u, w) < 3 || Math.hypot(u - MILL.u, w - MILL.w) < 9 || (Math.abs(lx) < 21 && lz < 6 && lz > -13) || (Math.abs(lx) < 4 && lz < 0) || !free(u, w, 1.7)) continue;
    n++; used.push([u, w, 1.4]);
    put(rnd() < .55 ? 'far_a' : 'far_b', u, w, { size: .9 + rnd() * .75 });
  }

  // しげみ、草花。むらを作り、道と水と舞台をよける
  const patch = (u, w) => noise(u * .21 + 3, w * .21 + 8);
  for (let k = 0, n = 0; k < 3000 && n < 105; k++) {
    const a = rnd() * Math.PI * 2, r = 9 + Math.sqrt(rnd()) * 31, u = Math.cos(a) * r, w = Math.sin(a) * r, near = Math.min(...(things.oak ?? []).map((t) => Math.hypot(t.x - C.x - u, t.z - C.z - w)));
    if (!(r > 29 || near < 3.2 || patch(u, w) > .80) || pathAway(u, w) < 1.6 || streamAway(u, w) < 1.9 || Math.hypot(u - .6, w - 11) < 5 || !free(u, w, -.2)) continue;
    n++; put('bush', u, w, { size: .8 + rnd() * .8, sink: .06 }); used.push([u, w, .5]);
  }
  const flowers = ['daisy', 'anemone', 'butter', 'bluebell'];
  for (let k = 0, n = 0; k < 20000 && n < 1250; k++) {
    const a = rnd() * Math.PI * 2, r = STUMP + .75 + rnd() ** .8 * 31, u = Math.cos(a) * r, w = Math.sin(a) * r, p = pathAway(u, w), s = streamAway(u, w);
    const like = smooth(.52, .78, patch(u, w)) + .9 * (1 - smooth(.5, 1.8, r - STUMP - .5)) + .55 * (1 - smooth(1.6, 3, s)) + .35 * (1 - smooth(1, 2, p)) + .5 * smooth(26, 32, r) + .03;
    if (rnd() > like || p < .85 || s < 1.75 || (u > -.6 && u < 2.2 && w > 0 && w < 6)) continue;
    n++;
    const kind = Math.floor(noise(u * .16 + 40, w * .16) * 5.2 + rnd() * 1.2 - .7);
    put(flowers[Math.max(0, Math.min(3, kind))], u, w, { size: .85 + rnd() * .75 });
  }
  for (let k = 0, n = 0; k < 6000 && n < 150; k++) {
    const a = rnd() * Math.PI * 2, r = 6 + Math.sqrt(rnd()) * 35, u = Math.cos(a) * r, w = Math.sin(a) * r, s = streamAway(u, w);
    if (!(r > 30 || (s < 3.4 && s > 1.7) || !free(u, w, .7)) || pathAway(u, w) < 1.3 || s < 1.7 || Math.hypot(u, w) < 4.6) continue;
    n++; put('fern', u, w, { size: .8 + rnd() * .7 });
  }
  for (const t of [...things.oak, ...(things.tree_a ?? []).slice(0, 12), ...(things.logpile ?? [])]) for (let k = 0; k < 2; k++) { const a = rnd() * Math.PI * 2, q = .95 + rnd() * .5; put('mushrooms', t.x - C.x + Math.cos(a) * q, t.z - C.z + Math.sin(a) * q, { size: .8 + rnd() * .7 }); }
  // 舞台の縁のツタと花。階段の前は空ける
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2 + (rnd() - .5) * .16, u = Math.sin(a), w = Math.cos(a);
    if (Math.abs(Math.atan2(u, w) - .24) < .40 || rnd() < .22) continue;
    put('ivy', u * (STUMP + .015), w * (STUMP + .015), { y: TOP, turn: a, size: .8 + rnd() * .45 });
  }
  for (let k = 0; k < 13; k++) { const a = k * 2.4 + .9; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - .24) < .5) continue; put(['daisy', 'butter', 'anemone'][k % 3], Math.sin(a) * (STUMP - .13), Math.cos(a) * (STUMP - .13), { y: TOP, size: .48 + rnd() * .2 }); }
  return { things, solids, lamps, bridge };
}
