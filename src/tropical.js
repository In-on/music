import * as THREE from 'three';
import { ASSETS } from './site.js';

// グッピー(オス)とネオンテトラ。頭が +x、上が +y。鼻先から尾の付け根までが 1 で、体の真ん中が原点。
// 絵は tools/fish-skin.py で作る。体のくねり・ひれのゆれは、頂点シェーダーで動かす
const KINDS = {
  guppy: {
    // [鼻先からの割合, 背の高さ, 腹の高さ, 横幅の半分]
    body: [[0, .034, .020, .010], [.008, .046, .008, .027], [.03, .058, -.012, .042], [.07, .069, -.038, .055], [.13, .074, -.060, .063], [.21, .088, -.090, .073], [.31, .101, -.116, .077], [.41, .106, -.120, .073], [.52, .102, -.102, .062], [.64, .089, -.080, .048], [.76, .076, -.067, .036], [.88, .068, -.061, .026], [1, .066, -.060, .017]],
    eye: { at: [.112, .032], r: .035, iris: '#e3cf86', iris2: '#8f9a80', pupil: .58 },
    fins: [
      { kind: 1, map: 'guppy_tail', root: [[.975, .060], [.99, .03], [.995, 0], [.99, -.03], [.975, -.056]], tip: [[1.50, .47], [1.66, .30], [1.73, .02], [1.65, -.28], [1.47, -.45]], swell: .05, wave: 1, n: [44, 30] },
      { kind: 2, map: 'guppy_dorsal', root: [[.72, .078], [.665, .085], [.60, .092]], tip: [[1.16, .115], [1.10, .24], [.80, .285]], swell: .05, wave: .8, n: [18, 24] },
      { kind: 4, map: 'fin_clear', root: [[.565, -.088], [.60, -.084]], tip: [[.735, -.150], [.745, -.128]], swell: .0, wave: .25, n: [6, 10], tint: '#e8c79a' },
      { kind: 4, map: 'fin_clear', root: [[.425, -.112], [.455, -.108]], tip: [[.515, -.180], [.560, -.140]], swell: .01, wave: .3, n: [8, 10], pair: .018, lean: .35 },
      { kind: 3, map: 'fin_clear', root: [[.262, -.012], [.268, -.034], [.262, -.056]], tip: [[.385, .030], [.420, -.045], [.365, -.112]], swell: .01, wave: .3, n: [16, 12], pair: .079, lean: .60 },
    ],
    wave: { amp: .050, k: 5.0, lag: 2.6 },
  },
  neon: {
    body: [[0, .012, -.018, .014], [.008, .036, -.036, .032], [.03, .061, -.055, .049], [.07, .083, -.072, .062], [.13, .096, -.086, .069], [.21, .121, -.110, .078], [.31, .138, -.129, .081], [.41, .142, -.134, .076], [.52, .132, -.125, .064], [.64, .112, -.102, .050], [.76, .087, -.074, .037], [.88, .064, -.055, .025], [1, .056, -.050, .015]],
    eye: { at: [.128, .018], r: .047, iris: '#5fd6ea', iris2: '#b9c4b4', pupil: .55 },
    fins: [
      { kind: 1, map: 'fin_clear', root: [[.975, .050], [.99, .02], [.995, 0], [.99, -.02], [.975, -.046]], tip: [[1.265, .205], [1.205, .105], [1.135, 0], [1.205, -.105], [1.265, -.205]], swell: .02, wave: .35, n: [40, 18] },
      { kind: 2, map: 'fin_clear', root: [[.595, .116], [.53, .128], [.465, .136]], tip: [[.700, .175], [.675, .265], [.575, .305]], swell: .015, wave: .35, n: [18, 14] },
      { kind: 2, map: 'fin_clear', root: [[.865, .062], [.835, .068]], tip: [[.915, .084], [.895, .104]], swell: .004, wave: .1, n: [6, 6] },
      { kind: 2, map: 'fin_clear', root: [[.63, -.100], [.73, -.079], [.85, -.056]], tip: [[.715, -.218], [.800, -.150], [.920, -.092]], swell: .0, wave: .35, n: [24, 12] },
      { kind: 4, map: 'fin_clear', root: [[.435, -.128], [.480, -.126]], tip: [[.550, -.215], [.590, -.170]], swell: .01, wave: .3, n: [10, 10], pair: .026, lean: .4 },
      { kind: 3, map: 'fin_clear', root: [[.262, -.040], [.268, -.058], [.262, -.074]], tip: [[.385, -.020], [.410, -.080], [.360, -.130]], swell: .01, wave: .3, n: [16, 12], pair: .083, lean: .6 },
    ],
    wave: { amp: .055, k: 4.6, lag: 1.4 },
  },
};

