// 水とリールの音の波形。水の音の正体は、水の中にできた大小の泡のふるえなので、たくさんの泡を重ねて作る。
// どれも、長さの決まった波形 d に書き足す(tests/fishing.mjs で確かめる)
const TAU = Math.PI * 2;

/** 泡ひとつ。r は半径(mm)。大きい泡ほど低く長く、小さい泡ほど高く短い。rise は水面へ上がるときの高さの変わり方 */
export function bubble(d, sr, at, r, level, rise = .12) {
  const R = r / 1000, f = 3.26 / R, fade = .13 / R + .0072 * R ** -1.5, soft = Math.max(.0012, .45 / f), i0 = Math.floor(at * sr), n = Math.min(d.length - i0, Math.floor(sr * 6 / fade));
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * Math.min(sr * .4, f * (1 + rise * fade * t)) / sr; if (i + i0 >= 0) d[i + i0] += level * Math.sin(ph) * Math.exp(-fade * t) * (1 - Math.exp(-t / soft)); }
}

/** 水のざわめき。from から to へ、だんだんこもっていく雑音。細かなむらを付けて、しぶきの粒らしくする */
function wash(d, sr, at, long, level, from, to, rnd, { rise = .008, grain = .7, low = 260 } = {}) {
  const i0 = Math.floor(at * sr), n = Math.min(d.length - i0, Math.floor(long * sr)); let a = 0, b = 0, h = 0, g = 0, want = 1, left = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = t / long, w = 1 - Math.exp(-TAU * from * (to / from) ** k / sr);
    if (left-- <= 0) { left = sr * (.002 + .009 * rnd()); want = 1 - grain + grain * 2.2 * rnd() ** 2; } g += (want - g) * .012;
    a += ((rnd() * 2 - 1) - a) * w; b += (a - b) * w; h += (b - h) * (1 - Math.exp(-TAU * low / sr));
    d[i0 + i] += (b - h) * level * g * Math.min(1, t / rise) * (.75 * Math.exp(-t / (long * .16)) + .25 * Math.exp(-t / (long * .36))) * (1 - k);
  }
}

function finish(d, sr, peak, soft = 6500) {
  const w = 1 - Math.exp(-TAU * soft / sr); let y = 0, top = 0; for (let i = 0; i < d.length; i++) { y += (d[i] - y) * w; d[i] = y; top = Math.max(top, Math.abs(y)); }
  const f = Math.floor(sr * .04); for (let i = 0; i < d.length; i++) d[i] *= peak / (top || 1) * Math.min(1, (d.length - i) / f);
}

/** 「ぽちゃん」。落ちた瞬間の小さなしぶき、少しおくれて閉じる大きな泡、はね返った粒 */
export function plop(d, sr, rnd) {
  wash(d, sr, 0, .10, 1.6, 2600, 900, rnd, { rise: .004, grain: .4 }); wash(d, sr, .03, .55, .7, 2400, 700, rnd, { rise: .03 });
  const main = .045 + .02 * rnd(); bubble(d, sr, main, 7.6 + 2.2 * rnd(), 1, .30); bubble(d, sr, main + .055 + .03 * rnd(), 4.6 + 1.3 * rnd(), .55, .26); bubble(d, sr, main + .12 + .05 * rnd(), 5.6 + rnd(), .26, .2);
  for (let k = 0; k < 26; k++) { const t = rnd() ** 1.6; bubble(d, sr, .02 + .38 * t, 1.3 + 2.6 * rnd(), .20 * (1 - t) * (.3 + rnd()), .08); }
  for (let k = 0; k < 7; k++) bubble(d, sr, .30 + .45 * rnd(), 1.5 + 1.6 * rnd(), .05 + .09 * rnd(), .14);
  finish(d, sr, .8);
}

/** 「ばしゃっ」。水面がこわれるざわめきと、たくさんの泡、ぱらぱら落ちる粒 */
export function splash(d, sr, rnd) {
  wash(d, sr, 0, 1.0, 3.2, 4600, 700, rnd, { rise: .012, grain: .8 }); wash(d, sr, .07, .8, 1.5, 2600, 500, rnd, { rise: .05, grain: .9 });
  for (let k = 0; k < 150; k++) { const t = -Math.log(1 - rnd() * .97) * .13; bubble(d, sr, .01 + t, 1.3 + 6 * rnd() ** 2.2, .30 * Math.exp(-t * 3) * (.2 + rnd()), .08 + .2 * rnd()); }
  for (let k = 0; k < 34; k++) { const t = .22 + .75 * rnd(); bubble(d, sr, t, 1.2 + 1.7 * rnd(), .13 * (1.1 - t) * (.3 + rnd()), .1); }
  finish(d, sr, .8);
}

/** 「ちゃぷ」。つついたときや、水の中を歩いたとき */
export function dab(d, sr, rnd) {
  wash(d, sr, 0, .22, .8, 1900, 600, rnd, { rise: .02 }); bubble(d, sr, .018, 4.2 + 1.8 * rnd(), .6, .25);
  for (let k = 0; k < 9; k++) bubble(d, sr, .01 + .16 * rnd(), 1.6 + 2.2 * rnd(), .16 * rnd(), .1);
  finish(d, sr, .7, 4200);
}

/** リールの回る音。つめが歯車をはじく「ジリリリ」と、軸の回る低い音。くり返し鳴らすので、終わりと始めがつながる */
export function reel(d, sr, rnd, { teeth = 25, tone = 1, body = 1 } = {}) {
  const N = d.length; let y = 0, z = 0;
  for (let k = 0; k < teeth; k++) {
    const i0 = Math.floor((k + .10 * (rnd() - .5)) / teeth * N), force = (k % 2 ? .75 : 1) * (.85 + .3 * rnd()), f = [2350 * tone * (1 + .03 * rnd()), 3720 * tone * (1 + .03 * rnd()), 640 * (1 + .04 * rnd())];
    for (let i = 0; i < sr * .035; i++) { const t = i / sr, at = (i0 + i + N) % N; d[at] += force * (.30 * Math.sin(TAU * f[0] * t) * Math.exp(-t / .0030) + .16 * Math.sin(TAU * f[1] * t) * Math.exp(-t / .0020) + body * .34 * Math.sin(TAU * f[2] * t) * Math.exp(-t / .0075) + .30 * (rnd() * 2 - 1) * Math.exp(-t / .0014)) * Math.min(1, t / .0004); }
  }
  for (let i = 0; i < N; i++) { y += ((rnd() * 2 - 1) - y) * .055; z += (y - z) * .012; d[i] += (y - z) * .16 * body * (.7 + .3 * Math.sin(TAU * i / N * 3)) * Math.min(1, i / 400, (N - i) / 400); }
  let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < N; i++) d[i] *= .7 / top;
}
