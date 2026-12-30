// 音楽の草原の歩行テスト: node tests/meadow.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { GRAND, C, FURNITURE, GATE, HOME, REACH, ROOM, STUMP, TOP, WATER, DOCK, LAKE, height, lakeAway, plan, streamAway, unturn, onDock, limit, riverAway, midstream, BRIDGE } from '../src/land.js';
import { Walker } from '../src/walker.js';

const L = JSON.parse(readFileSync(new URL('../public/assets/layout.json', import.meta.url)));
const P = plan(), boxes = L.colliders.filter((b) => b.x1 > -1.92 && b.x0 < 1.4 && b.z0 > -8.2 && b.z1 < -6 && b.y0 < 2 && b.y1 < 3).map((b) => { const f = (v, c) => c + (v - c) * GRAND; return { ...b, x0: f(b.x0, C.x), x1: f(b.x1, C.x), z0: f(b.z0, C.z), z1: f(b.z1, C.z), y1: f(b.y1, TOP) }; });
const start = (u, w, yaw, y) => { const p = new Walker({ ...P, boxes }, [C.x + u, C.z + w], yaw); if (y !== undefined) p.teleport(C.x + u, y, C.z + w); return p; };
const go = (p, sec, run = false, each) => { for (let i = 0; i < sec * 60; i++) { p.update(1 / 60, 0, 1, run); each?.(p); } return p; };
const ok = (name, cond, x = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, x); assert(cond, name); };
const at = (p) => `${(p.pos.x - C.x).toFixed(2)}, ${p.pos.y.toFixed(2)}, ${(p.pos.z - C.z).toFixed(2)}`;

