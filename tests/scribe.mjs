// 聞き取った音を譜面に直す所と、ピアノに似せた音の読み取りの自動テスト
import assert from 'node:assert/strict';
import { hear, resample, PARAMS, RATE } from '../src/hear.js';
import { SONGS } from '../src/songs.js';
import { rhythm, write } from '../src/scribe.js';
import { clean, keysOf } from '../src/mysongs.js';
const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
let seed = 11;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
/** 人が弾いたように、時刻をばらつかせ、速さをゆっくり揺らす */
const played = (s, wave = .05) => { let t = .4; return s.steps.map((x) => { const e = { t: t + (rnd() - .5) * .03, midi: x.notes.map((n) => 60 + n).sort((a, b) => a - b), power: x.notes.map(() => 1) }; t += x.beats * 60 / s.bpm * (1 + wave * Math.sin(t / 5)); return e; }); };
let same = 0, all = 0;
for (const s of SONGS) {
  const r = rhythm(played(s)), k = [.5, 1, 2, 2 / 3, 1.5, 3, 4 / 3, .75].map((g) => [s.steps.slice(0, -1).filter((x, i) => Math.abs(r.notes[i].q / 4 * g - x.beats) < .02).length / (s.steps.length - 1), g]).sort((a, b) => b[0] - a[0])[0];
  all++; if (k[0] > .9) same++;
  console.log('    ', s.title, `速さ ${s.bpm} → ${r.bpm.toFixed(0)}、長さの一致 ${(k[0] * 100).toFixed(0)}%(${k[1]}倍)`, 'まとまり', r.notes.length, '/', s.steps.length);
}
ok('ゆれのある演奏でも、ほとんどの曲で長さが9割以上合う', same >= all - 1, `${same}/${all}`);
{
  const r = rhythm(played(SONGS[0]));
  for (const layout of ['simple', 'full']) for (const beat of [4, 3]) for (const chords of [true, false]) for (const grain of [.5, 1, 2]) {
    const w = write(r, { layout, beat, chords, grain }), song = { id: 'x', title: 'x', layout, beat, bpm: w.bpm, pages: w.pages }, keys = new Set(keysOf(layout));
    assert(w.pages.flat().every((s) => s.n.every((n) => keys.has(n)) && s.n.length <= (layout === 'simple' ? 3 : 5)), layout);
    assert.deepEqual(clean(song).pages, w.pages);
    assert(w.pages.slice(0, -1).every((p) => p.reduce((t, s) => t + s.d, 0) === beat * 2));
  }
  ok('譜面は、どちらの配置でも鍵盤にある音だけで、ページにぴったり入る', true);
}
{ // 変ニ長調のメロディーは、15音では白鍵だけで弾ける高さにずらす
  const up = [61, 63, 65, 66, 68, 70, 72, 73].map((m, i) => ({ t: i * .5, midi: [m], power: [1] })), w = write(rhythm(up), { layout: 'simple', beat: 4 });
  ok('黒鍵の多い曲は、15音では白鍵の高さにずれる', w.pages.flat().map((s) => s.n[0]).slice(1).every((n, i) => n - w.pages.flat()[i].n[0] === [2, 2, 1, 2, 2, 2, 1][i]), `${w.moved}半音`);
}
{
  ok('音が無ければ空の譜面', write(rhythm([]), { layout: 'full', beat: 4 }).pages.flat().length === 0 && (await hear(new Float32Array(RATE * 2))).length === 0);
  const hiss = Float32Array.from({ length: RATE * 3 }, () => (rnd() - .5) * .02);
  ok('雑音だけなら、ほとんど何も読まない', (await hear(hiss)).length <= 2, (await hear(hiss)).length + '');
}
{ // 48kHz で録った、和音のある短い曲
  const rate = 48000, truth = [[60, 64, 67], [72], [74], [76], [57, 60, 64], [76], [74], [72], [53, 69], [71], [72], [55, 74]], x = new Float32Array(rate * 6);
  truth.forEach((ms, i) => ms.forEach((m) => { const f = 440 * 2 ** ((m - 69) / 12), st = Math.floor((.3 + i * .4) * rate); for (let h = 1; h < 9; h++) for (let j = 0; j < rate * .6; j++) x[st + j] += .1 / h * Math.min(1, j / 100, (rate * .6 - j) / 2000) * Math.exp(-j / rate * (1.5 + h * .5)) * Math.sin(2 * Math.PI * f * h * Math.sqrt(1 + 2e-4 * h * h) * j / rate + h); }));
  const got = await hear(await resample(x, rate));
  let hit = 0;
  truth.forEach((ms, i) => { for (const m of ms) if (got.some((g) => Math.abs(g.t - .3 - i * .4) < .05 && g.midi.includes(m))) hit++; });
  const want = truth.flat().length, read = got.flatMap((g) => g.midi).length;
  ok('メロディーと和音の音を、9割以上読み取る', hit / want >= .9 && hit / read >= .85 && got.length === 12, `${want}音のうち${hit}音、よけいな音 ${read - hit}`);
  const w = write(rhythm(got), { layout: 'full', beat: 4 });
  ok('4分音符か8分音符の並びとして書ける', new Set(w.pages.flat().slice(0, 11).map((s) => s.d)).size === 1, `速さ ${w.bpm}、${w.pages[0][0].d}拍`);
}
for (const [name, parts] of [['三角波', [[1, 1], [3, 1 / 9], [5, 1 / 25]]], ['倍音の無い音', [[1, 1]]], ['オルゴール風', [[1, 1], [2, .15], [4, .3]]]]) {   // 澄んだ音
  const ms = [60, 64, 67, 72, 76, 74, 71, 72], x = new Float32Array(RATE * 5);
  ms.forEach((m, i) => { const f = 440 * 2 ** ((m - 69) / 12), st = Math.floor((.3 + i * .5) * RATE); for (const [h, a] of parts) for (let j = 0; j < RATE * .48; j++) x[st + j] += .3 * a * Math.min(1, j / 100, (RATE * .48 - j) / 400) * Math.exp(-j / RATE * 4) * Math.sin(2 * Math.PI * f * h * j / RATE); });
  const got = (await hear(x)).map((g) => g.midi.join('+'));
  ok(`${name}でも高さを間違えない`, got.join() === ms.join(), got.join());
}
{ // 1オクターブ上がとても強く響く楽器(ゲームのピアノなど)で、速い伴奏の上のメロディー
  const truth = [[64, 71, 76], [64], [66, 71, 75], [81], [64, 68, 73], [64], [64, 68, 76], [75], [69, 73], [64], [64, 69, 80], [73], [66, 71], [66], [66, 76], [81], [64, 71, 80], [64], [64, 71], [78]], x = new Float32Array(RATE * 7), gap = .285;
  truth.forEach((ms, i) => ms.forEach((m) => { const f = 440 * 2 ** ((m - 69) / 12), st = Math.floor((.3 + i * gap) * RATE), low = Math.max(0, Math.min(1, (82 - m) / 14)); [1, .2 + 2.8 * low, .1 + .3 * low, 1.2 * low, .5 * low, .4 * low].forEach((a, k) => { for (let j = 0; j < RATE * .5; j++) x[st + j] += .06 * a * Math.min(1, j / 60, (RATE * .5 - j) / 900) * Math.exp(-j / RATE * (3 + k)) * Math.sin(2 * Math.PI * f * (k + 1) * j / RATE); }); }));
  const got = await hear(x), near = (t) => truth[Math.round((t - .3) / gap)] ?? [], all = got.flatMap((g) => g.midi.map((m) => [g.t, m])), good = all.filter(([t, m]) => near(t).includes(m)).length, high = all.filter(([t, m]) => m > Math.max(...near(t)) + 2).length;
  const twice = got.reduce((n, g, i) => n + (i ? g.midi.filter((m) => got[i - 1].midi.includes(m) && !near(g.t).includes(m)).length : 0), 0), want = truth.flat().length;
  ok('1オクターブ上が強く響く楽器でも、鳴っていない高い音や、同じ音の二重を足しすぎない(直す前は29と9)', high <= 10 && twice <= 5 && good / want > .9, `${want}音のうち${good}音、高い音 ${high}、二重 ${twice}`);
}
{ // 響き方が鍵ごとに大きく違う楽器。隣の鍵は澄んでいるのに、74 だけは1オクターブ上がもとの音と同じくらい響く
  const truth = [[62, 69, 78], [74], [76], [74], [66, 71], [74], [79], [76], [64, 69, 76], [74], [74], [81], [67, 71, 74], [76], [74], [78], [62, 69], [74], [76], [79], [66, 71, 78], [74], [81], [74]], x = new Float32Array(RATE * 8), gap = .3;
  const sound = { 74: [.25, .3, .13, .02, .02], 78: [.25, .17, .05, .03] };
  truth.forEach((ms, i) => ms.forEach((m) => { const f = 440 * 2 ** ((m - 69) / 12), st = Math.floor((.3 + i * gap) * RATE); (sound[m] ?? [1, .05, .04, .02]).forEach((a, k) => { for (let j = 0; j < RATE * .5; j++) x[st + j] += .15 * a * Math.min(1, j / 60, (RATE * .5 - j) / 900) * Math.exp(-j / RATE * (3 + k)) * Math.sin(2 * Math.PI * f * (k + 1) * j / RATE + k); }); }));
  const plain = await hear(x, { params: { ...PARAMS, veto: 0 } });
  const got = await hear(x), near = (t) => truth[Math.round((t - .3) / gap)] ?? [], all = got.flatMap((g) => g.midi.map((m) => [g.t, m])), good = all.filter(([t, m]) => near(t).includes(m)).length, high = all.filter(([t, m]) => m > Math.max(...near(t)) + 2).length, want = truth.flat().length;
  ok('1つの鍵だけ1オクターブ上が強く響いても、高い音を足さない(直す前は10)', high <= 1 && good / want > .85, `${want}音のうち${good}音、高い音 ${high}`);
  ok('余計な高い音を外しても、出だしの数と時刻(リズム)は変わらない', got.length === plain.length && got.every((g, i) => g.t === plain[i].t) && all.length < plain.flatMap((g) => g.midi).length);
}
{ // 倍音の少ない澄んだ音色で、高い音域の曲(ゲームの笛や鈴のような楽器)。和音に重なる1オクターブ上のメロディーも残す
  const truth = [[75, 80], [92], [89], [87], [79, 91], [86], [84], [87], [77, 82, 91], [89], [87], [92], [79, 84, 91], [91], [89], [86], [75, 80, 89], [87], [92], [91], [77, 82, 89], [94], [91], [87]], x = new Float32Array(RATE * 9), gap = .33;
  truth.forEach((ms, i) => ms.forEach((m) => { const f = 440 * 2 ** ((m - 69) / 12), st = Math.floor((.3 + i * gap) * RATE), a = [.12, .05, .09][m % 3]; for (let j = 0; j < RATE * 1.1 && st + j < x.length; j++) x[st + j] += a * Math.min(1, j / 80, (RATE * 1.1 - j) / 900) * Math.exp(-j / RATE * 3.5) * (Math.sin(2 * Math.PI * f * j / RATE) + .06 * Math.sin(4 * Math.PI * f * j / RATE)); }));
  const got = await hear(x), at = (i) => got.filter((g) => Math.abs(g.t - .3 - i * gap) < .06).flatMap((g) => g.midi), tune = truth.filter((ms, i) => at(i).includes(Math.max(...ms))).length;
  ok('澄んだ音色の高いメロディーを、響きと間違えて消さない(直す前は16)', tune >= truth.length * .9, `${truth.length}音のうち${tune}音`);
}
{ // 小さなスピーカーのように、もとの高さがとても弱く、1オクターブ上の方が強く聞こえる鍵。1音だけの所でも、もとの高さで読む
  const truth = [[62, 69, 78], [74], [76], [74], [66, 71], [74], [79], [76], [64, 69, 76], [74], [74], [81], [67, 71, 76], [76], [74], [78], [62, 69], [74], [76], [79], [66, 71, 78], [74], [81], [74]], gap = .3;
  let wrong = 0, right = 0, alone = 0;
  for (const weak of [.12, .09, .07]) {
    const x = new Float32Array(RATE * 8), sound = { 74: [weak, .3, .13, .03, .02] };
    truth.forEach((ms, i) => ms.forEach((m) => { const f = 440 * 2 ** ((m - 69) / 12), st = Math.floor((.3 + i * gap) * RATE); (sound[m] ?? [1, .05, .04, .02]).forEach((a, k) => { for (let j = 0; j < RATE * .5; j++) x[st + j] += .15 * a * Math.min(1, j / 60, (RATE * .5 - j) / 900) * Math.exp(-j / RATE * (3 + k)) * Math.sin(2 * Math.PI * f * (k + 1) * j / RATE + k); }); }));
    for (const g of await hear(x)) { const now = truth[Math.round((g.t - .3) / gap)] ?? []; if (now[0] !== 74) continue; alone++; if (g.midi.includes(74)) right++; if (g.midi.some((m) => m > 76)) wrong++; }
  }
  ok('1オクターブ上の方が強く聞こえる音も、もとの高さで読む(直す前は高い音が3回)', wrong <= 2 && right >= alone * .85, `${alone}回のうち正しい高さ ${right}回、高い音 ${wrong}回`);
}
