// どうぶつの自動テスト。選べる全部に模型と絵があり、骨との結びつきが正しいか
import { existsSync, readFileSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { ANIMALS, KINDS, find, face, hang } from '../src/animals.js';

const root = new URL('../public/assets/', import.meta.url), at = (f) => new URL(f, root);
const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
/** glb から [材質の名前, 点の並び] を読む */
function parts(name) {
  const b = readFileSync(at(`animals/${name}.glb`)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = 28 + n;
  return j.meshes.flatMap((m) => m.primitives.map((p) => { const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView], o = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return [j.materials[p.material].name.replace(/\.\d+$/, ''), Array.from({ length: a.count }, (_, i) => [0, 4, 8].map((k) => b.readFloatLE(o + i * 12 + k)))]; }));
}

ok('どうぶつは4種類で、同じ id はない', ANIMALS.length === 4 && new Set(ANIMALS.map((a) => a.id)).size === 4);
ok('前に選んだほかの模様のねこは、茶トラになる', ['cat-kiji', 'cat-siam', 'cat-chatora'].every((id) => find(id).id === 'cat-chatora'));
ok('全部に、選ぶ画面の絵がある', ANIMALS.every((a) => existsSync(at(face(a.id)))));
ok('ペンギン以外の全部に、毛と目の絵がある', ANIMALS.slice(1).every((a) => ['', '-eyes'].every((e) => existsSync(at(`animals/${a.id}${e}.webp`)))));
ok('知らない id なら、ペンギンになる', find('dragon').id === 'penguin' && find(null).id === 'penguin' && find('rabbit').name === 'うさぎ');
for (const [name, kind] of Object.entries(KINDS)) {
  const all = parts(name), names = [...new Set(all.map(([n]) => n))].sort().join();
  ok(`${name}: 部品がそろっている`, names === 'body,eyeL,eyeR,footL,footR,line,nose,tail', names);
  let worst = 0, ears = 0, wrong = 0;
  for (const [part, points] of all) for (const [x, y, z] of points) {
    const w = hang(kind, part, x, y, z); worst = Math.max(worst, Math.abs(w.reduce((s, [, k]) => s + k, 0) - 1));
    for (const [b, k] of w) if (/^ear/.test(b) && k > .5) { ears++; if (y < 1.35 || (b === 'earL') !== x > 0) wrong++; }
  }
  ok(`${name}: どの点も、骨の重みの合計が1`, worst < 1e-9, worst);
  ok(`${name}: 耳だけが耳の骨につく`, ears > 50 && !wrong, `${ears}点`);
  const side = (n) => all.filter(([k]) => k === n).flatMap(([, p]) => p).reduce((s, p) => s + p[0], 0);
  ok(`${name}: 左右の目と足が逆になっていない`, side('eyeL') > 0 && side('eyeR') < 0 && side('footL') > 0 && side('footR') < 0);
  ok(`${name}: 軽い(500KBまで)`, statSync(at(`animals/${name}.glb`)).size < 5e5);
}
