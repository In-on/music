// 音楽の草原の地形と、物の置き場所。見た目(meadow.js)と歩行(walker.js)の両方がここを使う。three.js には頼らない。
// ピアノは音楽ホールと同じ座標に置くので、弾く姿やカメラや鍵盤の動きをそのまま使える
export const C = { x: -.2, z: -7.05 };           // 舞台の中心
export const TOP = .5, GROUND = -.3, WATER = -.62;   // 舞台の上、草原、水面の高さ
export const STUMP = 3.35, REACH = 17, LIVE = 23.5;  // 舞台の半径、歩ける広さ(柵の少し外)、そのまま描く広さ(外は、ぼかした1枚の景色)
export const BIG = 1.4;                          // 草原でのピアノとペンギンの大きさ(ホールの何倍か)。舞台の中心から広げる

export const GRAND = 1.62;                       // 草原のピアノの大きさ(ホールの何倍か)。歩くペンギンは BIG
export const FACE = 50 * Math.PI / 180;          // 草原でのピアノの向き。階段から見て斜め横になるように、ホールの向きから回す
/** ピアノといっしょに回った物を、回す前の向きに戻す / 回す */
export const unturn = (x, z) => { const s = Math.sin(FACE), c = Math.cos(FACE), u = x - C.x, w = z - C.z; return [C.x + u * c - w * s, C.z + u * s + w * c]; };
export const turn = (x, z) => { const s = Math.sin(FACE), c = Math.cos(FACE), u = x - C.x, w = z - C.z; return [C.x + u * c + w * s, C.z - u * s + w * c]; };
// 階段。切り株の根が張り出したような、弓なりの3段。[上の面の高さ, 張り出し, 半分の開き(角度)]。blender/meadow.py の steps と揃える
export const STAIRS = { a: .23, steps: [[-.60, 1.34, .252], [-.40, .90, .278], [-.20, .46, .31]] };
export const stairEdge = ([, d], t) => STUMP + d * Math.max(0, 1 - Math.abs(t) ** 3.2) ** .5;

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
  curve([[.7, 4.3], [.5, 8], [-.6, 11.5], [-1.6, 15], [-2.8, 21], [-7, 28.5], [-11.5, 36], [-12, 50]]),
  curve([[23, 2.3], [26, 1.8], [31, 5], [39, 5]]),
  curve([[-.3, 10.2], [-2.4, 11.3], [-4.8, 12.6], [-6.6, 13.6], [-7.8, 13.6]]),
];
/** 舞台から、柵の切れ目を通って川の岸へ出る小道 */
export const TRAIL = curve([[4.6, 1.9], [8, 2.7], [11.2, 2.7], [14.0, 2.1], [16.3, 1.2], [18.0, .2]]);
export const GATE = { u: -1.6, w: 15, turn: -.25 };
export const HOME = { u: 13.8, w: -4.6, turn: -1.12, door: 1.66 };      // 中に入れる大木。橋の手前
export const BRIDGE = { u: 20.55, w: 3.05, turn: .3 };
/** 川。岸で釣りができる */
export const RIVER = { name: '川', about: '川魚がすむ、草原のはしの流れ' };
export const MILL = { u: 17, w: -72 };

