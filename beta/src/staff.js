// 五線譜を絵(SVG)にする
import { room, used } from './mysongs.js';

const NAMES = ['ド', 'ド♯', 'レ', 'レ♯', 'ミ', 'ファ', 'ファ♯', 'ソ', 'ソ♯', 'ラ', 'ラ♯', 'シ'], STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const pc = (n) => ((n % 12) + 12) % 12;
export const nameOf = (n) => NAMES[pc(n)];
export const octaveOf = (n) => Math.floor(n / 12);
/** 五線の上での高さ。真ん中のドが0で、1つ上がるごとに1 */
const height = (n) => STEP[pc(n)] + 7 * octaveOf(n);
const f = (x) => +x.toFixed(1);

/** 音符1つ(和音も)。ys は玉の高さ(px、上が小さい)、sharps はシャープの付く玉、s は線の間隔 */
export function note(x, ys, d, s, up, sharps = []) {
  const top = Math.min(...ys), low = Math.max(...ys), hollow = d >= 2, r = s * .62;
  let g = '';
  ys.forEach((y, i) => {
    // となり合う高さの玉は、重ならないよう横へずらす
    const side = ys.some((z, j) => j < i && Math.abs(z - y) < s * .6) ? r * 1.7 * (up ? 1 : -1) : 0;
    g += `<ellipse cx="${f(x + side)}" cy="${f(y)}" rx="${f(r)}" ry="${f(s * .44)}" transform="rotate(-20 ${f(x + side)} ${f(y)})" ${hollow ? `fill="none" stroke="currentColor" stroke-width="${f(s * .17)}"` : 'fill="currentColor"'}/>`;
    if (sharps[i]) g += `<path d="M${f(x - s * 1.55)} ${f(y - s * .75)}v${f(s * 1.6)}M${f(x - s * 1.15)} ${f(y - s * .85)}v${f(s * 1.6)}M${f(x - s * 1.8)} ${f(y - s * .1)}l${f(s * .9)} ${f(-s * .25)}M${f(x - s * 1.8)} ${f(y + s * .4)}l${f(s * .9)} ${f(-s * .25)}" stroke="currentColor" stroke-width="${f(s * .13)}" fill="none"/>`;
    if (d === .75 || d === 1.5 || d === 3) g += `<circle cx="${f(x + s * 1.15)}" cy="${f(y - s * .2)}" r="${f(s * .17)}" fill="currentColor"/>`;
  });
  if (d >= 4) return g;
  const sx = up ? x + r * .92 : x - r * .92, from = up ? low : top, to = up ? top - s * 2.9 : low + s * 2.9, v = up ? 1 : -1;
  g += `<path d="M${f(sx)} ${f(from)}V${f(to)}" stroke="currentColor" stroke-width="${f(s * .15)}"/>`;
  for (let i = 0; i < (d < .5 ? 2 : d < 1 ? 1 : 0); i++) {
    const y = to + v * i * s * .75;
    g += `<path d="M${f(sx)} ${f(y)}c${f(s * .1)} ${f(v * s * .8)} ${f(s * 1.1)} ${f(v * s * .8)} ${f(s * .75)} ${f(v * s * 2)}c${f(s * .1)} ${f(-v * s * .8)} ${f(-s * .4)} ${f(-v * s * 1)} ${f(-s * .75)} ${f(-v * s * 1.2)}z" fill="currentColor"/>`;
  }
  return g;
}

