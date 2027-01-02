// 釣りの決まりごとと記録のテスト: node tests/fishing.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Angler, Bag, FISH, HALF, levelOf, LEVELS, SIDE } from '../src/angling.js';
import { SHADES } from '../src/fish.js';
import { random } from '../src/land.js';
import { LONG, pose } from '../src/boast.js';
import { CLIPS, FILE, REEL, shift, SONG, START } from '../src/splash.js';
import { dab, plop, reel, splash } from '../src/water.js';

const ok = (name, cond, x = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, x); assert(cond, name); };
/** 1回釣る。act は、毎回の状態を見て押すか離すかを決める */
function play(seed, act) {
  const heard = [], rnd = random(seed), g = new Angler((w) => heard.push(w), rnd); g.press(); g.release();
  let i = 0; for (; i < 60 * 90; i++) { act(g, rnd); g.update(1 / 60); if (g.state === 'show' || (g.state === 'idle' && i > 5)) break; }
  return { g, heard, end: heard.at(-1), sec: i / 60 };
}
const many = (n, act) => Array.from({ length: n }, (_, k) => play(k + 1, act)), count = (l, e) => l.filter((r) => r.end === e).length;
/** 印から wobble 秒くらいずれて押し、miss の割合で押しわすれる人 */
const person = (wobble, miss) => { const plan = new Map(); let up = 0; return (g, rnd) => {
  if (g.state === 'bite' && g.t > .33) { g.press(); g.release(); return; } if (g.state !== 'fight') return;
  if (g.now) { if (g.t > up) g.release(); return; }
  for (const n of g.notes) { if (!plan.has(n)) plan.set(n, rnd() < miss ? 1e9 : n.t + wobble * (rnd() + rnd() + rnd() - 1.5)); if (n.state === 'wait' && g.t >= plan.get(n)) { plan.set(n, 1e9); up = n.t + n.long * (rnd() < miss ? .4 : .9 + .3 * rnd()); g.press(); if (!g.now) g.release(); return; } }
}; };
const good = Array.from({ length: 300 }, (_, k) => play(k + 1, person(.14, .02))), slow = Array.from({ length: 300 }, (_, k) => play(k + 1, person(.36, .15)));
ok('慣れた人は、ほとんど釣れる', count(good, 'got') >= 295, `${count(good, 'got')} / 300`);
ok('ゆっくりな人でも、たいてい釣れる', count(slow, 'got') >= 225, `${count(slow, 'got')} / 300`);
const fights = Array.from({ length: 200 }, (_, k) => { let n = 0; const p = person(.14, .02); play(k + 1, (g, r) => { if (g.state === 'fight') n += 1 / 60; p(g, r); }); return n; }).sort((a, b) => a - b);
ok('引き合いの長さがちょうどいい', fights[100] > 7 && fights[100] < 14 && fights[190] < 20, `まん中 ${fights[100].toFixed(1)}秒、長くて ${fights[190].toFixed(1)}秒`);
const mash = (hz) => many(200, (g) => { if (g.state === 'bite') { g.press(); g.release(); } if (g.state === 'fight') { g.k = (g.k ?? 0) + hz / 60; if (g.k >= 1) { g.k -= 1; g.press(); g.release(); } } });
ok('連打しても、押しっぱなしでも、釣れない', count(mash(9), 'got') < 10 && count(mash(5), 'got') < 20 && count(many(200, (g) => { if (g.state === 'bite') g.press(); }), 'got') === 0, `${count(mash(9), 'got')}、${count(mash(5), 'got')}`);
{ // 魚の近さ
  const start = (k) => { const g = new Angler(() => {}, random(k)); g.press(); g.release(); while (g.state !== 'bite') g.update(1 / 60); g.press(); g.release(); return g; }, g = start(3), from = g.pull; let up = 0, was = g.pull; for (let i = 0; i < 90; i++) { g.update(1 / 60); if (g.pull > was) up++; was = g.pull; }
  ok('真ん中から始まり、だんだん下がる', from === HALF && up === 0 && was < HALF - .02 && was > HALF - .06, was.toFixed(3));
  let drop = 0, sec = 0; while (g.state === 'fight') { const p = g.pull; g.update(1 / 60); sec += 1 / 60; drop = Math.max(drop, p - g.pull); }
  ok('のがすと一気に下がり、左のはしで逃げられる', drop > LEVELS[0].loss * .9 && g.pull <= 0 && g.state === 'idle' && sec > 3 && sec < 9, `${sec.toFixed(1)}秒`);
}
{ // いっぱいになってから、釣り上がるまで
  let wait = 0, sum = 0; const p = person(.14, .02), g = new Angler((w, d) => { if (w === 'hit') sum += d.gain; }, random(8)); g.press(); g.release(); let bad = false; while (g.state !== 'land') { p(g, Math.random); g.update(1 / 60); if (g.state === 'fight' && g.pull >= 1) wait += 1 / 60; if (g.state === 'idle' || g.pull > 1) { bad = true; break; } }
  ok('たまりきると、光が届くのを待って釣り上がる', !bad && wait >= Angler.FULL - .05 && wait < 2.2 && sum > .4 && sum < 1.4, `${wait.toFixed(2)}秒`);
}
{ // 印の置き方
  const all = Array.from({ length: 60 }, (_, k) => { const seen = new Set(), p = person(.14, .02); play(k + 1, (g, r) => { for (const n of g.notes) seen.add(n); p(g, r); }); return [...seen]; }), l = LEVELS[0], gaps = all.flatMap((s) => s.slice(1).map((n, i) => n.t - s[i].t - s[i].long)), holds = all.flat().filter((n) => n.long);
  ok('印は、押し分けられる間をあけて、毎回ちがう所に出る', Math.min(...gaps) >= l.gap - 1e-9 && l.gap > l.good * 2 && new Set(all.map((s) => s.slice(0, 5).map((n) => n.t.toFixed(2)).join())).size === 60);
  const where = (t) => { const k = SIDE[1] + t / l.turn; return k - Math.floor(k); };
  ok('右斜め下は、いつも同じ長押しで、丸は来ない', holds.every((n) => Math.abs(where(n.t) - SIDE[0]) < 1e-6 && Math.abs(n.long / l.turn - (SIDE[1] - SIDE[0])) < 1e-6) && all.flat().every((n) => n.long || where(n.t) < SIDE[0] - .1 || where(n.t) > SIDE[1] + .1));
  ok('タップと長押しがまざり、長押しは続かない', holds.length > all.flat().length * .3 && holds.length < all.flat().length * .5 && all.every((s) => !s[0].long && s.every((n, i) => !i || !n.long || !s[i - 1].long)), `${holds.length} / ${all.flat().length}`);
  ok('印どうしが、リールの上で重ならない', all.every((s) => s.every((n, i) => s.slice(i + 1).every((m) => m.t - n.t >= l.turn * .82 || m.t - n.t - n.long > .5))));
  ok('どの魚にも、レア度の難しさがある', FISH.every((f) => levelOf(f.id) && f.rare >= 1));
}
ok('食いついても引かないと、逃げられる', count(many(100, () => {}), 'miss') === 100);
ok('引いたあと何もしないと、逃げられる', count(many(100, (g) => { if (g.state === 'bite') { g.press(); g.release(); } }), 'lost') === 100);
ok('つついている間に上げると、逃げる', many(100, (g) => { if (g.state === 'wait' && g.nibbled) g.press(); }).every((r) => r.end === 'early' || r.end === 'miss'));
ok('魚が逃げたり、ゆるんだり、はねたりする', good.every((r) => r.heard.includes('leap')) && good.filter((r) => r.heard.includes('flee') && r.heard.includes('slack')).length > 285, good.filter((r) => r.heard.includes('flee') && r.heard.includes('slack')).length);
{ const g = new Angler(); g.press(); let hi = 0, lo = 1; for (let i = 0; i < 300; i++) { g.update(1 / 60); hi = Math.max(hi, g.power); if (i > 80) lo = Math.min(lo, g.power); } ok('長く押すと、飛ばす強さが行ったり来たりする', hi > .98 && lo < .02 && g.state === 'charge'); }
const got = good.filter((r) => r.end === 'got').map((r) => r.g.fish), kindOf = (f) => FISH.find((k) => k.id === f.id), bigs = got.filter((f) => f.cm >= kindOf(f).big).length;
ok('いろいろな種類が釣れる', new Set(got.map((f) => f.id)).size >= FISH.length - 4 && new Set(FISH.map((f) => f.id)).size === FISH.length && new Set(FISH.map((f) => f.name)).size === FISH.length, `${new Set(got.map((f) => f.id)).size} / ${FISH.length} 種類`);
{ // 湖と川では、すんでいる魚がちがう
  const caught = (water) => new Set(Array.from({ length: 900 }, (_, k) => Angler.choose(random(k + 1), null, water).id)), lives = (water) => FISH.filter((f) => f.place.includes(water)).map((f) => f.id), lake = caught('妄想の湖'), river = caught('川');
  ok('湖と川で、それぞれの魚が釣れる', lives('妄想の湖').every((f) => lake.has(f)) && lake.size === lives('妄想の湖').length && lives('川').every((f) => river.has(f)) && river.size === lives('川').length && river.size === 11, `湖 ${lake.size}、川 ${river.size}`);
}
ok('魚の模型がある', FISH.every((f) => existsSync(new URL(`../public/assets/fish/kit/${{ seabass: 'suzuki', trout: 'nijimasu', goldarowana: 'arowana_gold', akaebi: 'shrimp/redbee', aoriika: 'squid/aori' }[f.id] ?? f.id}.${f.id === 'aoriika' ? 'json' : 'glb'}`, import.meta.url))));
{ const g = new Angler(() => {}, random(4)); g.press(); g.release(); while (g.state !== 'wait') g.update(1 / 60); g.late = true; for (let i = 0; i < 60 * 14; i++) g.update(1 / 60); const held = g.state === 'wait' && g.nibbled === 0; g.late = false; for (let i = 0; i < 60 && !g.nibbled; i++) g.update(1 / 60); ok('魚の姿が読み込めるまで、つつき始めない', held && g.nibbled === 1); }
ok('大きさが幅の中で、大物はたまに出る', got.every((f) => f.cm >= kindOf(f).cm[0] && f.cm <= kindOf(f).cm[1]) && FISH.every((k) => k.big > k.cm[0] && k.big < k.cm[1]) && bigs > 20 && bigs < 120, `大物 ${bigs}匹`);
{ const g = new Angler(); g.press(); g.release(); g.press(); g.release(); g.update(.1); ok('投げている間に押しても、変わらない', g.state === 'cast'); }

