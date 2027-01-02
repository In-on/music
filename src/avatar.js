import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeHat } from './hat.js';
import { BIG } from './land.js';
import { KINDS, COLORS, hang } from './animals.js';

// ピアノを弾くキャラクター。形は blender/penguin.py と blender/animals.py、動きは全部ここで付ける。
// モデルの向き: 顔が +z、本人の左が +x。大きさは SIZE 倍して椅子にのせ、+x(ピアノ)を向かせる
const DRESSED = false;           // 帽子とケープを着せるか。いまは何も着ていない
const SIZE = 0.46;
const SEAT = { x: -1.21, y: 1.0 - 0.055 * SIZE, z: -7.05 };
const KEY_X = -0.835, KEY_Y = 1.235;       // 手が触れる所(白鍵の中ほどの上)

// 骨: [親, 位置]
const BONES = {
  hip: [null, [0, 0.10, 0]], tail: ['hip', [0, 0.55, -0.30]], chest: ['hip', [0, 0.42, 0]], head: ['chest', [0, 0.86, 0.02]],
  eyeL: ['head', [0.19, 1.118, 0.40]], eyeR: ['head', [-0.19, 1.118, 0.40]],
  ballL: ['chest', [0.03, 0.665, 0.485]], ballR: ['chest', [-0.03, 0.665, 0.485]],
  footL: ['hip', [0.235, 0.07, 0.24]], footR: ['hip', [-0.235, 0.07, 0.24]],
  earL: ['head', [0.26, 1.35, 0]], earR: ['head', [-0.26, 1.35, 0]], tip: ['tail', [0, 0.4, -0.7]],      // ペンギンにはない
};
const NAMES = Object.keys(BONES), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** どの骨にどれだけついて動くか。[[骨, 重み], …] */
function follow(name, x, y, z) {
  if (/^(eye|shine)_/.test(name)) return [[name.endsWith('-1') ? 'eyeR' : 'eyeL', 1]];
  if (name.startsWith('beak') || name === 'hat') return [['head', 1]];
  if (/^(pompom|cord|cap)_/.test(name) && !name.startsWith('cape')) return [[x < 0 ? 'ballR' : 'ballL', 1]];
  if (name.startsWith('foot')) return [[x < 0 ? 'footR' : 'footL', 1]];
  const up = ramp(0.22, 0.62, y);
  if (/^(cape(?!let)|trim)/.test(name)) { const back = (1 - up) * ramp(0.1, 0.5, -z); return [['chest', up], ['tail', back], ['hip', 1 - up - back]]; }
  if (name === 'body') { const h = ramp(0.74, 1.0, y); return [['head', h], ['chest', up * (1 - h)], ['hip', (1 - up) * (1 - h)]]; }
  return [['chest', 1]];            // えり、フード、留め具
}

// ケープのすその高さ。[正面から横へ何度, もとの高さ, 腕の上にかぶせた高さ]
const HEM = [[0, .745, .755], [30, .70, .755], [53, .60, .750], [74, .47, .705], [97, .34, .48], [116, .23, .25], [150, .20, .20], [181, .20, .20]];

/** ケープが腕の上に乗るように、腕の通る所のすそを持ち上げる。p はモデルの座標 */
export function drape(p) {
  const a = Math.atan2(Math.abs(p.x), p.z) * 180 / Math.PI, i = Math.max(1, HEM.findIndex(([d]) => d > a)), A = HEM[i - 1], B = HEM[i];
  const k = (a - A[0]) / (B[0] - A[0]), h = A[1] + (B[1] - A[1]) * k, to = A[2] + (B[2] - A[2]) * k;
  const s = Math.min(1, Math.max(0, (1 - p.y) / (1 - h))), out = 1 + .5 * (to - h) * ramp(.35, 1, s);     // 腕の分だけ外へもふくらませる
  p.y += (to - h) * s;
  p.x *= out;
  p.z *= out;
  return p;
}

// 首との間にすき間ができないよう、前の方を体へ寄せる長さ。[正面から横へ何度, 長さ]
const FIT = [[0, .115], [22, .112], [48, .078], [75, .030], [105, 0], [181, 0]];

/** えりとケープの前と留め具を、首と胸に沿わせる。hang は留め具から下がるひもとポンポン */
export function fit(p, hang) {
  if (hang) { p.z -= FIT[0][1]; return p; }
  const a = Math.atan2(Math.abs(p.x), p.z) * 180 / Math.PI, i = Math.max(1, FIT.findIndex(([d]) => d > a)), A = FIT[i - 1], B = FIT[i];
  const r = Math.hypot(p.x, p.z), k = 1 - (A[1] + (B[1] - A[1]) * (a - A[0]) / (B[0] - A[0])) * ramp(.45, .68, p.y) / r;
  p.x *= a < 22 ? 1 - (1 - k) * a / 22 : k;      // 正面は、横に縮めずまっすぐ寄せる
  p.z *= k;
  return p;
}

