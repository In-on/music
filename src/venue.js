import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Materials, cell } from './materials.js';
import { halo } from './nature.js';
import { Seaside } from './sea.js';
import { ASSETS as BASE } from './site.js';
import { BIG, GRAND } from './land.js';
import { KEY_GRID, pullBench } from './world.js';

// 学校の体育館と音楽室。歩けて、舞台にグランドピアノがある。形と光は blender/school.py が作り、広さと当たり判定は {school,musicroom}.json に入れる
export const VENUES = {
  gym: { name: '学校の体育館', about: '舞台のある、広い体育館', to: '体育館へ', exposure: 1.0, pitch: -.14, shine: .62, under: (p) => (p.y > .1 ? 'stage' : 'wood') },
  wedding: { plan: 'wedding.json', name: '海の結婚式場', about: '海で釣りもできる、花の式場', to: '海の結婚式場へ', exposure: .94, pitch: -.10, shine: .7, open: true, under: (p) => (p.z < -12.1 ? 'wood' : 'stage') },
  music: { file: 'musicroom', plan: 'musicroom.json', name: '学校の音楽室', about: 'ピアノとドラムのある教室', to: '音楽室へ', exposure: 1.0, pitch: -.16, shine: .75, under: (p) => (Math.abs(p.x - 3.1) < 1.6 && p.z < -2.4 && p.z > -5 ? 'carpet' : 'wood') },
};

