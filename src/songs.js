// 練習用の曲。どれも著作権の切れた曲を、15個のボタン(C4〜C6 の白鍵)用に編曲したもの。
// 書き方: 同時に押す音を続けて書き、/ のあとに長さ(拍)。省くと1拍。例 "C4E5/2"
import { marks, perform } from './express.js';

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const semi = (name) => SEMI[name[0]] + 12 * (name[1] - 4);
export const parse = (text) => text.trim().split(/\s+/).map((t) => {
  const [notes, beats] = t.split('/');
  return { notes: notes.match(/[A-G]\d/g).map(semi), beats: beats ? +beats : 1 };
});

/** パッヘルベルのカノンの和音(2拍ずつ)。[低い音から順の構成音, 1拍目に重ねる音, 2拍目に重ねる音, 左手の低音] */
const CHORDS = [
  ['C4 E4 G4 C5', 'C4 E4', 'E4 G4', 'C3'], ['D4 G4 B4 D5', 'D4 G4', 'G4 B4', 'G2'], ['C4 E4 A4 C5', 'C4 A4', 'E4 A4', 'A2'], ['E4 G4 B4', 'E4 B4', 'E4 G4', 'E2'],
  ['C4 F4 A4 C5', 'C4 F4', 'F4 A4', 'F2'], ['C4 E4 G4 C5', 'C4 G4', 'E4 G4', 'C3'], ['C4 F4 A4 C5', 'C4 A4', 'F4 A4', 'F2'], ['D4 G4 B4 D5', 'D4 G4', 'G4 B4', 'G2'],
].map((c) => c.map((x) => x.split(' ').map(semi)));

/** 旋律に、1拍ごとの和音を重ねる。同時に押すのは旋律を入れて3つまで。旋律とぶつかって濁る音は避ける */
function harmonize(melody) {
  let at = 0;
  return parse(melody).map((s) => {
    const [top] = s.notes, [all, first, second] = CHORDS[Math.floor(at / 2) % CHORDS.length];
    const add = [];
    if (Number.isInteger(at)) for (const n of [...(at % 2 ? second : first), ...all]) {
      if (add.length < 2 && Math.abs(n - top) > 2 && !add.includes(n) && (n - top) % 12) add.push(n);
    }
    at += s.beats;
    return { ...s, notes: [...add, top], lead: top };
  });
}

// 旋律はパッヘルベルの変奏(もとはニ長調)。最後の和音までで約55秒
const CANON = `
  C6/.5 B5/.5 C6/.5 C5/.5 B4/.5 G5/.5 D5/.5 E5/.5 C5/.5 C6/.5 B5/.5 A5/.5 B5/.5 E5/.5 G5/.5 A5/.5
  F5/.5 E5/.5 D5/.5 F5/.5 E5/.5 D5/.5 C5/.5 B4/.5 A4/.5 G5/.5 F5/.5 E5/.5 D5/.5 F5/.5 E5/.5 D5/.5
  C5/.5 D5/.5 E5/.5 F5/.5 G5/.5 D5/.5 G5/.5 F5/.5 E5/.5 A5/.5 G5/.5 F5/.5 G5/.5 F5/.5 E5/.5 D5/.5
  C5/.5 A4/.5 A5/.5 B5/.5 C6/.5 B5/.5 A5/.5 G5/.5 F5/.5 E5/.5 D5/.5 A5/.5 G5/.5 A5/.5 G5/.5 F5/.5
  G5/.5 E5/.25 F5/.25 G5/.5 E5/.25 F5/.25 G5/.25 G4/.25 A4/.25 B4/.25 C5/.25 D5/.25 E5/.25 F5/.25
  E5/.5 C5/.25 D5/.25 E5/.5 E4/.25 F4/.25 G4/.25 A4/.25 G4/.25 F4/.25 G4/.25 E4/.25 F4/.25 G4/.25
  F4/.5 A4/.25 G4/.25 F4/.5 E4/.25 D4/.25 E4/.25 D4/.25 C4/.25 D4/.25 E4/.25 F4/.25 G4/.25 A4/.25
  F4/.5 A4/.25 G4/.25 A4/.5 B4/.25 C5/.25 G4/.25 A4/.25 B4/.25 C5/.25 D5/.25 E5/.25 F5/.25 G5/.25
  E5/.5 C5/.25 D5/.25 E5/.5 D5/.25 C5/.25 D5/.25 B4/.25 C5/.25 D5/.25 E5/.25 D5/.25 C5/.25 B4/.25
  C5/.5 A4/.25 B4/.25 C5/.5 C4/.25 D4/.25 E4/.25 F4/.25 E4/.25 D4/.25 E4/.25 C5/.25 B4/.25 C5/.25
  A4/.5 C5/.25 B4/.25 A4/.5 G4/.25 F4/.25 G4/.25 F4/.25 E4/.25 F4/.25 G4/.25 A4/.25 B4/.25 C5/.25
  A4/.5 C5/.25 B4/.25 C5/.5 B4/.25 A4/.25 B4/.5 D5/.25 C5/.25 B4/.25 C5/.25 A4/.25 B4/.25`;