/** 目標へなめらかに追いつく値。k が大きいほど速く、d が小さいほど余韻でゆれる */
class Spring {
  constructor(k, d = 1, x = 0) { this.k = k; this.d = d; this.x = this.to = x; this.v = 0; }
  /** はずみをつける。画面が止まっている間に積もって暴れないよう、上限がある */
  kick(v, most) { this.v = Math.max(-most, Math.min(most, this.v + v)); }
  update(dt) { this.v += ((this.to - this.x) * this.k * this.k - 2 * this.d * this.k * this.v) * dt; this.x += this.v * dt; return this.x; }
}

const RINGS = 26, SEG = 16;
const shape = (pts, t) => { let i = pts.findIndex(([a]) => a > t); if (i < 0) i = pts.length - 1; const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + (y - x) * ramp(a, b, t); };
const WIDE = [[0, .070], [.25, .100], [.5, .126], [.74, .136], [.86, .118], [.94, .086], [.985, .046], [1, .008]], THICK = [[0, .066], [.3, .060], [.7, .048], [.93, .034], [1, .005]];
const WING = { wide: WIDE, thick: THICK, up: 0 };

export class Avatar {
  constructor(world, piano, quality) {
    this.piano = piano;
    this.env = world.env.hall;
    this.open = { value: 0 };    // 1 なら屋外。舞台の照明を足さない
    this.legs = 0;               // 歩幅の位相
    this.quality = quality;
    this.root = new THREE.Group();
    this.root.position.set(SEAT.x, SEAT.y, SEAT.z);
    this.root.rotation.y = Math.PI / 2;
    this.root.scale.setScalar(SIZE);
    this.root.visible = false;
    this.ready = false;
    this.time = 0;
    this.energy = 0;             // いまの演奏の激しさ 0〜1
    this.quiet = 9;              // 最後の音からの秒数
    this.hands = [-1, 1].map((side) => ({
      side, midi: side < 0 ? 53 : 67, x: new Spring(17, 1), y: new Spring(34, .8, .1), z: new Spring(12, 1), press: 0, held: 0, last: 9, curl: 0,
    }));
    this.hold = new Map();       // midi -> その鍵を弾いた手
    this.lean = new Spring(5.5, .8); this.slide = new Spring(5, .9); this.nod = new Spring(9, .45); this.bow = new Spring(7, .55);
    this.turn = new Spring(5, .8); this.tilt = new Spring(4, .7); this.ball = new Spring(7, .16); this.ball2 = new Spring(7.6, .16); this.sway = new Spring(4, .4);
    this.earP = new Spring(9, .24); this.earS = new Spring(8, .28); this.flick = 0; this.next = 3; this.which = 1;      // 耳の前後と左右のゆれ、ときどきぴくっとする耳
    this.kind = null; this.paw = WING; this.eyeMats = []; this.made = [];
    this.lid = 0; this.blink = 2; this.pedal = new Spring(16, .8);
    this.v = Array.from({ length: 9 }, () => new THREE.Vector3());
  }

  /** who は animals.js の id。読み込めてから、いまの姿と入れ替える。続けて選ばれたら、最後に選んだ方だけになる */
  async load(base, who = 'penguin') {
    const turn = this.turnTo = {}, build = who === 'penguin' ? await this.penguin(base) : await this.animal(base, who);
    if (this.turnTo !== turn) return false;
    this.clear();
    build();
    this.who = who;
    this.update(.016);
    return true;
  }

  /** いまの姿を片づける */
  clear() {
    this.ready = false;
    for (const m of this.made) { m.removeFromParent(); m.geometry?.dispose(); }
    for (const m of this.mats ?? []) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
    this.bones?.[0].removeFromParent(); this.skeleton?.dispose();
    this.made = []; this.mats = []; this.eyeMats = [];
  }