export class Venue {
  constructor(id, renderer, quality) { Object.assign(this, { id, renderer, quality }, VENUES[id]); this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x0c0a09); this.textures = []; }

  async load(onProgress = () => {}) {
    const { scene, renderer, quality } = this, id = this.file ?? this.id, mgr = new THREE.LoadingManager(), failed = []; mgr.onProgress = (_, a, b) => onProgress(a / Math.max(b, 18)); mgr.onError = (u) => failed.push(u);
    const json = (u) => fetch(BASE + u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); }), gl = new GLTFLoader(mgr), tl = new THREE.TextureLoader(mgr), waits = [];
    const [plan, layout, tops, room, grand] = await Promise.all([json(this.plan ?? 'school.json'), json('layout.json'), json('light/lightmaps.json'), gl.loadAsync(`${BASE}models/${id}.glb`), gl.loadAsync(BASE + 'models/piano.glb')]), soft = this.open && await gl.loadAsync(`${BASE}models/${id}_soft.glb`), info = this.info = plan[id];
    const mats = this.mats = new Materials({ env: {}, tops: { ...tops, ...info.light }, quality, room: info, aniso: Math.min(quality === 'hi' ? 8 : 4, renderer.capabilities.getMaxAnisotropy()),
      tex: (u) => { let t; waits.push(new Promise((ok) => { t = tl.load(BASE + u, ok, undefined, ok); })); t.flipY = false; this.textures.push(t); return t; } });
    for (const node of [...room.scene.children]) { node.traverse((o) => { if (o.isMesh) o.material = mats.get(o.material.name, node.name.endsWith('_pane') ? null : node.name); }); scene.add(node); }

    if (info.sea) { let wave; waits.push(new Promise((ok) => { wave = tl.load(BASE + 'meadow/water_n.webp', ok, undefined, ok); })); this.textures.push(wave); this.shore = new Seaside(renderer, quality, info.sea); this.shore.build(scene, soft, wave); }

    // ピアノ。弾くどうぶつと音符も入れるので、ホールと同じ座標のまま、舞台の上へ置く
    const stand = this.stand = new THREE.Group(), [px, py, pz] = info.piano, by = Object.fromEntries(grand.scene.children.map((o) => [o.name, o])), m = new THREE.Matrix4(); pullBench(by.piano);
    stand.scale.setScalar(GRAND); stand.position.set(px + .3 * GRAND, py - .5 * GRAND, pz + 7.05 * GRAND); scene.add(stand); stand.add(by.piano); by.piano.traverse((o) => { if (o.isMesh) o.material = mats.get(o.material.name, 'piano'); });
    this.keys = [0, 1].map((black) => {
      const items = layout.keys.map((k, i) => ({ i, midi: k[0], black: k[1], pos: k.slice(2) })).filter((k) => k.black === black); let src; by[black ? 'key_black' : 'key_white'].traverse((o) => { if (o.isMesh) src = o; });
      const geo = src.geometry, off = new Float32Array(items.length * 2), mesh = new THREE.InstancedMesh(geo, mats.get(src.material.name, 'keys', KEY_GRID), items.length); items.forEach(({ i, pos }, k) => { off.set(cell(i, KEY_GRID), k * 2); mesh.setMatrixAt(k, m.makeTranslation(...pos)); });
      geo.setAttribute('lmOffset', new THREE.InstancedBufferAttribute(off, 2)); mesh.computeBoundingSphere(); stand.add(mesh); return { mesh, items };
    });
    stand.updateMatrixWorld(true);
    // カメラと歩くどうぶつの間に来たときに、透けて見えるようにする
    this.grand = new Set(); stand.traverse((o) => { if (o.isMesh) { this.grand.add(o.material); o.renderOrder = -1; } }); for (const g of this.grand) g.transparent = true; this.clear = 1;

    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo(), color: 0x120b06, transparent: true, depthWrite: false })); this.blob.renderOrder = 3; scene.add(this.blob);
    await Promise.all(waits); if (failed.length) throw new Error('読み込めないファイル: ' + failed.join(', '));
    // 床やピアノへの映り込みは、できた部屋をその場で写して作る
    const pm = new THREE.PMREMGenerator(renderer), tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; this.shore?.mild(true); this.shot = pm.fromScene(scene, .01, .1, this.open ? 400 : 60, { size: 256, position: new THREE.Vector3(...info.at) }); renderer.toneMapping = tone; pm.dispose(); this.shore?.mild(false);
    this.env = scene.environment = this.shot.texture; mats.reflect(this.env);
    this.solids = info.boxes.map((b) => ({ ...b, ...(b.r ? {} : { box: true }), plain: true, wide: (b.x1 - b.x0) * (b.z1 - b.z0) > 4 && b.y1 <= 1 }));
  }

  /** 扉の前か */
  atDoor(p) { const [x, z] = this.info.door; return Math.hypot(p.x - x, p.z - z) < 1.9; }

  /** 点 a と b の間にピアノがあるか */
  hides(a, b) {
    for (let i = 0; i <= 24; i++) { const k = i / 24, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k; if (this.solids.some((s) => s.grand && x > s.x0 - .15 && x < s.x1 + .15 && y > s.y0 && y < s.y1 && z > s.z0 - .15 && z < s.z1 + .15)) return true; }
    return false;
  }

  update(dt, walker, camera) {
    this.shore?.update(dt);
    const aim = !this.busy && this.hides(camera.position, { x: walker.pos.x, y: walker.pos.y + .8, z: walker.pos.z }) ? .14 : 1;
    if (this.clear !== aim) { this.clear += (aim - this.clear) * (1 - Math.exp(-dt * 12)); if (Math.abs(aim - this.clear) < .01) this.clear = aim; for (const g of this.grand) g.opacity = this.clear; }
    const { pos } = walker, g = walker.floor(), k = 1 / (1 + (pos.y - g) * 1.2); this.blob.visible = !this.busy;
    this.blob.position.set(pos.x, g + .02, pos.z); this.blob.scale.setScalar(.95 * BIG * k); this.blob.material.opacity = .55 * k;
  }

  /** 演奏中のカメラを、舞台の壁の内側へ収める */
  hold(camera, aim) {
    if (this.open) return;
    const [x, , z] = this.info.piano, { x: a, z: b } = camera.position, back = this.info.z[0] + .35, [lo, hi] = this.id === 'gym' ? [x - 5.9, x + 5.9] : [.3 - this.info.half[0], this.info.half[0] - .3];
    camera.position.set(Math.max(lo, Math.min(hi, a)), camera.position.y, Math.max(back, b)); if (camera.position.x !== a || camera.position.z !== b) camera.lookAt(aim);
  }

  dispose() { for (const t of this.textures) t.dispose(); this.shot?.dispose(); this.shore?.dispose(); this.scene.traverse((o) => { if (o.parent?.name !== 'avatar') { o.geometry?.dispose?.(); } }); this.mats.cache.forEach((m) => m.dispose()); }
}
