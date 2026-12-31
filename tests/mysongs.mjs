// 自分で作る譜面の自動テスト: npm test
import assert from 'node:assert/strict';
import { stepFor } from '../src/tour.js';
import { Dream, groupNotes } from '../src/dream.js';
import { MySongs, Sheet, clean, isEmpty, keysOf, room, toDream, toPlay, used } from '../src/mysongs.js';
const ok = (name, cond) => { console.log(cond ? 'OK  ' : 'NG  ', name); assert(cond, name); };
const kept = {}, store = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; return true; } };
const box = new MySongs(store), song = box.make('simple'), s = new Sheet(song);
const total = (x) => x.song.pages.flat().reduce((t, p) => t + p.d, 0);

ok('鍵の数: 15と37', keysOf('simple').length === 15 && keysOf('full').length === 37);
for (let i = 0; i < 8; i++) s.put(0, 1);
ok('1ページは4拍子の2小節', s.page === 0 && s.left === 0 && room(s.song) === 8);
s.put(4, 1);
ok('いっぱいになると次のページへ進む', s.page === 1 && s.song.pages.length === 2 && s.steps.length === 1);
s.put(7, 1, true); s.put(12, 1, true);
ok('和音: 前の音に重なる', s.steps.length === 1 && s.steps[0].n.join() === '4,7,12');
s.put(7, 1, true);
ok('和音: もう一度押すと外れる', s.steps[0].n.join() === '4,12');
s.put(0, 4); 
ok('長すぎる音はページの終わりまで', s.put(2, 4) !== '' && used(s.steps) === 8 && s.steps.at(-1).d === 3);
s.move(-1); s.put(9, 1);
ok('選んだ音だけ変わる', s.at === 2 && s.steps[2].n.join() === '9' && s.steps.length === 3);
s.length(1); s.insert(1); s.put(5, 1);
ok('長さを変え、前にはさめる', s.steps.map((x) => x.d + ':' + x.n).join(' ') === '1:4,12 4:0 1:5 1:9');
s.remove(); ok('選んだ音を消す', s.steps.length === 3 && s.at === 2);
const before = JSON.stringify(s.song); s.copyPage(); s.undo();
ok('もどす', JSON.stringify(s.song) === before && s.song.pages.length === 2);
s.turn(-1); ok('途中のページがいっぱいなら、勝手に書き足さない', s.put(0, 1) !== '' && s.song.pages.length === 2 && total(s) === 14);
s.beat(3); ok('拍子を変えても長さは同じ', total(s) === 14 && s.song.pages.every((p) => used(p) <= 6));
while (s.undo()); ok('全部もどすと空', isEmpty(s.song));
s.remove(); s.move(-1); s.move(1); s.turn(1); ok('空のページで押しても壊れない', s.song.pages.length === 1 && s.page === 0);

const t = new Sheet(box.make('full'));
t.rest(1); t.put(-12, 1); t.rest(.5); t.put(13, .5); t.put(24, 2);
const p = toPlay(t.song);
ok('弾く形: 休符は間になり、入力を待って止まらない', p.steps.map((x) => `${x.notes}:${x.beats}:${x.hold}`).join(' ') === '-12:1.5:1 13:0.5:0.5 24:2:2' && p.layout === 'full');
{ // 3オクターブの譜面を妄想モードで弾く
  const want = p.steps.map((x) => x.notes.map((n) => 60 + n).join()).join(' '), d = toDream(t.song), g = groupNotes(d.notes, d.tap);
  ok('妄想モード: 書いた音が同じ順に鳴り、始めの休符で待たない', g.map((x) => x.notes.map((n) => n.midi).join()).join(' ') === want && g[0].t === 0 && g.map((x) => x.t).join() === '0,1.5,2');
  ok('妄想モード: どの音にも強さと長さがある', d.notes.every((n) => n.vel > .2 && n.vel <= 1.15 && n.dur > 0));
  const fast = { ...t.song, bpm: 160, beat: 3, pages: [[{ d: .25, n: [0, 4] }, { d: .25, n: [2] }, { d: .5, n: [4] }, { d: 1, n: [5] }, { d: 1, n: [7, 13] }]] }, f = toDream(fast), h = groupNotes(f.notes, f.tap);
  ok('妄想モード: 速い所はまとめて進み、音は抜けない', h.length === 3 && h.every((x, i) => !i || (x.t - h[i - 1].t) * 60 / 160 >= .3) && h.flatMap((x) => x.notes.map((n) => n.midi)).join() === '60,64,62,64,65,67,73');
  const rang = [], ended = [], dream = new Dream({ now: () => rang.now ?? 0, strike: (m) => (rang.push(m), { release() {}, cancel() {} }), show() {}, end: (x) => ended.push(x) });
  dream.start(d, false); for (let i = 0; i < 9; i++) { rang.now = i; dream.tap(); } clearTimeout(dream.timer);
  ok('妄想モード: 押した回数だけ進み、最後まで弾ける', rang.join() === '48,73,84');
}
ok('空の曲は保存しない', box.put(song) && !new MySongs(store).all.length);
t.song.title = 'テスト'; box.put(t.song); box.put(t.song);
ok('保存して読み直せる', JSON.stringify(new MySongs(store).all) === JSON.stringify([t.song]));
ok('曲名は重ならない', (box.all[0].title = '自分の曲 1', box.make('simple').title === '自分の曲 2'));
box.remove(t.song.id); ok('消せる', !new MySongs(store).all.length);
ok('壊れたデータでも動く', clean(null) === null && clean({ layout: 'x' }) === null && clean({ layout: 'simple', pages: [[{ d: 99, n: [1, 0, 'a'] }, { d: 1, n: [0] }]] }).pages[0].length === 1 && !new MySongs({ getItem: () => '{こわれた', setItem() {} }).all.length);
{ // ボタンの並びで、1枚ずつ作る
  const box = new MySongs({ getItem: () => null, setItem: () => true }), s = new Sheet(box.make('simple'));
  assert(s.card === 0 && s.toggle(0, 1) === true && s.toggle(7, 1) === true && s.card === 0);
  assert.deepEqual(s.steps, [{ d: 1, n: [0, 7] }]);
  assert(s.toggle(0, 1) === false && s.steps[0].n.join() === '7');
  s.open(1);
  assert(s.at === null && s.card === 1);
  for (let k = 0; k < 9; k++) { assert(s.toggle(4, 1) === true, String(k)); s.open(s.card + 1); }
  assert(s.cards.length === 10 && s.song.pages.length === 2 && s.song.pages[0].length === 8 && s.card === 10);
  s.open(8); assert(s.page === 1 && s.at === 0); s.open(s.card - 1); assert(s.page === 0 && s.at === 7); s.open(s.card + 1); assert(s.page === 1 && s.at === 0);
  s.undo(); assert(s.cards.length === 9);
  console.log('OK   ボタンで1枚ずつ作る: 選ぶ、外す、2小節をまたいで進む・戻る、もどす');
}
{
  const at = (o) => stepFor({ sheet: true, editing: true, hearing: false, saying: false, button: true, listened: false, ...o });
  ok('初めての案内: ボタン、タイプ、録音、名前の順に出て、録音中と席にいる間は出ない', [at({ sheet: false }), at({ editing: false }), at({}), at({ listened: true })].join() === 'open,type,listen,name' && [at({ hearing: true }), at({ sheet: false, button: false }), at({ listened: true, saying: true })].every((x) => x === null));
}
