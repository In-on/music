// 採点の自動テスト: npm test
import assert from 'node:assert/strict';
import { Best, Score, gaps, pace } from '../src/score.js';
import { Dream } from '../src/dream.js';
import { DREAMS, openDream } from '../src/songs.js';

const ok = (name, cond, info = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, info); assert(cond, name); };
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bell = () => rnd() + rnd() + rnd() + rnd() - 2;   // ばらつき約0.58
const run = (want, beats, gap) => { const s = new Score(want, beats); let t = 0; s.tap(t); want.forEach((w, i) => s.tap(t += gap(w, i))); return s.result(); };

for (const d of DREAMS) {
  await openDream(d);
  const dream = new Dream({ now: () => 0, strike: () => ({ release() {}, cancel() {} }), show() {}, end() {} });
  dream.start(d, false);
  const want = pace(dream), beats = gaps(dream), even = want.reduce((a, b) => a + b) / beats.reduce((a, b) => a + b), mean = want.reduce((a, b) => a + b) / want.length;
  dream.stop();
  const same = run(want, beats, (w) => w), human = run(want, beats, (w) => w + bell() * .06), rough = run(want, beats, (w) => Math.max(.03, w * (1 + bell() * .7)));
  const holes = run(want, beats, (w, i) => w + (i % Math.floor(want.length / 6) === 3 ? 1.5 : 0)), slow = run(want, beats, (w) => w * 1.5), mash = run(want, beats, () => .07), steady = run(want, beats, (w, i) => beats[i] * even * 1.25 + bell() * .04), quick = run(want, beats, (w) => w * .75);
  ok(`${d.title}: 速さは自由で、流れがあれば高得点`, [same, human, steady, slow, quick].every((r) => r.total >= 88) && same.total >= 95 && same.total <= 100, want.length + 1 + '回 平均' + mean.toFixed(2) + '秒');
  ok(`${d.title}: 途切れや乱れでは下がり、でたらめな連打は低い`, human.total > holes.total && holes.total > mash.total && rough.total < human.total - 5 && mash.total <= 50 && same.words.length === 3,
    JSON.stringify({ same: same.total, human: human.total, steady: steady.total, quick: quick.total, slow: slow.total, holes: holes.total, rough: rough.total, mash: mash.total }));
}
{
  const kept = {}, store = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, b = new Best(store);
  ok('最高点: 上がったときだけ記録', b.get('カノン') === null && b.put('カノン', 70) && !b.put('カノン', 60) && b.put('カノン', 90) && new Best(store).get('カノン') === 90);
  ok('最高点: 保存できない環境でも動く', new Best(null).put('カノン', 0));
}
