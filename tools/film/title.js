// 終わりの文字。金色の文字が1つずつ浮かび、左から右へ光が走る
const TEXT = [...'アップデート制作中'], clamp = (x) => Math.min(1, Math.max(0, x)), out = (k) => 1 - (1 - clamp(k)) ** 3, soft = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const layer = document.createElement('canvas');
/** c に、t 秒目の姿を描く。LONG 秒で描き終わる */
export const LONG = 6.2, SHINE = 1.75;
export function title(c, t) {
  const g = c.getContext('2d'), W = c.width, H = c.height, S = H * .145, L = layer, q = L.getContext('2d'); if (L.width !== W) { L.width = W; L.height = H; }
  g.clearRect(0, 0, W, H); q.clearRect(0, 0, W, H); if (t <= 0) return;
  const fade = 1 - soft((t - LONG + 1.0) / .8), wide = S * (1.17 + .035 * t / LONG), y = H / 2, x0 = W / 2 - wide * (TEXT.length - 1) / 2;
  // 文字。金属のように、上から明・暗・明と変わる金色
  const gold = q.createLinearGradient(0, -S * .46, 0, S * .46); for (const [k, v] of [[0, '#fffdf0'], [.28, '#ffe6a0'], [.48, '#e0a33a'], [.53, '#8f5a14'], [.60, '#d99a35'], [.82, '#ffe9a9'], [1, '#b87a22']]) gold.addColorStop(k, v);
  q.font = `900 ${S}px "Yu Mincho Demibold","Yu Mincho","BIZ UDPMincho",serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round';
  TEXT.forEach((ch, i) => {
    const k = (t - i * .11) / .8; if (k <= 0) return; const e = out(k), x = x0 + i * wide;
    q.save(); q.translate(x, y + (1 - e) * S * .16); q.scale(1 + (1 - e) * .5, 1 + (1 - e) * .5); q.globalAlpha = soft(k * 1.3); q.filter = e < .995 ? `blur(${((1 - e) * S * .16).toFixed(2)}px)` : 'none';
    q.strokeStyle = gold; q.lineWidth = S * .035; q.strokeText(ch, 0, 0); q.fillStyle = gold; q.fillText(ch, 0, 0); q.restore();
  });
  // 文字の上だけを走る光
  const run = (t - SHINE) / 1.25, at = x0 - wide * 1.5 + run * (wide * (TEXT.length + 2)); if (run > 0 && run < 1.05) { q.save(); q.globalCompositeOperation = 'source-atop'; q.translate(at, y); q.transform(1, 0, -.35, 1, 0, 0); const b = q.createLinearGradient(-S * .8, 0, S * .8, 0); b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(.5, 'rgba(255,255,255,1)'); b.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = b; q.fillRect(-S * .8, -S, S * 1.6, S * 2); q.restore(); }
  // にじむ光 → 文字の順に重ねる
  const hot = run > 0 && run < 1 ? Math.sin(Math.PI * run) : 0, calm = soft((t - .5) / 1.2); g.save(); g.globalAlpha = fade * (.30 * calm + .25 * hot); g.filter = `blur(${(S * .30).toFixed(1)}px)`; g.drawImage(L, 0, 0); g.globalAlpha = fade * .35 * calm; g.filter = `blur(${(S * .08).toFixed(1)}px)`; g.drawImage(L, 0, 0); g.restore();
  g.save(); g.globalAlpha = fade; g.drawImage(L, 0, 0); g.globalCompositeOperation = 'lighter';
  if (hot > 0) {      // 光の先の、きらめき
    const star = (rx, ry, a) => { g.save(); g.translate(at + S * .12, y - S * .44); g.scale(rx, ry); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(255,246,214,${a})`); r.addColorStop(.25, `rgba(255,214,130,${a * .35})`); r.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); };
    star(S * 3.4, S * .035, hot); star(S * .035, S * .8, hot * .9); star(S * .5, S * .5, hot * .6);
  }
  g.restore();
}
