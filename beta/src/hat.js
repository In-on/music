import * as THREE from 'three';

// ペンギンのシルクハット。鍵盤の帯がななめに一周し、ケープの留め具と同じ飾りが付く。
// 帽子の座標: 原点が頭の表面、+y が頭の外向き、+z が正面。角度 a は正面が 0 で、本人の左(+x)へ増える
const R = .158, H = .245, BASE = -.024, BRIM = .282;
const KEYS = 28;                                  // 白鍵4オクターブ分で、ちょうど一周つながる
const BAND = .125;                                // 帯の幅の半分(高さ H に対する割合)
const HEAD = [[0, 1.537], [.117, 1.52], [.2, 1.48], [.275, 1.44], [.32, 1.40], [.359, 1.36], [.407, 1.28], [.439, 1.20]];   // 頭の [中心からの距離, 高さ]
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);

const radius = (v) => R * (1 - .12 * Math.sin(Math.PI * Math.min(1, Math.max(0, v)) * .9) + .07 * v);
const middle = (a) => .40 - .235 * Math.sin(a);   // 帯の中心の高さ。正面から見て左上から右下へ流れる
/** 帽子の側面の点。lift は面からの浮き */
const side = (a, v, lift = 0) => { const r = radius(v) + lift; return new THREE.Vector3(r * Math.sin(a), BASE + H * v, r * Math.cos(a)); };
const brim = (a, t) => {
  const r = R * .9 + (BRIM - R * .9) * t, s = Math.sin(a) ** 2;
  return new THREE.Vector3(r * Math.sin(a), BASE - .016 * t + t * t * (.046 * s - .020 * (1 - s)), r * Math.cos(a));    // 横は反り上がり、前後は頭に沿って下がる
};

/** 点の格子から面を作る。at(i, j) は 0〜1 の位置 → 点 */
function sheet(nu, nv, at, flip = false) {
  const pos = [], uv = [], index = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** ぐるりと一周する面は、つなぎ目の法線をそろえる */
function closed(g, nu, nv) {
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    const i = j * (nu + 1), k = i + nu;
    a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, k)).normalize();
    n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(k, a.x, a.y, a.z);
  }
  return g;
}

/** 一周する細い金の縁 */
function piping(at, thick, n = 120) {
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => at(i / n * TAU)), true);
  return new THREE.TubeGeometry(curve, n, thick, 8, true);
}

/** 鍵1つ。帯に沿って曲がった、角の丸い板。s は帯の中心からの上下 */
function key(a0, a1, s0, s1, high, round) {
  const U = [0, .0, round, .5, 1 - round, 1, 1], V = [0, 0, .06, .5, .94, 1, 1], nu = U.length - 1, nv = V.length - 1;
  return sheet(nu, nv, (x, y) => {
    const i = Math.round(x * nu), j = Math.round(y * nv), a = a0 + (a1 - a0) * U[i], s = s0 + (s1 - s0) * V[j];
    const foot = i === 0 || j === 0 || i === nu || j === nv, edge = i === 1 || j === 1 || i === nu - 1 || j === nv - 1;
    return side(a, middle(a) + s, foot ? 0 : edge ? high * .72 : high);
  });
}

const height = (r) => { const i = Math.max(1, HEAD.findIndex(([x]) => x > r)), [a, p] = HEAD[i - 1], [b, q] = HEAD[i]; return p + (q - p) * (r - a) / (b - a); };

/**
 * 帽子を作り、頭にのせた形で返す: [{ mat, geo }]。cloth はケープの布目、jewel は留め具の部品 [{ mat, geo }](中心と大きさは留め具のまま)
 */