/** なめらかにつなぐ(行きすぎない3次曲線) */
function smooth(rows, col) {
  const x = rows.map((r) => r[0]), y = rows.map((r) => r[col]), n = x.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (t) => { let i = 0; while (i < n - 2 && t > x[i + 1]) i++; const h = x[i + 1] - x[i], s = (t - x[i]) / h, q = s * s, c = q * s; return y[i] * (2 * c - 3 * q + 1) + h * m[i] * (c - 2 * q + s) + y[i + 1] * (3 * q - 2 * c) + h * m[i + 1] * (c - q); };
}
const curve = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal'), l = pts.length === 2; return (s) => (l ? c.points[0].clone().lerp(c.points[1], s) : c.getPoint(s)); };
const geo = (pos, uv, fin, index) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('fin', new THREE.Float32BufferAttribute(fin, 4)); g.setIndex(index); g.computeVertexNormals(); return g; };

/** 体。輪切りを並べて筒にする。鼻先と尾の付け根は丸く閉じる */
function trunk(kind) {
  const N = 90, M = 56, up = smooth(kind.body, 1), low = smooth(kind.body, 2), wide = smooth(kind.body, 3), pos = [], uv = [], fin = [], index = [];
  for (let i = 0; i <= N + 1; i++) for (let j = 0; j <= M; j++) {
    const t = i > N ? 1.006 : (i / N) ** 1.35, q = Math.min(1, t), a = j / M * Math.PI * 2, k = i === 0 ? .25 : i > N ? .05 : 1, top = up(q), bot = low(q), mid = (top + bot) / 2, c = Math.cos(a), s = Math.sin(a);
    pos.push(.5 - t, mid + (top - bot) / 2 * c * k, Math.sign(s) * Math.abs(s) ** (1 + .22 * c * c) * wide(q) * k * (1 - .10 * c)); uv.push(q, 1 - Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI); fin.push(0, 0, 0, 0);
    if (i && j) { const b = i * (M + 1) + j, d = b - M - 1; index.push(d - 1, b - 1, b, d - 1, b, d); }
  }
  const g = geo(pos, uv, fin, index), n = g.attributes.normal; for (let i = 0; i <= N + 1; i++) { const a = i * (M + 1), b = a + M, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), l = Math.hypot(x, y) || 1; n.setXYZ(a, x / l, y / l, 0); n.setXYZ(b, x / l, y / l, 0); }
  return { g, side: (t, y) => { const top = up(t), bot = low(t), c = Math.max(-1, Math.min(1, (y - (top + bot) / 2) / ((top - bot) / 2))), s = Math.sqrt(1 - c * c); return s ** (1 + .22 * c * c) * wide(t) * (1 - .10 * c); } };
}
/** ひれ。根もとの線から先の線まで、すじの向きに張る。fin は [先への割合, すじの向きの位置, 種類, 左右] */
function sheet(f, m = 0) {
  const [S, T] = f.n, a = curve(f.root), b = curve(f.tip), pos = [], uv = [], fin = [], index = [];
  for (let i = 0; i <= S; i++) for (let j = 0; j <= T; j++) {
    const s = i / S, t = j / T, p = a(s), q = b(s), x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t, out = f.swell * Math.sin(Math.PI * t) * (s * 2 - 1);
    pos.push(.5 - x, y - out, m * ((f.pair ?? 0) + (f.lean ?? 0) * Math.hypot(q.x - p.x, q.y - p.y) * t)); uv.push(t, 1 - s); fin.push(t, s, f.kind, m);
    if (i && j) { const d = i * (T + 1) + j, c = d - T - 1; index.push(c - 1, d - 1, d, c - 1, d, c); }
  }
  return geo(pos, uv, fin, index);
}

