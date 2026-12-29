// 音楽の草原の歩行テスト: node tests/meadow.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BRIDGE, C, GATE, POND, REACH, STUMP, TOP, height, plan, streamAway } from '../src/land.js';
import { Walker } from '../src/walker.js';

const L = JSON.parse(readFileSync(new URL('../public/assets/layout.json', import.meta.url)));
const P = plan(), boxes = L.colliders.filter((b) => b.x1 > -1.92 && b.x0 < 1.4 && b.z0 > -8.2 && b.z1 < -6 && b.y0 < 2 && b.y1 < 3);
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
p = go(start(-1.4, 2.4, 0, TOP), 4, true);
ok('ピアノとその椅子をすり抜けない', p.pos.z - C.z > .3 || Math.abs(p.pos.x + 1) > .6, at(p));
p = go(start(2, -1.5, -Math.PI / 2, TOP), 3);
ok('舞台の縁から草原へ下りられる', p.pos.y < 0 && !p.air, at(p));
p = start(0, 14, 0); let high = 0; p.jump(); for (let i = 0; i < 90; i++) { p.update(1 / 60, 0, 0); high = Math.max(high, p.pos.y - height(p.pos.x, p.pos.z)); }
ok('跳べて、着地する', high > .5 && high < 1 && !p.air, high.toFixed(2));
// 橋を、小川に落ちずに渡る
const dir = [Math.cos(BRIDGE.turn), -Math.sin(BRIDGE.turn)]; let low = 9;
p = go(start(BRIDGE.u - dir[0] * 4, BRIDGE.w - dir[1] * 4, Math.atan2(-dir[0], -dir[1])), 3.4, false, (q) => { if (Math.hypot(q.pos.x - C.x - BRIDGE.u, q.pos.z - C.z - BRIDGE.w) < 2.2) low = Math.min(low, q.pos.y); });
ok('橋を渡れる', p.pos.x - C.x > BRIDGE.u + 2.4 && low > -.35, `${at(p)} いちばん低い所 ${low.toFixed(2)}`);
p = start(POND.at[0], POND.at[1], 0);
p.update(1 / 60, 0, 0); ok('滝つぼでは浮く', p.swim, at(p));
p = go(start(-5.4, 25, Math.atan2(-5.4 - GATE.u, 25 - GATE.w)), 3.2);
ok('ホールへの門まで行ける', Math.hypot(p.pos.x - C.x - GATE.u, p.pos.z - C.z - GATE.w) < 2.6, at(p));
// どの方向へ走っても、外に出たり、はまったりしない
let stuck = 0, far = 0;
for (let a = 0; a < 48; a++) for (const [u, w] of [[-1.2, 9.4], [24, 8]]) {
  const q = start(u, w, a / 48 * Math.PI * 2), was = { ...q.pos }; go(q, 14, true);
  assert(Number.isFinite(q.pos.y) && Math.hypot(q.pos.x - C.x, q.pos.z - C.z) <= REACH + .01, '外に出た ' + a);
  assert(q.pos.y > height(q.pos.x, q.pos.z) - .3, '地面にもぐった ' + at(q));
  if (Math.hypot(q.pos.x - was.x, q.pos.z - was.z) < .5) stuck++;
  const back = { ...q.pos }; q.yaw += Math.PI; go(q, 2, true); if (Math.hypot(q.pos.x - back.x, q.pos.z - back.z) < .5) far++;
}
ok('96通りに走っても、外に出ず、引き返せる', far === 0 && stuck < 6, `動けない ${stuck}、引き返せない ${far}`);
const blocked = [...P.things.oak, ...P.things.tree_a].filter((t) => streamAway(t.x - C.x, t.z - C.z) < 1.5).length;
ok('木は小川の中に生えていない', blocked === 0);
