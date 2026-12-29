// 釣りの決まりごとと記録のテスト: node tests/fishing.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Angler, Bag, FISH } from '../src/angling.js';
import { random } from '../src/land.js';

const ok = (name, cond, x = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, x); assert(cond, name); };
/** 1回釣る。act は、毎回の状態を見て押すか離すかを決める */
function play(seed, act) {
  const heard = [], g = new Angler((w) => heard.push(w), random(seed)); g.press(); g.release();
  for (let i = 0; i < 60 * 90; i++) { act(g); g.update(1 / 60); if (g.state === 'show' || (g.state === 'idle' && i > 5)) break; }
  return { g, heard, end: heard.at(-1), sec: heard.length };
}
const many = (n, act) => Array.from({ length: n }, (_, k) => play(k + 1, act)), count = (l, e) => l.filter((r) => r.end === e).length;
// 0.3秒おくれて気づく、ふつうの人
const person = () => { let seen = 0, was = ''; return (g) => { const now = g.state + g.wild; if (now !== was) { was = now; seen = 0; } seen += 1 / 60; if (seen < .3) return; if (g.state === 'bite') g.press(); if (g.state === 'fight') g.holding = !g.wild; }; };
const good = Array.from({ length: 400 }, (_, k) => play(k + 1, person()));
ok('案内どおりに遊べば、ほとんど釣れる', count(good, 'got') >= 380, `${count(good, 'got')} / 400`);
ok('押しっぱなしだと、糸が切れる', count(many(200, (g) => { if (g.state === 'bite') g.press(); }), 'snap') === 200);
ok('食いついても引かないと、逃げられる', count(many(100, () => {}), 'miss') === 100);
ok('引いたあと何もしないと、逃げられる', count(many(100, (g) => { if (g.state === 'bite') { g.press(); g.release(); } }), 'lost') === 100);
ok('つついている間に上げると、逃げる', many(100, (g) => { if (g.state === 'wait' && g.nibbled) g.press(); }).every((r) => r.end === 'early' || r.end === 'miss'));
const cm = good.filter((r) => r.end === 'got').map((r) => r.g.fish.cm), [lo, hi] = FISH[0].cm;
ok('大きさが幅の中で、大物はたまに出る', cm.every((c) => c >= lo && c <= hi) && cm.filter((c) => c >= FISH[0].big).length > 20 && cm.filter((c) => c >= FISH[0].big).length < 120, `${Math.min(...cm)}〜${Math.max(...cm)}cm、大物 ${cm.filter((c) => c >= FISH[0].big).length}`);
{ const g = new Angler(); g.press(); g.press(); g.release(); g.update(.1); ok('投げている間に押しても、変わらない', g.state === 'cast'); }

const mem = {}, store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; return true; } }, bag = new Bag(store), day = new Date(2026, 11, 30);
const a = bag.add({ id: 'trout', cm: 30.5 }, day), b = bag.add({ id: 'trout', cm: 25 }, new Date(2027, 0, 1)), c = bag.add({ id: 'trout', cm: 40.1 }, day);
ok('初めてと最高記録が分かる', a.first && !a.record && !b.first && !b.record && c.record);
const again = new Bag(store).get('trout');
ok('記録が残る', again.n === 3 && again.best === 40.1 && again.first === '2026.12.30', JSON.stringify(again));
ok('壊れた記録でも始められる', new Bag({ getItem: () => '{x' }).get('trout') === null && new Bag({ getItem: () => 'null' }).get('trout') === null && new Bag({ getItem: () => '{"trout":{"n":"a"}}' }).get('trout') === null);
ok('図鑑の絵がある', FISH.every((f) => existsSync(new URL('../public/assets/' + f.image.split('?')[0], import.meta.url))));