const jingle = 'C4E5 E5 E5/2 C4E5 E5 E5/2 C4E5 G5 C5/1.5 D5/.5 C4E5/4 F4F5 F5 F5/1.5 F5/.5 C4F5 E5 E5 E5/.5 E5/.5';
const star = 'C4C5 C5 C4G5 G5 F4A5 A5 C4G5/2 F4F5 F5 C4E5 E5 G4D5 D5 C4C5/2';
const joy = (end) => `C4E5 E5 F5 G5 G4G5 F5 E5 D5 C4C5 C5 D5 E5 ${end}`;

// 「主よ、人の望みの喜びよ」の有名な3連の旋律(もとはト長調)。3つで1拍。2回目は和音を厚くする
const JESU = (rich) => (rich ? 'C4E4C5/2' : 'C4 C5').concat(` D5 ${rich ? 'C4G4E5' : 'C4E5'} G5 F5  D4F5 A5 G5  E4G5 C6 B5  ${rich ? 'E4A4C6' : 'E4C6'} G5 E5  C4C5 D5 E5
  F4F5 G5 A5  E4G5 F5 E5  F4D5 E5 C5  G4B4 C5 D5  D4G4 B4 D5  G4F5 E5 D5
  C4E5 C5 D5  ${rich ? 'C4G4E5' : 'C4E5'} G5 F5  D4F5 A5 G5  E4G5 C6 B5  ${rich ? 'E4A4C6' : 'E4C6'} G5 E5  C4C5 D5 E5
  F4A5 G5 F5  ${rich ? 'E4G4E5' : 'G4E5'} D5 C5  D4G4 C5 B4`);

// メンデルスゾーンの「結婚行進曲」(もとからハ長調)。白鍵だけなので、旋律のファ♯はソにしている
const three = (notes) => `${notes}/.3333 ${notes}/.3333 ${notes}/.3334`;
const WED = (deep) => `${deep ? 'C4A4C6' : 'E5A5C6'}/2 ${deep ? 'E4G4B5' : 'E5G5B5'}/1.5 G5/.5  ${deep ? 'C4E4A5 C4E4G5 D4A4F5 F4A4D5' : 'C5E5A5 C5E5G5 A4D5F5 F4A4D5'}  E4G4C5/2`;
const WEDDING = `${three('C4')} C4/3 ${three('C4')} C4/3 ${three('C4')}
  C4E4 ${three('C4E4')} C4E4 ${three('C4E4')}  C4E4G4 ${three('C4E4G4')} C4E4G4 ${three('C4E4G4')}
  ${[0, 1].map((deep) => `${WED(deep)} F4B4D5 G4/.75 D5/.25  C4G4E5 C4/.5 E4/.5 G4/.5 C5/.5 E5/.5 G5/.5
  ${WED(deep)} G4C5E5 F4B4D5/.75 E5/.25  F4B4D5/2 ${deep ? `E4G4C5 ${three('E4G4C5')} C4G4C5/4` : 'E4G4C5/2'}`).join(' ')}`;

// エルガー「威風堂々」第1番の中間部(もとはト長調)。通りすぎるだけのファ♯はファにしている
const POMP = `C4E4C5/2 D4G4B4/.5 C5/.5 D5  C4F4A4/2 C4E4G4/2 C4F4/2 C4E4/.5 F4/.5 G4  D4/2 D4G4/2`;
const POMPS = `${POMP} C4E4/2 D4F4/.5 G4 A4/.5  D4G4D5/2 C4E4G4/2 D4A4C5/2.5 D4G4B4 A4/.5  D4G4/2 D4F4/2
  ${POMP} C4E4/2 D4F4/.5 G4 A4/.5  D4G4D5/2 C4E4G4/2 F4A4F5/2 A4F5/.5 G4E5 F4D5/.5  C4G4E5/2 C4E4G4/2
  C4F4A4/2 D4G4B4/.5 C5/.5 D5  C4E4G4/2 E4A4C5/2 C4/2 C4F4/.5 C4E4 D4/.5  C4 C4E4 C4E4G4 E4G4C5/4`;

