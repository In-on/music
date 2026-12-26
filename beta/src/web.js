// 採点結果の五角形のグラフと、まわりのきらめき
export const AXES = [['speed', '速度感'], ['feel', '表現力'], ['rhythm', 'リズム感'], ['flow', 'なめらかさ'], ['steady', '安定感']];
const R = 72;
export const at = (i, r) => { const a = (i / AXES.length) * 2 * Math.PI - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r].map((v) => +v.toFixed(1)); };
const ring = (r) => AXES.map((_, i) => at(i, typeof r === 'function' ? r(i) : r).join()).join(' ');

/** svg に、項目ごとの点(0〜100)を結んだグラフを描く */
export function drawWeb(svg, marks) {
  const value = (i) => marks[AXES[i][0]];
  const label = ([key, name], i) => {
    const [x, y] = at(i, R + 15), side = Math.abs(x) < 5 ? 'middle' : x > 0 ? 'start' : 'end';
    return `<text x="${x}" y="${i === 0 ? y - 5 : y}" text-anchor="${side}">${name}<tspan class="v" dx="5">${marks[key]}</tspan></text>`;
  };
  svg.setAttribute('aria-label', AXES.map(([key, name]) => `${name}${marks[key]}点`).join('、'));
  svg.innerHTML = `<defs><radialGradient id="webfill" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}"><stop offset="0" stop-color="#fff3c4" stop-opacity=".25"/><stop offset="1" stop-color="#ffb84d" stop-opacity=".75"/></radialGradient></defs>`
    + [.25, .5, .75, 1].map((k) => `<polygon class="ring" points="${ring(R * k)}"/>`).join('')
    + AXES.map((_, i) => { const [x, y] = at(i, R); return `<line class="ring" x2="${x}" y2="${y}"/>`; }).join('')
    + `<g class="shape"><polygon points="${ring((i) => R * value(i) / 100)}"/>${AXES.map((_, i) => { const [x, y] = at(i, R * value(i) / 100); return `<circle cx="${x}" cy="${y}" r="3.2"/>`; }).join('')}</g>`
    + AXES.map(label).join('');
}

/** 点数が高いほど多くの星をまたたかせる */
export function gleam(box, total) {
  box.replaceChildren(...Array.from({ length: Math.round(10 + total * .35) }, () => {
    const star = document.createElement('i'), size = 9 + Math.random() ** 2 * 20;
    star.style.cssText = `left:${Math.random() * 98}%;top:${Math.random() * 96}%;width:${size}px;height:${size}px;animation-delay:${-Math.random() * 3}s;animation-duration:${1.8 + Math.random() * 2}s`;
    return star;
  }));
}

/** 0 から to まで数え上げる */
export function countUp(el, to, calm) {
  const from = performance.now();
  const tick = (now) => {
    const k = calm ? 1 : Math.min(1, Math.max(0, (now - from) / 1300));
    el.textContent = Math.round(to * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(tick);
  };
  tick(from);
}
