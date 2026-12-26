// 練習用の曲。どれも著作権の切れた曲を、15個のボタン(C4〜C6 の白鍵)用に編曲したもの。
// 書き方: 同時に押す音を続けて書き、/ のあとに長さ(拍)。省くと1拍。例 "C4E5/2"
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

/** 妄想モード用のピアノ編曲。左手に低音と分散和音を足す */
function canonForPiano() {
  const notes = [], add = (t, n, dur, vel) => notes.push({ t, midi: 60 + n, dur, vel });
  let at = 0;
  for (const s of harmonize(CANON)) {
    for (const n of s.notes) add(at, n, n === s.lead ? Math.max(s.beats, .5) : 1, n === s.lead ? 1 : .42);
    at += s.beats;
  }
  for (let t = 0; t < at; t += 2) {
    const [, , , [low]] = CHORDS[(t / 2) % CHORDS.length], minor = low === -15 || low === -20;
    [0, 7, 12, minor ? 15 : 16].forEach((d, i) => add(t + i * .5, low + d, 2 - i * .5, i ? .46 : .7));
    if (t >= 32 && low - 12 >= -36) add(t, low - 12, 2, .5);
  }
  [-24, -12, -5, 0, 4, 7, 12].forEach((n, i) => add(at + i * .06, n, 4, n === 12 ? 1 : .6));
  return notes;
}

/** 15個用の楽譜を、低音を厚くしたピアノ用に直す */
function widen(steps) {
  const notes = [];
  let t = 0;
  for (const { notes: ns, beats } of steps) {
    const top = Math.max(...ns);
    for (const n of ns) notes.push({ t, midi: 60 + n, dur: beats, vel: n === top ? 1 : .6 });
    if (ns.length > 1) notes.push({ t, midi: 48 + Math.min(...ns), dur: Math.max(beats, 1), vel: .55 });
    t += beats;
  }
  return notes;
}

const jingle = 'C4E5 E5 E5/2 C4E5 E5 E5/2 C4E5 G5 C5/1.5 D5/.5 C4E5/4 F4F5 F5 F5/1.5 F5/.5 C4F5 E5 E5 E5/.5 E5/.5';
const star = 'C4C5 C5 C4G5 G5 F4A5 A5 C4G5/2 F4F5 F5 C4E5 E5 G4D5 D5 C4C5/2';
const joy = (end) => `C4E5 E5 F5 G5 G4G5 F5 E5 D5 C4C5 C5 D5 E5 ${end}`;

export const SONGS = [
  { title: 'カノン', by: 'パッヘルベル', bpm: 72, tap: .5, piano: canonForPiano, steps: [...harmonize(CANON), ...parse('C4G4C5/4')] },
  { title: 'ジングルベル', by: 'ピアポント', bpm: 150, steps: parse(`${jingle} G4E5 D5 D5 E5 G4D5/2 G5/2 ${jingle} G4G5 G5 F5 D5 C4C5/4`) },
  { title: 'きよしこの夜', by: 'グルーバー', bpm: 84, steps: parse(`C4G4/1.5 A4/.5 G4 C4E4/3 C4G4/1.5 A4/.5 G4 C4E4/3
    G4D5/2 D5 G4B4/3 E4C5/2 C5 C4G4/3 F4A4/2 A4 F4C5/1.5 B4/.5 A4 C4G4/1.5 A4/.5 G4 C4E4/3
    F4A4/2 A4 F4C5/1.5 B4/.5 A4 C4G4/1.5 A4/.5 G4 C4E4/3 G4D5/2 D5 G4F5/1.5 D5/.5 B4 E4C5/3 C4E5/3
    E4C5/1.5 G4/.5 E4 G4/1.5 F4/.5 D4 C4/3`) },
  { title: 'きらきら星', by: 'フランス民謡', bpm: 100, steps: parse(`${star} C4G5 G5 F4F5 F5 C4E5 E5 G4D5/2 C4G5 G5 F4F5 F5 C4E5 E5 G4D5/2 ${star}`) },
  { title: '歓びの歌', by: 'ベートーヴェン', bpm: 112, steps: parse(`${joy('G4E5/1.5 D5/.5 D5/2')} ${joy('G4D5/1.5 C5/.5 C4C5/2')}
    G4D5 D5 E5 C5 G4D5 E5/.5 F5/.5 E5 C5 G4D5 E5/.5 F5/.5 E5 D5 C5 D5 G4/2 ${joy('G4D5/1.5 C5/.5 C4C5/2')}`) },
];

