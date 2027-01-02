import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 王冠サイズの魚の、頭の上に浮かぶ王冠。中は空で、光だけがあふれる。半径 1、底が y = 0
const TAU = Math.PI * 2, OPEN = .20, TALL = 1.16, SHORT = .74, DIP = .46, N = 6;
/** 高い山と低い山が、かわりばんこに並ぶ。角度 a でのふちの高さ */
const edge = (a) => { const k = ((a / TAU * N) % 1 + 1) % 1, far = Math.min(k, 1 - k) * 2, t = far < .56 ? 1 - far / .56 : (far - .56) / .44; return DIP + ((far < .56 ? TALL : SHORT) - DIP) * Math.max(0, t) ** 1.08; };
const wide = (y) => 1 + OPEN * y * y, on = (a, y, out = 0) => { const r = wide(y) + out; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
function surface(ring, color) {
  const pos = [], col = [], index = [], n = 300, L = ring.length;
  for (let i = 0; i <= n; i++) { const a = i / n * TAU, h = edge(a); for (const [v, s] of ring) { const y = h * v, r = wide(y) - .07 * s; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); col.push(...color(a, v, y)); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < L - 1; j++) { const p = i * L + j, q = p + L; index.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const steps = (s, m = 12) => Array.from({ length: m + 1 }, (_, j) => [j / m, s]);
const ball = (r, at, n = 16) => new THREE.SphereGeometry(r, n, n * .75).translate(...at), hoop = (r, w, y) => new THREE.TorusGeometry(r, w, 10, 80).rotateX(Math.PI / 2).translate(0, y, 0);
/** 王冠の面にはめた、丸い石。w と h は幅と高さ */
const stone = (a, y, w, h, out) => new THREE.SphereGeometry(1, 18, 12).scale(w, h, .05 + out).rotateY(a).translate(...on(a, y, .005));
function soft(rays) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256; g.translate(128, 128);
  const l = g.createRadialGradient(0, 0, 0, 0, 0, 128); for (const [k, a] of rays ? [[0, 1], [.10, .95], [.22, .35], [.42, 0]] : [[0, .95], [.18, .62], [.42, .24], [.72, .05], [1, 0]]) l.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = l; g.fillRect(-128, -128, 256, 256);
  if (rays) for (let i = 0; i < 18; i++) { const a = i * 2.399, r = [126, 78, 100, 60, 88][i % 5]; g.save(); g.rotate(a); const q = g.createLinearGradient(0, 0, r, 0); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(.4, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -3.2); g.lineTo(r, 0); g.lineTo(0, 3.2); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

let parts = null;                                   // 形と素材は、どの王冠でも同じ物を使う
function make() {
  const gold = (o) => new THREE.MeshStandardMaterial({ color: '#ffbe3a', metalness: 1, roughness: .2, envMapIntensity: 1.7, emissive: '#8a4700', emissiveIntensity: .34, ...o }), gem = (color, k) => new THREE.MeshPhysicalMaterial({ color, roughness: .1, clearcoat: 1, emissive: color, emissiveIntensity: k });
  const turn = (i, n, half = 0) => (i + half) / n * TAU, list = (n, f) => Array.from({ length: n }, (_, i) => f(i)), { sin } = Math;
  const shine = (a, v, y) => { const k = .50 + .95 * (.5 + .5 * sin(a * 5 + y * 2.4 + .6)) ** 3 + .25 * v * v; return [k * 1.05, k, k * .88]; };
  const bright = (a, v) => { const k = .72 + .28 * v; return [1.0, .90 * k + .06, .46 + .28 * (1 - v)]; };
  const frame = [hoop(1.0, .05, .03), hoop(1.015, .045, .33)];
  return {
    meshes: [
      [surface(steps(0), shine), gold({ vertexColors: true })],
      [surface([[1, 0], [1, 1]], () => [1.25, 1.2, 1.05]), gold({ vertexColors: true, side: THREE.DoubleSide })],
      [surface(steps(1).reverse(), bright), new THREE.MeshBasicMaterial({ vertexColors: true })],      // 内がわは、中の光に照らされて明るい
      [mergeGeometries([...frame, ...list(64, (i) => ball(.040, [sin(turn(i, 64)) * 1.045, .03, Math.cos(turn(i, 64)) * 1.045], 6)), ...list(64, (i) => ball(.034, [sin(turn(i, 64)) * 1.06, .33, Math.cos(turn(i, 64)) * 1.06], 6)),
        ...list(N, (i) => ball(.118, on(turn(i, N), TALL + .07))), ...list(N, (i) => ball(.078, on(turn(i, N, .5), SHORT + .05))),
        ...list(N, (i) => stone(turn(i, N), .60, .098, .145, -.005)), ...list(N, (i) => stone(turn(i, N), .18, .125, .098, -.005)), ...list(N, (i) => stone(turn(i, N, .5), .50, .066, .066, -.005))]), gold({ color: '#ffd873', roughness: .16 })],
      [mergeGeometries(list(N, (i) => stone(turn(i, N), .60, .075, .12, .03))), gem('#1c46ff', .35)],
      [mergeGeometries([...list(N, (i) => stone(turn(i, N), .18, .10, .076, .03)), ...list(N, (i) => stone(turn(i, N, .5), .50, .046, .046, .025))]), gem('#f0142c', .35)],
      [mergeGeometries(list(N, (i) => stone(turn(i, N, .5), .18, .078, .078, .035))), gem('#fff6e6', .12)],
    ], halo: soft(false), rays: soft(true),
  };
}

export class Crown {
  constructor() {
    parts ??= make(); this.t = 0; this.root = new THREE.Group(); this.body = new THREE.Group(); this.light = new THREE.Group(); this.root.add(this.body, this.light);
    for (const [g, m] of parts.meshes) this.body.add(new THREE.Mesh(g, m));
    const sprite = (map, color, size, y = .5) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.position.y = y; s.scale.setScalar(size); this.light.add(s); return s; };
    this.halo = sprite(parts.halo, '#ffd257', 3.6, .85); this.rays = sprite(parts.rays, '#ffe48a', 3.2, .80); this.heart = sprite(parts.halo, '#fffdf0', 1.8, .78);
    this.halo.renderOrder = 4; this.rays.renderOrder = 5; this.heart.renderOrder = 6;      // まん中が、いちばん白く光る
    this.sparks = Array.from({ length: 12 }, (_, i) => Object.assign(sprite(parts.halo, i % 3 ? '#ffd45c' : '#fffbe6', .1), { userData: { a: i * 2.4, r: .15 + .8 * ((i * .618) % 1), at: (i * .381) % 1 } }));
  }
  /** s は seat() の答え。魚の頭の上に置く */
  put(s) { this.root.position.set(s.x, s.y, 0); this.root.rotation.z = s.tilt; this.root.scale.setScalar(s.r); return this; }
  update(dt) {
    const t = this.t += dt, k = .5 + .5 * Math.sin(t * 2.6); this.halo.scale.setScalar(3.5 + .5 * k); this.rays.scale.setScalar(3.0 + .8 * k); this.rays.material.rotation = t * .22; this.heart.scale.setScalar(1.7 + .3 * k);
    for (const s of this.sparks) { const u = s.userData, q = (u.at + t * .26) % 1; s.position.set(Math.sin(u.a + q) * u.r * (1 + .4 * q), .3 + q * 1.75, Math.cos(u.a + q) * u.r); s.scale.setScalar(.24 * Math.sin(Math.PI * q) + .01); }
  }
}

/** 魚の頭の上の、王冠の置き場所。root は長さ 1、頭が +x。大きさは頭の太さに合わせ、体にふれない高さに浮かせる */
const AT = { tatsunootoshigo: .25 }, SIZE = { tatsunootoshigo: .046 };                // 頭の位置が、ほかの魚とちがうもの
export function seat(fish, id) {
  fish.updateWorldMatrix(true, true); const at = AT[id] ?? .34, back = fish.matrixWorld.clone().invert(), skins = [], ray = new THREE.Raycaster(); fish.traverse((o) => { if (o.isMesh && !o.userData.surfShadow) skins.push(o); });
  const hit = (x, dir) => { const p = new THREE.Vector3(x, dir * 2, .0005).applyMatrix4(fish.matrixWorld), d = new THREE.Vector3(0, -dir, 0).transformDirection(fish.matrixWorld); ray.set(p, d); const h = ray.intersectObjects(skins, false)[0]; return h ? h.point.clone().applyMatrix4(back).y : null; };
  const y = hit(at, 1); if (y === null) return null;
  const deep = y - hit(at, -1), r = SIZE[id] ?? Math.min(.072, Math.max(.036, deep * .36)), a = hit(at - r, 1) ?? y, b = hit(at + r, 1) ?? y, tilt = Math.max(-.2, Math.min(.2, Math.atan2(b - a, r * 2) * .4)), k = Math.tan(tilt);
  let lift = -9; for (let i = -6; i <= 6; i++) { const x = i / 6 * r * 1.05, h = hit(at + x, 1); if (h !== null) lift = Math.max(lift, h - k * x); }
  return { x: at, y: lift + r * .58, tilt, r, deep };
}
