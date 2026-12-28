// 濁った和音を直す所の自動テスト: npm test
import assert from 'node:assert/strict';
import { smooth, tidy } from '../src/harmony.js';
import { keysOf } from '../src/mysongs.js';
import { rhythm, write } from '../src/scribe.js';
import { DREAMS, SONGS, openDream } from '../src/songs.js';
const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
const make = (list, weak = []) => list.map((n, t) => ({ n, t, power: n.map((m) => (weak.includes(m) ? .4 : 1)) }));
ok('よく使う和音は濁りとみない', [[0, 4, 7], [0, 3, 7, 10], [0, 4, 7, 11], [-5, 0, 5], [0, 9], [0, 6], [0, 12, 24]].every(smooth) && ![[0, 1], [0, 13], [0, 11], [0, 4, 5], [0, 1, 7]].some(smooth));
const bar = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]];
{
  const c = make([...bar, [0, 3, 4, 7, 12], ...bar], [3]), r = tidy(c);
  ok('半音でぶつかる弱い音だけを外し、ほかは変えない', r.fixed === 1 && r.chords[4].n.join() === '0,4,7,12' && c.every((x, i) => i === 4 || r.chords[i].n.join() === x.n.join()), r.chords[4].n.join());
  const d = tidy(make([...bar, [0, 6, 7, 16], ...bar]));
  ok('直した和音も自然で、メロディーは残る', smooth(d.chords[4].n) && d.chords[4].n.at(-1) === 16, d.chords[4].n.join());
}
for (const s of SONGS) { let t = 0; const r = tidy(s.steps.map((x) => { const n = [...x.notes].sort((a, b) => a - b), c = { n, t, power: n.map(() => 1) }; t += x.beats; return c; })); ok(`${s.title}: 正しい曲には手を出さない`, r.fixed === 0); }
for (const d of DREAMS) {
  await openDream(d);
  const at = new Map();
  for (const n of d.notes) { const k = Math.round(n.t * 24); (at.get(k) ?? at.set(k, new Set()).get(k)).add(n.midi); }
  const c = [...at].sort((a, b) => a[0] - b[0]).map(([k, v]) => { const n = [...v].sort((a, b) => a - b); return { n, t: k / 24, power: n.map(() => 1) }; }), r = tidy(c), many = c.filter((x) => x.n.length > 1).length;
  ok(`${d.title}: 直すのは少しだけで、メロディーは変えない`, r.fixed < many * .12 && r.chords.every((x, i) => smooth(x.n) && x.n.at(-1) === c[i].n.at(-1)), `${r.fixed}/${many}`);
}
{ // でたらめな音が混ざった録音でも、できた譜面に濁りは残らない
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const heard = Array.from({ length: 200 }, (_, i) => { const midi = [...new Set(Array.from({ length: 1 + rnd() * 5 | 0 }, () => 45 + rnd() * 40 | 0))].sort((a, b) => a - b); return { t: i * .4, midi, power: midi.map(() => .3 + rnd()) }; }), r = rhythm(heard);
  for (const layout of ['simple', 'full']) {
    const all = (o) => write(r, { layout, beat: 4, ...o }).pages.flat(), keys = new Set(keysOf(layout)), raw = all({ clear: false }).filter((s) => !smooth(s.n)).length;
    ok(`${layout}: 濁りの無い、鍵盤にある音だけの譜面になる`, all({}).every((s) => smooth(s.n) && s.n.every((n) => keys.has(n))) && raw > 3, `聞こえたままなら濁り${raw}か所`);
  }
}