const mem = {}, store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; return true; } }, bag = new Bag(store), day = new Date(2026, 11, 30);
const a = bag.add({ id: 'trout', cm: 30.5 }, day), b = bag.add({ id: 'trout', cm: 25 }, new Date(2027, 0, 1)), c = bag.add({ id: 'trout', cm: 40.1 }, day);
ok('初めてと最高記録が分かる', a.first && !a.record && !b.first && !b.record && c.record);
const again = new Bag(store).get('trout');
ok('記録が残る', again.n === 3 && again.best === 40.1 && again.first === '2026.12.30', JSON.stringify(again));
{ // 王冠サイズ
  const many = Array.from({ length: 40000 }, (_, k) => Angler.choose(random(k + 1))), isBig = (f) => f.cm >= FISH.find((k) => k.id === f.id).big, big = many.filter(isBig), rate = big.filter((f) => f.crown).length / big.length;
  ok('王冠は大物だけに、5回に1回つく', many.every((f) => !f.crown || isBig(f)) && Math.abs(rate - .2) < .03, `大物 ${big.length}匹の ${(rate * 100).toFixed(1)}%`);
  bag.add({ id: 'iwana', cm: 30, crown: false }, day); const none = new Bag(store).get('iwana').crown; bag.add({ id: 'iwana', cm: 44, crown: true }, day); bag.add({ id: 'iwana', cm: 31, crown: false }, day);
  ok('王冠の記録が残り、前からの記録には付かない', none === 0 && new Bag(store).get('iwana').crown === 1 && again.crown === 0 && new Bag({ getItem: () => '{"trout":{"n":2,"best":30}}' }).get('trout').crown === 0);
}
{ // お試し版の全開放
  const open = new Bag(store, true), all = FISH.map((f) => open.get(f.id)); ok('全開放すると、どの魚にも王冠がつき、釣った記録は変わらない', all.every((r) => r.best > 0 && r.crown > 0) && open.get('trout').best === 40.1 && open.get('trout').n === 3 && new Bag(store).get('madai') === null && open.add({ id: 'madai', cm: 50 }).first);
}
ok('壊れた記録でも始められる', new Bag({ getItem: () => '{x' }).get('trout') === null && new Bag({ getItem: () => 'null' }).get('trout') === null && new Bag({ getItem: () => '{"trout":{"n":"a"}}' }).get('trout') === null);
{ // 図鑑で魚を大きく見せる
  const { fit, spin } = await import('../src/showcase.js'), t = Math.tan(13 * Math.PI / 180);
  ok('図鑑: 長い魚も背の高い魚も、枠からはみ出さない', [[.5, .3, 1.5], [.5, 1.1, 1.5], [.5, .3, .8]].every(([r, h, a]) => { const d = fit(r, h, a); return r <= d * t * a && h / 2 <= d * t; }));
  ok('図鑑: はしからはしまでなぞると、ちょうど1周', Math.abs(spin(440, 440) - Math.PI * 2) < 1e-9 && spin(-110, 440) < 0);
}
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
  ok('釣りの曲があり、くり返す長さより長い', existsSync(new URL('../public/assets/' + SONG.file.split('?')[0], import.meta.url)) && SONG.from + SONG.loop < SONG.long && SONG.level < .4);
  const sr = 1000, d = new Float32Array(2000); d.fill(.3, 253); ok('頭の無音のずれが分かる', Math.abs(shift(d, sr) - .05) < .002 && shift(new Float32Array(10), sr) === 0);
}

