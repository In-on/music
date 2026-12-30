import * as THREE from 'three';
import { dress } from './nature.js';

// ニジマスの模型と、水の中の魚影。模型は頭が +x、上が +y、鼻先から尾の先までが 1
const LONG = [[0, .012], [.03, .034], [.09, .060], [.2, .092], [.36, .112], [.52, .104], [.7, .074], [.86, .044], [1, .036]];      // [頭からの割合, 高さの半分]
const lerp = (t) => { let i = LONG.findIndex(([a]) => a >= t); if (i < 1) i = 1; const [a, x] = LONG[i - 1], [b, y] = LONG[i], k = (t - a) / (b - a), s = k * k * (3 - 2 * k); return x + (y - x) * (.5 * k + .5 * s); };
const NOSE = .5, BASE = -.35;                                   // 鼻先と、尾びれの付け根

/** 体の模様。横は頭から尾、縦は背中から腹(左右で同じ絵を使う) */
function skin() {
  const W = 1024, H = 256, cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const back = g.createLinearGradient(0, 0, 0, H);
  for (const [k, c] of [[0, '#3f4a24'], [.16, '#5f6c38'], [.32, '#97a072'], [.42, '#c3c5a8'], [.60, '#d9d8c8'], [.78, '#efece0'], [1, '#faf7ee']]) back.addColorStop(k, c);
  g.fillStyle = back; g.fillRect(0, 0, W, H);
  // うろこ
  g.lineWidth = 1;
  for (let x = 190; x < W; x += 9) for (let y = 4; y < H * .92; y += 9) { g.strokeStyle = `rgba(255,255,245,${.10 + .10 * rnd()})`; g.beginPath(); g.arc(x + (y / 9 % 2 | 0) * 4.5, y, 5, -1.3, 1.3); g.stroke(); g.strokeStyle = 'rgba(40,48,24,.10)'; g.beginPath(); g.arc(x + 1.5 + (y / 9 % 2 | 0) * 4.5, y, 5, -1.3, 1.3); g.stroke(); }
  // 虹色の帯
  const band = g.createLinearGradient(0, H * .33, 0, H * .66);
  for (const [k, a] of [[0, 0], [.35, .62], [.55, .72], [1, 0]]) band.addColorStop(k, `rgba(214,72,96,${a})`);
  g.fillStyle = band; { const fade = document.createElement('canvas'), q = fade.getContext('2d'); fade.width = W; fade.height = H; q.fillStyle = band; q.fillRect(0, H * .33, W, H * .33); const side = q.createLinearGradient(70, 0, 260, 0); side.addColorStop(0, 'rgba(0,0,0,0)'); side.addColorStop(1, '#000'); q.globalCompositeOperation = 'destination-in'; q.fillStyle = side; q.fillRect(0, 0, W, H); g.drawImage(fade, 0, 0); }
  const sheen = g.createLinearGradient(0, H * .28, 0, H * .42); sheen.addColorStop(0, 'rgba(120,190,190,0)'); sheen.addColorStop(.5, 'rgba(140,205,205,.30)'); sheen.addColorStop(1, 'rgba(120,190,190,0)'); g.fillStyle = sheen; g.fillRect(200, H * .28, W, H * .14);
  // 黒い点
  g.fillStyle = 'rgba(24,26,16,.85)';
  for (let k = 0; k < 330; k++) { const x = 60 + rnd() * (W - 70), y = rnd() ** 1.35 * H * .60, r = 1.6 + rnd() * 2.6; if (x < 200 && y > H * .3) continue; g.beginPath(); g.ellipse(x, y, r * 1.15, r, 0, 0, 7); g.fill(); }
  // 頭。えらぶた、ほお、口
  const cheek = g.createRadialGradient(150, H * .52, 5, 150, H * .52, 62); cheek.addColorStop(0, 'rgba(222,96,110,.65)'); cheek.addColorStop(1, 'rgba(222,96,110,0)'); g.fillStyle = cheek; g.fillRect(80, 60, 150, 150);
  g.strokeStyle = 'rgba(44,40,24,.60)'; g.lineWidth = 5; g.beginPath(); g.moveTo(172, H * .20); g.quadraticCurveTo(214, H * .52, 160, H * .90); g.stroke();
  g.strokeStyle = 'rgba(255,255,240,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(166, H * .22); g.quadraticCurveTo(206, H * .52, 154, H * .88); g.stroke();
  g.strokeStyle = 'rgba(48,36,24,.85)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, H * .60); g.quadraticCurveTo(40, H * .62, 74, H * .72); g.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Trout {
  constructor() {
    this.root = new THREE.Group();
    const N = 30, M = 18, pos = [], uv = [], index = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const t = (i / N) ** 1.15, a = j / M * Math.PI * 2, h = lerp(t), up = Math.cos(a), side = Math.sin(a);
      pos.push(NOSE + (BASE - NOSE) * t, up * h * (up < 0 ? 1.04 : .96) - .006 * (1 - t), Math.sign(side) * Math.abs(side) ** .86 * h * (.60 - .36 * Math.max(0, t - .55) / .45));
      uv.push(t, 1 - Math.abs(j / M * 2 - 1));
      if (i && j) { const b = i * (M + 1) + j, c = b - M - 1; index.push(c - 1, b - 1, b, c - 1, b, c); }
    }
    const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(uv.map((v, i) => (i % 2 ? 1 - v : v)), 2)); body.setIndex(index); body.computeVertexNormals();
    // 背の合わせ目で、面の向きをそろえる
    const n = body.attributes.normal; for (let i = 0; i <= N; i++) { const a = i * (M + 1), b = a + M, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), l = Math.hypot(x, y) || 1; n.setXYZ(a, x / l, y / l, 0); n.setXYZ(b, x / l, y / l, 0); }
    // ひれ。[ふちの点の並び, 根もとの色, 先の色]
    const fp = [], fc = [], fi = [], fin = (rough, root, tip, lean = 0, at = 0, m = 1) => {
      const pts = [];                                 // ふちをなめらかにする
      for (let i = 0; i < rough.length - 1; i++) { const P = [rough[Math.max(0, i - 1)], rough[i], rough[i + 1], rough[Math.min(rough.length - 1, i + 2)]]; for (let q = 0; q < 5; q++) { const t = q / 5; pts.push([0, 1].map((n) => .5 * (2 * P[1][n] + (P[2][n] - P[0][n]) * t + (2 * P[0][n] - 5 * P[1][n] + 4 * P[2][n] - P[3][n]) * t * t + (3 * P[1][n] - P[0][n] - 3 * P[2][n] + P[3][n]) * t ** 3))); } }
      pts.push(rough.at(-1));
      const b = fp.length / 3, [a, z] = [pts[0], pts.at(-1)], mid = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], far = Math.max(...pts.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1])));
      const add = (p, k) => { fp.push(p[0], p[1], m * (at + lean * Math.abs(p[1] - mid[1]))); for (let q = 0; q < 3; q++) fc.push((root[q] + (tip[q] - root[q]) * k) * (.90 + .20 * ((fp.length / 3 >> 1) % 2))); };
      add(mid, 0); for (const p of pts) add(p, Math.hypot(p[0] - mid[0], p[1] - mid[1]) / far);
      for (let k = 1; k < pts.length; k++) fi.push(b, b + k, b + k + 1);
    };
    const olive = [.20, .22, .09], pale = [.55, .55, .32], rose = [.60, .24, .16], cream = [.80, .52, .36];
    fin([[.10, .088], [.075, .145], [.045, .168], [.015, .160], [-.02, .135], [-.055, .112], [-.065, .078]], olive, pale);
    fin([[-.225, .040], [-.243, .066], [-.268, .070], [-.265, .032]], olive, pale);
    fin([[-.335, .036], [-.40, .085], [-.485, .140], [-.50, .128], [-.468, .060], [-.455, 0], [-.468, -.060], [-.50, -.128], [-.485, -.140], [-.40, -.085], [-.335, -.036]], olive, pale);
    fin([[-.155, -.068], [-.185, -.125], [-.215, -.130], [-.235, -.095], [-.255, -.050]], rose, cream);
    for (const m of [1, -1]) { fin([[.02, -.098], [-.01, -.145], [-.045, -.155], [-.055, -.125], [-.045, -.092]], rose, cream, .35, .022, m); fin([[.295, -.052], [.25, -.098], [.195, -.112], [.18, -.090], [.255, -.040]], rose, cream, .75, .050, m); }
    const fins = new THREE.BufferGeometry(); fins.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fins.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); fins.setIndex(fi); fins.computeVertexNormals();
    this.meshes = [new THREE.Mesh(body, dress(new THREE.MeshStandardMaterial({ map: skin(), roughness: .34, metalness: .12 }))), new THREE.Mesh(fins, dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide })))];
    const ball = new THREE.SphereGeometry(1, 14, 10), eye = (r, x, y, z, color, rough) => { for (const m of [1, -1]) { const o = new THREE.Mesh(ball, dress(new THREE.MeshStandardMaterial({ color, roughness: rough }))); o.scale.set(r, r, r * .5); o.position.set(x, y, m * z); this.root.add(o); } };
    eye(.0185, .410, .016, .0355, 0xd8b04a, .3); eye(.0125, .412, .016, .0405, 0x0a0a0c, .08); eye(.0035, .417, .022, .0460, 0xffffff, .2);
    this.rest = this.meshes.map((m) => Float32Array.from(m.geometry.attributes.position.array));
    for (const m of this.meshes) { m.frustumCulled = false; this.root.add(m); }
    this.root.visible = false; this.time = 0;
  }

  /** 体をくねらせる。force は曲がりの大きさ、speed は速さ */
  swim(dt, force, speed) {
    this.time += dt * speed;
    this.meshes.forEach((m, i) => {
      const a = m.geometry.attributes.position, p = this.rest[i];
      for (let k = 0; k < p.length; k += 3) { const back = Math.max(0, .34 - p[k]); a.array[k + 2] = p[k + 2] + force * back * (.35 + back) * Math.sin(this.time + p[k] * 5); }
      a.needsUpdate = true;
    });
  }
}

