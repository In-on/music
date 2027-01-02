import * as THREE from 'three';

// デザイン案。決まったら src へ移して、ゲームで使う。
// とくべつ大きな魚の、頭の上の王冠。中央で光る玉が、ふわりと浮く。半径 1、底が y = 0
const TAU = Math.PI * 2, geo = (pos, index) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g; };
/** 王冠の輪。top(a) は角度ごとの高さ、open は上へ行くほど外へひらく量。外がわ・ふち・内がわをひと続きに作る */
function wall(top, open, thick = .07, N = 240, M = 14) {
  const pos = [], col = [], index = [], ring = []; for (let j = 0; j <= M; j++) ring.push([j / M, 0]); ring.push([1.0, .35], [1.0, .65]); for (let j = M; j >= 0; j--) ring.push([j / M, 1]);
  for (let i = 0; i <= N; i++) { const a = i / N * TAU, h = top(a); for (const [v, s] of ring) { const y = h * v + (v === 1 && s > 0 && s < 1 ? .018 : 0), r = 1 + open * y * y - thick * s; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); const k = .62 + .75 * (.5 + .5 * Math.sin(a * 6 + y * 2.2 + .6)) ** 3 + .30 * v * v; col.push(k * 1.05, k, k * .9); } }
  const L = ring.length; for (let i = 0; i < N; i++) for (let j = 0; j < L - 1; j++) { const p = i * L + j, q = p + L; index.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = geo(pos, index); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;      // 金のみがき筋。光る所と沈む所をつける
}
const tube = (R, r, y) => new THREE.TorusGeometry(R, r, 14, 96).rotateX(Math.PI / 2).translate(0, y, 0);
/** なだらかな、とんがり。n 本。tall と low は高さ、k が大きいほど細い */
const points = (n, low, tall, k, mid = 0) => (a) => { const c = .5 + .5 * Math.cos(a * n), d = .5 - .5 * Math.cos(a * n); return low + (tall - low) * c ** k + mid * d ** (k * 1.5); };
function glowMap(rays) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), n = c.width = c.height = 256, l = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [k, a] of [[0, 1], [.12, .85], [.28, .48], [.58, .13], [1, 0]]) l.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = l; g.fillRect(0, 0, n, n);
  if (rays) { g.globalCompositeOperation = 'lighter'; for (const [a, len, w] of [[0, 126, 5], [Math.PI / 2, 126, 5], [Math.PI / 4, 62, 3.5], [-Math.PI / 4, 62, 3.5]]) { g.save(); g.translate(128, 128); g.rotate(a); const q = g.createLinearGradient(-len, 0, len, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, 'rgba(255,255,255,.95)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -w, len, 0); g.quadraticCurveTo(0, w, -len, 0); g.fill(); g.restore(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const LOOKS = {
  A: { name: '王道', light: '#ffc21f', core: '#fffbe0', edge: '#ffa200' },
  B: { name: '光の玉', light: '#19b8ff', core: '#ffffff', edge: '#1fb4ff' },
  C: { name: '音楽', light: '#ff5fb0', core: '#ffe3f1', edge: '#ff3d9e' },
};

export class Crown {
  constructor(look = 'A') {
    const L = LOOKS[look], root = this.root = new THREE.Group(), mat = (o) => new THREE.MeshPhysicalMaterial(o), add = (g, m, at) => { const o = new THREE.Mesh(g, m); if (at) o.position.set(...at); root.add(o); return o; };
    const gold = mat({ color: '#ffb020', metalness: .95, roughness: .2, envMapIntensity: 1.9, clearcoat: .5, clearcoatRoughness: .08, emissive: '#8a3c00', emissiveIntensity: .22, vertexColors: true, side: THREE.DoubleSide }), pale = mat({ color: '#ffc24a', metalness: .95, roughness: .14, envMapIntensity: 2, clearcoat: .5, emissive: '#8a4300', emissiveIntensity: .28 }), pearl = mat({ color: '#fffaf0', roughness: .18, clearcoat: 1, sheen: 1, sheenColor: '#ffd9ec' });
    const gem = (c) => mat({ color: c, roughness: .06, metalness: .1, clearcoat: 1, emissive: c, emissiveIntensity: .35 }), on = (a, y, open) => { const r = 1 + open * y * y; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    let high = .78;
    if (look === 'A') {                            // 5本の山に真珠。帯に赤と青の宝石
      add(wall(points(6, .50, 1.22, 2.1), .20), gold); add(tube(1.0, .075, .04), pale); add(tube(1.03, .05, .36), pale);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; add(new THREE.SphereGeometry(.125, 24, 16), pearl, on(a, 1.31, .20)); const g = add(new THREE.OctahedronGeometry(.115, 1), gem(i % 2 ? '#2f6bff' : '#ff2e4d'), on(a, .2, .2)); g.scale.set(1, 1.1, 1); }
    } else if (look === 'B') {                     // 花びらのように細くひらく。玉が大きく浮かぶ
      add(wall(points(8, .30, 1.30, 3.2, .30), .30, .055), gold); add(tube(1.0, .06, .03), pale); add(tube(1.02, .035, .22), pale); high = .98;
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(new THREE.OctahedronGeometry(.10, 0), gem('#8fe6ff'), on(a, 1.40, .30)).scale.set(.75, 1.5, .75); add(new THREE.SphereGeometry(.045, 16, 12), pearl, on(a + TAU / 16, .66, .30)); }
    } else {                                       // 帯が鍵盤。山の先は小さな音符の玉
      add(wall(() => .44, .0, .09), mat({ color: '#fffdf6', roughness: .22, clearcoat: 1 })); const black = mat({ color: '#15131a', roughness: .2, clearcoat: 1 }), seam = new THREE.MeshStandardMaterial({ color: '#b9b2a6', roughness: .6 });
      for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; const s = add(new THREE.BoxGeometry(.012, .40, .01), seam, [Math.sin(a) * 1.0, .22, Math.cos(a) * 1.0]); s.rotation.y = a; if ([0, 1, 3, 4, 5].includes(i % 7)) { const b = add(new THREE.BoxGeometry(.11, .25, .07), black, [Math.sin(a) * 1.01, .31, Math.cos(a) * 1.01]); b.rotation.y = a; } }
      add(tube(1.0, .075, .0), pale); add(tube(1.0, .065, .46), pale); const up = add(wall(points(7, .08, .80, 1.7), .22), gold, [0, .46, 0]); up.scale.set(.985, 1, .985); high = 1.02;
      for (let i = 0; i < 7; i++) { const p = on(i / 7 * TAU, .88, .22); add(new THREE.SphereGeometry(.11, 24, 16), i % 2 ? pearl : pale, [p[0], p[1] + .46, p[2]]); }
    }
    // 中央の光
    const light = this.light = new THREE.Group(); light.position.y = this.high = high; root.add(light);
    const hot = new THREE.ShaderMaterial({ uniforms: { inner: { value: new THREE.Color(L.core) }, outer: { value: new THREE.Color(L.edge) } }, side: THREE.DoubleSide, toneMapped: false,   // 中は白く、ふちへ行くほど色が濃い
      vertexShader: 'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4( position, 1. ); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 n, v; uniform vec3 inner, outer; void main() { float k = abs( dot( normalize( n ), normalize( v ) ) ); gl_FragColor = vec4( mix( outer, inner, smoothstep( ${look === 'B' ? '.1, .95' : '.25, 1.'}, k ) ), 1. );\n#include <colorspace_fragment>\n}` }), put = (g, at, r) => { const o = new THREE.Mesh(g, hot); if (at) o.position.set(...at); if (r) o.rotation.z = r; light.add(o); };
    if (look === 'A') put(new THREE.OctahedronGeometry(.36, 0).scale(.85, 1.25, .85)); else if (look === 'B') put(new THREE.SphereGeometry(.36, 32, 24));
    else { put(new THREE.SphereGeometry(.2, 24, 16).scale(1.25, .9, .7), [-.24, -.28, 0], .35); put(new THREE.SphereGeometry(.2, 24, 16).scale(1.25, .9, .7), [.34, -.18, 0], .35); put(new THREE.BoxGeometry(.065, .72, .065), [-.03, .06, 0]); put(new THREE.BoxGeometry(.065, .72, .065), [.55, .16, 0]); put(new THREE.BoxGeometry(.645, .15, .065), [.26, .46, 0], .17); }
    const sprite = (map, size, color, o, blending) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity: o, transparent: true, depthWrite: false, blending, toneMapped: false })); s.scale.setScalar(size); light.add(s); return s; };
    this.halo = sprite(glowMap(false), 2.9, L.light, 1, THREE.NormalBlending); this.star = sprite(glowMap(true), 2.4, '#ffffff', 1, THREE.NormalBlending);
    this.sparks = Array.from({ length: 14 }, (_, i) => { const s = sprite(this.halo.material.map, .1, i % 3 ? L.light : '#ffffff', 1, THREE.NormalBlending); s.userData = { a: i * 2.4, r: .15 + .75 * ((i * .618) % 1), at: (i * .381) % 1 }; return s; });      // 立ちのぼる光の粒
    const lamp = new THREE.PointLight(L.light, 1, 0, 2); this.lamp = lamp; light.add(lamp);
  }
  /** 大きさ。光の強さも合わせる */
  size(r) { this.root.scale.setScalar(r); this.lamp.intensity = 16 * r * r; return this; }
  update(t) { const k = .5 + .5 * Math.sin(t * 2.6); this.light.position.y = this.high + .05 * Math.sin(t * 1.7); this.light.rotation.y = t * .8; this.halo.scale.setScalar(2.6 + .4 * k); this.star.scale.setScalar(2.5 + .7 * k); for (const s of this.sparks) { const u = s.userData, q = (u.at + t * .28) % 1; s.position.set(Math.sin(u.a + q) * u.r * (1 + .4 * q), -.15 + q * 1.5, Math.cos(u.a + q) * u.r); s.scale.setScalar(.26 * Math.sin(Math.PI * q) + .02); } this.star.material.rotation = .12 * Math.sin(t * .9); }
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
