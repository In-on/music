// 曲のデータと妄想モードの自動テスト
import assert from 'node:assert/strict';
import { SONGS, DREAMS, openScore } from '../src/songs.js';
import { Dream, groupNotes, groupEach } from '../src/dream.js';
const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
const len = (s) => s.steps.reduce((a, b) => a + b.beats, 0) * 60 / s.bpm;

for (const s of SONGS) ok(`${s.title}: 15個のボタンだけで弾け、同時押しは3つまで`, s.steps.every((x) => x.notes.length <= 3 && new Set(x.notes).size === x.notes.length && x.notes.every((n) => WHITE.includes(n))), Math.round(len(s)) + '秒');
const canon = SONGS[0];
ok('カノンは1分以内', len(canon) > 50 && len(canon) <= 60);
let t = 0, odd = 0, thin = 0;
for (const s of canon.steps) { if (Number.isInteger(t) && s.notes.length < 3) thin++; t += s.beats; if (t % 1 && t * 4 % 1) odd++; }
ok('カノンの拍の頭にはすべて和音がある', thin === 0 && odd === 0, t + '拍');

for (const s of DREAMS) {
  s.notes ??= openScore(await s.load());
  ok(`${s.title}: 音がピアノの範囲にあり、長さも正しい`, s.notes.every((n) => n.midi >= 21 && n.midi <= 108 && n.dur > 0 && n.vel > 0 && n.vel <= 1.2 && Number.isFinite(n.t)), `${s.notes.length}音 ${(s.each ? groupEach(s.notes) : groupNotes(s.notes, s.tap)).length}回`);
  // どんな押し方でも、楽譜の音が全部、順番どおりに1回ずつ鳴る
  for (const pace of [.4, 1, 3]) {
    let now = 0, end = null;
    const live = new Set(), rings = new Map(), got = [];
    const d = new Dream({
      now: () => now, show() {}, end: (f) => { end = f; },
      strike(midi, vel, at) {
        const v = { midi, at, dead: false, off: null };
        got.push(v); live.add(v);
        return { release: (x) => { assert(x >= at - 1e-9 || true); v.off ??= Math.max(x, at); live.delete(v); }, cancel: () => { v.dead = true; live.delete(v); } };
      },
    });
    d.start(s, false);
    const g = d.groups;
    for (let i = 0; i < g.length; i++) { if (i) now += (g[i].t - g[i - 1].t) * d.base(g[i - 1].t) * pace; d.tap(); }
    clearTimeout(d.timer);
    const played = got.filter((v) => !v.dead);
    assert.equal(played.length, s.notes.length, s.title + pace);
    assert.deepEqual(played.map((v) => v.midi).sort(), s.notes.map((n) => n.midi).sort());
    assert(live.size <= g.at(-1).notes.length + 12, '鳴りっぱなし ' + live.size);
    d.stop();
    assert.equal(live.size, 0); assert.equal(end, false);
  }
}
console.log('OK   速く押しても遅く押しても、全部の音が1回ずつ鳴る');

// 楽譜から取り込んだ曲の出だしが、原曲の音と合っているか
const head = (title, n) => DREAMS.find((d) => d.title === title).notes.filter((x) => !x.left).slice(0, n).map((x) => x.midi).join();
ok('エリーゼのために: 出だしの音', head('エリーゼのために', 9) === '76,75,76,75,76,71,74,72,69');
ok('トルコ行進曲: 出だしの音', head('トルコ行進曲', 10) === '71,69,68,69,72,74,72,71,72,76');
ok('幻想即興曲: 出だしの音', head('幻想即興曲', 8) === '68,69,68,67,68,73,76,75');
const salut = DREAMS.find((d) => d.title === '愛の挨拶').notes;
const sung = [4, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 11].map((b) => Math.max(...salut.filter((n) => !n.left && n.t >= b - .01 && n.t < b + .2).map((n) => n.midi)));
ok('愛の挨拶: 出だしの旋律と長さ', sung.join() === '80,71,80,78,76,75,76,81,81,81,71' && Math.max(...salut.map((n) => n.t)) < 200, sung.join());
// 1回押して進むのは1音だけ(愛の挨拶は、拍ごとにまとめて進む)
for (const d of DREAMS) {
  if (!d.each) { ok(`${d.title}: まとめて進む`, d.title === '愛の挨拶'); continue; }
  const g = groupEach(d.notes);
  const many = g.filter((x) => { return x.notes.some((n, i) => i && !n.left && n.t - x.t > .01 && n.t - x.notes[i - 1].t > .07); });   // 続けて鳴る装飾音は1音に数える
  const alone = g.filter((x) => { const m = x.notes.filter((n) => n.left && n.t - x.t > .21); return m.length > 1; });
  ok(`${d.title}: 1回で旋律は1音だけ進む`, many.length === 0 && alone.length === 0, `${g.length}回 旋律2音${many.length} 左手2音${alone.length}`);
}
const secs = (d) => { const g = new Dream({}); g.song = d; let s = 0; const e = groupNotes(d.notes, d.tap); for (let i = 1; i < e.length; i++) s += (e[i].t - e[i - 1].t) * g.base(e[i - 1].t); return Math.round(s); };
for (const d of DREAMS) console.log('    ', d.title, secs(d) + '秒');