/** 休符。y は五線の真ん中の線 */
export function rest(x, y, d, s) {
  const dot = d === .75 || d === 1.5 || d === 3 ? `<circle cx="${f(x + s * 1.2)}" cy="${f(y - s * .4)}" r="${f(s * .17)}" fill="currentColor"/>` : '';
  if (d >= 2) return `<rect x="${f(x - s * .7)}" y="${f(d >= 4 ? y - s : y - s * .5)}" width="${f(s * 1.4)}" height="${f(s * .5)}" fill="currentColor"/>${dot}`;
  if (d >= 1) return `<path d="M${f(x - s * .3)} ${f(y - s * 1.4)}l${f(s * .7)} ${f(s * .9)}l${f(-s * .6)} ${f(s * .7)}l${f(s * .6)} ${f(s * .8)}c${f(-s * .9)} ${f(-s * .3)} ${f(-s * 1)} ${f(s * .4)} ${f(-s * .2)} ${f(s * .8)}" fill="none" stroke="currentColor" stroke-width="${f(s * .26)}" stroke-linejoin="round" stroke-linecap="round"/>${dot}`;
  let g = `<path d="M${f(x + s * .5)} ${f(y - s * .7)}L${f(x - s * .1)} ${f(y + s * (d < .5 ? 1.6 : 1.1))}" stroke="currentColor" stroke-width="${f(s * .16)}"/>`;
  for (let i = 0; i < (d < .5 ? 2 : 1); i++) {
    const a = x - s * .35 - i * s * .15, b = y - s * .5 + i * s * .75;
    g += `<circle cx="${f(a)}" cy="${f(b)}" r="${f(s * .25)}" fill="currentColor"/><path d="M${f(a)} ${f(b + s * .15)}q${f(s * .4)} ${f(s * .2)} ${f(s * .75)} ${f(-s * .3)}" fill="none" stroke="currentColor" stroke-width="${f(s * .14)}"/>`;
  }
  return g + dot;
}

/** 15音のボタンの並びを小さくして、曲の順に並べた帯。k は開いている枚 */
export function drawStrip(song, cards, k, W, playing = false) {
  const w = 50, H = 50, fits = Math.max(3, Math.floor(W / w)), total = cards.length + (playing ? 0 : 1), from = Math.max(0, Math.min(k - (fits >> 1), total - fits));
  let g = '';
  for (let i = from; i < Math.min(total, from + fits); i++) {
    const x = (i - from) * w + (W - fits * w) / 2, step = cards[i] && song.pages[cards[i][0]][cards[i][1]];
    g += `<g class="step${i === k ? (playing ? ' playing' : ' picked') : ''}" data-card="${i}"><rect x="${f(x + 1)}" y="1" width="${w - 2}" height="${H - 2}" rx="5"/>`;
    if (!step) g += `<path d="M${f(x + w / 2)} 17v16m-8 -8h16" stroke="currentColor" stroke-width="2.5"/>`;
    else {
      // 小節の区切り
      if (i && cards[i][1] === 0) g += `<path class="ledger" d="M${f(x)} 4V${H - 4}"/>`;
      for (let b = 0; b < 15; b++) { const n = 12 * Math.floor(b / 7) + [0, 2, 4, 5, 7, 9, 11][b % 7], on = step.n.includes(n); g += `<rect class="dot${on ? ` on o${octaveOf(n)}` : ''}" x="${f(x + 6 + b % 5 * 8)}" y="${5 + Math.floor(b / 5) * 9}" width="6.5" height="7" rx="1.5"/>`; }
      g += `<text x="${f(x + w / 2)}" y="${H - 6}">${step.n.length ? '' : '休 '}${{ .25: '16分', .5: '8分', .75: '付点8', 1: '4分', 1.5: '付点4', 2: '2分', 3: '付点2', 4: '全' }[step.d] ?? `${step.d}拍`}</text>`;
    }
    g += '</g>';
  }
  return `<svg class="strip" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}</svg>`;
}