const SWIM = `
  attribute vec4 fin; uniform float uTime, uAmp, uTurn, uFan, uRow; uniform vec3 uWave; uniform float uFlut;
  // 背骨の線。x は頭が +.5、尾の付け根が -.5。頭はほとんど振らず、尾へ行くほど大きく振る
  float spine( float x ) { float b = .5 - x, a = uAmp * ( .10 - .16 * b + .95 * b * b ); a = b > 1. ? uAmp * ( .89 + 1.1 * ( b - 1. ) ) : a; return a * sin( uTime - b * uWave.y - max( 0., b - 1. ) * uWave.z ) + uTurn * ( b - .35 ) * ( b - .35 ) * step( .35, b ); }
  vec3 bent( vec3 p ) {
    float e = .012, at = max( p.x, -.5 - 1.2 ), q = ( spine( at + e ) - spine( at - e ) ) / ( 2. * e ), c = 1. / sqrt( 1. + q * q ), s = q * c;
    return vec3( p.x - p.z * s, p.y, spine( p.x ) + p.z * c );
  }
  vec3 waft( vec3 p ) {
    float t = fin.x, s = fin.y, k = fin.z, m = fin.w; if ( k < .5 ) return p;
    if ( k < 1.5 ) { p.z += uFlut * t * t * ( .055 * sin( uTime * .62 - t * 3.6 + s * 5. ) + .035 * sin( uTime * 1.0 - t * 6. - s * 9. + 1. ) ); p.y += uFlut * .02 * t * sin( uTime * .4 + s * 3. ); p.y *= mix( 1., uFan, t ); }
    else if ( k < 2.5 ) { p.z += uFlut * t * t * .05 * sin( uTime * .7 - t * 4. - s * 3. ); }
    else if ( k < 3.5 ) { float w = sin( uRow + s * 1.3 - t * .8 ); p.z += m * t * ( .030 * w + .012 ); p.x += t * .030 * w; p.y += t * .012 * cos( uRow + s ); }
    else p.z += m * t * .010 * sin( uTime * .5 );
    return p;
  }`;

let art; const load = (name, color) => { art ??= new Map(); if (!art.has(name)) { const t = new THREE.TextureLoader().load(`${ASSETS}fish/${name}.webp?v=1`); t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; art.set(name, t); } return art.get(name); };