/** 妄想の湖。釣りができる池。歩ける範囲の境目(REACH)が、ちょうど真ん中を通る。dock は桟橋で、turn の向きに岸から水の上へ出る(岸の側が +) */
export const LAKE = { u: -13.2, w: 10.7, r: 5.0, name: '妄想の湖', about: '海にも繋がる不思議な池' };
export const DOCK = { u: -9.12, w: 11.78, turn: .64, long: 3.2, wide: 1.06, top: -.17 };
export const SIGN = { u: -7.0, w: 11.3, turn: 1.85 };
/** 池の岸からの距離。水の中はマイナス */
export const lakeAway = (u, w) => { const x = u - LAKE.u, y = w - LAKE.w, a = Math.atan2(y, x); return Math.hypot(x, y) - LAKE.r * (1 + .09 * Math.sin(2 * a + .6) + .05 * Math.sin(3 * a + 2) + .025 * Math.sin(5 * a)); };
/** 湖に入れない境目。岸からの距離(lakeAway)がこれより内側は、桟橋の上のほかは歩けない */
export const SHORE = .14;
/** 桟橋の板の上か。岸の側は、かわいた地面につながる所まで */
export const onDock = (u, w, spare = 0) => { const s = Math.sin(DOCK.turn), c = Math.cos(DOCK.turn), x = u - DOCK.u, y = w - DOCK.w, l = x * s + y * c; return Math.abs(x * c - y * s) < DOCK.wide / 2 - .05 + spare && l > .08 - DOCK.long / 2 - spare && l < DOCK.long / 2 + .25 + spare; };
/** 川の水ぎわからの距離。水の中はマイナス。橋の下と、そのまわりは、釣りでは岸と同じに数える */
export const riverAway = (u, w) => { const x = u - BRIDGE.u, y = w - BRIDGE.w, s = Math.sin(BRIDGE.turn), c = Math.cos(BRIDGE.turn); return Math.max(away(STREAM, u, w) - 1.55, Math.abs(x * c - y * s) < 2.6 ? 1.15 - Math.abs(x * s + y * c) : -9); };
/** 川のまん中の、いちばん近い所 */
export const midstream = (u, w) => STREAM.reduce((b, p) => (Math.hypot(p[0] - u, p[1] - w) < Math.hypot(b[0] - u, b[1] - w) ? p : b));
export const pathAway = (u, w) => Math.min(...PATHS.map((p) => away(p, u, w)));
export const streamAway = (u, w) => Math.min(away(STREAM, u, w), Math.hypot(u - POND.at[0], w - POND.at[1]) - POND.r + .9, lakeAway(u, w) + 1.45);

/** 地面の高さ。x z は世界の座標 */
export function height(x, z) {
  const u = x - C.x, w = z - C.z, r = Math.hypot(u, w), a = Math.atan2(w, u);
  let h = GROUND + smooth(5, 17, r) * (.20 * Math.sin(u * .16 + 1.2) * Math.cos(w * .13) + .13 * Math.sin(u * .33 + w * .27) + .10 * (noise(u * .5, w * .5) - .5));
  h += smooth(36, 88, r) * (8.5 + 4.5 * Math.sin(a * 3 + 1.1) + 2.2 * Math.sin(a * 7)) + smooth(33, 46, r) * (.5 + 1.8 * noise(u * .11 + 9, w * .11)) + smooth(45, 80, r) * 3 * (noise(u * .06, w * .06 + 4) - .5);
  h += 13 * Math.exp(-(((u - MILL.u) ** 2 + (w - MILL.w) ** 2) / 330));
  // 岩山の裏は、岩山の上の高さまで上げる
  const du = u - CLIFF.u, dw = w - CLIFF.w, s = Math.sin(CLIFF.turn), c = Math.cos(CLIFF.turn), lx = du * c - dw * s, lz = du * s + dw * c, e = Math.abs(lx) / 23;
  if (lz < 0) h = mix(h, Math.max(h, 14.2 * (1 - .55 * Math.min(1.2, e) ** 2.2)), smooth(-7.5, -14, lz) * (1 - smooth(.95, 1.5, e)));
  // 妄想の湖
  const lake = lakeAway(u, w); if (lake < 1) h = mix(WATER - .66, h, smooth(-1.15, .30, lake + .22 * (noise(u * 1.3, w * 1.3) - .5)));
  // 小川と滝つぼ
  const d = away(STREAM, u, w), p = Math.hypot(u - POND.at[0], w - POND.at[1]), wob = .5 * (noise(u * .9, w * .9) - .5);
  h = mix(WATER - .42, h, smooth(.55 + wob, 2.5 + wob, d));
  return mix(WATER - .75, h, smooth(POND.r - 2.2, POND.r + .7, p + wob));
}

