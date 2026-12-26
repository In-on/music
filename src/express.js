// 楽譜どおりの音に、ピアニストの弾き方を付ける: 強弱、旋律の歌わせ方、間のゆれ、指のわずかなずれ、ペダル

/** [[拍, 値], …] の間をなめらかにつなぐ */
export function curve(points, t) {
  let i = points.findIndex(([at]) => at > t);
  if (i === 0) return points[0][1];
  if (i < 0) return points.at(-1)[1];
  const [a, x] = points[i - 1], [b, y] = points[i];
  return x + (y - x) * (t - a) / (b - a);
}

const LEVEL = { ppp: .08, pp: .2, p: .36, mp: .48, mf: .6, f: .8, ff: 1 };

/**
 * 楽譜の強弱記号を [[拍, 値], …] にする。'0 p, 8 <f, 12 p' = 0拍から p、8拍から f に向けてだんだん強く、12拍で急に p。
 * < と > は次の記号の所まで続く。= は、着いた強さのまま続ける
 */
export function marks(text) {
  const list = text.split(',').map((x) => x.trim().split(' ')), out = [];
  list.forEach(([at, sign], i) => {
    const t = +at, now = out.at(-1)?.[1] ?? .5, to = LEVEL[sign.replace(/[<>]/, '')];
    if (/[<>]/.test(sign)) out.push([t, now], [list[i + 1][0] - .02, to]);
    else out.push([t - .02, now], [t - .01, to ?? now]);
  });
  return out;
}

/** 人の演奏の時刻 [[拍, 秒], …] から、その拍での1拍の秒数を出す */
export function beatAt(clock, t) {
  let i = clock.findIndex(([at]) => at > t + .001);
  if (i < 0) i = clock.length - 1;
  const [a, x] = clock[Math.max(i, 1) - 1], [b, y] = clock[Math.max(i, 1)];
  return (y - x) / (b - a);
}

/** その拍での速さの倍率。breath は [区切りの拍, 何拍前からゆるめるか, どれだけ]。盛り上がる所はわずかに前へ進む */
export function bend(song, t) {
  let k = 1 + ((song.dyn ? curve(song.dyn, t) : .5) - .5) * .06;
  for (const [at, wide, deep] of song.breath ?? []) if (t > at - wide && t < at - .01) k *= 1 - deep * ((t - at + wide) / wide) ** 2;
  return song.phrases ? k * sway(song, t).speed : k;
}

const ramp = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/**
 * 歌うようなゆれ。phrases は [始まりの拍, 山の拍, ふくらみdB, ゆれの深さ 0〜1, 全体の上げ下げdB] の一覧で、最後に [終わりの拍]。
 * どのフレーズも、ゆっくり入り、山へ向かって前へ進みながらふくらみ、山の音でためて、終わりでゆるむ。
 * 大きさは、愛の挨拶の人の演奏から測った動きに合わせてある
 */
export function sway({ phrases, tap = .5 }, t) {
  let i = phrases.findIndex(([at]) => at > t + .01) - 1;
  if (i < 0) i = t < phrases[0][0] ? 0 : phrases.length - 2;
  const [from, peak, lift, deep, level = 0] = phrases[i], long = phrases[i + 1][0] - from;
  const u = Math.min(1, Math.max(0, (t - from) / long)), p = Math.min(.95, Math.max(.05, (peak - from) / long));
  const wave = u < p ? ramp(-.1, 1, u / p) : 1 - ramp(0, 1.1, (u - p) / (1 - p));
  const drift = Math.sin(t * .83 + i * 1.9) * .6 + Math.sin(t * 2.17 + i) * .4;      // 人の手の、ゆっくりした気まぐれ
  const speed = 1 + deep * (.24 * wave - .20 * (1 - ramp(0, .3, u)) - .36 * ramp(.6, 1, u) ** 1.5 - .24 * Math.exp(-(((t - peak) / (tap * .6)) ** 2)) + .04 * drift);
  return { speed: Math.max(.5, speed), gain: lift * (wave - .5) + level + drift * .35, wave };
}

