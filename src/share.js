// 採点結果を1枚の画像にして、X に投稿する画面を開く
import { AXES, at } from './web.js';

export const SITE = 'https://in-on.github.io/music/';
const W = 1200, H = 675, FONT = '"Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif';

/** back は背景にする今の画面の canvas。戻り値は 1200×675 の PNG */
export function scoreCard({ title, marks, back }) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;
  c.fillStyle = '#1a0a08';
  c.fillRect(0, 0, W, H);
  if (back?.width) {
    const k = Math.max(W / back.width, H / back.height);
    c.drawImage(back, (W - back.width * k) / 2, (H - back.height * k) / 2, back.width * k, back.height * k);
  }
  c.fillStyle = 'rgb(20 8 6 / .45)';
  c.fillRect(0, 0, W, H);
  // 額縁
  const deep = c.createRadialGradient(840, 270, 20, 840, 270, 760);
  deep.addColorStop(0, 'rgb(112 44 30 / .93)');
  deep.addColorStop(.5, 'rgb(54 18 14 / .93)');
  deep.addColorStop(1, 'rgb(26 10 8 / .95)');
  const frame = (inset, r) => { c.beginPath(); c.roundRect(inset, inset, W - inset * 2, H - inset * 2, r); };
  frame(36, 26);
  c.fillStyle = deep;
  c.fill();
  c.strokeStyle = '#d9a85c';
  c.lineWidth = 3;
  c.stroke();
  frame(26, 34);
  c.lineWidth = 1.5;
  c.stroke();

  const text = (s, x, y, size, color, align = 'center', max) => {
    c.font = `700 ${size}px ${FONT}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(s, x, y, max);
  };
  const glow = (n, color = 'rgb(255 190 80 / .8)') => { c.shadowBlur = n; c.shadowColor = color; };
  text(`✦ ${title} ✦`, 320, 112, 36, '#ffe9bd', 'center', 500);
  const gold = c.createLinearGradient(150, 160, 480, 330);
  for (const [k, v] of [[0, '#f3b14a'], [.4, '#ffe9b0'], [.52, '#fff'], [.64, '#ffe9b0'], [1, '#f3b14a']]) gold.addColorStop(k, v);
  glow(34);
  text(marks.total, 300, 240, 186, gold);
  const wide = c.measureText(marks.total).width;
  text('点', 300 + wide / 2 + 36, 290, 50, '#ffd98a');
  glow(0);
  const wrap = [];
  c.font = `700 25px ${FONT}`;
  for (const w of marks.words) {
    let line = '';
    for (const ch of w) { if (c.measureText(line + ch).width > 500 && ch !== '。') { wrap.push(line); line = ''; } line += ch; }
    wrap.push(line);
  }
  wrap.forEach((w, i) => text(w, 78, 378 + i * 38, 25, i ? '#fff4e0' : '#ffd98a', 'left'));

  // 五角形のグラフ
  c.save();
  c.translate(850, 318);
  const R = 172, path = (r) => { c.beginPath(); AXES.forEach((_, i) => c.lineTo(...at(i, r(i)))); c.closePath(); };
  c.strokeStyle = 'rgb(255 226 170 / .4)';
  c.lineWidth = 1.5;
  for (const k of [.25, .5, .75, 1]) { path(() => R * k); c.stroke(); }
  AXES.forEach((_, i) => { c.beginPath(); c.moveTo(0, 0); c.lineTo(...at(i, R)); c.stroke(); });
  const fill = c.createRadialGradient(0, 0, 0, 0, 0, R), reach = (i) => R * marks[AXES[i][0]] / 100;
  fill.addColorStop(0, 'rgb(255 243 196 / .3)');
  fill.addColorStop(1, 'rgb(255 184 77 / .78)');
  path(reach);
  c.fillStyle = fill;
  c.fill();
  glow(16);
  c.strokeStyle = '#ffd98a';
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.stroke();
  glow(0);
  AXES.forEach(([key, name], i) => {
    const [x, y] = at(i, reach(i)), [u, w] = at(i, R + 34), v = w > 60 ? w + 14 : w;
    c.beginPath();
    c.arc(x, y, 7, 0, 7);
    c.fillStyle = '#fff8e4';
    c.fill();
    const shift = Math.abs(u) < 5 ? 0 : Math.sign(u) * 26;
    text(name, u + shift, v - 14, 25, '#ffeed0');
    text(marks[key], u + shift, v + 18, 30, '#ffcf70');
  });
  c.restore();

  // きらめき
  for (let i = 0; i < 46; i++) {
    const x = 50 + Math.random() * 1100, y = 50 + Math.random() * 575, s = 5 + Math.random() ** 2 * 20;
    c.globalAlpha = .25 + Math.random() * .6;
    c.fillStyle = '#ffe6a6';
    c.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? s * .14 : s; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.fill();
  }
  c.globalAlpha = 1;
  text('妄想ピアノ', 78, 598, 32, '#ffe9bd', 'left');
  text(SITE.replace(/^https:\/\/|\/$/g, ''), 1122, 598, 26, '#ffcf70', 'right');
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('画像を作れません'))), 'image/png'));
}

export const message = (title, total) => `「${title}」を弾いて${total}点でした！🎹✨\n#妄想ピアノ\n`;

/** X の投稿画面のアドレス。文とゲームのリンクが入った状態で開く。投稿するかどうかは、本人がその画面で決める */
export const postUrl = (title, total) => `https://x.com/intent/post?text=${encodeURIComponent(message(title, total))}&url=${encodeURIComponent(SITE)}`;

/**
 * X の画面へは画像を直接渡せないので、貼り付けられるようコピーしておく。戻り値は画面に出す案内。
 * X を開くのは本物のリンクに任せる。画像を待ってから開くと、スマホでは勝手に開く窓とみなされて止められる
 */
export async function copyCard({ blob, phone }) {
  if (!blob) return '';
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return phone ? 'スコア画像をコピーしました。Xの文字を書く所を長押しして「ペースト」で付けられます' : 'スコア画像をコピーしました。Xの投稿画面で貼り付け(Ctrl+V)してください';
  } catch {
    if (phone) return !canSend(blob) ? '' : '画像も付けたいときは「画像を共有」から X を選んでください';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'score.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return 'スコア画像を保存しました。Xの投稿画面で画像を選んで付けてください';
  }
}

const file = (blob) => new File([blob], 'score.png', { type: 'image/png' });
/** 共有の一覧に画像を渡せる機種か */
export const canSend = (blob) => !!navigator.canShare?.({ files: [file(blob)] });
/** 共有の一覧を開く。X などを選ぶと、画像と文が入った状態になる */
export async function sendCard({ title, total, blob }) {
  try { await navigator.share({ files: [file(blob)], text: message(title, total) + SITE }); return ''; } catch (e) { return e.name === 'AbortError' ? '' : '共有を開けませんでした。もう一度押してください'; }
}
