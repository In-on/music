// 海の結婚式場の自動テスト。歩ける所、落ちない所、海での釣り
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Angler, FISH } from '../src/angling.js';
import { Walker } from '../src/walker.js';

const at = (u) => new URL('../public/assets/' + u, import.meta.url), r = JSON.parse(readFileSync(at('wedding.json'))).wedding, ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
const src = readFileSync(new URL('../src/sea.js', import.meta.url), 'utf8'), seaside = new Function(src.slice(src.indexOf('export function seaside'), src.indexOf('export class Seaside')).replace('export ', '') + ' return seaside;')(), sea = seaside(r.sea);
for (const f of ['models/wedding.glb', 'models/wedding_soft.glb', ...Object.keys(r.light).flatMap((n) => [`light/hi/${n}.webp`, `light/lo/${n}.webp`]), ...['marble', 'marblef'].flatMap((n) => [`textures/hi/${n}_c.webp`, `textures/lo/${n}_c.webp`])]) ok(`${f} がある`, existsSync(at(f)) && readFileSync(at(f)).length > 2000);

const solids = r.boxes.map((b) => ({ ...b, ...(b.r ? {} : { box: true }), plain: true })), room = { half: r.half[0], z: r.z, top: r.top, cam: r.cam }, [x0, x1, end] = r.sea.pier, { front } = r.sea, J = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(2)} ${p.z.toFixed(1)}`;
const make = (x, y, z, yaw = 0) => { const w = new Walker({ solids, room }, [x, z]); w.teleport(x, y, z); w.yaw = yaw; return w; }, go = (w, mx, mz, sec, run) => { for (let i = 0; i < sec * 60; i++) w.update(1 / 60, mx, mz, run); return w.pos; };
let p = go(make(...r.spawn), 0, 0, .2); ok('入ってすぐの所で、床に立てる', Math.abs(p.y) < .01 && Math.hypot(p.x - r.spawn[0], p.z - r.spawn[2]) < .05, J(p));
let w = make(...r.spawn); p = go(w, 0, 1, 6.2); ok('まっすぐ歩くと、花の道を通って、舞台に上がれる', Math.abs(p.y - r.piano[1]) < .01 && p.z < -7 && Math.abs(p.x) < .4, J(p));
p = go(make(r.spawn[0], 0, r.spawn[2]), 0, -1, 3); ok('うしろへ歩くと、扉の前で出られる', Math.hypot(p.x - r.door[0], p.z - r.door[1]) < 1.9, J(p));
p = go(make(r.piano[0] - 2.9, r.piano[1], r.piano[2]), 0, 0, .3); ok('ピアノの席を立った所に立てる', Math.abs(p.y - r.piano[1]) < .01 && Math.hypot(p.x - r.piano[0] + 2.9, p.z - r.piano[2]) < .4, J(p));
p = go(make(r.piano[0], r.piano[1], r.piano[2] + 2.3), 0, 1, 3, true); ok('ピアノをすり抜けない', p.z > r.piano[2] + .6, J(p));
p = go(make((x0 + x1) / 2, 0, front + 3), 0, 1, 6); ok('桟橋の先まで歩ける', p.z < end + .4 && p.z > end && Math.abs(p.y) < .01, J(p));
let wet = 0, cam = true, high = 0; const camera = { position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, lookAt() {} };
for (let a = 0; a < 24; a++) for (const from of [r.spawn, [(x0 + x1) / 2, 0, end + 2], [1.5, r.piano[1], -6]]) {
  w = make(...from, a / 24 * Math.PI * 2); for (let i = 0; i < 480; i++) { if (i % 50 === 0) w.jump(); w.update(1 / 60, 0, 1, true); w.apply(camera, 1 / 60); wet = Math.min(wet, sea.away(w.pos.x, w.pos.z)); high = Math.max(high, w.pos.y); const c = camera.position; cam &&= c.y > r.sea.level + .2 && [c.x, c.y, c.z].every(Number.isFinite); }
}
ok('24方向に走って跳んでも、海へ落ちない', wet > -.001 && high < 6, `${wet.toFixed(2)} ${high.toFixed(2)}`); ok('カメラが海に沈まない', cam);

const spots = [[(x0 + x1) / 2, end + .3], [x0 + .3, end + 3], [x1 - .3, end + 2.5], [x0 + .3, front - 1], [-9.5, front + .5], [6.9, front + .5]];
for (const [x, z] of spots) {
  const [mx, mz] = sea.mid(x, z), a = Math.atan2(mx - x, mz - z); let near = 0, far = 0; for (let d = 1; d < 6.2; d += .1) { const q = sea.away(x + Math.sin(a) * d, z + Math.cos(a) * d); if (q < -.5) { near ||= d; far = d; } else if (far) break; }
  ok(`(${x.toFixed(1)}, ${z.toFixed(1)}) から海へ、ウキを投げられる`, sea.away(x, z) >= 0 && sea.away(x, z) < sea.room && sea.away(mx, mz) < -.8 && near < 2.6 && far - near > 2.5, `${near.toFixed(1)}〜${far.toFixed(1)}`);
}
ok('式場のまん中では、釣りにならない', sea.away(0, 0) > sea.room && sea.away(0, -6) > sea.room);
let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, got = new Set(Array.from({ length: 1500 }, () => Angler.choose(rnd, null, sea.name).id)), live = FISH.filter((f) => f.place.includes('海')).map((f) => f.id);
ok('海では、海の魚が全部釣れて、川や池の魚は釣れない', live.length === 23 && live.every((f) => got.has(f)) && got.size === live.length && !['trout', 'wakin', 'koi_ogon', 'neontetra', 'goldarowana', 'akaebi'].some((f) => got.has(f)), got.size);
