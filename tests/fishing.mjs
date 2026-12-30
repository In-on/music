// 釣りの決まりごとと記録のテスト: node tests/fishing.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Angler, Bag, FISH } from '../src/angling.js';
import { SHADES } from '../src/fish.js';
import { random } from '../src/land.js';
import { CLIPS, FILE, REEL, shift, START } from '../src/splash.js';
import { dab, plop, reel, splash } from '../src/water.js';

const ok = (name, cond, x = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, x); assert(cond, name); };
/** 1回釣る。act は、毎回の状態を見て押すか離すかを決める */
function play(seed, act) {
  const heard = [], rnd = random(seed), g = new Angler((w) => heard.push(w), rnd); g.press(); g.release();
  let i = 0; for (; i < 60 * 90; i++) { act(g, rnd); g.update(1 / 60); if (g.state === 'show' || (g.state === 'idle' && i > 5)) break; }
  return { g, heard, end: heard.at(-1), sec: i / 60 };
}
const many = (n, act) => Array.from({ length: n }, (_, k) => play(k + 1, act)), count = (l, e) => l.filter((r) => r.end === e).length;
/** late 秒おくれて見て、ときどき手元がくるう人。leap は、はねたときに押すか */
const person = (late, miss, leap = true) => { const seen = []; let slip = 0, tap = 0; return (g, rnd) => {
  if (g.state === 'bite' && g.t > late + .15) { g.press(); return; } if (g.state !== 'fight') return;
  seen.push([g.strain, g.zone, g.speed, g.leap]); const s = seen[Math.max(0, seen.length - 1 - Math.round(late * 60))];
  if (rnd() < miss / 60) slip = .35; slip -= 1 / 60;
  if (s[3] > 0) { if (leap && !g.hit && s[3] < 1 && ++tap % 14 === 0) { g.release(); g.press(); } return; }
  g.holding = slip > 0 ? !g.holding : s[0] + s[2] * .28 < s[1];
}; };
const good = Array.from({ length: 300 }, (_, k) => play(k + 1, person(.18, .15))), slow = Array.from({ length: 300 }, (_, k) => play(k + 1, person(.30, .5, false))), took = good.map((r) => r.sec - 8).sort((a, b) => a - b);
ok('慣れた人は、ほとんど釣れる', count(good, 'got') >= 285, `${count(good, 'got')} / 300`);
ok('ゆっくりな人でも、半分より多く釣れる', count(slow, 'got') >= 180, `${count(slow, 'got')} / 300`);
const fights = Array.from({ length: 200 }, (_, k) => { let n = 0; const p = person(.18, .15); play(k + 1, (g, r) => { if (g.state === 'fight') n += 1 / 60; p(g, r); }); return n; }).sort((a, b) => a - b);
ok('引き合いの長さがちょうどいい', fights[100] > 4 && fights[100] < 11 && fights[190] < 18, `まん中 ${fights[100].toFixed(1)}秒、長くて ${fights[190].toFixed(1)}秒`);
ok('押しっぱなしでは、釣れない', count(many(200, (g) => { if (g.state === 'bite') g.press(); if (g.state === 'fight') g.holding = true; }), 'got') === 0);
ok('食いついても引かないと、逃げられる', count(many(100, () => {}), 'miss') === 100);
ok('引いたあと何もしないと、逃げられる', count(many(100, (g) => { if (g.state === 'bite') { g.press(); g.release(); } }), 'lost') === 100);
ok('つついている間に上げると、逃げる', many(100, (g) => { if (g.state === 'wait' && g.nibbled) g.press(); }).every((r) => r.end === 'early' || r.end === 'miss'));
ok('はねたときに押すと、ぐっと寄る', good.filter((r) => r.heard.includes('nice')).length > 250);
{ const g = new Angler(); g.press(); let hi = 0, lo = 1; for (let i = 0; i < 300; i++) { g.update(1 / 60); hi = Math.max(hi, g.power); if (i > 80) lo = Math.min(lo, g.power); } ok('長く押すと、飛ばす強さが行ったり来たりする', hi > .98 && lo < .02 && g.state === 'charge'); }
const cm = good.filter((r) => r.end === 'got').map((r) => r.g.fish.cm), [lo, hi] = FISH[0].cm;
ok('大きさが幅の中で、大物はたまに出る', cm.every((c) => c >= lo && c <= hi) && cm.filter((c) => c >= FISH[0].big).length > 20 && cm.filter((c) => c >= FISH[0].big).length < 120, `${Math.min(...cm)}〜${Math.max(...cm)}cm、大物 ${cm.filter((c) => c >= FISH[0].big).length}`);
{ const g = new Angler(); g.press(); g.release(); g.press(); g.release(); g.update(.1); ok('投げている間に押しても、変わらない', g.state === 'cast'); }

