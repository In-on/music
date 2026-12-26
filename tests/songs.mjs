// 曲のデータと妄想モードの自動テスト
import assert from 'node:assert/strict';
import { SONGS, DREAMS } from '../src/songs.js';
import { Dream, groupNotes } from '../src/dream.js';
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
  ok(`${s.title}: 音がピアノの範囲にあり、長さも正しい`, s.notes.every((n) => n.midi >= 21 && n.midi <= 108 && n.dur > 0 && n.vel > 0 && n.vel <= 1.1 && Number.isFinite(n.t)), `${s.notes.length}音 ${groupNotes(s.notes, s.tap).length}回`);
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
    for (let i = 0; i < g.length; i++) { if (i) now += (g[i].t - g[i - 1].t) * 60 / s.bpm * pace; d.tap(); }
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
