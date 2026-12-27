// 15音の調の自動テスト: npm test
import assert from 'node:assert/strict';
import { Key } from '../src/keys.js';
const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
const W = [0, 2, 4, 5, 7, 9, 11], pads = Array.from({ length: 15 }, (_, i) => 12 * Math.floor(i / 7) + W[i % 7]);
const names = (k) => W.map((_, d) => k.label(d).join('')).join(' ');
const all = Array.from({ length: 24 }, (_, i) => new Key(i % 12, i > 11));
ok('ハ長調は元のまま', pads.every((n) => new Key().move(n) === n) && names(new Key()) === 'ド レ ミ ファ ソ ラ シ');
for (const [k, name, want] of [[new Key(7), 'ト長調', 'ソ ラ シ ド レ ミ ファ♯'], [new Key(3), '変ホ長調', 'ミ♭ ファ ソ ラ♭ シ♭ ド レ'], [new Key(6), '嬰ヘ長調', 'ファ♯ ソ♯ ラ♯ シ ド♯ レ♯ ミ♯'],
  [new Key(9, true), 'イ短調', 'ラ シ ド レ ミ ファ ソ'], [new Key(0, true), 'ハ短調', 'ド レ ミ♭ ファ ソ ラ♭ シ♭'], [new Key(3, true), '変ホ短調', 'ミ♭ ファ ソ♭ ラ♭ シ♭ ド♭ レ♭']]) ok(name, k.name === name && names(k) === want, names(k));
const semis = { ド: 0, レ: 2, ミ: 4, ファ: 5, ソ: 7, ラ: 9, シ: 11 }, mod = (n) => ((n % 12) + 12) % 12;
ok('24の調: 名前と鳴る音が同じで、低い順に並ぶ', all.every((k) => {
  const s = pads.map((n) => k.move(n));
  return s.every((m, i) => { const [a, b] = k.label(i % 7); return mod(m) === mod(semis[a] + (b === '♯') - (b === '♭')) && (!i || m > s[i - 1]); }) && new Set(W.map((_, d) => k.label(d)[0])).size === 7 && s[14] - s[0] === 24;
}));
ok('短調の曲は、同じ音を使う長調で弾く', all.filter((k) => k.minor).every((k) => { const set = (x) => W.map((n) => mod(x.move(n))).sort((a, b) => a - b).join(); return !k.forSongs.minor && set(k) === set(k.forSongs); }));
ok('保存した調を読み直せる。おかしな値はハ長調', all.every((k) => `${Key.from(`${k}`)}` === `${k}`) && [null, '', '12', '-1', 'x', '3mm'].every((t) => Key.from(t).plain));
ok('英語の呼び名', all.map((k) => k.english).join(' ') === 'C D♭ D E♭ E F F♯ G A♭ A B♭ B Cm C♯m Dm E♭m Em Fm F♯m Gm G♯m Am B♭m Bm');