export const SONGS = [
  { title: 'カノン', by: 'パッヘルベル', bpm: 72, steps: [...harmonize(CANON), ...parse('C4G4C5/4')] },
  { title: '主よ、人の望みの喜びよ', by: 'バッハ', bpm: 198, steps: parse(`${JESU(false)} ${JESU(true)} C4C5 E5 G5 C6 G5 E5 C4E4C5/5`) },
  { title: '結婚行進曲', by: 'メンデルスゾーン', bpm: 126, steps: parse(WEDDING) },
  { title: '威風堂々', by: 'エルガー', bpm: 88, steps: parse(POMPS) },
  { title: 'ジングルベル', by: 'ピアポント', bpm: 150, steps: parse(`${jingle} G4E5 D5 D5 E5 G4D5/2 G5/2 ${jingle} G4G5 G5 F5 D5 C4C5/4`) },
  { title: 'きらきら星', by: 'フランス民謡', bpm: 100, steps: parse(`${star} C4G5 G5 F4F5 F5 C4E5 E5 G4D5/2 C4G5 G5 F4F5 F5 C4E5 E5 G4D5/2 ${star}`) },
  { title: '歓びの歌', by: 'ベートーヴェン', bpm: 112, steps: parse(`${joy('G4E5/1.5 D5/.5 D5/2')} ${joy('G4D5/1.5 C5/.5 C4C5/2')}
    G4D5 D5 E5 C5 G4D5 E5/.5 F5/.5 E5 C5 G4D5 E5/.5 F5/.5 E5 D5 C5 D5 G4/2 ${joy('G4D5/1.5 C5/.5 C4C5/2')}`) },
];

/** 楽譜から取り込んだ曲を開く。parts は曲を短くするときに残す所 [始まりの拍, 終わりの拍] で、順につなぐ */
export function readScore({ data }, parts) {
  const notes = [];
  for (let i = 0, t = 0; i < data.length; i += 4) {
    t += data[i];
    notes.push({ t: t / 96, midi: data[i + 1], dur: data[i + 2] / 96, left: data[i + 3] === 1, inner: data[i + 3] === 2 });
  }
  if (!parts) return notes;
  let at = 0;
  return parts.flatMap(([from, to]) => {
    const cut = notes.filter((n) => n.t >= from - .01 && n.t < to - .01)
      .map((n) => ({ ...n, t: n.t - from + at, dur: Math.min(n.dur, to + 1 - n.t) }));
    at += to - from;
    return cut;
  });
}

/** 楽譜の tr の所(拍の一覧)を、1つ上の音と行き来する軽いトリルにする */
function trill(notes, at = []) {
  for (const t of at) {
    const n = notes.filter((x) => !x.left && Math.abs(x.t - t) < .01).sort((a, b) => b.midi - a.midi)[0], step = .5 / 5;
    n.dur = step;
    for (let k = 1; k < 5; k++) notes.push({ ...n, t: t + k * step, midi: n.midi + (k % 2 ? 2 : 0), light: true });
  }
  return notes;
}

/** 妄想モードの曲を、弾ける形にする */
export async function openDream(song) {
  song.notes ??= perform(trill(readScore(await song.load(), song.parts), song.trill), song);
  return song.notes;
}

/**
 * 妄想モードの曲。tap は1回押すごとに進む拍、tempo は途中の速さ [拍, 速さ]、breath は間をとる所。
 * 拍はどれも、parts でつないだあとの拍。強弱などの書き方は express.js の marks と perform にある
 */
