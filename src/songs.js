// 練習用の曲。どれも著作権の切れた曲を、15個のボタン(C4〜C6 の白鍵)用に編曲したもの。
// 書き方: 同時に押す音を続けて書き、/ のあとに長さ(拍)。省くと1拍。例 "C4E5/2"
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const semi = (name) => SEMI[name[0]] + 12 * (name[1] - 4);
export const parse = (text) => text.trim().split(/\s+/).map((t) => {
  const [notes, beats] = t.split('/');
  return { notes: notes.match(/[A-G]\d/g).map(semi), beats: beats ? +beats : 1 };
});

/** 1拍ごとの低音を旋律に重ねる。旋律のほうが低い所や、近すぎて濁る所は重ねない */
function over(bass, melody) {
  const low = bass.split(' ').map(semi);
  let at = 0;
  return parse(melody).map((s) => {
    const b = low[at % low.length];
    const add = Number.isInteger(at) && b + 2 < Math.min(...s.notes);
    at += s.beats;
    return add ? { ...s, notes: [b, ...s.notes] } : s;
  });
}

const GROUND = 'C4 G4 A4 E4 F4 C4 F4 G4';
const jingle = 'C4E5 E5 E5/2 C4E5 E5 E5/2 C4E5 G5 C5/1.5 D5/.5 C4E5/4 F4F5 F5 F5/1.5 F5/.5 C4F5 E5 E5 E5/.5 E5/.5';
const star = 'C4C5 C5 C4G5 G5 F4A5 A5 C4G5/2 F4F5 F5 C4E5 E5 G4D5 D5 C4C5/2';
const joy = (end) => `C4E5 E5 F5 G5 G4G5 F5 E5 D5 C4C5 C5 D5 E5 ${end}`;

export const SONGS = [
  { title: 'カノン', by: 'パッヘルベル', bpm: 60, steps: [
    ...parse(GROUND),
    ...over(GROUND, 'E5 D5 C5 B4 A4 G4 A4 B4'),
    ...parse('C5E5 B4D5 A4C5 G4B4 F4A4 E4G4 F4A4 D4B4'),
    ...over(GROUND, 'C5/.5 E5/.5 G5/.5 F5/.5 E5/.5 C5/.5 E5/.5 D5/.5 C5/.5 A4/.5 C5/.5 G5/.5 F5/.5 A5/.5 G5/.5 F5/.5'),
    ...over(GROUND, `G5/.5 E5/.25 F5/.25 G5/.5 E5/.25 F5/.25 G5/.25 G4/.25 A4/.25 B4/.25 C5/.25 D5/.25 E5/.25 F5/.25
      E5/.5 C5/.25 D5/.25 E5/.5 E4/.25 F4/.25 G4/.25 A4/.25 G4/.25 F4/.25 G4/.25 E4/.25 F4/.25 G4/.25
      F4/.5 A4/.25 G4/.25 F4/.5 E4/.25 D4/.25 E4/.25 D4/.25 C4/.25 D4/.25 E4/.25 F4/.25 G4/.25 A4/.25
      F4/.5 A4/.25 G4/.25 A4/.5 B4/.25 C5/.25 G4/.25 A4/.25 B4/.25 C5/.25 D5/.25 E5/.25 F5/.25 G5/.25`),
    ...over(GROUND, 'E5 D5 C5 B4 A4 G4 A4 B4'),
    ...parse('C4E4C5/4'),
  ] },
  { title: 'ジングルベル', by: 'ピアポント', bpm: 150, steps: parse(`${jingle} G4E5 D5 D5 E5 G4D5/2 G5/2 ${jingle} G4G5 G5 F5 D5 C4C5/4`) },
  { title: 'きよしこの夜', by: 'グルーバー', bpm: 84, steps: parse(`C4G4/1.5 A4/.5 G4 C4E4/3 C4G4/1.5 A4/.5 G4 C4E4/3
    G4D5/2 D5 G4B4/3 E4C5/2 C5 C4G4/3 F4A4/2 A4 F4C5/1.5 B4/.5 A4 C4G4/1.5 A4/.5 G4 C4E4/3
    F4A4/2 A4 F4C5/1.5 B4/.5 A4 C4G4/1.5 A4/.5 G4 C4E4/3 G4D5/2 D5 G4F5/1.5 D5/.5 B4 E4C5/3 C4E5/3
    E4C5/1.5 G4/.5 E4 G4/1.5 F4/.5 D4 C4/3`) },
  { title: 'きらきら星', by: 'フランス民謡', bpm: 100, steps: parse(`${star} C4G5 G5 F4F5 F5 C4E5 E5 G4D5/2 C4G5 G5 F4F5 F5 C4E5 E5 G4D5/2 ${star}`) },
  { title: '歓びの歌', by: 'ベートーヴェン', bpm: 112, steps: parse(`${joy('G4E5/1.5 D5/.5 D5/2')} ${joy('G4D5/1.5 C5/.5 C4C5/2')}
    G4D5 D5 E5 C5 G4D5 E5/.5 F5/.5 E5 C5 G4D5 E5/.5 F5/.5 E5 D5 C5 D5 G4/2 ${joy('G4D5/1.5 C5/.5 C4C5/2')}`) },
];