// いつも同じ演奏になる乱数
const noise = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const db = (x) => 10 ** (x / 20);

/** ペダル。pedal 拍ごとに踏みかえ、それまで音をのばす */
function step(notes, pedal, from) {
  if (pedal) for (let i = 0; i < notes.length; i++) {
    const n = notes[i], end = from + (Math.floor((n.t - from) / pedal + .01) + 1) * pedal;
    let stop = end;
    // 隣の音とにごる手前で踏みかえる
    for (let j = i + 1; j < notes.length && notes[j].t < end - .01; j++) {
      const d = Math.abs(notes[j].midi - n.midi);
      if (d <= 2 && notes[j].t > n.t + .01) { stop = notes[j].t; break; }
    }
    n.dur = Math.max(n.dur, stop - n.t);
  }
  return notes;
}

/** 人の演奏から測った強弱を音に移す。旋律とほかの音は、別々の波で動く */
function touch(notes, { melody, rest, hands }, sing = []) {
  const right = notes.filter((n) => !n.left);
  let line = null;
  notes.forEach((n, i) => {
    if (hands) {                                        // 細かい音で動く曲は、右手と左手の波に、音の高さのふくらみを足す
      const voice = n.left ? null : sing.find(([a, b]) => n.t >= a - .01 && n.t < b - .01);
      let g = curve(n.left ? rest : melody, n.t);
      if (!n.left) {
        line = line === null ? n.midi : line + (n.midi - line) * .12;
        g += voice ? (Math.abs(n.t - Math.floor(n.t + .01) - voice[2]) < .02 ? voice[3] : -voice[4]) : Math.max(-2, Math.min(2, (n.midi - line) * .22));
      }
      if (n.light) g -= 4;
      n.vel = Math.max(.07, Math.min(1.15, .6 * db(g + (noise(i) - .5))));
      n.late = n.left ? .003 + noise(i + .5) * .01 : noise(i + .5) * .005;
      return;
    }
    // 上でまだ旋律が伸びている間に鳴る和音は、伴奏
    const over = n.left ? [] : right.filter((o) => o.midi > n.midi && o.t < n.t + .13 && o.t + o.dur > n.t + .05);
    const lead = !n.left && !over.length, octave = over.some((o) => o.midi === n.midi + 12 && Math.abs(o.t - n.t) < .13);
    const g = lead ? curve(melody, n.t) : octave ? curve(melody, n.t) - 4 : curve(rest, n.t) - (n.left ? 0 : 1);
    n.vel = Math.max(.07, Math.min(1.15, .6 * db(g - 6 + (noise(i) - .5) * .8)));
    n.late = lead ? noise(i + .5) * .004 : .004 + noise(i + .5) * .014;
  });
  return notes;
}

/** フレーズの山の和音を、下の音からほんの少しずつずらして、ほどくように鳴らす */
function roll(notes, { phrases, spread = .012 }) {
  for (const [, peak] of phrases) {
    const chord = notes.filter((n) => Math.abs(n.t - peak) < .01);
    if (chord.length > 2) chord.sort((a, b) => a.midi - b.midi).forEach((n, i) => { n.late = i * Math.min(spread, .05 / chord.length); });
  }
}

/**
 * 曲(DREAMS の1つ)の弾き方を音に書き込む。vel 強さ、late 遅れ(秒)、dur ペダルで伸びた長さ(拍)。
 * dyn 強弱 [[拍, 0(とても弱い)〜1(とても強い)], …]、beats 1小節の拍、from 最初の小節の頭、
 * pedal 踏みかえる間隔(拍)、low 左手が旋律の所 [[始まり, 終わり], …]、bells 裏の鐘の音を控えめにする所、
 * sf その音だけ特に強く、accent その音を少し強く(どちらも拍の一覧)、
 * sing 速い音の中の1つをメロディーとして響かせる所 [始まり, 終わり, 拍の中の位置, 上げる量dB, ほかを下げる量dB]
 */