export const DREAMS = [
  {
    title: 'エリーゼのために', by: 'ベートーヴェン', bpm: 72, tap: .5, load: () => import('./scores/elise.js'),
    parts: [[0, 11], [12, 33], [34.5, 59], [80, 125], [146, 157]], beats: 1.5, from: .5, pedal: 1.5,
    // 楽譜の記号は、始まりと、駆け上がる所(93.5拍)の pp だけ。ほかは pp〜p の中で、旋律に合わせて少しふくらませる
    dyn: marks('0 pp, 12.5 <p, 18 >pp, 22 pp, 33 <p, 36 p, 45 <mp, 50 >pp, 57 pp, 67.5 <mp, 71 >p, 79.5 <mp, 86 >pp, 93.5 pp, 111 >ppp, 112 ='),
    breath: [[6.5, 1.5, .12], [11.5, 1, .06], [22, 2.5, .25], [32, 1.5, .15], [56.5, 3, .28], [66.5, 1.5, .15], [93.5, 2, .25], [101.5, 2.5, .35], [113, 3.5, .45]],
  },
  {
    title: 'トルコ行進曲', by: 'モーツァルト', bpm: 126, tap: 1, load: () => import('./scores/turca.js'),
    parts: [[0, 112], [176, 256]], beats: 2, from: 1,
    dyn: marks('0 p, 16 mp, 32 p, 37 <mf, 39 mf, 39.5 p, 48 f, 64 p, 69 <mf, 71 >p, 73 p, 80 f, 96 p, 101 <mp, 103 mp, 104 <mf, 105 >p, 109 p, 112 f, 154 p, 168 f, 189 ff'),
    sf: [39],
    breath: [[16, 1.5, .08], [32, 2, .14], [48, 2, .12], [80, 1.5, .08], [96, 2, .14], [112, 2, .16], [128, 2, .1], [154, 1.5, .08], [192, 4, .22]],
  },
  {
    title: '幻想即興曲', by: 'ショパン', bpm: 168, tap: 1, load: () => import('./scores/impromptu.js'),
    parts: [[0, 164], [168, 200], [408, 480], [488, 552]], beats: 4, pedal: 2, low: [[292, 317]], sing: [[48, 64, 0, 3, 4], [64, 80, .25, 4.5, 5], [80, 96, .25, 3, 3.5]],
    trill: [166, 182], tempo: [[160, 60], [164, 88], [196, 152], [199, 168], [320, 116]],
    dyn: marks('0 f, 8 >p, 16 p, 24.25 <mf, 26 >p, 28 p, 36 <mf, 40 <f, 42 >mf, 44 >p, 48 f, 64 p, 68 <f, 74 f, 76 >mp, 88 mp, 92.5 >p, 96 p, 104.25 <mf, 106 >p, 108 p, 136 f, 140 <ff, 144 ff,'
      + '160 p, 160.1 <mp, 162 >p, 164 p, 167 <mf, 170 mf, 172 >p, 175 p, 181.5 <mf, 184 mf, 188 >p, 191 p, 192 >pp, 196 p,'
      + '204.25 <mf, 206 >p, 208 p, 236 f, 240 <ff, 244 ff, 266 p, 269 ff, 276 >p, 286 p, 292 pp, 298 <p, 300 p, 304 >pp, 308 pp, 324 ppp'),
    sf: [0, 144, 244],
    breath: [[8, 4, .15], [16, 3, .12], [48, 2, .1], [64, 1, .07], [80, 1.5, .06], [96, 3, .14], [128, 2, .16], [144, 2, .1], [160, 4, .22], [172, 2, .16], [180, 2, .2], [188, 2, .16], [196, 3, .32], [244, 2, .1], [260, 1, .06], [292, 3, .1], [324, 6, .15], [333, 9, .35]],
  },
  {
    title: '愛の挨拶', by: 'エルガー', bpm: 72, tap: .5, load: () => import('./scores/salut.js'), beats: 2,
    tempo: [[32, 60], [36, 72], [64, 58], [68, 72], [94, 50], [95, 32], [96, 72], [102, 78], [110, 52], [112, 72], [151, 80], [157, 72], [158, 54], [163, 32], [164, 52], [168, 64], [174, 54], [180, 46], [184, 64], [190, 52], [196, 40]],
    dyn: marks('0 mf, 1 >p, 4 p, 7 <mp, 8 mp, 10 >p, 12 p, 15 <mp, 16 mp, 18 >p, 20 p, 21.5 <mf, 24 mf, 27 >p, 28 p, 30 >pp, 32 pp, 33 <mp, 35 >p, 36 p, 39 <mp, 40 mp, 42 >p, 44 p, 47 <mp, 48 mp, 50 >p, 53 <mf, 56 mf, 59 >p, 60 p, 62 >pp, 64 pp, 65 <p,'
      + '68 pp, 79 <f, 81 f, 82 >mf, 84 mf, 86 <f, 88 f, 88.5 >mp, 92 >p, 95 pp, 96 p, 106 pp, 109 <p, 110 >pp, 112 pp, 115 <p, 116 >pp, 118 pp, 123 <mp, 124 <mf, 126 >p, 128 p, 130 <f, 132 f, 135 >pp, 136 pp, 139 <mp, 140 <f, 143 <ff, 144 ff,'
      + '147 f, 147.1 <ff, 148 ff, 149 >p, 151 p, 154 <mf, 156 <ff, 158 ff, 160 >mf, 162 <f, 163 f, 163.1 >p, 164 p, 166 >pp, 168 pp, 172 <mp, 174 >ppp, 176 ppp, 180 >ppp, 184 pp, 187 >ppp, 190 pp, 192 >ppp, 198 ='),
    sf: [88, 163],
  },
  {
    title: '月光 第3楽章', by: 'ベートーヴェン', bpm: 160, tap: 1, load: () => import('./scores/moonlight.js'), beats: 4, pedal: 2,
    tempo: [[53, 80], [56, 160], [160, 116], [176, 76], [184, 160]],
    dyn: marks('0 p, 32 f, 56 p, 72.5 <f, 88 f, 104 p, 108.5 f, 112.5 p, 116.5 f, 120.5 p, 128.5 <mp, 134 >p, 136 p, 136.1 <f, 144 p, 176 p, 184 <f, 188 f, 202 ff'),
    sf: [7, 15, 23, 27, 31, 53, 88, 90, 93, 96, 98, 101, 144, 151, 159, 165, 173, 192],
    breath: [[56, 3, .2], [104, 2, .12], [136, 2, .1], [160, 2, .12], [168, 2, .2], [176, 2, .4], [184, 4, .25], [208, 6, .3]],
  },
  {
    title: 'ラ・カンパネラ', by: 'リスト', bpm: 88, tap: .5, load: () => import('./scores/campanella.js'), beats: 3, pedal: 1.5, bells: [[9.9, 60]],
    tempo: [[9, 40], [10, 88], [59, 60], [60, 88], [87, 108], [114, 72]],
    dyn: marks('0 p, 60 mf, 60.1 >mp, 61.5 mp, 78.5 <ff, 87 ff'),
    accent: [31, 32.5, 55, 56.5, 103, 106, 107.5, 109, 110.5],
    breath: [[12, 1.5, .15], [24, 1.5, .12], [36, 2.5, .22], [48, 1.5, .12], [59, 2, .3], [63, 2, .15], [87, 2.5, .22], [117, 4, .25]],
  },
  {
    title: 'カノン', by: 'パッヘルベル', bpm: 38, tap: .25, load: () => import('./scores/canon.js'), beats: 4, pedal: 1,
    // 1拍が和音1つ分。だんだん厚くなり、40拍で一度静まってから、最後がいちばん強くなる
    tempo: [[38, 36.2], [42, 38], [48, 37], [50, 39]],
    dyn: [[0, .44], [8, .54], [16, .57], [32, .62], [37, .64], [39, .42], [43, .46], [47, .53], [48, .52], [56, .60], [62, .68], [65, .66]],
    breath: [[40, 1.5, .1], [64, 1.5, .22]],
  },
  {
    title: 'ハンガリー舞曲 第5番', by: 'ブラームス', bpm: 138, tap: .5, load: () => import('./scores/hungarian.js'), beats: 2,
    // 最後まで → Vivace の頭のくり返し → 主題に戻る(1〜8、25〜48小節) → 終わりの和音
    parts: [[0, 108], [96, 140], [0, 16], [48, 96], [140, 144]],
    tempo: [[64, 144], [80, 104], [88, 144], [96, 160], [120, 112], [124, 160], [128, 112], [132, 160], [136, 112], [140, 160], [144, 108], [148, 160], [152, 138], [184, 144], [200, 104], [208, 144]],
    dyn: marks('0 f, 24 p, 28.5 <f, 32 f, 56 p, 60.5 <f, 64 f, 80 p, 88 f, 120 p, 152 f, 176 p, 180.5 <f, 184 f, 200 p, 208 f, 219 ='),
    sf: [31, 63, 96, 102, 108, 114, 183],
    accent: [...[0, 32, 152].flatMap((from) => [0, 2, 4, 6, 8, 10].map((t) => from + t + .5)), 66, 74, 92.5, 94, 186, 194, 212.5, 214],
    breath: [[16, 1, .1], [32, 1, .15], [64, 1.5, .18], [96, 1.5, .2], [120, 1, .15], [152, 1.5, .3], [184, 1.5, .18], [216, 1, .15], [218, 1, .15]],
  },
];