/**
 * 楽譜から取り込んだ曲を開く。楽譜データに強弱は無いので、演奏らしくなるように付ける:
 * 旋律(右手のいちばん上)を立てて伴奏は控えめに、和音やオクターブが厚い所は強く、高く上がる所はふくらませる
 */
export function openScore({ data }) {
  const notes = [];
  for (let i = 0, t = 0; i < data.length; i += 4) {
    t += data[i];
    notes.push({ t: t / 96, midi: data[i + 1], dur: data[i + 2] / 96, left: data[i + 3] === 1 });
  }
  const thick = new Map(), top = new Map();
  for (const n of notes) {
    if (n.left) continue;
    top.set(n.t, Math.max(top.get(n.t) ?? 0, n.midi));
    const b = Math.floor(n.t / 2);
    const c = thick.get(b) ?? { at: new Set(), n: 0 };
    c.at.add(n.t); c.n++;
    thick.set(b, c);
  }
  const chord = (b) => { const c = thick.get(b); return c ? c.n / c.at.size : 1; };
  for (const n of notes) {
    const b = Math.floor(n.t / 2);
    const full = Math.min(1, ((chord(b - 1) + 2 * chord(b) + chord(b + 1)) / 4 - 1) * .8);
    const rise = Math.max(-.08, Math.min(.12, (n.midi - 72) / 150));
    const beat = Math.abs(n.t - Math.round(n.t)) < .01 ? .04 : 0;
    n.vel = n.left ? .46 + .16 * full + beat : (n.midi === top.get(n.t) ? .8 : .58) + .16 * full + rise + beat;
  }
  return notes;
}

/** 妄想モードの曲。tap は1回押すごとに進む拍。load のある曲は、選んだときに楽譜を読み込む */
export const DREAMS = [
  { title: 'エリーゼのために', by: 'ベートーヴェン', bpm: 72, tap: .5, load: () => import('./scores/elise.js') },
  { title: 'トルコ行進曲', by: 'モーツァルト', bpm: 126, tap: 1, load: () => import('./scores/turca.js') },
  { title: '幻想即興曲', by: 'ショパン', tap: 1, bpm: 168, tempo: [[160, 60], [168, 90], [328, 168], [540, 120]], load: () => import('./scores/impromptu.js') },
  { title: '愛の挨拶', by: 'エルガー', bpm: 72, tap: .5, tempo: [[32, 60], [36, 72], [64, 58], [68, 72], [94, 50], [95, 32], [96, 72], [102, 78], [110, 52], [112, 72], [151, 80], [157, 72], [158, 54], [163, 32], [164, 52], [168, 64], [174, 54], [180, 46], [184, 64], [190, 52], [196, 40]], load: () => import('./scores/salut.js') },
  { title: '月光 第3楽章(短い版)', by: 'ベートーヴェン', bpm: 160, tap: 1, tempo: [[53, 70], [57, 160], [200, 120]], load: () => import('./scores/moonlight.js') },
  { title: 'ラ・カンパネラ(短い版)', by: 'リスト', bpm: 88, tap: .5, tempo: [[9, 40], [10, 88], [59, 60], [60, 88], [87, 108], [114, 66]], load: () => import('./scores/campanella.js') },
  ...SONGS.map((s) => ({ title: s.title, by: s.by, bpm: s.bpm, tap: s.tap ?? 1, notes: s.piano ? s.piano() : widen(s.steps) })),
];