export function perform(notes, song) {
  const { dyn = [[0, .5]], beats = 2, from = 0, pedal = 0, low = [], bells = [], sing = [], sf = [], accent = [] } = song;
  const inside = (list, t) => list.some(([a, b]) => t >= a - .01 && t < b - .01);
  notes.sort((a, b) => a.t - b.t || a.midi - b.midi);
  if (song.played && !song.played.until) return step(touch(notes, song.played, sing), pedal, from);
  // 同じ瞬間に鳴る右手の音のうち、いちばん高い音が旋律。inner は旋律を追いかけるほかの声
  const top = new Map();
  for (const n of notes) if (!n.left && !n.inner) { const k = Math.round(n.t * 24); top.set(k, Math.max(top.get(k) ?? 0, n.midi)); }
  let line = null;                                      // 旋律のおおよその高さ
  let last = null;                                      // ひとつ前の旋律の音
  notes.forEach((n, i) => {
    const t = n.t, lead = inside(low, t) ? n.left : !n.left && !n.inner && n.midi === top.get(Math.round(t * 24));
    const hit = (list) => list.some((x) => Math.abs(x - t) < .03);
    const loud = hit(sf) ? Math.min(1, Math.max(.85, curve(dyn, t) + .2)) : curve(dyn, t), beat = (((t - from) % beats) + beats) % beats, on = (x) => Math.abs(beat - x) < .03 || Math.abs(beat - x - beats) < .03;
    let g = -13 * (1 - loud);
    if (!lead) g -= (inside(low, t) ? 7 : n.left ? 5.5 : 4) - 2.5 * loud + (n.left && on(0) ? -2 : 0);
    const voice = n.left ? null : sing.find(([a, b]) => t >= a - .01 && t < b - .01);
    if (voice) g += Math.abs(t - Math.floor(t + .01) - voice[2]) < .02 ? voice[3] : -voice[4];
    if (lead) {
      line = line === null ? n.midi : line + (n.midi - line) * .12;
      if (!voice) g += Math.max(-2, Math.min(2, (n.midi - line) * .22));       // 上がるとふくらみ、下がるとしぼむ
      if (inside(bells, t) && Math.abs(t * 2 - Math.round(t * 2)) > .1) g -= 4;
    }
    const even = song.phrases ? .5 : 1;                 // 歌う曲では、小節ごとの決まった強弱を弱める
    g += (on(0) ? 1 : Math.abs(t - Math.round(t)) < .03 ? .3 : -.5) * even;
    if (n.light) g -= 4;                                // トリルの細かい音は軽く
    if (song.phrases) {
      const { gain, wave } = sway(song, t);
      if (lead) {
        g += gain;
        if (last && !n.light && !voice) {
          const jump = n.midi - last.midi;
          g += Math.min(1.4, Math.max(0, jump - 4) * .2);                        // 大きく跳び上がった音は、心をこめて
          if (jump === 0 && t - last.t < 1) g -= .7 * (1 - wave) - .5 * wave;     // 同じ音のくり返しを、同じ強さで弾かない
        }
        g += Math.max(-1, Math.min(1.6, Math.log2(Math.max(.05, n.dur) / .5) * .7));   // 長い音はよく響かせ、短い音は軽く
        last = n;
      } else g += gain * .6 - 1 + (n.left && on(0) ? .8 : 0);                    // 伴奏は控えめについていき、低音だけ支える
    }
    if (hit(sf)) g += 1.5; else if (hit(accent)) g += 2.5;
    g += (noise(i) - .5) * 1.2;
    n.vel = Math.min(1.15, 1.08 * db(g));
    if (song.phrases && n.vel > .85) n.vel = .85 + .3 * (1 - Math.exp(-(1.08 * db(g) - .85) / .3));     // いちばん強い所でも、差が残るように
    // 旋律をほんの少し先に出し、和音の中の音はわずかにずらす
    n.late = lead ? noise(i + .5) * .004 : .004 + noise(i + .5) * .012;
  });
  if (song.phrases) roll(notes, song);
  // 出だしだけ人の演奏から測った曲
  if (song.played) touch(notes.filter((n) => n.t < song.played.until - .01), song.played, sing);
  return step(notes, pedal, from);
}
