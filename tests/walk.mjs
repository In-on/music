// 歩行の自動テスト: npm test
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { doorBoxes } from '../src/door.js';
import { Player } from '../src/player.js';

const L = JSON.parse(readFileSync(new URL('../public/assets/layout.json', import.meta.url)));
const door = doorBoxes(L.door);
const boxes = [...L.colliders, ...door.closed, ...door.open];
const walk = (from, yaw, sec, run = false) => {
  const p = new Player(boxes, from);
  p.yaw = yaw;
  for (let i = 0; i < sec * 60; i++) p.update(1 / 60, 0, 1, run);
  return p.pos;
};
const N = 0, W = Math.PI / 2, E = -Math.PI / 2, S = Math.PI;
const ok = (name, cond, pos) => { console.log(cond ? 'OK  ' : 'NG  ', name, JSON.stringify(pos)); assert(cond, name); };

let p = walk([-2.2, 0, 7], N, 10);
ok('通路を通ってステージ前で止まる', p.z < -4.5 && p.z > -5.4 && p.y === 0, p);
p = walk([5.4, 0, -6.35], W, 1.4);
ok('階段でステージに上がれる', Math.abs(p.y - 0.5) < 1e-6 && p.x < 4, p);
p = walk([3.2, 0.5, -6.35], E, 1.6);
ok('階段で床に下りられる', p.y === 0 && p.x > 4.6, p);
p = walk([0, 0, 7.9], N, 5, true);
ok('走っても客席をすり抜けない', p.z > 6.3, p);
p = walk([-2.2, 0, -3.3 + 0.95 / 2 - 0.05], E, 6);
ok('客席の列の間を通れる', p.x > 1.8, p);
p = walk([0, 0.5, -5.4], N, 5, true);
ok('ピアノをすり抜けない', p.z > -6.6, p);
for (let a = 0; a < 24; a++) {
  const q = walk([-2.2, 0, 7.5], (a / 24) * Math.PI * 2, 12, true);
  assert(Math.abs(q.x) < 5.9 && Math.abs(q.z) < 9.1, '壁抜け ' + a + JSON.stringify(q));
}
console.log('OK   24方向に走っても外に出ない');

p = walk(L.spawn, L.spawnYaw, 3.2);
ok('舞台裏からまっすぐ歩くとステージに出る', p.x > -3.9 && p.y === 0.5, p);
for (let a = 0; a < 24; a++) {
  const q = walk(L.spawn, (a / 24) * Math.PI * 2, 8, true);
  assert(q.x > -9.6 && q.x < 5.9 && q.z > -11.9 && (q.x < -4 ? q.z < -7.5 || q.x > -5.9 : q.z > -8.4), '舞台裏の壁抜け ' + a + JSON.stringify(q));
}
console.log('OK   舞台裏の24方向に走っても外に出ない');

door.closed.forEach((b) => { b.off = true; });
door.open.forEach((b) => { b.off = false; });
p = walk([0, 0, 7.9], S, 2);
ok('開いた扉からロビーに出られる', p.z > 10.5, p);

// 足音: 床の見分けと、歩数・壁ぎわ
const { Steps, floorAt } = await import('../src/steps.js');
ok('床の種類を見分ける', [[-2, 0, 0], [5.4, 0, 0], [0, .5, -6], [-7.6, .5, -10], [-5, .5, -8], [0, 0, 11], [2, 0, 11]].map(([x, y, z]) => floorAt({ x, y, z })).join() === 'carpet,wood,stage,carpet,stage,carpet,wood');
const count = (from, yaw, sec, run) => {
  const q = new Player(boxes, from), s = new Steps({}), got = [];
  q.yaw = yaw;
  s.play = (f) => got.push(f);
  for (let i = 0; i < sec * 60; i++) {
    const { x, z } = q.pos;
    q.update(1 / 60, 0, 1, run);
    s.update(1 / 60, q.pos, Math.hypot(q.pos.x - x, q.pos.z - z));
  }
  return got.length;
};
const slow = count([-2.2, 0, 7], N, 4), fast = count([-2.2, 0, 7], N, 2.5, true);
ok('よちよちと毎秒2〜3歩、走るともっと速い', slow / 4 > 2.2 && slow / 4 < 3.1 && fast / 2.5 > slow / 4, { slow: slow / 4, fast: fast / 2.5 });
ok('壁に当たっている間は足音が続かない', count([-2.2, 0, -4.4], N, 6) <= 3);