// 歩ける広さ。ふだんは REACH までの円で、川の方だけ、水ぎわまで張り出す
const TURNS = 1440, SIDEWAYS = [-.24, .42], limits = Array.from({ length: TURNS }, (_, i) => {
  const a = i / TURNS * Math.PI * 2 - Math.PI; if (a < SIDEWAYS[0] || a > SIDEWAYS[1]) return REACH;
  let r = REACH; for (; r < 20.6; r += .02) { const u = Math.cos(a) * r, w = Math.sin(a) * r; if (away(STREAM, u, w) < 1.72 || height(C.x + u, C.z + w) < WATER + .03 || Math.hypot(u - BRIDGE.u, w - BRIDGE.w) < 2.4) break; }
  return r;
});
for (const way of [1, -1]) for (let k = 0; k < TURNS * 2; k++) { const i = ((k * way) % TURNS + TURNS) % TURNS, j = ((i - way) % TURNS + TURNS) % TURNS; limits[i] = Math.min(limits[i], limits[j] + .085); }      // 境目を、すべれるくらいなだらかにする
/** 舞台の中心から見て、その方向へ歩ける広さ */
export const limit = (u, w) => { const k = (Math.atan2(w, u) / (Math.PI * 2) + .5) * TURNS, i = Math.floor(k), t = k - i; return limits[i % TURNS] * (1 - t) + limits[(i + 1) % TURNS] * t; };