/** 開いているページの五線譜。W と H は描く大きさ(px)。mark は {at: 選んでいる音符, playing: 鳴っている音符} */
export function drawPage(song, page, W, H, { at = null, playing = null } = {}) {
  const steps = song.pages[page], wide = song.layout === 'full', cap = room(song), high = 15.5, low = wide ? -11.5 : -2;
  const s = Math.min(15, (H - 20) / ((high - low) / 2)), y0 = (H - 18 - (high - low) / 2 * s) / 2 + high / 2 * s, Y = (h) => y0 - h * s / 2;
  const left = 10 + s * 4.6, beat = (W - left - 12) / cap, X = (t) => left + t * beat;
  let g = '', t = 0;
  const lines = (from) => { for (let i = 0; i < 5; i++) g += `<path d="M8 ${f(Y(from + i * 2))}H${f(W - 8)}"/>`; };
  g += '<g class="lines">';
  lines(2);
  if (wide) lines(-10);
  const top = Y(10), bottom = Y(wide ? -10 : 2);
  for (const x of [8, X(song.beat), W - 8]) g += `<path d="M${f(x)} ${f(top)}V${f(bottom)}"/>`;
  g += '</g>';
  // ト音記号とヘ音記号
  const k = s * 7 / 104;
  g += `<g transform="translate(${f(10 + s * 1.9)} ${f(Y(4) - 18 * k)}) scale(${k.toFixed(3)})" class="clef"><path d="M4 24C-12 24 -13 4 4 3C24 2 26 32 2 33C-32 33 -32 2 -10 -14C8 -28 14 -36 10 -47C6 -56 -5 -44 -4 -30L9 44C10 57 -8 57 -9 48" stroke-width="7"/><circle cx="-7" cy="47" r="4"/></g>`;
  if (wide) g += `<g transform="translate(${f(10 + s * 1.8)} ${f(Y(-4))}) scale(${f(s / 10)})" class="clef"><path d="M-9 -1C-10 -13 9 -14 9 1C9 14 -2 21 -11 25" stroke-width="3.4"/><circle cx="-6" cy="-1" r="2.6"/><circle cx="15" cy="-5" r="1"/><circle cx="15" cy="5" r="1"/></g>`;
  // 拍の目印
  for (let b = 0; b < cap; b++) g += `<circle class="beat" cx="${f(X(b) + beat * .22)}" cy="${f(H - 3)}" r="${b % song.beat ? 1.6 : 2.6}"/>`;
  const all = steps.map((st, i) => {
    const x = X(t) + Math.min(beat * .22, s * 1.9), hs = st.n.map(height), mid = hs.reduce((a, b) => a + b, 0) / (hs.length || 1), on = i === playing ? ' playing' : i === at ? ' picked' : '';
    let o = `<g class="step${on}" data-i="${i}"><rect x="${f(X(t))}" y="0" width="${f(st.d * beat)}" height="${f(H)}" rx="5"/>`;
    if (st.n.length) {
      // 五線の外の音には、短い線を足す
      const led = new Set();
      for (const h of hs) { if (h === 0) led.add(0); for (let l = 12; l <= h; l += 2) led.add(l); }
      for (const l of led) o += `<path class="ledger" d="M${f(x - s)} ${f(Y(l))}h${f(s * 2)}"/>`;
      o += `<g class="o${octaveOf(st.n.at(-1))}">${note(x, hs.map((h) => Y(h)), st.d, s, wide && mid < 0 ? mid < -6 : mid < 6, st.n.map((n) => NAMES[pc(n)].length > 1 && NAMES[pc(n)].endsWith('♯')))}</g>`;
      o += `<text x="${f(x)}" y="${f(H - 8)}">${nameOf(st.n.at(-1))}${st.n.length > 1 ? `<tspan class="plus">+${st.n.length - 1}</tspan>` : ''}</text>`;
    } else o += rest(x, Y(6), st.d, s);
    t += st.d;
    return o + '</g>';
  }).join('');
  // 次に音が入る所
  if (used(steps) < cap) g += `<rect class="next${at === null && playing === null ? ' here' : ''}" data-end x="${f(X(t))}" y="0" width="${f((cap - t) * beat)}" height="${f(H)}" rx="5"/>${at === null && playing === null ? `<path class="caret" d="M${f(X(t) + 3)} 6V${f(H - 20)}"/>` : ''}`;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}${all}</svg>`;
}