export function makeHat(cloth, jewel) {
  const mat = (name, color, roughness, more = {}) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...more }), { name });
  const silk = mat('hat_silk', 0x1b1a22, .46, { normalMap: cloth.normalMap, normalScale: new THREE.Vector2(.22, .22) });
  const ivory = mat('hat_ivory', 0xf3ead9, .34), ebony = mat('hat_ebony', 0x17161b, .3), gold = jewel.find((j) => j.mat.name === 'gold').mat;
  const out = [], add = (m, geo) => out.push({ mat: m, geo });

  // 側面から天面まで。角は丸く、天面はわずかにふくらむ
  const line = [...Array.from({ length: 19 }, (_, i) => { const v = i / 18 * .965; return [radius(v), BASE + H * v]; }), [radius(1) - .001, BASE + H * .985], [radius(1) - .006, BASE + H * 1.0], [radius(1) - .016, BASE + H * 1.006], [radius(1) * .6, BASE + H * 1.016], [radius(1) * .3, BASE + H * 1.021], [.0005, BASE + H * 1.022]];
  const around = 96, ring = (pts) => closed(sheet(around, pts.length - 1, (x, y) => { const [r, h] = pts[Math.round(y * (pts.length - 1))], a = x * TAU; return new THREE.Vector3(r * Math.sin(a), h, r * Math.cos(a)); }), around, pts.length - 1);
  add(silk, ring(line));
  // つば(表、裏)
  const lip = new THREE.Vector3(0, .0035, 0);
  add(silk, closed(sheet(around, 8, (x, t) => brim(x * TAU, t).add(lip), true), around, 8));
  add(silk, closed(sheet(around, 8, (x, t) => brim(x * TAU, t).sub(lip)), around, 8));
  add(gold, piping((a) => brim(a, 1), .0062));
  add(gold, piping((a) => side(a, .975, .0005), .0034));

  // ななめの鍵盤。白鍵のすき間から、下の黒い布が細く見える
  const w = TAU / KEYS;
  for (let i = 0; i < KEYS; i++) {
    const a = i * w - w * 13.5;
    add(ivory, key(a + w * .025, a + w * .975, -BAND, BAND, .0075, .07));
    if (i % 7 !== 2 && i % 7 !== 6) add(ebony, key(a + w * .71, a + w * 1.29, -BAND * .22, BAND * .98, .0165, .14));
  }
  for (const s of [-1, 1]) add(gold, piping((a) => side(a, middle(a) + s * (BAND + .012), .004), .0052));

  // ケープの留め具とおそろいの飾り
  const spot = -.60, high = .185, at = side(spot, high, .004), face = new THREE.Vector3(Math.sin(spot), .12, Math.cos(spot)).normalize();
  const place = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), face), new THREE.Vector3(.40, .40, .40)).multiply(new THREE.Matrix4().makeTranslation(0, -.735, -.578));
  for (const { mat: m, geo } of jewel) add(m, geo.clone().applyMatrix4(place));

  // 頭のてっぺんから少し本人の左、少し前へ。頭の丸みに合わせて傾ける
  const x = .078, z = .028, r = Math.hypot(x, z), e = .02, slope = (height(r + e) - height(r - e)) / (2 * e);
  const seat = new THREE.Vector3(x, height(r), z), normal = new THREE.Vector3(-slope * x / r, 1, -slope * z / r).normalize();
  const put = new THREE.Matrix4().compose(seat, new THREE.Quaternion().setFromUnitVectors(UP, normal), new THREE.Vector3(1, 1, 1));
  for (const o of out) o.geo.applyMatrix4(put);

  // 帽子が頭に落とす、やわらかい影
  const rings = 14, far = .345, shade = sheet(64, rings, (u, t) => {
    const p = new THREE.Vector3(Math.sin(u * TAU) * far * t, 0, Math.cos(u * TAU) * far * t).applyMatrix4(put), q = Math.hypot(p.x, p.z);
    return new THREE.Vector3(p.x, height(q) + .005, p.z);
  });
  const tint = new Float32Array(shade.attributes.position.count * 4);
  for (let j = 0, k = 3; j <= rings; j++) for (let i = 0; i <= 64; i++, k += 4) { const t = j / rings * far, f = Math.min(1, Math.max(0, (far - t) / (far - R * .95))); tint[k] = .62 * f * f * (3 - 2 * f); }
  shade.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  out.push({ geo: shade, mat: Object.assign(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true }), { name: 'hat_shade', done: true }) });
  return out;
}