/** 魚影の形。上から見た、丸っこい魚。[名前, 体の点(頭から尾への割合, 横幅の半分), 尾びれ, 胸びれ]。横幅 1 が、絵の縦の半分 */
export const SHADES = [
  ['たまご', [[.97, 0], [.93, .30], [.82, .56], [.66, .68], [.50, .60], [.36, .36], [.25, .15], [.20, .10]], [[.24, .08], [.13, .30], [.04, .40], [.07, .16], [.09, 0]], null],
  ['しずく', [[.97, 0], [.94, .24], [.85, .45], [.71, .53], [.54, .46], [.38, .28], [.26, .12], [.21, .08]], [[.24, .07], [.14, .24], [.05, .36], [.09, .14], [.12, 0]], [.68, .46, .52, .80, .54, .40]],
  ['ふっくら', [[.96, 0], [.94, .34], [.86, .56], [.72, .64], [.54, .60], [.38, .42], [.27, .20], [.22, .11]], [[.26, .09], [.15, .26], [.07, .30], [.04, .18], [.03, 0]], [.72, .56, .56, .94, .55, .52]],
  ['ひらひら', [[.97, 0], [.94, .22], [.87, .37], [.75, .43], [.61, .37], [.49, .23], [.42, .13], [.38, .09]], [[.41, .08], [.27, .34], [.10, .62], [.03, .56], [.02, 0]], [.74, .38, .62, .66, .62, .32]],
  ['まんまる', [[.95, 0], [.93, .40], [.84, .68], [.69, .82], [.52, .76], [.38, .50], [.29, .22], [.25, .11]], [[.28, .10], [.18, .26], [.10, .30], [.09, .12], [.10, 0]], [.66, .74, .52, .98, .50, .66]],
];
const TW = 256, TH = 160;
/** 影の絵を、縦に並べて1枚にする。ふちは水の中のようにぼかす */
function sheet() {
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), n = SHADES.length, a = new Float32Array(TW * TH * n); cv.width = TW; cv.height = TH;
  const out = new Uint8Array(TW * TH * n * 4), X = (x) => x * TW, Y = (y) => TH / 2 + y * TH * .42;
  const round = (pts) => { const both = [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [x, -y])]; if (pts.at(-1)[1]) both.splice(pts.length, 0, [pts.at(-1)[0], -pts.at(-1)[1]]); g.beginPath(); both.forEach((p, i) => { const q = both[(i + 1) % both.length], mx = X((p[0] + q[0]) / 2), my = Y((p[1] + q[1]) / 2); if (i) g.quadraticCurveTo(X(p[0]), Y(p[1]), mx, my); else g.moveTo(mx, my); }); g.quadraticCurveTo(X(both[0][0]), Y(both[0][1]), X((both[0][0] + both[1][0]) / 2), Y((both[0][1] + both[1][1]) / 2)); g.fill(); };
  SHADES.forEach(([, body, tail, fin], k) => {
    g.clearRect(0, 0, TW, TH); g.fillStyle = 'rgba(0,0,0,.72)'; round(tail); if (fin) for (const m of [1, -1]) { g.beginPath(); g.moveTo(X(fin[0]), Y(m * fin[1])); g.quadraticCurveTo(X((fin[0] + fin[2]) / 2 + .02), Y(m * fin[3]), X(fin[2]), Y(m * fin[3])); g.quadraticCurveTo(X(fin[2] - .03), Y(m * (fin[3] + fin[5]) / 2), X(fin[4]), Y(m * fin[5])); g.fill(); }
    g.fillStyle = '#000'; round(body);
    const d = g.getImageData(0, 0, TW, TH).data; let p = Float32Array.from({ length: TW * TH }, (_, i) => d[i * 4 + 3]);
    for (let pass = 0; pass < 3; pass++) for (const [step, lim, line] of [[1, TW, TH], [TW, TH, TW]]) { const q = new Float32Array(TW * TH), R = 3; for (let l = 0; l < line; l++) { const o = l * (step === 1 ? TW : 1); let s = 0; for (let i = -R; i < lim; i++) { s += i + R < lim ? p[o + (i + R) * step] : 0; if (i - R - 1 >= 0) s -= p[o + (i - R - 1) * step]; if (i >= 0) q[o + i * step] = s / (2 * R + 1); } } p = q; }
    a.set(p, k * TW * TH);
  });
  for (let i = 0; i < a.length; i++) out[i * 4 + 3] = a[i];
  const t = new THREE.DataTexture(out, TW, TH * n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** 水の中の魚の影。頭が +x、長さ 1。name は SHADES の名前 */
export function shade(name) {
  const g = new THREE.PlaneGeometry(1, TH / TW, 18, 1).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: sheet() }, shape: { value: Math.max(0, SHADES.findIndex(([n]) => n === name)) }, wag: { value: 0 }, dark: { value: .4 } },
    vertexShader: 'varying vec2 vAt; uniform float wag; void main() { vAt = uv; vec3 p = position; p.z += sin( wag + uv.x * 4.2 ) * .085 * pow( 1. - uv.x, 1.6 ); gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }',
    fragmentShader: `varying vec2 vAt; uniform sampler2D map; uniform float shape, dark;
      void main() { float a = texture2D( map, vec2( vAt.x, ( clamp( vAt.y, .01, .99 ) + shape ) / ${SHADES.length}. ) ).a; if ( a < .01 ) discard; gl_FragColor = vec4( .012, .05, .055, a * dark ); }` }));
  m.renderOrder = 2; m.frustumCulled = false;
  return m;
}