/** 場所の性質。path 道、wet 水ぎわ、wood 森の中、lawn 草の生えぐあい(どれも 0〜1) */
export function ground(x, z) {
  const u = x - C.x, w = z - C.z, r = Math.hypot(u, w), rough = (noise(u * 1.7, w * 1.7) - .5) * .7 + (noise(u * 5, w * 5) - .5) * .3;
  const path = (1 - smooth(.35, .95, Math.min(pathAway(u, w), away(TRAIL, u, w) + .12) + rough)) * .92, d = streamAway(u, w), wet = 1 - smooth(1.0, 2.1, d + rough * .6), wood = smooth(18, 25, r + rough * 4 + 4 * (noise(u * .15, w * .15) - .5));
  const lawn = Math.min(1, smooth(.0, .45, 1 - path - .3)) * (1 - smooth(.35, .8, wet)) * (r < STUMP + .45 || (r < STUMP + 1.5 && Math.abs(Math.atan2(u, w) - STAIRS.a) < .42) ? 0 : 1) * (1 - .55 * wood);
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
  used.push([0, 0, STUMP + 1.6], [GATE.u, GATE.w, 2.4], [BRIDGE.u, BRIDGE.w, 3.4], [.6, 11, 2.6]);

  // 舞台と階段
  put('stump', 0, 0, { y: TOP, turn: 0 });
  put('steps', 0, 0, { y: TOP, turn: 0 });
  solids.push({ x: C.x, z: C.z, r: STUMP - .02, y0: -2, y1: TOP });
  for (const step of STAIRS.steps) for (let t = -.92; t < .93; t += .115) { const r = stairEdge(step, t) - .28, a = STAIRS.a + t * step[2], [x, z] = at(Math.sin(a) * r, Math.cos(a) * r); solids.push({ x, z, r: .28, y0: -2, y1: TOP + step[0] }); }
  // 大きな木。舞台の左手前と右、奥
  for (const [u, w, size, turn] of [[-9.2, 1.6, 1.12, 2.2], [-17.6, -13, 1.05, 4], [9, 20.3, 1, 1.2], [29.5, 14, 1.05, 5.2]]) put('oak', u, w, { size, turn, r: .64, room: 3.2, sink: .1 });
  // 中に入れる大木。扉の横にランタン
  { const { u, w, turn } = HOME, s = Math.sin(turn), c = Math.cos(turn), y = height(...at(u, w)) - .02; put('home', u, w, { y, turn, r: 1.78, room: 5.0 }); used.push([u + s * 3, w + c * 3, 1.2]); const l = [u + .92 * c + 1.95 * s, w - .92 * s + 1.95 * c]; HOME.lamp = [...l, y + 1.18];
    // 秘密基地。扉の前だけを空けて、葉の茂みで囲む。うしろほど高くし、2列目ですき間をふさぐ
    for (let k = 0; k < 11; k++) { const a = turn + 1.12 + (Math.PI * 2 - 2.24) * k / 10, back = Math.sin(Math.PI * k / 10), q = 3.1 + (k % 2) * .5; put('heap', u + Math.sin(a) * q, w + Math.cos(a) * q, { turn: a + Math.PI + (k % 3 - 1) * .5, size: .86 + .42 * back + .08 * (k % 2), sink: .08, r: 1.0, tall: 1.5 }); }
    for (const [a, q, size] of [[.98, 2.75, .9], [-.92, 2.9, 1.05], [1.42, 2.5, .7], [-1.5, 2.55, .75], [.80, 4.5, .6]]) put('pile', u + Math.sin(turn + a) * q, w + Math.cos(turn + a) * q, { size, sink: .02 }); }
  // 灯り。light は、まわりを照らす光を置くか
  const lamp = (u, w, up, light = 1) => { const [x, z] = at(u, w); lamps.push({ x, y: up, z, light }); };
  for (const [u, w] of [[-2.35, 1.55], [2.62, .95]]) { put('lantern', u, w, { y: TOP, r: .13, tall: .46, size: 1.05 }); lamp(u, w, TOP + .19, 2); }
  for (const [u, w, size] of [[3.75, 1.35, 1.15], [-3.4, 3.35, 1.1]]) { const y = put('lantern', u, w, { r: .13, tall: .46, size, sink: .01 }); lamp(u, w, y + .2); }
  for (const [u, w, turn] of [[2.7, 9.6, 2.9], [-10.8, -5.6, .4], [10.2, 5.6, 2.6]]) {
    const y = put('lamp_post', u, w, { turn, r: .1, tall: 2, room: .8, sink: .02 }); lamp(u + .42 * Math.cos(turn), w - .42 * Math.sin(turn), y + 1.26);
  }
  lamp(HOME.lamp[0], HOME.lamp[1], HOME.lamp[2]);
  // 妄想の湖。桟橋と看板、水草、岸の岩
  { const s = Math.sin(DOCK.turn), c = Math.cos(DOCK.turn), on = (l, x) => [DOCK.u + s * l + c * x, DOCK.w + c * l - s * x];
    put('dock', DOCK.u, DOCK.w, { y: DOCK.top, turn: DOCK.turn }); for (const l of [-1.2, -.4, .4, 1.2, 1.9]) used.push([...on(l, 0), .5]);
    for (let l = -DOCK.long / 2 + .28; l < DOCK.long / 2 - .2; l += .2) for (const x of [-.25, .25]) { const [a, b] = at(...on(l, x)); solids.push({ x: a, z: b, r: .28, y0: -2, y1: DOCK.top }); }
    const l = on(-1.40, .38); put('lantern', ...l, { y: DOCK.top, r: .12, tall: .46, size: .95 }); lamp(...l, DOCK.top + .18);
    put('sign', SIGN.u, SIGN.w, { turn: SIGN.turn, r: .09, tall: 1, room: .6, sink: .03 });
    const rim = (a, d) => { let q = 1; while (lakeAway(LAKE.u + Math.cos(a) * q, LAKE.w + Math.sin(a) * q) < d) q += .04; return [LAKE.u + Math.cos(a) * q, LAKE.w + Math.sin(a) * q]; };
    for (const [a, d, size] of [[3.05, -.22, 1.05], [3.25, -.05, .85], [3.50, -.28, 1.1], [3.62, -.1, .9], [-1.95, -.2, .95], [-1.80, -.05, .8], [-1.05, -.25, 1.05], [-.92, -.05, .85], [-.30, -.15, .9], [2.35, -.1, 1], [2.20, -.3, .85], [1.55, -.2, 1.05], [1.40, -.05, .8]]) put('reed', ...rim(a, d), { size, sink: .02 });
    for (const [a, d, size] of [[3.3, -1.1, 1.15], [3.0, -1.7, .85], [-2.2, -1.0, 1], [-1.35, -1.1, 1.1], [-.55, -.9, .9], [-.75, -1.6, .7], [1.9, -1.0, 1.05], [2.6, -1.3, .8]]) put('lily', ...rim(a, d), { y: WATER + .012, size });
    for (const [k, a, d, size] of [['rock_a', 2.75, .1, 1], ['rock_c', 2.88, .3, 1.1], ['rock_c', -.05, .12, 1], ['rock_a', -.14, .25, .7], ['rock_c', -.62, .1, 1.2], ['rock_b', -1.5, .3, .8], ['rock_c', -1.38, .12, 1], ['rock_b', -2.45, .3, 1], ['rock_c', -2.6, .1, 1.2], ['rock_a', 4.0, .15, 1.1], ['rock_b', 1.95, .3, .85], ['rock_c', 1.80, .1, 1], ['rock_a', 1.15, .25, .7]]) { const [u, w] = rim(a, d); put(k, u, w, { size, sink: .14 * size, r: { rock_a: .48, rock_b: .62, rock_c: .30 }[k], tall: { rock_a: .40, rock_b: .56, rock_c: .16 }[k], room: .5 }); }
  }
  // 門と橋
  const gy = height(...at(GATE.u, GATE.w)), gs = Math.sin(GATE.turn), gc = Math.cos(GATE.turn);
  put('gate', GATE.u, GATE.w, { y: gy, turn: GATE.turn });
  for (const s of [-1, 1]) { const [x, z] = at(GATE.u + s * 1.5 * gc, GATE.w - s * 1.5 * gs); solids.push({ x, z, r: .34, y0: -2, y1: 5 }); lamp(GATE.u + s * gc + .12 * gs, GATE.w - s * gs + .12 * gc, gy + 2.45, s < 0 ? 1 : 0); }
  const bs = Math.sin(BRIDGE.turn), bc = Math.cos(BRIDGE.turn), by = GROUND - .02;
  put('bridge', BRIDGE.u, BRIDGE.w, { y: by, turn: BRIDGE.turn });
  for (const s of [-1, 1]) for (let l = -2.15; l < 2.2; l += .16) { const [x, z] = at(BRIDGE.u + l * bc + s * .64 * bs, BRIDGE.w - l * bs + s * .64 * bc); solids.push({ x, z, r: .07, y0: by - 1, y1: by + 1 }); }

  // 柵。ところどころ切れて、草に埋もれながら続く
  const fence = (pts, turn) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(len / 1.9);
      for (let k = 0; k < n; k++) {
        const u = a[0] + (b[0] - a[0]) * k / n, w = a[1] + (b[1] - a[1]) * k / n, [x, z] = at(u, w), [x2, z2] = at(a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n), y = height(x, z);
        put('fence', u, w, { turn: Math.atan2(-(z2 - z), x2 - x), size: len / n / 1.9, tilt: Math.atan2(height(x2, z2) - y, len / n) });
        for (let q = 0; q < 1; q += .14) solids.push({ x: x + (x2 - x) * q, z: z + (z2 - z) * q, r: .1, y0: y - 1, y1: y + .84 });
      }
      if (i === pts.length - 2) put('fence_end', b[0], b[1], { r: .1, tall: .84, turn });
    }
  };
  fence([[-13.4, -4.2], [-11.6, -9.0], [-7.5, -12.2], [-1.5, -13.4]]); fence([[2.2, -13.6], [8.2, -12.2], [12.4, -9.0]]);
  fence([[14.4, -1.0], [14.25, .75]], 0); fence([[13.95, 3.45], [13.6, 4.9], [11.2, 9.2], [6.6, 12.6], [2.0, 14.2]]); fence([[-4.8, 14.6], [-8.0, 15.5], [-10.0, 15.9]]); fence([[-14.6, 4.9], [-13.9, 1.0]]);      // 湖の所は空ける

  // 腰かけの丸太
  for (const [k, u, w, turn] of [['bench', -4.2, 8.6, .55], ['bench', 5.0, 7.7, -.5], ['logpile', 8.4, 6.4, 1]]) {
    const y = put(k, u, w, { turn, sink: .02 }), top = k === 'bench' ? .37 : .36; used.push([u, w, 1]);
    for (let l = -.75; l <= .76; l += .25) { const [x, z] = at(u + l * Math.cos(turn), w - l * Math.sin(turn)); solids.push({ x, z, r: .21, y0: y - 1, y1: y + top }); }
  }
  // 岩。水ぎわと木のそばに多い
  const rocks = [['rock_b', -7.0, 3.6, 1], ['rock_a', -11.4, 3.4, 1.1], ['rock_a', 4.6, 4.3, .55], ['rock_c', -2.4, 4.4, .9], ['rock_c', 3.0, 5.2, .7], ['rock_c', 11.5, 10.8, 1.2]];
  for (let i = 6; i < STREAM.length - 14; i += 2) {
    const [a, b] = STREAM[i], [c, d] = STREAM[i + 1], l = Math.hypot(c - a, d - b), s = rnd() < .5 ? -1 : 1, o = 1.1 + rnd() * 1.5, u = a - (d - b) / l * s * o, w = b + (c - a) / l * s * o;
    if (Math.hypot(u - BRIDGE.u, w - BRIDGE.w) > 3 && pathAway(u, w) > 1.4) rocks.push([['rock_a', 'rock_b', 'rock_c'][Math.floor(rnd() * 3)], u, w, .5 + rnd() * .9]);
  }
  for (let k = 0; k < 16; k++) { const a = CLIFF.turn + (k / 15 - .5) * 2.6, q = POND.r + .2 + rnd() * 1.4, u = POND.at[0] + Math.sin(a + Math.PI * (k % 2)) * q, w = POND.at[1] + Math.cos(a) * q * .9; if (away(STREAM, u, w) > 1.6) rocks.push([k % 3 ? 'rock_a' : 'rock_b', u, w, .8 + rnd()]); }
  for (const [k, u, w, size] of rocks) put(k, u, w, { size, sink: .12 * size, r: { rock_a: .48, rock_b: .62, rock_c: .30 }[k], tall: { rock_a: .40, rock_b: .56, rock_c: .16 }[k], room: .6 });

  // 森。草原をかこむ近い木、その奥の遠い木
  for (let k = 0, n = 0; k < 4000 && n < 100; k++) {
    const a = rnd() * Math.PI * 2, r = 26.5 + rnd() ** 1.4 * 22, u = Math.cos(a) * r, w = Math.sin(a) * r;
    const [x, z] = at(u, w), lx = (u - CLIFF.u) * Math.cos(CLIFF.turn) - (w - CLIFF.w) * Math.sin(CLIFF.turn), lz = (u - CLIFF.u) * Math.sin(CLIFF.turn) + (w - CLIFF.w) * Math.cos(CLIFF.turn);
    if (!free(u, w, 1.7) || streamAway(u, w) < 3 || pathAway(u, w) < 2.4 || (Math.abs(lx) < 24 && lz < 5) || (Math.abs(lx) < 9 && lz < 15)) continue;
    n++;
    put(['tree_a', 'tree_b', 'tree_c'][Math.floor(rnd() * 3)], u, w, { size: .85 + rnd() * .5, r: .42, room: 1.5, sink: .05 });
  }
  for (const [k, u, w, size] of [['tree_b', -11.2, -17.4, 1], ['tree_a', -21.4, -4.6, 1.1], ['tree_c', -20.2, 3.4, .95], ['tree_b', -19.8, 8.2, .95], ['tree_a', -12.6, 18.4, 1.05], ['tree_c', -5.4, -19.6, 1], ['tree_b', 13.8, -15.4, 1], ['tree_a', 15.6, 14.2, 1], ['tree_b', 1.6, -20.6, .9], ['tree_c', 3.4, 21.6, 1], ['tree_b', -7.6, 21.2, .95]]) put(k, u, w, { size, r: .42, room: 1.6, sink: .05 });
  for (let k = 0, n = 0; k < 6000 && n < 420; k++) {
    const a = rnd() * Math.PI * 2, r = 47 + rnd() ** .8 * 78, u = Math.cos(a) * r, w = Math.sin(a) * r, lx = (u - CLIFF.u) * Math.cos(CLIFF.turn) - (w - CLIFF.w) * Math.sin(CLIFF.turn), lz = (u - CLIFF.u) * Math.sin(CLIFF.turn) + (w - CLIFF.w) * Math.cos(CLIFF.turn);
    if (streamAway(u, w) < 5 || pathAway(u, w) < 3 || Math.hypot(u - MILL.u, w - MILL.w) < 9 || (Math.abs(lx) < 21 && lz < 6 && lz > -13) || (Math.abs(lx) < 4 && lz < 0) || !free(u, w, 1.7)) continue;
    n++; used.push([u, w, 1.4]);
    put(rnd() < .55 ? 'far_a' : 'far_b', u, w, { size: .9 + rnd() * .75 });
  }

  // しげみ、草花。むらを作り、道と水と舞台をよける
  const patch = (u, w) => noise(u * .21 + 3, w * .21 + 8);
  for (let k = 0, n = 0; k < 3000 && n < 80; k++) {
    const a = rnd() * Math.PI * 2, r = 9 + Math.sqrt(rnd()) * 27, u = Math.cos(a) * r, w = Math.sin(a) * r, near = Math.min(...(things.oak ?? []).map((t) => Math.hypot(t.x - C.x - u, t.z - C.z - w)));
    if (!(r > 17.4 || (near < 3 && r > 14)) || pathAway(u, w) < 1.6 || streamAway(u, w) < 1.9 || !free(u, w, -.2)) continue;
    n++; put('bush', u, w, { size: .8 + rnd() * .8, sink: .06 }); used.push([u, w, .5]);
  }
  const flowers = ['daisy', 'anemone', 'butter', 'bluebell'];
  for (let k = 0, n = 0; k < 20000 && n < 230; k++) {
    const a = rnd() * Math.PI * 2, r = STUMP + .75 + rnd() ** .8 * 14, u = Math.cos(a) * r, w = Math.sin(a) * r, p = pathAway(u, w), s = streamAway(u, w);
    const like = smooth(.52, .78, patch(u, w)) + .5 * (1 - smooth(.6, 1.6, lakeAway(u, w))) + .9 * (1 - smooth(.5, 1.8, r - STUMP - .5)) + .55 * (1 - smooth(1.6, 3, s)) + .35 * (1 - smooth(1, 2, p)) + .03;
    if (rnd() > like || p < .85 || s < 1.75 || (u > -.6 && u < 2.2 && w > 0 && w < 6)) continue;
    n++;
    const kind = Math.floor(noise(u * .16 + 40, w * .16) * 5.2 + rnd() * 1.2 - .7);
    put(flowers[Math.max(0, Math.min(3, kind))], u, w, { size: .85 + rnd() * .75 });
  }
  for (let k = 0, n = 0; k < 6000 && n < 30; k++) {
    const a = rnd() * Math.PI * 2, r = 6 + Math.sqrt(rnd()) * 16, u = Math.cos(a) * r, w = Math.sin(a) * r, s = streamAway(u, w);
    if (!(r > 17 || (s < 3.4 && s > 1.7) || !free(u, w, .7)) || pathAway(u, w) < 1.3 || s < 1.7 || Math.hypot(u, w) < 4.6) continue;
    n++; put('fern', u, w, { size: .8 + rnd() * .7 });
  }
  for (const t of [...things.oak, ...things.home, ...(things.logpile ?? [])]) for (let k = 0; k < 2; k++) { const a = rnd() * Math.PI * 2, q = (t === things.home[0] ? 1.9 : .95) + rnd() * .5; put('mushrooms', t.x - C.x + Math.cos(a) * q, t.z - C.z + Math.sin(a) * q, { size: .8 + rnd() * .7 }); }
  // 舞台の縁のツタと花。階段の前は空ける
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2 + (rnd() - .5) * .16, u = Math.sin(a), w = Math.cos(a);
    if (Math.abs(Math.atan2(u, w) - .24) < .40 || rnd() < .22) continue;
    put('ivy', u * (STUMP + .015), w * (STUMP + .015), { y: TOP, turn: a, size: .8 + rnd() * .45 });
  }
  for (let k = 0; k < 13; k++) { const a = k * 2.4 + .9; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - .24) < .5) continue; put(['daisy', 'butter', 'anemone'][k % 3], Math.sin(a) * (STUMP - .13), Math.cos(a) * (STUMP - .13), { y: TOP, size: .48 + rnd() * .2 }); }
  // 川へ出る小道と、岸の歩ける所は、足もとを空ける。ここまでの置き方は変えないように、最後に取りのぞく
  const gone = [], clear = (kind, t) => {
    const u = t.x - C.x, w = t.z - C.z, r = Math.hypot(u, w), d = away(TRAIL, u, w);
    if (/^(daisy|anemone|butter|bluebell)$/.test(kind)) return r > STUMP + 1 && d < .8;
    if (/^(fern|mushrooms)$/.test(kind)) return d < 1.1;
    if (/^(bush|rock_a|rock_b|rock_c)$/.test(kind)) return d < 1.7 || (r > 14 && r < limit(u, w) + (kind === 'bush' ? .7 : 0) && limit(u, w) > REACH + .3 && (kind === 'bush' || d < 2.6));
    return false;
  };
  for (const kind in things) things[kind] = things[kind].filter((t) => { if (!clear(kind, t)) return true; gone.push(t); return false; });
  return { things, solids: solids.filter((b) => !gone.some((t) => t.x === b.x && t.z === b.z)), lamps };
}

// 大木の中の部屋。床の中心が (0, 0, 0)、扉は +z。家具の場所は blender/meadow.py の den と揃える
export const ROOM = { reach: 3.55, wall: 3.75, top: 3.2, door: [0, 3.9] };
const round = (x, z, r, top) => ({ x, z: -z, r, y0: -1, y1: top });
export const FURNITURE = [
  round(-2.95, 1.95, .62, .62), round(-2.65, 1.25, .62, .56), round(-2.32, .55, .60, .56),        // ベッド
  round(0, 3.75, .75, 3), round(-.6, 3.65, .5, 3), round(.6, 3.65, .5, 3),                        // 暖炉
  round(3.10, 2.30, .34, 3), round(3.32, 1.75, .34, 3), round(3.48, 1.20, .34, 3),                // 本棚
  round(2.55, -1.25, .60, .67), round(1.65, -.75, .25, .34), round(2.2, -2.3, .25, .34),          // 机と腰かけ
  round(-3.05, -1.55, .27, .9),                                                                   // 鉢植え
];
