import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BIG, C, CLIFF, FACE, GRAND, GROUND, LIVE, MILL, POND, STREAM, TOP, WATER, LAKE, SIGN, ground, height, lakeAway, plan, random, smooth } from './land.js';
import { Distance, HOURS, Soft, Sky, air, petals, dress, halo, mirror } from './nature.js';
import { ASSETS as BASE, store } from './site.js';
import { Lanterns } from './lanterns.js';
import { BENCH_EDGE, BENCH_SHIFT, pullBench } from './world.js';

const SPAN = air.uSpan.value, SHADE = 26, WIDE = 46;   // 地面の地図の広さ、影を付ける広さ(m)、遠くの景色を写すときの影の広さ
const V = THREE.Vector3;

const BARE = /^(fern|reed)$/;                          // 草むらは置かない。ほかの物の場所が変わらないよう、置き場所の計算(land.js)はそのまま

/** 音楽の草原。ゲームが始まる場所 */
export class Meadow {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.hi = quality === 'hi';
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xffffff, .008);
    this.time = 0;
    /** 初めて映す物の、色の計算と画像を先に用意する。見えないほど小さくして1度だけ描き、映した瞬間に止まらないようにする */
    this.warm = async (o) => {
      await Promise.race([renderer.compileAsync(o, new THREE.PerspectiveCamera(), this.scene).catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);      // 準備完了の知らせが届かないスマホがあるので、待ちすぎない
      const box = new THREE.Group(), frame = () => new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 200); });
      o.traverse((c) => { c.frustumCulled = false; }); box.scale.setScalar(1e-4); box.position.set(C.x, 3, C.z); box.add(o); this.scene.add(box); await frame(); await frame(); this.scene.remove(box); box.remove(o);
    };
    this.far = new THREE.Group(); this.near = new THREE.Group(); this.scene.add(this.far, this.near);     // far は、遠くの景色を写すときだけ見せる
    this.distance = new Distance(renderer, this.hi ? 1024 : 640); this.scene.add(this.distance.mesh);
  }

  async load(onProgress) {
    const mgr = new THREE.LoadingManager(), failed = [];
    mgr.onProgress = (_, done, total) => onProgress(done / Math.max(total, 15) * .8);
    mgr.onError = (u) => failed.push(u);
    const gl = new GLTFLoader(mgr), tl = new THREE.TextureLoader(mgr), aniso = Math.min(this.hi ? 8 : 2, this.renderer.capabilities.getMaxAnisotropy()), waits = [];
    const tex = (url, color, wrap = true) => {
      let t; waits.push(new Promise((ok) => { t = tl.load(BASE + url, () => {
        // スマホでは、画像を縦横半分にして、読む量を減らす
        if (!this.hi && t.image.width > 256) { const { width: w, height: h } = t.image, cv = document.createElement('canvas'); cv.width = w / 2; cv.height = h / 2; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t.image, 0, 0, w / 2, h / 2); t.image = cv; t.needsUpdate = true; }
        ok();
      }, undefined, ok); }));
      if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso; t.flipY = false;
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const m = (n, color, wrap) => tex(`meadow/${n}.webp`, color, wrap);
    this.maps = { bark: m('bark_c', 1), barkN: m('bark_n'), rings: m('rings_c', 1), ringsN: m('rings_n'), rock: m('rock_c', 1), rockN: m('rock_n'), blades: m('grass_c'), dirt: m('dirt_c', 1), water: m('water_n'), leaf: m('leaf_c', 1, false), plank: m('plank_c', 1), plankN: m('plank_n') };
    this.maps.leaf.flipY = false;
    const [parts, shore, piano, layout] = await Promise.all([gl.loadAsync(BASE + 'models/meadow.glb?v=4'), gl.loadAsync(BASE + 'models/lake.glb?v=2'), gl.loadAsync(BASE + 'models/piano.glb'), fetch(BASE + 'layout.json').then((r) => { if (!r.ok) throw new Error('layout.json'); return r.json(); })]);
    await Promise.all(waits);
    if (failed.length) throw new Error('読み込めないファイル: ' + failed.join(', '));
    this.layout = layout;
    const rest = () => new Promise((ok) => setTimeout(ok));      // 長い計算の間も、画面の数字が進むようにする
    onProgress(.82); await rest();
    this.plan = plan();
    this.materials();
    this.survey(); onProgress(.88); await rest();
    this.land(); onProgress(.92); await rest();
    this.models = {};
    for (const o of [...parts.scene.children, ...shore.scene.children]) this.models[o.name] = o;
    this.shave(this.models.stump); this.arrange(); this.float(); onProgress(.95); await rest();
    this.water();
    this.grand(piano.scene);
    this.lights();
    this.sky = new Sky(this.renderer, this.hi ? 1024 : 512);
    this.hour = Object.hasOwn(HOURS, store.getItem('hour') ?? '') ? store.getItem('hour') : 'day';
    this.setHour(this.hour);
  }

  materials() {
    const { maps } = this, std = (o) => new THREE.MeshStandardMaterial(o), lam = (o) => new THREE.MeshLambertMaterial(o), moss = maps.blades;
    // スマホでは、凸凹と映り込みの計算を省いた軽い材質にする
    const solid = (map, normalMap, n, roughness, color = 0xffffff) => dress(!this.hi && map !== maps.rings ? lam({ map, color, vertexColors: true }) : std({ map, normalMap, normalScale: new THREE.Vector2(n, n), roughness, color, vertexColors: true }), { moss });
    air.uBlades.value = maps.blades; air.uDirt.value = maps.dirt; air.uLeaf.value = maps.leaf;
    this.mats = {
      bark: solid(maps.bark, maps.barkN, 1.1, .92, 0xf2e4d6), rings: solid(maps.rings, maps.ringsN, .7, .72, 0xf4e6d4), rock: solid(maps.rock, maps.rockN, .9, .9, 0xe6e4de), plank: solid(maps.plank, maps.plankN, .8, .8, 0xf6e8d6),
      leaf: dress(lam({ map: maps.leaf, vertexColors: true, alphaTest: this.hi ? .42 : .36, alphaToCoverage: this.hi, side: THREE.DoubleSide }), { wind: 'tree', leaf: 1.1, round: true }),
      // 葉のすき間から見える奥。葉と同じ画像から色を取り、少しだけ暗くして葉になじませる
      core: dress(lam({ vertexColors: true }), { wind: 'tree', leaf: 1.1, round: true, extra: (f) => f.replace('#include <common>', '#include <common>\nuniform sampler2D uBlades, uLeaf;').replace('#include <color_fragment>', `#include <color_fragment>
        float lf = texture2D( uBlades, vWorld.xy * .9 + vWorld.z * .5 ).r;
        diffuseColor.rgb = texture2D( uLeaf, vec2( .5 ) + .16 * sin( vWorld.xy * 5. + vWorld.z * 4. ), 3. ).rgb * vColor.rgb / vec3( .30, .40, .16 ) * ( .50 + .50 * lf );`) }),
      petal: dress(lam({ vertexColors: true, side: THREE.DoubleSide }), { wind: 'low', leaf: .6, round: true }),
      reed: dress(lam({ vertexColors: true, side: THREE.DoubleSide }), { wind: 'reed', leaf: .6, round: true }),
      paint: dress(this.hi ? std({ vertexColors: true, roughness: .55 }) : lam({ vertexColors: true })),
      iron: dress(std({ color: 0x2a211b, roughness: .5, metalness: .65 })),
      cloth: dress(std({ color: 0xd9c9a4, roughness: .95, side: THREE.DoubleSide })),
      glow: dress(std({ color: 0xffd9a0, roughness: .4, emissive: 0xff8a2c })),
      soil: dress(lam({}), { ground: true }), turf: dress(lam({}), { ground: true, edge: true }),
    };
  }

  /** 地面の高さと性質を、画像2枚に写しておく(地面と水が使う) */
  survey() {
    const n = this.hi ? 384 : 256, h = new Uint16Array(n * n), k = new Uint8Array(n * n * 4), half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = C.x + ((i + .5) / n - .5) * SPAN, z = C.z + ((j + .5) / n - .5) * SPAN, g = ground(x, z), at = j * n + i;
      h[at] = half(height(x, z));
      k.set([g.path * 255, g.wet * 255, g.wood * 255, g.lawn * 255], at * 4);
    }
    const make = (d, f, t) => { const x = new THREE.DataTexture(d, n, n, f, t); x.magFilter = x.minFilter = THREE.LinearFilter; x.needsUpdate = true; return x; };
    air.uHeight.value = make(h, THREE.RedFormat, THREE.HalfFloatType); air.uMask.value = make(k, THREE.RGBAFormat, THREE.UnsignedByteType);
  }

  land() {
    const around = this.hi ? 200 : 144, step = this.hi ? .55 : .8, rs = [];
    for (let r = 2.4; r < 46; r += step) rs.push(r);
    for (let r = 47.2, d = 1.5; r < 178; r += d, d *= 1.14) rs.push(r);
    const pos = [], nor = [], index = [], n = new V(), e = .22;
    rs.forEach((r, i) => {
      for (let j = 0; j <= around; j++) {
        const a = j / around * Math.PI * 2, x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r, h = height(x, z), q = Math.max(e, r * .006);
        pos.push(x, h, z); n.set(h - height(x + q, z), q, h - height(x, z + q)).normalize(); nor.push(n.x, n.y, n.z);
        if (i && j) { const b = i * (around + 1) + j, c = b - around - 1; index.push(c - 1, c, b, c - 1, b, b - 1); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(index);
    this.soil = new THREE.Mesh(g, this.mats.soil); this.soil.receiveShadow = true; this.far.add(this.soil);
    const close = new THREE.BufferGeometry(); close.setAttribute('position', g.attributes.position); close.setAttribute('normal', g.attributes.normal); close.setIndex(index.slice(0, (rs.findIndex((r) => r > LIVE + 3.2)) * around * 6));
    this.turf = new THREE.Mesh(close, this.mats.turf); this.turf.receiveShadow = true; this.turf.frustumCulled = false; this.near.add(this.turf);
  }

  /** 模型を、決めた場所へ並べる。同じ形はまとめて描き、向きごとに分けて画面の外を省く */
  arrange() {
    const things = Object.fromEntries(Object.entries(this.plan.things).filter(([k]) => !BARE.test(k))), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), p = new V(), s = new V(), col = new THREE.Color();
    const place = (t) => m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(0, t.turn, t.tilt)), s.setScalar(t.size));
    const thin = { far_a: .75, far_b: .75, daisy: .5, anemone: .5, butter: .5, bluebell: .5, fern: .6, mushrooms: .5 }, plants = /^(daisy|anemone|butter|bluebell|fern|reed|lily)$/;
    for (const [kind, every] of Object.entries(things)) for (const live of [true, false]) {
      const all = every.filter((t) => (Math.hypot(t.x - C.x, t.z - C.z) < LIVE) === live), home = live ? this.near : this.far;
      if (!all.length) continue;
      const list = this.hi || !thin[kind] ? all : all.filter((_, i) => i % 20 < thin[kind] * 20), node = this.models[kind], meshes = [];
      node.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const count = list.length > 24 ? (this.hi ? 8 : 5) : 1, parts = Array.from({ length: count }, () => []);
      for (const t of list) parts[Math.floor((Math.atan2(t.z - C.z, t.x - C.x) / Math.PI / 2 + .5) * count) % count].push(t);
      for (const src of meshes) {
        const mat = this.mats[src.material.name];
        if (!mat) throw new Error('未定義の材質: ' + src.material.name);
        if (!this.hi && src.material.name === 'leaf') this.prune(src.geometry, kind === 'home' ? .66 : .56);
        const far = kind.startsWith('far'), leafy = /^(leaf|core)$/.test(src.material.name);
        for (const part of parts) {
          if (!part.length) continue;
          const o = new THREE.InstancedMesh(src.geometry, mat, part.length);
          part.forEach((t, i) => {
            o.setMatrixAt(i, place(t));
            if (leafy) { const k = random(Math.round(t.x * 977 + t.z * 131)), a = .82 + .32 * k(); o.setColorAt(i, col.setRGB(a * (.86 + .34 * k()), a, a * (.75 + .4 * k()))); }
          });
          o.computeBoundingSphere();
          o.castShadow = !far && !plants.test(kind) && kind !== 'ivy'; o.receiveShadow = !far && (this.hi || !leafy);
          // 葉は、幹や地面のあとに描く。隠れる所を先に決めておくと、塗り直しが減る
          o.renderOrder = src.material.name === 'leaf' ? 2 : src.material.name === 'core' ? 1 : 0;
          home.add(o);
        }
      }
    }
    this.board(things.sign[0]);
    const { u, w } = CLIFF, one = (name, x, y, z, turn, size = 1) => { const o = this.models[name]; o.traverse((c) => { if (c.isMesh) { c.material = this.mats[c.material.name]; c.castShadow = c.receiveShadow = true; } }); o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(size); this.far.add(o); o.updateMatrixWorld(true); return o; };
    this.cliff = one('cliff', C.x + u, GROUND - .1, C.z + w, CLIFF.turn);
    const mx = C.x + MILL.u, mz = C.z + MILL.w, my = height(mx, mz) - .2, turn = -.22, big = 1.35;
    one('mill', mx, my, mz, turn, big);
    const sail = one('mill_sail', mx + Math.sin(turn) * 1.95 * big, my + 8.1 * big, mz + Math.cos(turn) * 1.95 * big, turn, big); this.far.remove(sail);
    // 羽根だけは回し続けたいので、ぼかした絵に写し、囲む面のすぐ手前に、同じ大きさに見えるように縮めて置く
    sail.traverse((c) => { c.castShadow = c.receiveShadow = false; }); this.vane = new Soft(sail, this.distance.at);
    const from = this.distance.at, k = (Distance.R - 1.5) / sail.position.distanceTo(from); this.sail = this.vane.mesh; this.sail.position.copy(sail.position).sub(from).multiplyScalar(k).add(from); this.sail.rotation.y = turn; this.sail.scale.setScalar(k); this.near.add(this.sail);
  }

  /** 湖の看板の字。上の板に名前、下の板に小さく説明を書く */
  board(t) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1024; cv.height = 460; g.textAlign = 'center'; g.textBaseline = 'middle';
    const write = (text, y, font, wide) => { g.font = font; for (const [c, d] of [['rgba(255,236,196,.55)', 3], ['#2a1409', 0]]) { g.fillStyle = c; g.fillText(text, 512, y + d, wide); } };
    write(LAKE.name, 116, '700 150px "Yu Mincho", "Hiragino Mincho ProN", serif', 860); write(LAKE.about, 345, '700 68px "Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", sans-serif', 860);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .45), dress(new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    o.position.set(t.x, t.y, t.z); o.rotation.y = t.turn; o.translateY(.80); o.translateZ(.068); o.receiveShadow = true; this.near.add(o);
  }

  /** 葉の板を間引く。芯があるので、すき間は目立たない */
  prune(g, keep) {
    if (g.userData.pruned) return;
    g.userData.pruned = true;
    const a = g.index.array, out = [], rnd = random(3);
    for (let i = 0; i < a.length; i += 6) if (rnd() < keep) for (let k = 0; k < 6; k++) out.push(a[i + k]);
    g.setIndex(out);
  }

  /** 切り株の根もとの苔は、伸びた草に見えるので消す。上の縁の苔は残す */
  shave(o) {
    o.traverse((c) => { if (!c.isMesh) return; const { position: p, color: k } = c.geometry.attributes; for (let i = 0; i < p.count; i++) k.setY(i, k.getY(i) * smooth(-.24, -.06, p.getY(i))); });
  }

  /** 空に浮かぶ提灯。木の葉や舞台をよける */
  float() {
    const box = new THREE.Box3(), blocks = [{ x: C.x, z: C.z, r: 4.2, top: 5.6 }];
    for (const kind of ['oak', 'home', 'tree_a', 'tree_b', 'tree_c', 'gate', 'lamp_post', 'sign']) {
      if (!this.models[kind]) continue;
      box.setFromObject(this.models[kind]); const wide = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), tall = box.max.y;
      for (const t of this.plan.things[kind] ?? []) blocks.push({ x: t.x, z: t.z, r: wide * t.size, top: t.y + tall * t.size });
    }
    for (const d of [5, 8, 12, 17, 23]) blocks.push({ x: -1.59 - .53 * d, z: -5.13 - .85 * d, r: d * .75, top: 2.2 + d * .2 });     // 弾くときの視界。音のボタンの後ろで光ると、字が見にくい
    this.lanterns = new Lanterns(this.hi, blocks); this.scene.add(this.lanterns.group);
  }

  water() {
    // 水面。地面が水面より低い所だけに張り、流れの向きを持たせる
    const S = .7, id = new Map(), pos = [], flow = [], index = [], half = 52;
    const vert = (i, j) => {
      const k = i * 4096 + j;
      if (!id.has(k)) {
        const x = C.x - half + i * S, z = C.z - half + j * S, u = x - C.x, w = z - C.z; let best = 1e9, f = [0, 1];
        for (let q = 1; q < STREAM.length; q++) { const [a, b] = STREAM[q], [c, d] = STREAM[q - 1], r = Math.hypot(a - u, b - w); if (r < best) { best = r; const l = Math.hypot(a - c, b - d); f = [(a - c) / l, (b - d) / l]; } }
        const lx = u - LAKE.u, lw = w - LAKE.w;
        if (lakeAway(u, w) < 3) f = [-lw * .035, lx * .035];      // 湖は、ごくゆっくり回るだけ
        const slow = Math.hypot(u - POND.at[0], w - POND.at[1]) < POND.r + 1 ? .35 : 1;
        id.set(k, pos.length / 3); pos.push(x, WATER, z); flow.push(f[0] * slow, f[1] * slow);
      }
      return id.get(k);
    };
    const wet = (i, j) => height(C.x - half + i * S, C.z - half + j * S) < WATER + .12, m = Math.floor(half * 2 / S);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const w = j * S - half, u = i * S - half;
      if ((u < 8 && lakeAway(u, w) > 1.6) || !(wet(i, j) || wet(i + 1, j) || wet(i, j + 1) || wet(i + 1, j + 1)) || w < -44) continue;
      const [a, b, c, d] = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)]; index.push(a, d, c, a, c, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(index);
    const mat = this.mats.water = dress(new THREE.MeshStandardMaterial({ roughness: .07, transparent: true, depthWrite: false }), {});
    const base = mat.onBeforeCompile, wave = { value: this.maps.water };
    mat.onBeforeCompile = (sh) => {
      base(sh); sh.uniforms.uWave = wave;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 flow; varying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlow = flow;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow; uniform sampler2D uWave, uHeight, uBlades; uniform float uTime, uSpan; uniform vec2 uCenter;')
        .replace('#include <color_fragment>', `
          float deep = - texture2D( uHeight, ( vWorld.xz - uCenter ) / uSpan + .5 ).r + (${WATER.toFixed(3)});
          float t0 = fract( uTime * .22 ), t1 = fract( uTime * .22 + .5 ), tk = abs( t0 * 2. - 1. );
          vec2 fa = vWorld.xz - vFlow * t0 * 2.6, fb = vWorld.xz - vFlow * t1 * 2.6 + .37;
          vec3 wn = mix( texture2D( uWave, fa * .33 ).xyz + texture2D( uWave, fa * .9 ).xyz, texture2D( uWave, fb * .33 ).xyz + texture2D( uWave, fb * .9 ).xyz, tk ) - 1.;
          float fo = mix( texture2D( uBlades, fa * .7 ).r, texture2D( uBlades, fb * .7 ).r, tk );
          float foam = smoothstep( .05, .30, length( vFlow ) ) * smoothstep( .50, .78, fo + .34 * ( 1. - smoothstep( .0, .16, deep ) ) ) * ( .25 + .75 * ( 1. - smoothstep( .02, .22, deep ) ) );
          vec2 fall = vWorld.xz - vec2( ${(C.x + POND.at[0] - Math.sin(CLIFF.turn) * 4.1).toFixed(2)}, ${(C.z + POND.at[1] - Math.cos(CLIFF.turn) * 4.1).toFixed(2)} ); float splash = 1. - smoothstep( .9, 3.4, length( fall ) );
          foam = max( foam, smoothstep( .35, .75, fo + splash * .55 - .1 ) * splash );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .86, .93, .95 ), foam * .8 );
          diffuseColor.a = smoothstep( .0, .10, deep ) * mix( .50, .90, smoothstep( .05, .75, deep ) ); diffuseColor.a = max( diffuseColor.a, foam * .75 * smoothstep( -.02, .03, deep ) );`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( normalize( vec3( wn.x * .16, 1., wn.y * .16 ) ), 0. ) ).xyz );');
    };
    mat.customProgramCacheKey = () => 'meadow-water';
    const sheet = (close) => {
      const part = new THREE.BufferGeometry(), pick = []; for (const k in g.attributes) part.setAttribute(k, g.attributes[k]);
      for (let i = 0; i < index.length; i += 3) if (!close || Math.hypot(pos[index[i] * 3] - C.x, pos[index[i] * 3 + 2] - C.z) < LIVE + 1.5) pick.push(index[i], index[i + 1], index[i + 2]);
      part.setIndex(pick); const o = new THREE.Mesh(part, mat); o.receiveShadow = true; o.renderOrder = 1; o.frustumCulled = false; return o;
    };
    this.pool = sheet(false); this.brook = sheet(true); this.far.add(this.pool); this.near.add(this.brook);

    // 滝。岩の面をさぐって、その少し手前に沿わせる
    const ray = new THREE.Raycaster(), rows = 34, cols = 8, P = [], U = [], I = [], back = new V(-Math.sin(CLIFF.turn), 0, -Math.cos(CLIFF.turn)), side = new V(Math.cos(CLIFF.turn), 0, -Math.sin(CLIFF.turn)), at = new V(C.x + CLIFF.u, 0, C.z + CLIFF.w), line = [];
    const top = 14.6;
    for (let r = 0; r <= rows; r++) { const y = WATER + (top - WATER) * (1 - r / rows); let d = 99; for (const s of [-.9, 0, .9]) { ray.set(at.clone().addScaledVector(back, -12).addScaledVector(side, s).setY(y), back); const hit = ray.intersectObject(this.cliff, true)[0]; if (hit) d = Math.min(d, hit.distance); } line.push(d === 99 ? null : 12 - d + .22); }
    for (let r = 0; r <= rows; r++) line[r] ??= line.find((x, i) => i > r && x !== null) ?? 0;
    for (let r = 1; r <= rows; r++) line[r] = Math.max(line[r], line[r - 1]);               // 落ちた水は、もう岩の方へは戻らない
    line.forEach((d, r) => { for (let k = 0; k <= cols; k++) { const s = k / cols * 2 - 1, wide = 1.35 + .55 * r / rows; const p = at.clone().addScaledVector(back, -(d - .35 * s * s)).addScaledVector(side, s * wide); P.push(p.x, WATER + (top - WATER) * (1 - r / rows), p.z); U.push(k / cols, r / rows); if (r && k) { const b = r * (cols + 1) + k, a = b - cols - 1; I.push(a - 1, b, a, a - 1, b - 1, b); } } });
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); fg.setIndex(I); fg.computeVertexNormals();
    const fm = dress(new THREE.MeshLambertMaterial({ map: this.maps.water, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { round: true, extra: (f) => f.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <map_fragment>', `
          float sp = uTime * .55, a1 = texture2D( map, vec2( vMapUv.x * 1.1, vMapUv.y * .8 - sp ), 4.6 ).r, a2 = texture2D( map, vec2( vMapUv.x * 1.9 + .3, vMapUv.y * 1.3 - sp * 1.5 ), 4.6 ).g,      // 遠くの景色に合わせて、ぼかした画像を使う
            st = a1 * .6 + a2 * .4;
          float edge = min( vMapUv.x, 1. - vMapUv.x ) * 2.;
          diffuseColor.rgb = mix( vec3( .42, .66, .76 ), vec3( 1. ), smoothstep( .30, .70, st + .12 * vMapUv.y ) ) * .94;
          diffuseColor.a = smoothstep( .0, .95, edge + ( st - .5 ) * .35 ) * smoothstep( .0, .07, vMapUv.y ) * smoothstep( 1., .95, vMapUv.y ) * ( .62 + .30 * st );`) });
    this.fall = new THREE.Mesh(fg, fm); this.fall.renderOrder = 2; this.scene.add(this.fall);
    this.foot = at.clone().addScaledVector(back, -line[rows]).setY(WATER);
  }

  /** 舞台のグランドピアノ。ホールと同じ模型を、屋外の光で見せる */
  grand(src) {
    const spec = { piano: [0x0b0b0d, .10, 0], ivory: [0xe6e2d6, .28, 0], gold: [0xd9a441, .34, 1], steel: [0xa8a8aa, .35, 1], felt: [0x7a1519, .95, 0], brass: [0xd8a85a, .3, 1], leather: [0x1d1b1b, .45, 0], black: [0x18181a, .35, 0] }, mats = {};
    const mat = (n) => (mats[n] ??= dress(new THREE.MeshStandardMaterial({ color: spec[n][0], roughness: spec[n][1], metalness: spec[n][2] })));
    const by = Object.fromEntries(src.children.map((o) => [o.name, o])), { layout } = this;
    pullBench(by.piano); this.shine = mat('piano');
    // ホールと同じ座標のまま、舞台の中心から広げる。弾くペンギンと音符もこの中に入れる
    const stand = this.stand = new THREE.Group(); stand.scale.setScalar(GRAND); stand.rotation.y = FACE; stand.position.set(C.x, TOP, C.z).sub(new V(C.x, TOP, C.z).multiplyScalar(GRAND).applyAxisAngle(new V(0, 1, 0), FACE)); stand.updateMatrixWorld(true); this.near.add(stand);
    this.pages(by.piano); stand.add(by.piano);
    by.piano.traverse((o) => { if (o.isMesh) { o.material = mat(o.material.name); o.castShadow = o.receiveShadow = true; } });
    for (const b of layout.colliders) if (b.tag === 'bench') { b.x0 += BENCH_SHIFT; b.x1 += BENCH_SHIFT; }
    // 鍵盤。演奏の動きは piano.js が付ける
    this.keys = [0, 1].map((black) => {
      const items = layout.keys.map((k, i) => ({ i, midi: k[0], black: k[1], pos: k.slice(2) })).filter((k) => k.black === black), one = by[black ? 'key_black' : 'key_white'], m = new THREE.Matrix4(); let g, n;
      one.traverse((o) => { if (o.isMesh) { g = o.geometry; n = o.material.name; } });
      const mesh = new THREE.InstancedMesh(g, mat(n), items.length); items.forEach(({ pos }, k) => mesh.setMatrixAt(k, m.makeTranslation(...pos))); mesh.computeBoundingSphere(); mesh.receiveShadow = true; stand.add(mesh);
      return { mesh, items };
    });
    this.boxes = layout.colliders.filter((b) => b.x1 > BENCH_EDGE - .8 && b.x0 < 1.4 && b.z0 > -8.2 && b.z1 < -6 && b.y0 < 2 && b.y1 < 3).map((b) => { const f = (v, c) => c + (v - c) * GRAND; return { ...b, x0: f(b.x0, C.x), x1: f(b.x1, C.x), z0: f(b.z0, C.z), z1: f(b.z1, C.z), y1: f(b.y1, TOP) }; });
  }

  /** 譜面台に開いて置く楽譜。板の傾きと、下の受け皿の高さをさぐって、受け皿の上に立てかける */
  pages(piano) {
    piano.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), hit = (y) => { ray.set(new V(-1.05, y, C.z), new V(1, 0, 0)); return ray.intersectObject(piano, true)[0]?.point.x; }, a = hit(1.58), b = hit(1.68);      // 1.54 より下は受け皿なので、板の所で測る
    if (a === undefined || b === undefined || Math.abs(a - b) > .1) return;
    const tilt = Math.atan2(b - a, .10), face = (y) => a + (y - 1.58) * (b - a) / .10;
    ray.set(new V(face(1.53) - .02, 1.62, C.z), new V(0, -1, 0)); const shelf = ray.intersectObject(piano, true)[0]?.point.y ?? 1.53;
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), rnd = random(12); cv.width = 512; cv.height = 360;
    g.fillStyle = '#f7f1e1'; g.fillRect(0, 0, 512, 360); g.strokeStyle = g.fillStyle = '#4a4038'; g.lineWidth = 1;
    for (const px of [22, 276]) for (let s = 0; s < 6; s++) {
      const y = 30 + s * 54;
      for (let l = 0; l < 5; l++) { g.beginPath(); g.moveTo(px, y + l * 6); g.lineTo(px + 214, y + l * 6); g.stroke(); }
      for (let n = 0; n < 11; n++) { const x = px + 18 + n * 18 + rnd() * 5, q = y + Math.floor(rnd() * 9) * 3; g.beginPath(); g.ellipse(x, q, 4, 3, -.3, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + 3.6, q); g.lineTo(x + 3.6, q - 19); g.stroke(); }
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const n = 16, geo = new THREE.PlaneGeometry(.38, .244, n, 1).translate(0, .122, 0), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = Math.abs(p.getX(i)) / .19; p.setZ(i, .004 + .022 * Math.sin(Math.min(1, u * 1.15) * Math.PI) * (1 - u * .4)); }
    geo.computeVertexNormals();
    const o = new THREE.Mesh(geo, dress(new THREE.MeshStandardMaterial({ map: t, roughness: .85, side: THREE.DoubleSide })));
    o.rotation.set(0, -Math.PI / 2, 0); o.rotateX(-tilt); o.position.set(face(shelf) - .003, shelf + .003, C.z); o.castShadow = true; this.stand.add(o);
  }

  lights() {
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.fill = new THREE.HemisphereLight(0xffffff, 0x88aa66, 1); this.scene.add(this.sun, this.sun.target, this.fill);
    this.sun.castShadow = true;
    const s = this.sun.shadow, side = this.hi ? 2048 : 1536;
    s.mapSize.set(side, side); Object.assign(s.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 1, far: 150 }); s.bias = -.0006; s.normalBias = .06; s.radius = 2.2;
    s.autoUpdate = false;                          // 影の元は動かないので、時間帯が変わったときだけ作る
    air.uLamps.value.forEach((v, i) => { const l = this.plan.lamps[i]; if (l) v.set(l.x, l.y, l.z, l.light); });
    // 灯りのにじみ
    const dot = this.dot = halo(), glow = (n, size, color, blend = THREE.AdditiveBlending) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const o = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size, color, transparent: true, depthWrite: false, blending: blend, fog: blend !== THREE.AdditiveBlending })); o.frustumCulled = false; o.renderOrder = 4; this.scene.add(o); return o; };
    this.flares = glow(this.plan.lamps.length, 2.6, 0xff9a48);
    // ランタンのガラスに隠れないよう、少しだけカメラへ寄せて描く
    this.flares.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n mvPosition.xyz *= 1. - .22 / max( .5, length( mvPosition.xyz ) ); gl_Position = projectionMatrix * mvPosition;'); };
    this.plan.lamps.forEach((l, i) => this.flares.geometry.attributes.position.setXYZ(i, l.x, l.y, l.z));
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dot, color: 0x0a1206, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); this.blob.renderOrder = 3; this.scene.add(this.blob);
    // 昼は光る綿毛、夜は蛍。滝の水けむり
    const rnd = random(8), n = this.hi ? 90 : 40; this.motes = glow(n, .07, 0xfff0c0); this.drift = Array.from({ length: n }, () => [rnd() * 40 - 20, .2 + rnd() * 3.2, rnd() * 40 - 20, rnd() * 9, .5 + rnd()]);
    this.mist = glow(14, 3.4, 0xffffff, THREE.NormalBlending); this.mist.material.opacity = .13; this.mist.renderOrder = 3;
    this.leaves = petals(this.hi ? 60 : 34); this.scene.add(this.leaves);
    // 木もれ日。大きな木の間から差し込む、うすい光の帯
    const g = new THREE.BufferGeometry(); this.beamRoots = [[-6.2, 3.2, 1.6], [-7.4, 5.6, 1.1], [11.6, -1.6, 1.4]];
    this.beams = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, map: null, vertexColors: true })); this.beams.frustumCulled = false; this.beams.renderOrder = 5; this.scene.add(this.beams);
  }

  shafts(sun, power) {
    const pos = [], col = [], up = new V(...sun).normalize(), side = new V().crossVectors(up, new V(0, 1, 0)).normalize(), k2 = new V().crossVectors(up, side);
    for (const [u, w, r] of this.beamRoots) for (let q = 0; q < 3; q++) {
      const a = q / 3 * Math.PI, s = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(k2, Math.sin(a)), base = new V(C.x + u, height(C.x + u, C.z + w), C.z + w), L = 7;
      for (const [x0, x1] of [[-1, 0], [0, 1]]) {
        const p = (x, t) => { const v = base.clone().addScaledVector(up, t * L).addScaledVector(s, x * r * (1 - .35 * t)); pos.push(v.x, v.y, v.z); const b = (x ? 0 : 1) * Math.sin(Math.PI * Math.min(1, t * .9 + .08)) ** 1.2 * power; col.push(b, b * .92, b * .70); };
        for (let i = 0; i < 6; i++) { const [a0, a1] = [i / 6, (i + 1) / 6]; p(x0, a0); p(x1, a0); p(x1, a1); p(x0, a0); p(x1, a1); p(x0, a1); }
      }
    }
    this.beams.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.beams.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }

  /** 時間帯を変える: day / dusk / night */
  setHour(name) {
    const h = HOURS[name], { scene, renderer, sun } = this;
    this.hour = name; store.setItem('hour', name);
    const dir = new V(...h.sun).normalize();
    const old = [scene.environment, this.mats.water.envMap];
    scene.background = this.sky.target.texture; scene.environment = this.sky.paint(h); scene.environmentIntensity = h.env;
    scene.fog.color.copy(h.fog); scene.fog.density = h.haze;
    sun.position.copy(dir).multiplyScalar(75).add(new V(C.x, 0, C.z)); sun.target.position.set(C.x, 0, C.z); sun.color.copy(h.light); sun.intensity = h.power; sun.shadow.needsUpdate = true;
    this.fill.color.copy(h.sky); this.fill.groundColor.copy(h.earth); this.fill.intensity = h.fill;
    air.uSun.value.copy(dir); air.uGlow.value.copy(h.light).multiplyScalar(h.glow * h.power * .22);
    air.uLamp.value.setRGB(1.0, .56, .25).multiplyScalar(h.lamp * 1.7);
    this.mats.glow.emissiveIntensity = .55 + h.lamp * .75;
    this.flares.material.opacity = .08 + .42 * h.lamp;
    this.leaves.material.uniforms.tint.value.copy(h.light).multiplyScalar(h.power * .19).add(new THREE.Color().copy(h.sky).multiplyScalar(h.fill * .22));
    this.motes.material.color.set(name === 'night' ? 0xc8ff7a : 0xfff0c8); this.motes.material.opacity = h.mote; this.motes.material.size = name === 'night' ? .11 : .055;
    this.shafts(h.sun, name === 'day' ? .020 : name === 'dusk' ? .018 : .004);
    this.mats.water.color.copy(h.water);
    this.exposure = h.expose; this.lanterns.setHour(name);
    this.shine.envMap = scene.environment; this.shine.envMapIntensity = name === 'night' ? 2.2 : .95;
    // 水面に映る景色を、橋のそばで写しておく
    const shade = (r) => { const s = sun.shadow; Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r }); s.camera.updateProjectionMatrix(); s.needsUpdate = true; };
    this.far.visible = true; shade(WIDE);
    const ex = renderer.toneMappingExposure, hide = [this.pool, this.brook, this.lanterns.group, this.flares, this.motes, this.mist, this.beams, this.distance.mesh, this.sail, this.blob, this.leaves];
    this.mats.water.envMap = mirror(renderer, scene, new V(C.x + 20.6, WATER + .9, C.z - 2), hide); this.mats.water.envMapIntensity = 1; this.mats.water.needsUpdate = true;
    // 遠くの景色を写したら、もう描かない
    const over = scene.children.filter((o) => o.visible && o !== this.far && !o.isLight);
    for (const o of over) o.visible = false;
    sun.shadow.needsUpdate = true; this.distance.capture(scene);
    this.far.visible = false; this.vane.capture(renderer, scene);
    for (const o of over) o.visible = true;
    this.far.visible = false; shade(SHADE);
    renderer.toneMappingExposure = ex;
    for (const t of old) if (t && t !== scene.environment) t.dispose();
    this.onHour?.(name);
  }

  /** walker は歩いている人の場所。弾いている間は null */
  update(dt, camera, walker, up) {
    const t = this.time += dt;
    air.uTime.value = t;
    if (walker) air.uWalker.value.set(walker.x, walker.y, walker.z);
    this.blob.visible = !!walker;
    if (walker) {                                  // 足もとの影
      const g = up ? Math.max(height(walker.x, walker.z), Math.hypot(walker.x - C.x, walker.z - C.z) < 3.35 ? .5 : -9) : walker.y, k = 1 / (1 + (walker.y - g) * 1.2);
      this.blob.position.set(walker.x, Math.max(g, WATER) + .025, walker.z); this.blob.scale.setScalar(.95 * BIG * k); this.blob.material.opacity = .46 * k;
    }
    this.sail.rotation.z = -t * .32;
    this.scene.backgroundRotation.y = this.scene.environmentRotation.y = t * .0012;
    const p = this.motes.geometry.attributes.position, night = this.hour === 'night';
    this.drift.forEach(([x, y, z, a, v], i) => {
      const k = t * (night ? .35 : .22) * v, gx = x + Math.sin(k + a) * 1.6 + (night ? 0 : t * .12 * v), gz = z + Math.cos(k * .8 + a * 2) * 1.6, wrap = (q, c) => ((q - c + 20) % 40 + 40) % 40 - 20 + c, px = wrap(gx, camera.position.x), pz = wrap(gz, camera.position.z);
      p.setXYZ(i, px, height(px, pz) + y * (night ? .5 : 1) + .25 * Math.sin(k * 2 + a), pz);
    });
    p.needsUpdate = true;
    const m = this.mist.geometry.attributes.position;
    for (let i = 0; i < m.count; i++) { const a = i * 2.4, k = (t * .16 + i / m.count) % 1; m.setXYZ(i, this.foot.x + Math.cos(a) * (.5 + k * 1.5), WATER + .2 + k * 2.0, this.foot.z + Math.sin(a) * (.5 + k * 1.5)); }
    m.needsUpdate = true;
  }
}