export class Tropical {
  constructor(id) {
    const kind = this.kind = KINDS[id]; this.id = id; this.root = new THREE.Group(); this.time = Math.random() * 50; this.row = Math.random() * 9;
    const u = this.u = { uTime: { value: 0 }, uAmp: { value: kind.wave.amp }, uTurn: { value: 0 }, uFan: { value: 1 }, uRow: { value: 0 }, uFlut: { value: 1 }, uWave: { value: new THREE.Vector3(0, kind.wave.k, kind.wave.lag) } };
    const move = (m, more) => { m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SWIM}`)
        .replace('#include <beginnormal_vertex>', `vec3 T1 = normalize( abs( normal.y ) < .9 ? cross( normal, vec3( 0., 1., 0. ) ) : cross( normal, vec3( 1., 0., 0. ) ) ), T2 = cross( normal, T1 ); vec3 P0 = bent( waft( position ) );
          vec3 objectNormal = normalize( cross( bent( waft( position + T1 * .004 ) ) - P0, bent( waft( position + T2 * .004 ) ) - P0 ) );`)
        .replace('#include <begin_vertex>', 'vec3 transformed = P0;');
      more?.(sh);
    }; m.customProgramCacheKey = () => id + (more ? 'b' : 'f'); return m; };
    const { g, side } = trunk(kind), shine = load(id + '_shine');
    // 体。青い所は、見る向きで青緑から青むらさきへ変わり、暗がりでも光って見える
    const skin = move(new THREE.MeshPhysicalMaterial({ map: load(id + '_skin', true), bumpMap: load(id + '_bump'), bumpScale: .55, roughnessMap: shine, metalnessMap: shine, roughness: 1, metalness: 1, clearcoat: .32, clearcoatRoughness: .20, specularIntensity: .6 }), (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float g = texture2D( roughnessMap, vRoughnessMapUv ).r, f = clamp( dot( normalize( vViewPosition ), normal ), 0., 1. ); vec3 near = vec3( .0, .52, .74 ), far = vec3( .12, .08, .80 ), hue = mix( far, near, smoothstep( .25, .92, f ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * .40 + hue * .22, g * ${id === 'neon' ? '.95' : '.55'} ); totalEmissiveRadiance += g * hue * diffuseColor.rgb * ( .25 + .75 * f * f ) * ${id === 'neon' ? '2.3' : '1.0'}; totalEmissiveRadiance += diffuseColor.rgb * ( .05 + .22 * pow( 1. - f, 2. ) ); }`);
    });
    this.root.add(new THREE.Mesh(g, skin));
    const cloth = new Map(); this.fins = [];
    for (const f of kind.fins) for (const m of f.pair ? [1, -1] : [0]) {
      const key = f.map + (f.tint ?? ''); if (!cloth.has(key)) { const map = load(f.map, true); cloth.set(key, move(new THREE.MeshPhysicalMaterial({ map, color: f.tint ?? '#fff', emissive: '#fff', emissiveMap: map, emissiveIntensity: .16, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .42, sheen: .3, forceSinglePass: true }))); }
      const o = new THREE.Mesh(sheet(f, m), cloth.get(key)); o.renderOrder = f.kind === 1 ? 1 : 2; this.root.add(o);
    }
    // 目。虹彩に金属の輝き、黒いひとみ、その上に透明なまく
    const { at: [t, y], r, iris, iris2, pupil } = kind.eye, cv = document.createElement('canvas'), q = cv.getContext('2d'); cv.width = cv.height = 256;
    const ring = q.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [k, c] of [[0, '#030304'], [pupil * .97, '#050506'], [pupil, iris], [pupil + .10, iris], [.84, iris2], [.95, '#5a5a44'], [1, '#3a3a2a']]) ring.addColorStop(k, c); q.fillStyle = ring; q.fillRect(0, 0, 256, 256);
    const up = q.createLinearGradient(0, 0, 0, 256); up.addColorStop(0, 'rgba(10,14,12,.75)'); up.addColorStop(.34, 'rgba(10,14,12,0)'); q.fillStyle = up; q.fillRect(0, 0, 256, 256);
    q.globalAlpha = .22; for (let i = 0; i < 150; i++) { const a = Math.random() * 7, R = 128 * (pupil + .03), E = 128 * (.7 + .18 * Math.random()); q.strokeStyle = i % 2 ? '#fff' : '#223'; q.lineWidth = 1.4; q.beginPath(); q.moveTo(128 + Math.cos(a) * R, 128 + Math.sin(a) * R); q.lineTo(128 + Math.cos(a) * E, 128 + Math.sin(a) * E); q.stroke(); }
    const look = new THREE.CanvasTexture(cv); look.colorSpace = THREE.SRGBColorSpace;
    const eg = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), ep = eg.attributes.position, eu = eg.attributes.uv; for (let i = 0; i < ep.count; i++) eu.setXY(i, .5 + ep.getX(i) * .5, .5 + ep.getY(i) * .5);
    this.eyes = [1, -1].map((m) => {
      const h = new THREE.Group(), o = new THREE.Mesh(eg, new THREE.MeshPhysicalMaterial({ map: look, roughness: .28, metalness: .5, clearcoat: 1, clearcoatRoughness: .02, emissive: '#fff', emissiveMap: look, emissiveIntensity: .10 }));
      o.scale.set(r, r, r * .42); h.add(o); h.position.set(.5 - t, y, m * (side(t, y) - r * .10)); if (m < 0) h.rotation.y = Math.PI; h.rotation.y += -m * -.16; h.rotation.x = -.10; h.userData = { z: h.position.z, ry: h.rotation.y }; this.root.add(h); return h;
    });
    this.root.traverse((o) => { o.frustumCulled = false; });
  }

  /** 泳ぐ。power は尾の振りの大きさ(1 がふつう)、beat は1秒に振る速さ、turn は曲がる向き、row は胸びれの速さ */
  swim(dt, { power = 1, beat = 9, turn = 0, row = 11, fan = 1 } = {}) {
    const { u, kind } = this, k = 1 - Math.exp(-dt * 7); this.time += dt * beat; this.row += dt * row;
    u.uTime.value = this.time; u.uRow.value = this.row; u.uAmp.value += (kind.wave.amp * power - u.uAmp.value) * k; u.uTurn.value += (turn - u.uTurn.value) * k; u.uFan.value += (fan - u.uFan.value) * k;
    const A = u.uAmp.value, w = (b) => A * (.10 - .16 * b + .95 * b * b) * Math.sin(this.time - b * kind.wave.k), b = kind.eye.at[0], dz = w(b), q = -(w(b + .01) - w(b - .01)) / .02;
    for (const e of this.eyes) { e.position.z = e.userData.z + dz; e.rotation.y = e.userData.ry - Math.atan(q); }
  }
}