ok('いつも同じ草原になる', JSON.stringify(plan()) === JSON.stringify(P));
ok('ピアノの当たり判定がある', boxes.length >= 2, boxes.length);
let p = go(start(.8, 8, 0), 3.2);
ok('階段で舞台に上がれる', Math.abs(p.pos.y - TOP) < .01 && Math.hypot(p.pos.x - C.x, p.pos.z - C.z) < STUMP, at(p));
p = go(start(-2.6, 6, 0), 3);
ok('階段でない所からは、歩いて舞台に上がれない', p.pos.y < 0, at(p));
let into = 0;
for (let a = 0; a < 24; a++) { const t = a / 12 * Math.PI, q = start(Math.sin(t) * 2.9, Math.cos(t) * 2.9, t, TOP); go(q, 3, true, (w) => { const [x, z] = unturn(w.pos.x, w.pos.z); if (w.pos.y < 1 && boxes.some((b) => b.y1 > w.pos.y + .3 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) into++; }); }
ok('どこから歩いても、ピアノとその椅子をすり抜けない', into === 0, into);
p = go(start(2.6, -1.5, -Math.PI / 2, TOP), 3);
ok('舞台の縁から草原へ下りられる', p.pos.y < 0 && !p.air, at(p));
p = start(0, 14, 0); let high = 0; p.jump(); for (let i = 0; i < 90; i++) { p.update(1 / 60, 0, 0); high = Math.max(high, p.pos.y - height(p.pos.x, p.pos.z)); }
ok('跳べて、着地する', high > .5 && high < 1 && !p.air, high.toFixed(2));
// 走りながら、いつ押しても跳ぶ
let hops = 0; for (let k = 0; k < 40; k++) { const q = go(start(-6, 6, 2.2 + k), .5 + k * .013, true); q.jump(); go(q, .25, true); if (q.hopped) hops++; }
{ // 物が置いてある所にだけ、当たり判定がある
  const { things, solids } = plan(), spots = Object.entries(things).filter(([k]) => !/^(daisy|anemone|butter|bluebell|fern|ivy|bush)$/.test(k)).flatMap(([, l]) => l);
  const lost = solids.filter((b) => !b.box && Math.hypot(b.x - C.x, b.z - C.z) > STUMP + 1.5 && !spots.some((t) => Math.hypot(t.x - b.x, t.z - b.z) < 2.3 && t.y > height(t.x, t.z) - .3));
  ok('何もない所に当たり判定がない', lost.length === 0 && !things.seat && !things.seat_big, lost.length);
}
ok('走りながら跳べる', hops === 40, hops);
p = go(start(-.6, 9, Math.atan2(-.6 - GATE.u, 9 - GATE.w)), 2.2);
ok('ホールへの門まで行ける', Math.hypot(p.pos.x - C.x - GATE.u, p.pos.z - C.z - GATE.w) < 1.9, at(p));
p = go(start(-3, 12, Math.PI), 5, true);
ok('柵の切れ目から、柵の少し外まで出られる', Math.hypot(p.pos.x - C.x, p.pos.z - C.z) > 15.5, at(p));
// どの方向へ走っても、外に出たり、はまったりしない
let stuck = 0, far = 0;
for (let a = 0; a < 48; a++) for (const [u, w] of [[-1.2, 9.4], [-9, 7]]) {
  const q = start(u, w, a / 48 * Math.PI * 2), was = { ...q.pos }; go(q, 14, true);
  assert(Number.isFinite(q.pos.y) && Math.hypot(q.pos.x - C.x, q.pos.z - C.z) <= limit(q.pos.x - C.x, q.pos.z - C.z) + .01, '外に出た ' + a);
  assert(q.pos.y > height(q.pos.x, q.pos.z) - .3, '地面にもぐった ' + at(q));
  if (Math.hypot(q.pos.x - was.x, q.pos.z - was.z) < .5) stuck++;
  const back = { ...q.pos }; q.yaw += Math.PI; go(q, 2, true); if (Math.hypot(q.pos.x - back.x, q.pos.z - back.z) < .5 && !onDock(back.x - C.x, back.z - C.z)) far++;      // 桟橋の先では、横は湖なので進めない
}
ok('96通りに走っても、外に出ず、引き返せる', far === 0 && stuck < 6, `動けない ${stuck}、引き返せない ${far}`);
const blocked = [...P.things.oak, ...P.things.tree_a].filter((t) => streamAway(t.x - C.x, t.z - C.z) < 1.5).length;
ok('木は小川の中に生えていない', blocked === 0);

{ // 妄想の湖
  const s = Math.sin(DOCK.turn), c = Math.cos(DOCK.turn), q = go(start(DOCK.u + s * 2.8, DOCK.w + c * 2.8, DOCK.turn), 1.4);
  ok('歩いて桟橋に上がれる', Math.abs(q.pos.y - DOCK.top) < .02 && lakeAway(q.pos.x - C.x, q.pos.z - C.z) < 0, at(q));
  let mine = 0, all = 0; for (let x = -9; x < 9; x += .1) for (let y = -9; y < 9; y += .1) if (lakeAway(LAKE.u + x, LAKE.w + y) < 0) { all++; if (Math.hypot(LAKE.u + x, LAKE.w + y) < REACH) mine++; }
  ok('歩ける範囲の境目が、湖をほぼ半分に分ける', mine / all > .42 && mine / all < .58, (mine / all).toFixed(2));
  // どこから、どう動いても、湖の中へ入れない
  let wet = 0, tries = 0, off = 0, slid = 0; const inLake = (w) => { const u = w.pos.x - C.x, v = w.pos.z - C.z; return lakeAway(u, v) < .10 && !(onDock(u, v, .04) && (w.pos.y > DOCK.top - .13 || height(w.pos.x, w.pos.z) > WATER + .1)); };
  for (let k = 0; k < 40; k++) {
    const a = -1.7 + k / 40 * 3.6, d = LAKE.r + 1.9, u = LAKE.u + Math.cos(a) * d, v = LAKE.w + Math.sin(a) * d; if (Math.hypot(u, v) > REACH - .3) continue;
    for (const run of [false, true]) for (const lean of [0, .7, -.7]) { const w = start(u, v, Math.atan2(u - LAKE.u, v - LAKE.w) + lean), was = { ...w.pos }; tries++; let n = 0, bad = false; go(w, 4, run, () => { if (++n % 25 === 0) w.jump(); bad ||= inLake(w); }); if (bad) wet++; if (Math.hypot(w.pos.x - was.x, w.pos.z - was.z) > .5) slid++; }
  }
  ok('岸から歩いても、走って跳んでも、湖に入れない', tries > 100 && wet === 0 && slid > tries * .9, `${wet} / ${tries}`);
  for (let k = 0; k < 36; k++) for (const run of [false, true]) { const w = start(DOCK.u - s * .4, DOCK.w - c * .4, k / 18 * Math.PI, DOCK.top); let n = 0, bad = false; go(w, 3, run, () => { if (++n % 20 === 0) w.jump(); bad ||= inLake(w); }); if (bad) off++; }
  ok('桟橋から、湖に落ちない', off === 0, `${off} / 72`);
  const back = go(start(DOCK.u - s * 1.2, DOCK.w - c * 1.2, DOCK.turn + Math.PI), 2.2); ok('桟橋の先から、岸へもどれる', lakeAway(back.pos.x - C.x, back.pos.z - C.z) > .5, at(back));
}
{ // 大木の入り口と、中の部屋
  const s = Math.sin(HOME.turn), c = Math.cos(HOME.turn), q = go(start(HOME.u + s * 7, HOME.w + c * 7, HOME.turn), 5);
  ok('大木の扉の前まで行ける', Math.hypot(q.pos.x - C.x - HOME.u - 2.3 * s, q.pos.z - C.z - HOME.w - 2.3 * c) < 1.4, at(q));
  let out = 0, inside = 0, stuck = 0;
  for (let k = 0; k < 48; k++) {
    const w = new Walker({ solids: FURNITURE, room: ROOM }, [0, 1.7], k / 48 * Math.PI * 2), at0 = { ...w.pos };
    go(w, 3, true, () => { if (Math.hypot(w.pos.x, w.pos.z) > ROOM.reach + .01) out++; if (FURNITURE.some((b) => w.pos.y < b.y1 - .35 && Math.hypot(b.x - w.pos.x, b.z - w.pos.z) < b.r - .02)) inside++; });
    if (Math.hypot(w.pos.x - at0.x, w.pos.z - at0.z) < .5) stuck++;
  }
  ok('部屋の中で、壁や家具をすり抜けない', !out && !inside && !stuck, `${out} ${inside} ${stuck}`);
}
{ // 川の岸
  const { x: px, z: pz } = go(start(9, 2.7, Math.atan2(-8.8, 2.5)), 4.6).pos, u = px - C.x, w = pz - C.z;
  ok('柵の切れ目から、川の手前まで歩いて行ける', riverAway(u, w) < .95 && riverAway(u, w) > .1 && height(px, pz) > WATER, `${u.toFixed(1)}, ${w.toFixed(1)}`);
  let wet = 0, stuck = 0, spots = 0, tries = 0;
  for (let k = 0; k < 60; k++) for (const run of [false, true]) {
    const q = start(16.4, 1.2, k / 30 * Math.PI), was = { ...q.pos }; let n = 0, bad = false; tries++; go(q, 5, run, () => { if (++n % 25 === 0) q.jump(); bad ||= riverAway(q.pos.x - C.x, q.pos.z - C.z) < .02 || Math.hypot(q.pos.x - C.x - BRIDGE.u, q.pos.z - C.z - BRIDGE.w) < 2.3; });
    if (bad) wet++; if (Math.hypot(q.pos.x - was.x, q.pos.z - was.z) < .4) stuck++;
    const a = q.pos.x - C.x, b = q.pos.z - C.z; if (riverAway(a, b) < .95 && riverAway(...midstream(a, b)) < -.8) spots++;
  }
  ok('岸で走っても跳んでも、川にも橋にも入らない', wet === 0 && stuck === 0, `${wet}、動けない ${stuck}`);
  ok('川の岸に、釣りのできる所がある', spots > 15, `${spots} / ${tries}`);
}