const mem = {}, store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; return true; } }, bag = new Bag(store), day = new Date(2026, 11, 30);
const a = bag.add({ id: 'trout', cm: 30.5 }, day), b = bag.add({ id: 'trout', cm: 25 }, new Date(2027, 0, 1)), c = bag.add({ id: 'trout', cm: 40.1 }, day);
ok('初めてと最高記録が分かる', a.first && !a.record && !b.first && !b.record && c.record);
const again = new Bag(store).get('trout');
ok('記録が残る', again.n === 3 && again.best === 40.1 && again.first === '2026.12.30', JSON.stringify(again));
ok('壊れた記録でも始められる', new Bag({ getItem: () => '{x' }).get('trout') === null && new Bag({ getItem: () => 'null' }).get('trout') === null && new Bag({ getItem: () => '{"trout":{"n":"a"}}' }).get('trout') === null);
ok('図鑑の絵がある', FISH.every((f) => existsSync(new URL('../public/assets/' + f.image.split('?')[0], import.meta.url))));

{ // 音の波形
  const sr = 44100, rnd = random(5);
  for (const [name, f, long] of [['plop', plop, 1], ['splash', splash, 1.25], ['dab', dab, .34], ['reel', (d, r, q) => reel(d, r, q), 1]]) {
    const d = new Float32Array(sr * long); f(d, sr, rnd); let top = 0, jump = 0; d.forEach((v, i) => { top = Math.max(top, Math.abs(v)); if (i) jump = Math.max(jump, Math.abs(v - d[i - 1])); });
    ok(`「${name}」の音が割れず、とぎれない`, d.every(Number.isFinite) && top > .5 && top <= .81 && (name === 'reel' ? Math.abs(d[0] - d.at(-1)) < .15 : Math.abs(d.at(-1)) < .01 && Math.abs(d[0]) < .05), `大きさ ${top.toFixed(2)}`);
  }
}

{ // 録音の切り出し
  const all = Object.values(CLIPS).flat().sort((a, b) => a[0] - b[0]);
  ok('録音のファイルがあり、切り出す所が重ならない', existsSync(new URL('../public/assets/' + FILE.split('?')[0], import.meta.url)) && all[0][0] === START && all.every(([at, long], i) => !i || at >= all[i - 1][0] + all[i - 1][1] + .14));
  ok('リールの録音が、くり返す長さより長い', existsSync(new URL('../public/assets/' + REEL.file.split('?')[0], import.meta.url)) && REEL.at.wind + REEL.loop < REEL.at.run && REEL.at.run + REEL.loop < REEL.long);
  const sr = 1000, d = new Float32Array(2000); d.fill(.3, 253); ok('頭の無音のずれが分かる', Math.abs(shift(d, sr) - .05) < .002 && shift(new Float32Array(10), sr) === 0);
}

{ // 魚影と、つつき方
  ok('食いつく前に、かならずつついてくる', good.every((r) => r.heard.indexOf('nibble') >= 0 && r.heard.indexOf('nibble') < r.heard.indexOf('bite')));
  const first = Array.from({ length: 200 }, (_, k) => { const g = new Angler(() => {}, random(k + 1)); g.press(); g.release(); while (g.state !== 'wait') g.update(1 / 60); return g.next; }); ok('投げてから、しばらくしてつつき始める', Math.min(...first) >= 4 && Math.max(...first) <= 7.5, `${Math.min(...first).toFixed(1)}〜${Math.max(...first).toFixed(1)}秒`);
  ok('魚影の形がいくつもある', SHADES.length >= 5 && SHADES.every(([name, body, tail]) => name && Math.max(...body.map((p) => p[1])) > .35 && tail.length > 3));
}
