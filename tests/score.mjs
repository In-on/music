// 採点の自動テスト: npm test
import assert from 'node:assert/strict';
import { Best, Score, pace } from '../src/score.js';
import { Dream } from '../src/dream.js';
import { DREAMS, openDream } from '../src/songs.js';

const ok = (name, cond, info = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, info); assert(cond, name); };
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bell = () => rnd() + rnd() + rnd() + rnd() - 2;   // ばらつき約0.58
// gap は次を押すまでの秒数。jitter は押す時刻のばらつき(指のぶれ。次の間で取り返す)
const run = (want, gap, jitter = 0) => { const s = new Score(want); let t = 0; s.tap(t); want.forEach((w, i) => { t += gap(w, i); s.tap(t + bell() * jitter); }); return s.result(); };

for (const d of DREAMS) {
  await openDream(d);
  const dream = new Dream({ now: () => 0, strike: () => ({ release() {}, cancel() {} }), show() {}, end() {} });
  dream.start(d, false);
  const want = pace(dream), beats = dream.groups.slice(1).map((g, i) => g.t - dream.groups[i].t), sum = (a) => a.reduce((x, y) => x + y, 0), even = sum(want) / sum(beats), mean = sum(want) / want.length;
  dream.stop();
  const r = {
    same: run(want, (w) => w), best: run(want, (w) => w * 1.01, .015), close: run(want, (w) => w * 1.04, .035), good: run(want, (w, i) => w * (1.05 + .05 * Math.sin(i / 9)), .05), fair: run(want, (w) => w * 1.12, .07), even: run(want, (w, i) => beats[i] * even, .05), quick: run(want, (w) => w * .7, .035), slow: run(want, (w) => w * 1.5, .035),
    drag: run(want, (w) => w * 1.8, .05), loose: run(want, (w, i) => w * (1.15 + .15 * Math.sin(i / 7)), .1),
    // 実際の人のように、速さの違いと指のぶれとゆれが重なった弾き方
    late: run(want, (w, i) => beats[i] * even * 1.2, .08), rush: run(want, (w, i) => beats[i] * even * .7 * (1 + .12 * Math.sin(i / 8)), .06), shaky: run(want, (w, i) => w * (1.1 + .15 * Math.sin(i / 9)), .14),
    holes: run(want, (w, i) => w + (i % Math.floor(want.length / 6) === 3 ? 1.5 : 0), .035), rough: run(want, (w) => Math.max(.03, w * (1 + bell() * .7))), beat: run(want, () => mean, .04), mash: run(want, () => .07),
  }, p = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.total]));
  console.log(d.title, want.length + 1 + '回 平均' + mean.toFixed(2) + '秒', JSON.stringify(p));
  if (process.env.SHOW) { console.log(' even', JSON.stringify(r.even), '\n beat', JSON.stringify(r.beat)); continue; }
  ok(`${d.title}: お手本に近ければ満点近く、離れるほど下がる`, p.same === 100 && p.best >= 98 && p.close >= 95 && p.close < 100 && p.good >= 92 && p.good < p.close && p.fair < p.good && r.same.words.length === 3);
  ok(`${d.title}: めちゃくちゃでなければ80点以上、でたらめな連打は低い`, [p.fair, p.even, p.quick, p.slow, p.drag, p.loose, p.holes, p.beat, p.late, p.rush, p.shaky].every((x) => x >= 80 && x < 100) && p.rough < (mean < .3 ? p.good - 5 : p.loose) /* 速い曲では loose のぶれ(0.1秒)が rough と同じくらい乱れるので、good と比べる */ && p.mash <= 20);
}
{
  const kept = {}, store = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, b = new Best(store);
  ok('最高点: 上がったときだけ記録', b.get('カノン') === null && b.put('カノン', 70) && !b.put('カノン', 60) && b.put('カノン', 90) && new Best(store).get('カノン') === 90);
  ok('最高点: 保存できない環境でも動く', new Best(null).put('カノン', 0));
}
{ // 弾いている途中でほかの画面へ移っても、戻って続きから弾ける
  const d = DREAMS.find((x) => x.title === 'カノン');
  let now = 0, ended = 0, sounding = 0;
  const dream = new Dream({ now: () => now, strike: () => { let on = true; sounding++; const off = () => { if (on) { on = false; sounding--; } }; return { release: off, cancel: off }; }, show() {}, end() { ended++; } });
  dream.start(d, false);
  const s = new Score(pace(dream));
  for (let i = 0; i < 40; i++) { now += .4; dream.tap(); s.tap(now); }
  const at = dream.at, rate = dream.rate;
  dream.rest(); s.rest();
  ok('切り替え: 曲は終わらず、音だけ止まる', !ended && dream.song === d && !sounding && dream.at === at);
  now += 60; dream.tap(); s.tap(now);
  ok('切り替え: 戻って押すと続きが鳴り、途切れに数えない', dream.at === at + 1 && sounding > 0 && dream.rate === rate && s.breaks === 0 && s.got.every((g) => g < 5));
  now = 0; dream.rest(); dream.tap();                  // 音を作り直すと、時計は0に戻る
  ok('切り替え: 音の時計が戻っても弾ける', dream.at === at + 2 && Number.isFinite(dream.rate));
  dream.stop();
}
{ // 止められた音は触れると動き出し、時計が進まない音は作り直す
  const { PianoSound } = await import('../src/sound.js');
  const s = new PianoSound(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let resumed = 0, opened = 0;
  s.ready = () => {};
  s.ctx = { state: 'interrupted', currentTime: 3, resume: async () => { resumed++; } };
  s.open = () => { opened++; s.ctx = { state: 'running', currentTime: 0, resume: async () => {} }; };
  s.wake(); await wait(650);
  ok('音の復帰: 触れると動かし直す', resumed === 1 && !opened);
  s.wake();
  ok('音の復帰: それでも動かなければ作り直す', opened === 1 && !s.broken);
  s.sleep(); s.wake(); s.ctx.currentTime = .6; await wait(1250); s.wake();
  ok('音の復帰: 動いている音は作り直さない', opened === 1 && !s.doubt);
  s.sleep(true); s.wake();
  ok('音の復帰: ほかのアプリから戻ったスマホでは、指を離したときに作り直す', opened === 1 && (s.wake(true), opened === 2) && !s.stale);
  s.wake(true);
  ok('音の復帰: 作り直しは1回だけ', opened === 2);
  { // 閉じたら止まり、閉じている間は動き出さない
    const q = new PianoSound(), had = globalThis.document; let state = 'running';
    q.ctx = { get state() { return state; }, currentTime: 1, suspend: async () => { state = 'suspended'; }, resume: async () => { state = 'running'; } };
    globalThis.document = { hidden: true };
    q.sleep(); q.wake(); q.start();
    ok('閉じると音が止まり、閉じている間は動き出さない', state === 'suspended');
    globalThis.document = { hidden: false }; q.wake();
    ok('戻ると、また鳴る', state === 'running');
    if (had === undefined) delete globalThis.document; else globalThis.document = had;
  }
  const f = new PianoSound();
  let made = 0;
  f.open = () => { made++; f.ctx = { state: 'running', currentTime: 0, resume: async () => {} }; };
  f.ready = () => {};
  f.start(); await wait(650); f.wake();
  ok('音の始まり: 開いた直後に止まっていたら、次に触れたとき作り直す', made === 2 && f.patience === 1200);
  await wait(1250); f.ctx.currentTime = .3; f.wake();
  ok('音の始まり: 遅れて動き出した音は、作り直さずに使う', made === 2 && !f.broken && !f.doubt);
}
