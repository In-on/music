// 学校の体育館と音楽室の自動テスト: npm test
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Walker } from '../src/walker.js';

const at = (u) => new URL('../public/assets/' + u, import.meta.url), plan = { ...JSON.parse(readFileSync(at('school.json'))), ...JSON.parse(readFileSync(at('classroom.json'))) }, ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
const wide = (b) => (b.x1 - b.x0) * (b.z1 - b.z0) > 4 && b.y1 <= 1;
for (const [id, name, rows] of [['gym', '体育館', 4], ['classroom', '音楽室', 2]]) {
  const r = plan[id], solids = r.boxes.map((b) => ({ ...b, box: true, plain: true, wide: wide(b) })), room = { half: r.half[0], z: r.z, top: r.top };
  const make = (x, y, z, yaw = 0) => { const w = new Walker({ solids, room }, [x, z]); w.teleport(x, y, z); w.yaw = yaw; return w; }, go = (w, mx, mz, sec, run) => { for (let i = 0; i < sec * 60; i++) w.update(1 / 60, mx, mz, run); return w.pos; };
  for (const f of [`models/${id}.glb`, ...Object.keys(r.light).flatMap((n) => [`light/hi/${n}.webp`, `light/lo/${n}.webp`])]) ok(`${name}: ${f} がある`, existsSync(at(f)));
  const s = r.spawn; let w = make(...s); w.update(1 / 60, 0, 0); ok(`${name}: 入ってすぐの所で、床に立てる`, Math.abs(w.pos.y - s[1]) < .01 && Math.hypot(w.pos.x - s[0], w.pos.z - s[2]) < .05, JSON.stringify(w.pos));
  ok(`${name}: 扉の前で出られる`, Math.hypot(s[0] - r.door[0], s[2] - r.door[1]) < 1.9);
  const top = r.piano[1]; let p;
  if (id === 'gym') { w = make(...s); w.teleport(5.4, 0, -4); p = go(w, 0, 1, 3); } else p = go(make(.6, 0, 1.2), 0, 1, 2);
  ok(`${name}: 歩いてピアノのある所へ行ける`, Math.abs(p.y - top) < .01, JSON.stringify(p));
  w = make(r.piano[0] - 2.9, top, r.piano[2]); p = go(w, 0, 0, .2); ok(`${name}: 席を立った所に立てる`, Math.abs(p.y - top) < .01 && Math.hypot(p.x - r.piano[0] + 2.9, p.z - r.piano[2]) < .4, JSON.stringify(p));
  p = go(make(r.piano[0], top, r.piano[2] + 2.3), 0, 1, 3, true); ok(`${name}: ピアノをすり抜けない`, p.z > r.piano[2] + .6, JSON.stringify(p));
  let worst = -9, high = 0, cam = true; const camera = { position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, lookAt() {} };
  for (let a = 0; a < 24; a++) for (const from of [s, [0, top, r.piano[2] + 2.5]]) {
    w = make(...from, a / 24 * Math.PI * 2); for (let i = 0; i < 420; i++) { if (i % 50 === 0) w.jump(); w.update(1 / 60, 0, 1, true); w.apply(camera, 1 / 60); const c = camera.position; cam &&= Math.abs(c.x) < room.half && c.z > r.z[0] && c.z < r.z[1] && c.y < r.top + .3 && c.y > 0; }
    worst = Math.max(worst, Math.abs(w.pos.x) - room.half, r.z[0] - w.pos.z, w.pos.z - r.z[1]); high = Math.max(high, w.pos.y);
  }
  ok(`${name}: 24方向に走って跳んでも、外に出ない`, worst < 0 && high < 4, `${worst.toFixed(2)} ${high.toFixed(2)}`); ok(`${name}: カメラが壁や天井の外へ出ない`, cam);
  ok(`${name}: 客席のいすが ${rows} 列ある`, new Set(r.boxes.filter((b) => b.x1 - b.x0 > 2.5 && b.z1 - b.z0 < .8).map((b) => b.z0)).size >= rows);
}
