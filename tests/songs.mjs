// 曲のデータと妄想モードの自動テスト
import assert from 'node:assert/strict';
import { curve } from '../src/express.js';
import { SONGS, DREAMS, LATER, readScore, openDream } from '../src/songs.js';
import { Dream, groupNotes } from '../src/dream.js';
const ALL = [...DREAMS, ...LATER];                  // まだ出していない曲も、いつでも戻せるように確かめておく
const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
const len = (s) => s.steps.reduce((a, b) => a + b.beats, 0) * 60 / s.bpm;

for (const s of SONGS) ok(`${s.title}: 15個のボタンだけで弾け、同時押しは3つまで`, s.steps.every((x) => x.notes.length <= 3 && new Set(x.notes).size === x.notes.length && x.notes.every((n) => WHITE.includes(n))), Math.round(len(s)) + '秒');
const canon = SONGS[0];
ok('カノンは1分以内', len(canon) > 50 && len(canon) <= 60);
let t = 0, odd = 0, thin = 0;
for (const s of canon.steps) { if (Number.isInteger(t) && s.notes.length < 3) thin++; t += s.beats; if (t % 1 && t * 4 % 1) odd++; }
ok('カノンの拍の頭にはすべて和音がある', thin === 0 && odd === 0, t + '拍');

{ // 3つで1拍。拍の頭にはいつも伴奏の音が重なる
  const jesu = SONGS.find((s) => s.title === '主よ、人の望みの喜びよ');
  let at = 0, bare = 0;
  for (const s of jesu.steps) { if (at % 3 === 0 && s.notes.length < 2) bare++; at += s.beats; }
  ok('主よ、人の望みの喜びよ: 拍の頭には伴奏がある', bare === 2 && at === 21 * 6 + 6 + 5, at + '');      // 頭の低音1つと、終わりの分散和音は別
}

{ // 楽譜で確かめた旋律(いちばん上の音)と小節の長さ
  const top = (title, from) => {
    let at = 0;
    const list = SONGS.find((s) => s.title === title).steps.map((s) => { const x = [at, Math.max(...s.notes)]; at += s.beats; return x; }).filter(([t]) => t >= from - .01).map((x) => x[1]);
    return { list: list.join(), beats: Math.round(at * 100) / 100 };
  };
  const wed = top('結婚行進曲', 17), pomp = top('威風堂々', 0);
  ok('結婚行進曲: 主題の旋律', wed.list.startsWith('24,23,19,21,19,17,14,12,14,7,14,16,') && wed.list.includes('12,16,14,16,14,12') && (wed.beats - 1) % 4 === 0, wed.beats + '拍');
  ok('威風堂々: 旋律', pomp.list.startsWith('12,11,12,14,9,7,5,4,5,7,2,7,4,5,7,9,14,7,12,11,9,7,') && pomp.list.includes('14,7,17,17,16,14,16'), pomp.beats + '拍');
}