  /** ねこ・うさぎ・パンダ。模型は種類ごと、色は模様ごとの絵 */
  async animal(base, who) {
    const name = who.split('-')[0], kind = KINDS[name], pic = async (f) => { const t = await new THREE.TextureLoader().loadAsync(`${base}animals/${f}.webp`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t; };
    const [gltf, coat, eyes] = await Promise.all([new GLTFLoader().loadAsync(`${base}animals/${name}.glb`), pic(who), pic(who + '-eyes')]);
    return () => {
      const groups = new Map(), at = { tail: kind.tail, earL: kind.ear[0], earR: [-kind.ear[0][0], ...kind.ear[0].slice(1)] }; if (kind.tip) at.tip = kind.tip;
      const mats = { body: { name: 'animal_body', map: coat, roughness: .74 }, eye: { name: 'eyes', map: eyes, roughness: .24 }, nose: { name: 'nose', roughness: .4 }, line: { name: 'line', roughness: .6 } };
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const part = o.material.name.replace(/\.\d+$/, ''), key = /^eye/.test(part) ? 'eye' : mats[part] ? part : 'body', g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        if (key === 'eye') { g.computeBoundingBox(); at[part] = g.boundingBox.getCenter(new THREE.Vector3()).toArray(); }
        const color = COLORS[who]?.[key]; mats[key].color ??= key === 'nose' || key === 'line' ? (color === undefined ? o.material.color : new THREE.Color(color)) : new THREE.Color(1, 1, 1);
        this.weigh(groups, mats[key], g, (x, y, z) => hang(kind, part, x, y, z));
        o.geometry.dispose();
      });
      this.kind = kind; this.paw = kind.paw;
      this.assemble(groups, at);
      this.eyeMats = this.mats.filter((m) => m.name === 'avatar_eyes');
      this.wingMat = this.mats.find((m) => m.name === 'avatar_animal_body');      // 絵の左はしの細い帯が、左右の腕の色
      this.wings = this.hands.map((h) => this.wing((i, j) => [h.side < 0 ? .0125 : .0375, i]));
      this.ready = true;
    };
  }

  /** 形を材質ごとに集め、骨との結びつきを付ける。bind は点の場所から [[骨, 重み], …] */
  weigh(groups, mat, g, bind) {
    const n = g.attributes.position.count, p = g.attributes.position, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) bind(p.getX(i), p.getY(i), p.getZ(i)).forEach(([b, w], k) => { si[i * 4 + k] = ID[b]; sw[i * 4 + k] = w; });
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!groups.has(mat.name)) groups.set(mat.name, { mat, geos: [] });
    groups.get(mat.name).geos.push(g);
  }

  /** 骨を組み、形を骨に結ぶ。at は、動物ごとに違う骨の場所 */
  assemble(groups, at = {}) {
    const where = (n) => at[n] ?? BONES[n][1];
    this.bones = NAMES.map(() => new THREE.Bone());
    this.rest = {};
    NAMES.forEach((n, i) => {
      const [parent] = BONES[n], up = parent ? where(parent) : [0, 0, 0];
      this.rest[n] = where(n).map((v, k) => v - up[k]);
      this.bones[i].position.set(...this.rest[n]);
      (parent ? this.bones[ID[parent]] : this.root).add(this.bones[i]);
    });
    this.root.updateWorldMatrix(true, true);
    const inverse = this.root.matrixWorld.clone().invert(), skeleton = this.skeleton = new THREE.Skeleton(this.bones, this.bones.map((b) => inverse.clone().multiply(b.matrixWorld).invert()));
    for (const { mat, geos } of groups.values()) {
      if (this.quality !== 'hi' && /^fur_[1357]$/.test(mat.name)) continue;      // スマホでは毛の層を半分にして軽くする
      const m = new THREE.SkinnedMesh(mergeGeometries(geos), this.material(mat));
      m.frustumCulled = false;
      m.bind(skeleton, new THREE.Matrix4());
      m.name = mat.name;
      m.renderOrder = mat.name.startsWith('fur_') ? 1 + +mat.name.slice(4) * .01 : 0;
      this.root.add(m); this.made.push(m);
    }
    // 骨の行列は世界の座標で計算されるので、模型の座標に戻す
    this.unroot = inverse;
  }

  async penguin(base) {
    const gltf = await new GLTFLoader().loadAsync(base + 'models/penguin.glb');
    return () => {
    const groups = new Map(), jewel = [];
    const add = (mat, g, from) => this.weigh(groups, mat, g, (x, y, z) => follow(from, x, y, z));
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.name.replace(/_\d+$/, (m) => (/^(eye|shine|foot|pompom|cord|cap|knob|wing)/.test(o.name) && m.length < 3 && !o.parent?.isMesh ? m : '')) || o.name;
      const from = o.parent && o.parent !== gltf.scene && o.parent.name ? o.parent.name : name;
      const mat = o.material;
      if (mat.name === 'wing') return;               // 羽は wing() で作る
      if (!DRESSED && /^(bead|brooch|gem|cord|cap|collar|hood|pompom|trim)/.test(from)) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld), p = g.attributes.position, n = p.count;
      if (/^(brooch|gem|bead)/.test(from)) jewel.push({ mat, geo: g.clone() });
      // くちばしは面の表と裏が逆に作られていて、正面から見ると中が見えてしまうので、裏返す
      if (from.startsWith('beak')) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; g.computeVertexNormals(); }
      const hang = /^(pompom|cord|cap_|brooch|gem|bead)/.test(from);
      if (hang || /^(cape|trim|collar)/.test(from)) {
        const shape = /^(cape(?!let)|trim)/.test(from) ? (q) => fit(drape(q)) : (q) => fit(q, hang);
        const nor = g.attributes.normal, [a, b, c, u, v, w] = Array.from({ length: 6 }, () => new THREE.Vector3());
        for (let i = 0; i < n; i++) {
          w.fromBufferAttribute(nor, i);
          u.set(-w.z, 0, w.x); if (u.lengthSq() < .01) u.set(1, 0, 0); u.normalize();
          v.crossVectors(w, u);
          a.fromBufferAttribute(p, i); b.copy(a).addScaledVector(u, .002); c.copy(a).addScaledVector(v, .002);
          shape(a); shape(b).sub(a); shape(c).sub(a);
          p.setXYZ(i, a.x, a.y, a.z);
          b.cross(c).normalize();
          nor.setXYZ(i, b.x, b.y, b.z);
        }
      }
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      add(mat, g, from);
    });
    if (DRESSED) for (const { mat, geo } of makeHat(groups.get('cape').mat, jewel)) add(mat, geo, 'hat');
    this.kind = null; this.paw = WING;
    this.assemble(groups);
    // 羽は体と同じ材質にし、同じ高さの背中の模様を貼る。どこから見ても体と同じ色になる
    const skin = groups.get('penguin_body'), { position: bp, uv: bu } = skin.geos[0].attributes, back = [];
    for (let i = 0; i < bp.count; i++) if (bu.getX(i) < .001) back.push([bp.getY(i), bu.getY(i)]);
    back.sort((a, b) => a[0] - b[0]);
    this.wingMat = this.material(skin.mat);
    this.wings = this.hands.map(() => this.wing((u, j) => [.03 + .06 * Math.abs(j / SEG * 2 - 1), back.find(([h]) => h >= .80 - .55 * u)?.[1] ?? 1]));
    this.ready = true;
    };
  }

  /** 会場の光は焼き込みなので、映り込み用の画像を環境光に使い、舞台の照明をひとつ足す */
  material(src) {
    const rich = this.quality === 'hi' && /cape|hood|capelet|penguin_body|animal_body|hat_silk/.test(src.name);
    const m = rich ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial();
    m.name = 'avatar_' + src.name;
    for (const k of ['map', 'normalMap', 'roughness', 'metalness', 'side', 'alphaTest', 'emissiveIntensity']) if (src[k] !== undefined && src[k] !== null) m[k] = src[k];
    m.color.copy(src.color);
    if (src.emissive) m.emissive.copy(src.emissive);
    if (m.map) m.map.anisotropy = 4;
    if (m.normalMap) m.normalScale.copy(src.normalScale);
    if (rich) { m.sheen = .35; m.sheenColor.set(0x8fb0ff); m.sheenRoughness = .5; }
    this.mats ??= []; this.mats.push(m);
    const fur = src.name.startsWith('fur_');
    if (fur) { m.emissiveIntensity = .05; m.side = THREE.FrontSide; }
    m.envMap = this.env;
    m.userData.shine = /gold|gem/.test(src.name) ? 1.8 : /^(animal_body|eyes|nose|line)$/.test(src.name) ? 1.05 : 1.75; m.envMapIntensity = m.userData.shine * (this.shine ?? 1);
    if (this.open.value) m.defines.ENV_OPEN = 1;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uOpen = this.open;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOpen;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 L = normalize( ( viewMatrix * vec4( -0.25, 0.85, 0.60, 0.0 ) ).xyz ), B = normalize( ( viewMatrix * vec4( 0.5, 0.35, -0.8, 0.0 ) ).xyz );
          float wrap = max( 0.0, ( dot( normal, L ) + 0.25 ) / 1.25 ), rim = pow( 1.0 - max( 0.0, dot( normal, normalize( vViewPosition ) ) ), 3.0 );
          totalEmissiveRadiance += ( 1.0 - uOpen ) * diffuseColor.rgb * ( vec3( 1.0, 0.86, 0.68 ) * wrap * 0.42 + vec3( 0.45, 0.62, 1.0 ) * max( 0.0, dot( normal, B ) ) * 0.14 + vec3( 0.7, 0.8, 1.0 ) * rim * 0.16 ); }`);
    };
    m.customProgramCacheKey = () => 'avatar';
    return m;
  }

  /** 羽(手)。毎回、肩から鍵盤までの曲線に沿って形を作り直す。paint は、付け根からの割合と周の番号から、絵の中の場所を返す */
  wing(paint) {
    const g = new THREE.BufferGeometry(), n = RINGS * SEG, uv = [], index = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
      uv.push(...paint(i / (RINGS - 1), j));
      if (i < RINGS - 1) { const a = i * SEG + j, b = i * SEG + (j + 1) % SEG; index.push(a, a + SEG, b, b, a + SEG, b + SEG); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const m = new THREE.Mesh(g, this.wingMat);
    m.frustumCulled = false;
    this.root.add(m); this.made.push(m);
    return m;
  }

  /** 曲が始まる前に、最初に弾く所へ両手を運んで構える。最初の音が鳴るまで、手はひざへ戻さない。notes は {t, midi}。null で構えをとく */
  poise(notes) {
    this.poised = !!notes?.length;
    if (!this.poised) return;
    const from = Math.min(...notes.map((n) => n.t)), first = notes.filter((n) => n.t < from + 4).sort((a, b) => a.t - b.t || a.midi - b.midi);
    const pitch = first.map((n) => n.midi), low = Math.min(...pitch), high = Math.max(...pitch), mid = (low + high) / 2, [l, r] = this.hands;
    if (high - low < 7) { l.midi = mid - 5; r.midi = mid + 5; }          // 狭い所だけなら、両手をその左右にそろえる
    else {                                                             // 和音なら、その真ん中
      const place = (side) => { const own = first.filter((n) => side(n.midi)), chord = own.filter((n) => n.t < own[0].t + .05); return chord.reduce((sum, n) => sum + n.midi, 0) / chord.length; };
      l.midi = place((m) => m <= mid); r.midi = Math.max(l.midi + 7, place((m) => m > mid));
    }
    l.last = r.last = .6;
  }

  /** 鍵が押された・離された */
  key(midi, on, vel = .6) {
    if (on) this.poised = false;
    if (!on) { const h = this.hold.get(midi); if (h) { h.held = Math.max(0, h.held - 1); this.hold.delete(midi); } return; }
    // 近い方の手で弾く。左右の手は交差しない
    const [l, r] = this.hands;
    const h = Math.abs(midi - l.midi) - (l.last > 1.2 ? 6 : 0) < Math.abs(midi - r.midi) - (r.last > 1.2 ? 6 : 0) ? l : r;
    h.midi += (midi - h.midi) * (Math.abs(midi - h.midi) > 9 ? .85 : .55);
    if (l.midi > r.midi - 7) { if (h === l) r.midi = l.midi + 7; else l.midi = r.midi - 7; }
    if (!this.hold.has(midi)) { h.held++; this.hold.set(midi, h); }
    h.press = 1;
    h.last = 0;
    this.quiet = 0;
    this.energy += (Math.min(1, vel) - this.energy) * .12;
    this.nod.kick(.30 * vel, 1.2);
    this.bow.kick(.22 * vel, .9);
    this.earP.kick(-1.1 * vel, 3); this.earS.kick((Math.random() - .5) * 1.4 * vel, 2);
    this.ball.kick((Math.random() - .5) * 2.2 * vel, 4);
    this.ball2.kick((Math.random() - .5) * 2.2 * vel, 4);
    if (h === l) this.pedal.kick(1.2, 2.4);
  }

  /** 居場所を変える。env は映り込みに使うまわりの景色、open は屋外か */
  settleIn(scene, env, open, shine = 1) {
    scene.add(this.root);
    this.env = env;
    this.open.value = open ? 1 : 0;
    for (const m of this.mats ?? []) {
      m.envMap = env; m.envMapIntensity = m.userData.shine * shine;
      if (!!m.defines.ENV_OPEN !== open || m.defines.ENV_OPEN === undefined) { if (open) m.defines.ENV_OPEN = 1; else delete m.defines.ENV_OPEN; m.needsUpdate = true; }
    }
    this.shine = shine;
  }

  /** 椅子に座る(null)か、歩く人(walker)について動くか。parent は入れる場所 */
  follow(walker, parent) {
    this.walker = walker;
    parent?.add(this.root);
    this.root.scale.setScalar(SIZE);
    this.root.rotation.set(0, Math.PI / 2, 0);
    this.root.position.set(SEAT.x, SEAT.y, SEAT.z);
    if (this.ready) { this.root.updateMatrixWorld(true); this.unroot.copy(this.root.matrixWorld).invert(); }
  }

  /** 耳としっぽ。頭の動きに少し遅れてゆれ、ときどき片耳をぴくっとさせる。pitch tilt は頭の傾き、go は歩く勢い */
  quirk(dt, pitch, tilt, go) {
    const { kind } = this; if (!kind) return;
    const b = (n) => this.bones[ID[n]], t = this.time, fold = Math.max(0, this.carry?.up ?? 0) * kind.fold, soft = kind.soft;
    this.earP.to = -pitch * .8 - go * .22; this.earS.to = -tilt * .9;
    this.earP.update(dt); this.earS.update(dt);
    this.next -= dt; if (this.next < 0) { this.next = 2.5 + Math.random() * 5; this.flick = 1; this.which = Math.random() < .5 ? -1 : 1; }
    this.flick = Math.max(0, this.flick - dt * 2.6);
    for (const [n, side] of [['earL', 1], ['earR', -1]]) { const f = this.which === side ? Math.sin(this.flick * Math.PI * 4) * this.flick * .22 : 0; b(n).rotation.set(Math.max(-1.1, Math.min(.5, this.earP.x)) * soft - fold, 0, this.earS.x * soft + side * -(f + .10 * fold)); }
    if (kind.tip) {                    // ねこのしっぽは、ゆっくり大きく。歩くと立てる
      const w = Math.sin(t * 1.5), s = .8 + .5 * this.energy;
      b('tail').rotation.set(.16 * go, .20 * w * s, -this.lean.x * .4); b('tip').rotation.set(.16 * Math.sin(t * 1.1) + .10 * go, .10 * w, .34 * Math.sin(t * 1.5 - .9) * s);
    } else { const w = Math.sin(t * 17) * Math.max(0, Math.sin(t * .8) - .72) * .9; b('tail').rotation.set(0, w, 0); }
    for (const m of this.eyeMats) m.color.setScalar(1 - .82 * this.lid * this.lid);      // 目をつぶると、暗い線になる
  }

  /** 歩く・走る・跳ぶ。よちよち左右にゆれ、羽を少し広げる */
  stroll(dt) {
    const w = this.walker, v = w.speed, go = ramp(.1, 1.2, v), fast = ramp(2.4, 4.4, v), b = (n) => this.bones[ID[n]];
    this.time += dt;
    this.legs += dt * (v > .1 ? 4.2 + v * 2.1 : 0);
    const t = this.time, s = Math.sin(this.legs), up = w.air ? 1 : 0;
    this.lift = (this.lift ?? 0) + (up - (this.lift ?? 0)) * (1 - Math.exp(-dt * 12));
    this.land = Math.max(0, (this.land ?? 0) - dt * 4.5);
    if (w.landed) { this.land = Math.min(1, w.landed / 4.5); w.landed = 0; }
    this.blink -= dt; if (this.blink < -.14) this.blink = 1.8 + Math.random() * 3.2;
    this.lid += ((this.blink < 0 ? 1 : 0) - this.lid) * (1 - Math.exp(-dt * 34));
    this.lean.to = s * (.19 + .05 * fast) * go; this.lean.update(dt);
    this.ball.to = this.ball2.to = -this.lean.x; if (go > .5) { this.ball.kick(s * dt * 9, 4); this.ball2.kick(-s * dt * 9, 4); } this.ball.update(dt); this.ball2.update(dt);
    const hop = Math.abs(Math.cos(this.legs)) * (.045 + .02 * fast) * go, squash = 1 - this.land * .10 + this.lift * .03;
    this.root.position.set(w.pos.x, w.pos.y + hop * BIG + (this.carry?.hop ?? 0), w.pos.z);
    this.root.rotation.set(0, w.face, 0);
    const size = SIZE * BIG; this.root.scale.set(size / Math.sqrt(squash), size * squash, size / Math.sqrt(squash));
    const hip = b('hip'), chest = b('chest'), head = b('head');
    hip.position.set(this.rest.hip[0] - s * .035 * go, this.rest.hip[1], this.rest.hip[2]);      // 体重をのせた足の方へ、腰ごとゆれる
    hip.rotation.set(.04 * go + .15 * fast + (this.carry?.lean ?? 0), s * .17 * go, this.lean.x + (this.carry?.side ?? 0));
    chest.rotation.set(.04 * go + .02 * Math.sin(t * 1.5), -s * .11 * go, -this.lean.x * .30);
    chest.scale.setScalar(1 + Math.sin(t * 1.5) * .006);
    head.rotation.set(-.07 * go - .12 * fast - .12 * this.lift + (1 - go) * .03 * Math.sin(t * .7) + (this.carry?.nod ?? 0), (1 - go) * (this.carry ? .06 : .32) * Math.sin(t * .45) * Math.sin(t * .17), -this.lean.x * .6 + (1 - go) * .05 * Math.sin(t * .6), 'YXZ');
    b('tail').rotation.set(.12 * go + .18 * this.lift, 0, -this.lean.x * .8);
    b('ballL').rotation.set(-.04 + this.ball.x * .25, 0, this.ball.x * .8); b('ballR').rotation.set(-.04 + this.ball2.x * .25, 0, this.ball2.x * .8);
    for (const [n, e] of [['footL', 1], ['footR', -1]]) { const f = b(n), q = Math.max(0, Math.cos(this.legs) * e) * go, r = this.rest[n]; f.position.set(r[0], r[1] + q * .10 + this.lift * .02, r[2] + s * e * -.13 * go); f.rotation.set(-q * .35 + this.lift * .55, 0, 0); }
    for (const n of ['eyeL', 'eyeR']) b(n).scale.set(1 + this.lid * .06, 1 - this.lid * .90, 1);
    this.earP.kick(Math.sin(this.legs * 2) * go * dt * 26, 5);
    this.quirk(dt, head.rotation.x, head.rotation.z + this.lean.x, go + this.lift);
    this.root.updateMatrixWorld(true);
    this.unroot.copy(this.root.matrixWorld).invert();
    // 走ると羽を横へ広げてパタパタ、跳んでいる間はもっと速く羽ばたく
    const wide = Math.max(this.lift, fast * .72), flap = Math.sin(this.legs * 2) * .15 * fast * (1 - this.lift) + Math.sin(t * 23) * .21 * this.lift;
    this.spread = wide;
    this.hands.forEach((h, i) => {                       // 羽の先。[横, 高さ, 前後]。首元から体に沿って下へたらし、跳ぶと横へ上がる
      const e = -h.side, sw = s * e * go; this.rested = [e * (.56 + .05 * go + .30 * wide - .22 * Math.abs(flap) + .008 * Math.sin(t * 1.5)), .25 + .02 * go + .34 * wide + flap * 1.35, .03 + sw * .13 * (1 - fast * .6) - .08 * fast];
      if (this.carry) this.rested = e > 0 ? this.carry.L : this.carry.R;      // 竿や魚を持つ手
      this.reach(h, this.wings[i], chest);
    });
    this.rested = null;
  }

  show(on) {
    this.root.visible = on;
    if (!on) { this.poised = false; this.hold.clear(); for (const h of this.hands) h.held = 0; this.quiet = 9; this.energy = 0; }
  }

  update(dt) {
    if (!this.ready) return;
    if (this.walker) { this.stroll(dt); return; }
    const steps = Math.max(1, Math.ceil(dt / .012));
    for (let i = 0; i < steps; i++) this.move(dt / steps);
    this.pose(dt);
  }

  move(dt) {
    this.time += dt;
    this.quiet += dt;
    const t = this.time, [l, r] = this.hands, playing = this.quiet < 2.2 ? 1 : 0;
    if (!playing) this.energy *= Math.exp(-dt * .8);
    for (const h of this.hands) {
      if (!this.poised) h.last += dt;
      const z = this.piano.state.get(Math.max(21, Math.min(108, Math.round(h.midi))))?.pos[2] ?? SEAT.z;
      const rest = h.last > 3.5;                         // 休んでいる手は、ひざの上へ
      h.x.to = rest ? -h.side * .30 : THREE.MathUtils.clamp(-(z - SEAT.z) / SIZE, -.88, .88);
      if (!rest && h.x.to * -h.side < .05) h.x.to = h.x.to * .6 - h.side * .05;
      h.press = h.held ? Math.max(.75, h.press * Math.exp(-dt * 5)) : h.press * Math.exp(-dt * 9);
      h.y.to = rest ? -.17 : .115 * (1 - h.press) + (h.last > .5 ? .03 * Math.sin(t * 2.1 + h.side) : 0);
      h.z.to = rest ? -.36 : -.02 * h.press;
      h.x.update(dt); h.y.update(dt); h.z.update(dt);
    }
    const mid = (l.x.x + r.x.x) / 2, e = this.energy;
    this.slide.to = mid * .20;
    this.lean.to = -mid * .17 + playing * (.035 + .05 * e) * Math.sin(t * 1.7);
    this.bow.to = .05 + playing * (.07 + .10 * e + .03 * Math.sin(t * .83));
    this.nod.to = playing * (.12 + .05 * Math.sin(t * 1.7 + .6)) - (playing ? .16 * ramp(.35, .7, e) * Math.max(0, Math.sin(t * .37)) : 0);
    this.turn.to = playing ? -mid * -.42 + .10 * Math.sin(t * .61) : .30 * Math.sin(t * .45);
    this.tilt.to = playing * (.07 + .05 * e) * Math.sin(t * 1.7 + .9) + (playing ? 0 : .06 * Math.sin(t * .6));
    this.sway.to = this.lean.x * -.9;
    this.pedal.to = playing ? .10 : 0;
    this.ball.to = -this.lean.x; this.ball2.to = -this.lean.x;
    for (const s of [this.slide, this.lean, this.bow, this.nod, this.turn, this.tilt, this.sway, this.ball, this.ball2, this.pedal]) s.update(dt);
    // まばたき。静かな曲では、うっとり目を閉じる
    this.blink -= dt;
    if (this.blink < -.14) this.blink = 1.8 + Math.random() * 3.2;
    const dreamy = playing && e < .42 && Math.sin(t * .29) > .55;
    this.lid += ((this.blink < 0 || dreamy ? 1 : 0) - this.lid) * (1 - Math.exp(-dt * (dreamy ? 9 : 34)));
  }

  pose(dt) {
    const b = (n) => this.bones[ID[n]], t = this.time, breathe = Math.sin(t * 1.5) * .006;
    const hip = b('hip'), chest = b('chest'), head = b('head');
    hip.position.set(this.rest.hip[0] + this.slide.x, this.rest.hip[1], this.rest.hip[2]);
    hip.rotation.set(this.bow.x * .35, 0, this.lean.x * .45);
    chest.rotation.set(this.bow.x * .65, this.turn.x * .22, this.lean.x * .55);
    chest.scale.setScalar(1 + breathe);
    head.rotation.set(this.nod.x, this.turn.x, this.tilt.x, 'YXZ');
    b('tail').rotation.set(-this.bow.x * .35, 0, this.sway.x * .5);
    b('ballL').rotation.set(-this.bow.x - .04 + this.ball.x * .25, 0, this.ball.x * .8 - this.lean.x);
    b('ballR').rotation.set(-this.bow.x - .04 + this.ball2.x * .25, 0, this.ball2.x * .8 - this.lean.x);
    for (const n of ['footL', 'footR']) b(n).position.set(...this.rest[n]);
    b('footL').rotation.set(.38 + .05 * Math.sin(t * 1.7), 0, 0);
    b('footR').rotation.set(.38 + this.pedal.x, 0, 0);
    for (const n of ['eyeL', 'eyeR']) b(n).scale.set(1 + this.lid * .06, 1 - this.lid * .90, 1);
    this.quirk(Math.min(dt, .05), this.nod.x + this.bow.x, this.tilt.x + this.lean.x, 0);
    this.root.updateMatrixWorld(true);
    this.hands.forEach((h, i) => this.reach(h, this.wings[i], chest));
  }

  reach(h, mesh, chest) {
    const [S, T, C, P, D, F, N, Q, E] = this.v, side = -h.side;      // 左手(-1)は模型の +x 側
    // 肩から、ケープのすその下(E)を通って鍵盤へ。E までは体と一緒に動くので、腕がケープを突き抜けない
    const local = (v, x, y, z) => v.set(side * x, y - BONES.chest[1][1], z).applyMatrix4(chest.matrixWorld).applyMatrix4(this.unroot);
    if (this.rested) { local(S, .36, .82, -.01); local(E, .50, .72, .0); } else { local(S, .30, .78, .0); local(E, .47, .68, .15); }
    if (this.rested) { T.set(...this.rested); C.set(side * (.40 + Math.abs(T.x) * .28), this.carry ? T.y * .80 + .08 : .30 + T.y * .75, this.carry ? T.z * .72 : .02 + T.z * .4); if (this.carry) C.x = side * Math.max(.50, Math.abs(T.x) * 1.1); } else T.set(h.x.x, (KEY_Y - SEAT.y) / SIZE + .022 + this.paw.up + h.y.x, (KEY_X - SEAT.x) / SIZE + h.z.x);
    if (!this.rested) C.set(side * .47 * .55 + T.x * .45, T.y + .07 + h.y.x * .2, E.z + (T.z - E.z) * .52);
    const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal;
    const press = h.press * .05;
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1), m = 1 - u, a = m * m * m, e = 3 * m * m * u, c = 3 * m * u * u, d = u * u * u;
      P.set(0, 0, 0).addScaledVector(S, a).addScaledVector(E, e).addScaledVector(C, c).addScaledVector(T, d);
      D.set(0, 0, 0).addScaledVector(S, -m * m).addScaledVector(E, m * m - 2 * m * u).addScaledVector(C, 2 * m * u - u * u).addScaledVector(T, u * u).normalize();
      if (!this.rested) P.y += .035 * Math.sin(Math.PI * ramp(.6, 1, u)) - press * ramp(.8, 1, u) * .3;       // 手首をふっくら上げ、先を鍵へ下ろす
      if (this.rested) Q.set(side, .25, 0); else Q.set(side * .55 * (1 - ramp(0, .5, u)), 1, 0);      // 羽の平らな面を向ける方。たらすときは外
      F.crossVectors(D, Q).normalize();
      N.crossVectors(F, D).normalize();
      const w = shape(this.paw.wide, u + 1e-4), k = shape(this.paw.thick, u + 1e-4);
      for (let j = 0; j < SEG; j++) {
        const g = j / SEG * Math.PI * 2, x = Math.cos(g), y = Math.sin(g), at = i * SEG + j;
        pos.setXYZ(at, P.x + F.x * x * w + N.x * y * k, P.y + F.y * x * w + N.y * y * k, P.z + F.z * x * w + N.z * y * k);
        const nx = x * k, ny = y * w, len = Math.hypot(nx, ny) || 1, tip = u > .9 ? (u - .9) * 7 : 0;
        let ax = (F.x * nx + N.x * ny) / len + D.x * tip, ay = (F.y * nx + N.y * ny) / len + D.y * tip, az = (F.z * nx + N.z * ny) / len + D.z * tip;
        if (this.rested && ax * side > 0) {          // たらした羽の外側は、体の丸みと同じ向きの光を受ける
          const x = pos.getX(at), z = pos.getZ(at), r = Math.hypot(x, z) || 1, q = .85 * (1 - ramp(.05, .5, this.spread));
          ax += (x / r - ax) * q; ay *= 1 - q; az += (z / r - az) * q;
        }
        nor.setXYZ(at, ax, ay, az);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}

/** 演奏中の姿を、角度を変えながら映すカメラ */
export class Stage {
  // [向き(度。0 がピアノ側の正面、90 が客席側、180 が背中), 高さ(度), 距離, 狙う点の x, y, z のずれ, 秒]
  static SHOTS = [
    [62, 14, 2.2, .22, .30, 0, 8], [48, 16, 1.75, .18, .30, 0, 8], [25, 26, 1.7, .10, .28, 0, 8], [68, 8, 1.4, .16, .24, 0, 8], [112, 9, 2.0, .24, .26, 0, 9], [150, 24, 2.6, .30, .12, 0, 8],
    [205, 34, 2.7, .40, .02, 0, 8], [262, 22, 1.6, .18, .26, 0, 8], [308, 18, 1.55, .14, .28, 0, 9], [280, 34, 2.3, .30, .12, 0, 8], [200, 40, 3.0, .45, .0, 0, 8], [128, 12, 3.1, .45, .25, 0, 9],
  ];

  constructor() { this.home = [108, 15, 2.25, .24, .22, 0]; this.reset(); }

  reset() { this.now = [...this.home]; this.i = -1; this.left = 0; this.from = this.to = this.home; this.t = 1; this.span = 1; }

  update(dt, camera, playing, still) {
    if (playing && !still) {
      this.left -= dt;
      if (this.left <= 0) { this.i = (this.i + 1) % Stage.SHOTS.length; this.go(Stage.SHOTS[this.i], this.left = Stage.SHOTS[this.i][6]); }
    } else if (this.i >= 0) { this.i = -1; this.left = 0; this.go(this.home, 5); }
    this.t = Math.min(1, this.t + dt / this.span);
    // 次の角度へずっとゆっくり動き続ける。両端は少しだけゆるめる
    const k = this.t * .45 + ramp(0, 1, this.t) * .55;
    for (let i = 0; i < 6; i++) this.now[i] = this.from[i] + (this.to[i] - this.from[i]) * k;
    const [az, el, d, x, y, z] = this.now, a = az * Math.PI / 180, e = el * Math.PI / 180;
    const wide = Math.max(1, 1.25 / camera.aspect), D = d * .93 * wide, cx = SEAT.x + x, cy = 1.27 + y * .85, cz = SEAT.z + z;
    camera.position.set(cx + Math.cos(a) * Math.cos(e) * D, cy + Math.sin(e) * D, Math.max(-8.35, cz + Math.sin(a) * Math.cos(e) * D));
    camera.lookAt(cx, cy, cz); (this.aim ??= new THREE.Vector3()).set(cx, cy, cz);
    if (camera.fov !== 46) { camera.fov = 46; camera.updateProjectionMatrix(); }
  }

  go(shot, seconds) { this.from = [...this.now]; this.to = shot; this.t = 0; this.span = seconds; }
}