{ // 魚影と、つつき方
  ok('食いつく前に、かならずつついてくる', good.every((r) => r.heard.indexOf('nibble') >= 0 && r.heard.indexOf('nibble') < r.heard.indexOf('bite')));
  const first = Array.from({ length: 200 }, (_, k) => { const g = new Angler(() => {}, random(k + 1)); g.press(); g.release(); while (g.state !== 'wait') g.update(1 / 60); return g.next; }); ok('投げてから、しばらくしてつつき始める', Math.min(...first) >= 4 && Math.max(...first) <= 7.5, `${Math.min(...first).toFixed(1)}〜${Math.max(...first).toFixed(1)}秒`);
  ok('魚影の形がいくつもある', SHADES.length >= 5 && SHADES.every(([name, body, tail]) => name && Math.max(...body.map((p) => p[1])) > .35 && tail.length > 3));
}

{ // 魚を取り出して自慢する動き
  const q = Array.from({ length: 301 }, (_, i) => pose(i / 300 * LONG)), step = Math.max(...q.slice(1).map((p, i) => Math.abs(p.hop - q[i].hop) + Math.abs(p.up - q[i].up)));
  ok('魚を頭の上にかかげて、最後にしまう', q[0].size === 0 && q[0].up === 0 && q[90].up === 1 && q[150].size === 1 && q[300].size < .01 && q[300].up < .01);
  ok('自慢の動きが、とびとびにならない', step < .16 && q.every((p) => p.hop >= 0 && p.hop < .3 && Math.abs(p.sway) <= 1), step.toFixed(3));
}