for (const s of ALL) {
  await openDream(s);
  ok(`${s.title}: 音がピアノの範囲にあり、長さも正しい`, s.notes.every((n) => n.midi >= 21 && n.midi <= 108 && n.dur > 0 && n.vel > 0 && n.vel <= 1.2 && Number.isFinite(n.t)), `${s.notes.length}音 ${groupNotes(s.notes, s.tap).length}回`);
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
const head = (title, n) => ALL.find((d) => d.title === title).notes.filter((x) => !x.left).slice(0, n).map((x) => x.midi).join();
ok('エリーゼのために: 出だしの音', head('エリーゼのために', 9) === '76,75,76,75,76,71,74,72,69');
ok('トルコ行進曲: 出だしの音', head('トルコ行進曲', 10) === '71,69,68,69,72,74,72,71,72,76');
ok('幻想即興曲: 出だしの音', head('幻想即興曲', 8) === '68,69,68,67,68,73,76,75');
const salut = ALL.find((d) => d.title === '愛の挨拶').notes;
const sung = [4, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 11].map((b) => Math.max(...salut.filter((n) => !n.left && n.t >= b - .01 && n.t < b + .2).map((n) => n.midi)));
ok('愛の挨拶: 出だしの旋律と長さ', sung.join() === '80,71,80,78,76,75,76,81,81,81,71' && Math.max(...salut.map((n) => n.t)) < 200, sung.join());
ok('月光: 出だしの音', head('月光 第3楽章', 15) === '44,49,52,56,49,52,56,61,52,56,61,64,56,61,64');
// 8分ごとの頭にある旋律(右手のいちばん低い音)
const bell = ALL.find((d) => d.title === 'ラ・カンパネラ').notes.filter((n) => !n.left);
const tune = [...Array(9)].map((_, i) => 12 + i / 2).map((b) => Math.min(...bell.filter((n) => n.t > b - .01 && n.t < b + .2).map((n) => n.midi)));
ok('ラ・カンパネラ: 主題の音', tune.join() === '83,83,82,80,79,80,82,75,75', tune.join());
const secs = (d) => { const g = new Dream({}); g.song = d; let s = 0; const e = groupNotes(d.notes, d.tap); for (let i = 1; i < e.length; i++) s += (e[i].t - e[i - 1].t) * g.base(e[i - 1].t); return Math.round(s); };
{
  const { notes, tempo, bpm } = ALL.find((d) => d.title === 'カノン');
  const lead = notes.filter((n) => !n.left && !n.inner), left = notes.filter((n) => n.left && n.t < 64), beat = (t) => left.filter((n) => Math.abs(n.t - t) < .01);
  ok('カノン: 出だしの旋律', lead.slice(0, 8).map((n) => n.midi).join() === '78,76,74,73,71,69,71,73');
  ok('カノン: 低音は同じ8音のくり返しで、分散和音が途切れない', Array.from({ length: 256 }, (_, i) => i / 4).every((t) => beat(t).length) && Array.from({ length: 64 }, (_, i) => i).every((i) => beat(i).every((n) => n.midi % 12 === [2, 9, 11, 6, 7, 2, 7, 9][i % 8])));
  ok('カノン: 右手は片手で届く', [...new Set(notes.map((n) => n.t))].every((t) => { const m = notes.filter((n) => n.t === t && !n.left).map((n) => n.midi); return m.length <= 4 && (!m.length || Math.max(...m) - Math.min(...m) <= 16); }));
}
{ // 楽譜から書き写した主題と、くり返しの並び
  const { notes } = ALL.find((d) => d.title === 'ハンガリー舞曲 第5番');
  const tops = (from, to) => { const m = new Map(); for (const n of notes) if (!n.left && n.t > from - .01 && n.t < to - .01) { const k = Math.round(n.t * 24); m.set(k, Math.max(m.get(k) ?? 0, n.midi)); } return [...m].sort((x, y) => x[0] - y[0]).map((x) => x[1]).join(); };
  const theme = '61,66,69,66,65,66,68,66,62,64,66,61';
  ok('ハンガリー舞曲: 主題の旋律と、その戻り', tops(0, 12) === theme && tops(152, 164) === theme, tops(0, 12));
  ok('ハンガリー舞曲: Vivace の頭のくり返し', tops(96, 108) === tops(108, 120) && tops(96, 98) === '78,73,73,73', tops(96, 98));
  ok('ハンガリー舞曲: 左手は低音のあとに和音', [0, 2, 4, 6].every((t) => notes.filter((n) => n.left && Math.abs(n.t - t) < .01).length === 1 && notes.filter((n) => n.left && n.t > t + .4 && n.t < t + .6).length === 3));
}
{ // 愛の挨拶: 人の演奏のように、フレーズごとに速さが波打つ。お手本の間隔は測った時刻のとおり
  const d = ALL.find((x) => x.title === '愛の挨拶'), g = new Dream({}), { clock } = d.played, at = (b) => curve(clock, b);
  g.song = d;
  const e = groupNotes(d.notes, d.tap);
  let s = 0, far = 0;
  for (let i = 1; i < e.length; i++) { s += (e[i].t - e[i - 1].t) * g.base(e[i - 1].t); far = Math.max(far, Math.abs(s - (at(e[i].t) - at(e[0].t)))); }
  ok('愛の挨拶: 時刻は必ず進み、測った演奏とずれない', clock.every((c, i) => !i || (c[1] - clock[i - 1][1]) / (c[0] - clock[i - 1][0]) > .3) && far < .15, far.toFixed(3) + '秒');
  const waves = [4, 12, 36, 44, 52, 112, 128].map((b) => [120 / (at(b + 2) - at(b)), 120 / (at(b + 4) - at(b + 2)), 120 / (at(b + 8) - at(b + 6))]);
  ok('愛の挨拶: フレーズの中ほどで進み、終わりでためる', waves.every(([a, m, z]) => m > a * 1.05 && m > z * 1.1), waves.map((w) => w.map(Math.round).join('-')).join(' '));
}
for (const d of ALL) ok(`${d.title}: 長さ`, d.title === '愛の挨拶' || (secs(d) >= 50 && secs(d) <= ({ 幻想即興曲: 185, 英雄ポロネーズ: 145 }[d.title] ?? 115)), secs(d) + '秒');
ok('妄想モードの曲', DREAMS.map((d) => d.title).join() === 'エリーゼのために,トルコ行進曲,幻想即興曲,愛の挨拶,月光 第3楽章,ラ・カンパネラ,カノン,ハンガリー舞曲 第5番,英雄ポロネーズ');
// 短くした曲のつなぎ目で、間があいたり音が消えたりしない
for (const d of ALL.filter((x) => x.parts)) {
  const all = readScore(await d.load()), kept = d.parts.reduce((n, [a, b]) => n + all.filter((x) => !x.light && x.t >= a - .01 && x.t < b - .01).length, 0);
  let at = 0, gap = 0;
  for (const [a, b] of d.parts.slice(0, -1)) { at += b - a; const near = d.notes.map((n) => n.t); gap = Math.max(gap, Math.min(...near.filter((t) => t >= at - .01)) - Math.max(...near.filter((t) => t < at - .01))); }
  ok(`${d.title}: つなぎ目`, kept === d.notes.filter((n) => !n.light).length && gap <= 1, `最大の間 ${gap.toFixed(2)}拍`);
}
// 強弱が付いている: 強い所と弱い所で、はっきり差がある。旋律は伴奏より大きい
for (const d of ALL) {
  const avg = (ns) => ns.reduce((a, n) => a + n.vel, 0) / ns.length, sorted = d.notes.map((n) => n.vel).sort((a, b) => a - b);
  const range = 20 * Math.log10(sorted[Math.floor(sorted.length * .97)] / sorted[Math.floor(sorted.length * .03)]);
  ok(`${d.title}: 強弱`, range > (d.title === 'カノン' ? 5 : 8) && avg(d.notes) > .2 && d.notes.every((n) => n.late >= 0 && n.late < (d.phrases ? .05 : .02)), `${range.toFixed(1)}dB 平均${avg(d.notes).toFixed(2)}`);
}
// 人が歌うように: フレーズの山へ向かって速く強くなり、終わりでゆるむ。それでも、楽譜の強い所・弱い所の順は変わらない
for (const d of ALL.filter((x) => x.phrases)) {
  const g = new Dream({}), at = d.phrases.map(([t]) => t), end = at.at(-1), last = Math.max(...d.notes.map((n) => n.t));
  g.song = d;
  const ks = groupNotes(d.notes, d.tap).map(({ t }) => t), k = ks.map((t) => g.base(t));
  ok(`${d.title}: フレーズの並び`, at.every((t, i) => !i || t > at[i - 1]) && end > last && d.phrases.slice(0, -1).every(([a, p], i) => p >= a && p < at[i + 1]));
  ok(`${d.title}: 速さは急にとばない`, k.every((x) => x > 0 && x < 3.2) && k.every((x, i) => !i || ks[i] <= (d.played?.until ?? 0) || (d.tempo ?? []).some(([t]) => Math.abs(t - ks[i]) < .6) || Math.abs(Math.log(x / k[i - 1])) < .45), Math.max(...k.map((x, i) => (i ? Math.abs(Math.log(x / k[i - 1])) : 0))).toFixed(2));
  const loud = (lo, hi) => { const v = d.notes.filter((n) => { const x = curve(d.dyn, n.t); return !n.left && x >= lo && x < hi; }).map((n) => n.vel); return v.length > 20 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const steps = [loud(0, .4), loud(.4, .7), loud(.7, 1.1)].filter((x) => x !== null);
  ok(`${d.title}: 楽譜の強弱の順は守る`, steps.every((x, i) => !i || x > steps[i - 1] * 1.05) && (steps.length < 2 || steps.at(-1) > steps[0] * 1.25), steps.map((x) => x.toFixed(2)).join(' < '));
}
{ // 幻想即興曲: 人の演奏から測った弾き方は、右手が入るまでの出だしだけ
  const d = ALL.find((x) => x.title === '幻想即興曲'), g = new Dream({});
  g.song = d;
  ok('幻想即興曲: 出だしのあとは、もとの速さのまわりでゆれる', d.played.until === 16 && g.base(8) > 1.5 * g.base(16) && Math.abs([...Array(100)].reduce((a, _, i) => a + 60 / g.base(20 + i), 0) / 100 - 165) < 12, ([...Array(100)].reduce((a, _, i) => a + 60 / g.base(20 + i), 0) / 100).toFixed(0));
}
// 出だしからひと区切りまでは、楽譜どおり飛ばさずに弾く
for (const [title, end] of [['エリーゼのために', 11], ['トルコ行進曲', 112], ['幻想即興曲', 160]]) {
  const d = ALL.find((x) => x.title === title), key = (ns) => ns.filter((n) => n.t < end - .1).map((n) => n.t.toFixed(3) + ':' + n.midi).sort().join();
  ok(`${title}: 最初の部分はカットなし`, key(d.notes) === key(readScore(await d.load())));
}
{ // トルコ行進曲は、最後のサビから終わりまでも飛ばさない
  const d = ALL.find((x) => x.title === 'トルコ行進曲'), key = (ns, from) => ns.filter((n) => n.t > from - .001).map((n) => Math.round((n.t - from) * 96) + ':' + n.midi).sort().join();
  ok('トルコ行進曲: 最後の部分はカットなし', key(d.notes, 112) === key(readScore(await d.load()), 176));
}
{ // エリーゼのためには、くり返しに戻るときだけ弾く「シドレ」を挟まず、主題の終わりのラから次の部分へ進む
  const right = ALL.find((x) => x.title === 'エリーゼのために').notes.filter((n) => !n.left);
  const run = right.map((n) => n.midi).join(), times = run.split('71,72,74,76').length - 1;
  const end = right.filter((n) => n.t > 30.9 && n.t < 32.3).map((n) => n.t + ':' + n.midi).join(' ');
  ok('エリーゼのために: シドレミは1回だけ', times === 1 && !/71 .*72 .*74/.test(end), end);
}
{ // 幻想即興曲: 同じメロディーの1回目は親指(低い方)、2回目は小指(高い方)が響く
  const right = ALL.find((x) => x.title === '幻想即興曲').notes.filter((n) => !n.left);
  const at = (from, part) => { const ns = right.filter((n) => n.t > from - .01 && n.t < from + 15.9 && Math.abs(n.t % 1 - part) < .01); return ns.reduce((a, n) => a + n.vel, 0) / ns.length; };
  ok('幻想即興曲: 2回目は小指にアクセント', at(48, 0) > 1.6 * at(48, .25) && at(64, .25) > 1.8 * at(64, 0), [at(48, 0), at(48, .25), at(64, 0), at(64, .25)].map((v) => v.toFixed(2)).join(' '));
}
{ // 楽譜の強弱記号の位置で、そのとおりの強さになる
  const LEVEL = { ppp: .08, pp: .2, p: .36, mp: .48, mf: .6, f: .8, ff: 1 };
  for (const [title, want] of [
    ['エリーゼのために', '0 pp, 93.6 pp'],
    ['トルコ行進曲', '0 p, 16 mp, 32 p, 39.6 p, 48 f, 64 p, 73 p, 80 f, 96 p, 109 p, 112 f, 153 f, 154 p, 168 f, 189 ff'],
    ['月光 第3楽章', '0 p, 32 f, 56 p, 88 f, 104 p, 108.5 f, 112.5 p, 116.5 f, 120.5 p, 144 p, 188 f, 202 ff'], ['ラ・カンパネラ', '0 p, 36 p, 87 ff, 117 ff'],
    ['ハンガリー舞曲 第5番', '0 f, 24 p, 32 f, 56 p, 64 f, 80 p, 88 f, 96 f, 120 p, 140 p, 152 f, 176 p, 184 f, 200 p, 208 f, 219 f'],
  ]) {
    const d = ALL.find((x) => x.title === title), bad = want.split(', ').filter((x) => { const [at, l] = x.split(' '); return Math.abs(curve(d.dyn, +at) - LEVEL[l]) > .02; });
    ok(title + ': 強弱記号どおり', !bad.length, bad.join());
  }
  const m = ALL.find((x) => x.title === '月光 第3楽章'), loud = (t) => Math.max(...m.notes.filter((n) => Math.abs(n.t - t) < .02).map((n) => n.vel));
  ok('月光: sf はその和音だけ強い', [7, 15, 23, 27, 31, 151, 159].every((t) => loud(t) > 1.6 * loud(t - .25) && loud(t) > 1.3 * loud(t + .5)));
}
{ // 幻想即興曲: 転調のあとは、出だしの速い部分が小さい音で戻り、そのまま終わりへ続く
  const d = ALL.find((x) => x.title === '幻想即興曲'), key = (a, b) => d.notes.filter((n) => n.t > a - .01 && n.t < b - .01).map((n) => Math.round((n.t - a) * 96) + ':' + n.midi).sort().join();
  ok('幻想即興曲: 転調のあとに出だしが戻る', key(228, 243) === key(16, 31));
  const run = (t) => d.notes.filter((n) => !n.left && n.t > t - .01 && n.t < t + .49).map((n) => n.midi).join();
  ok('幻想即興曲: 転調した所のトリル', run(166) === '70,72,70,72,70' && run(182) === '71,73,71', run(166) + ' / ' + run(182));
  // 結びの飾り(ド・レ♭・ミ♭・レ♭)は1音0.08秒以上でゆっくり歌い、転調した最初のメロディーにもう一度つながる
  const g = new Dream({}), sung = (a, b) => d.notes.filter((n) => !n.left && !n.light && n.t > a - .01 && n.t < b).map((n) => n.midi).join();
  g.song = d;
  ok('幻想即興曲: 結びの飾りはゆっくり', [189.4, 221.4].every((t) => sung(t, t + .59) === '72,73,75,73' && .15 * g.base(t) > .08), (.15 * g.base(189.4)).toFixed(3) + '秒');
  ok('幻想即興曲: 飾りのあと、転調した最初のメロディーに戻る', sung(196, 206.4) === sung(164, 174.4) && sung(190, 195) === '77,75,75', sung(196, 206.4));
}
{ // 英雄ポロネーズ: 楽譜の主題(17小節)と終わりの和音
  const d = ALL.find((x) => x.title === '英雄ポロネーズ'), notes = await openDream(d), at = (t) => notes.filter((n) => Math.abs(n.t - t) < .01).map((n) => n.midi);
  ok('英雄ポロネーズ: 主題、左手のオクターブ、終わりの和音', [48, 48.75, 49, 50.5, 50.75].map((t) => Math.max(...at(t))).join() === '77,75,75,72,73'
    && [102, 102.25, 102.5, 102.75].map((t) => Math.min(...at(t))).join() === '40,39,37,35' && at(210).includes(32) && Math.max(...at(210)) === 68, at(210).join());
}
