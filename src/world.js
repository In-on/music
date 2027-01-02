import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Materials, cell, glass } from './materials.js';
import { ASSETS as BASE } from './site.js';

const GLB = ['hall', 'stage', 'curtain', 'rails', 'lights', 'piano', 'seat', 'plants', 'door', 'lobby', 'backstage'];
export const BENCH_EDGE = -1.12, BENCH_SHIFT = .12;      // この x より手前が椅子。寄せる長さ(m)
export const KEY_GRID = 10;
const SEAT_GRID = 13;

/** 椅子を、弾きやすいようにピアノへ寄せる */
export function pullBench(node) {
  node.updateMatrixWorld(true);
  node.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, v = new THREE.Vector3(), back = o.matrixWorld.clone().invert();
    for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).x < BENCH_EDGE) { v.x += BENCH_SHIFT; v.applyMatrix4(back); p.setXYZ(i, v.x, v.y, v.z); }
  });
}

/** モデルと焼き込んだ光を読み込んで scene に組み立てる */
export async function loadWorld(renderer, scene, { quality, onProgress }) {
  const mgr = new THREE.LoadingManager();
  mgr.onProgress = (_, done, total) => onProgress(done / Math.max(total, 48));
  const failed = [];
  mgr.onError = (u) => failed.push(u);
  const json = (u) => fetch(BASE + u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });

  const gl = new GLTFLoader(mgr), tl = new THREE.TextureLoader(mgr), hl = new HDRLoader(mgr);
  const [layout, tops, envHall, envLobby, envBack, ...files] = await Promise.all([
    json('layout.json'), json('light/lightmaps.json'),
    hl.loadAsync(BASE + 'light/env_hall.hdr'), hl.loadAsync(BASE + 'light/env_lobby.hdr'), hl.loadAsync(BASE + 'light/env_backstage.hdr'),
    ...GLB.map((n) => gl.loadAsync(`${BASE}models/${n}.glb`)),
  ]);

  const pm = new THREE.PMREMGenerator(renderer);
  const toEnv = (t) => { const r = pm.fromEquirectangular(t).texture; t.dispose(); return r; };
  const env = { hall: toEnv(envHall), lobby: toEnv(envLobby), backstage: toEnv(envBack) };
  pm.dispose();

  const textures = [];
  const mats = new Materials({
    env, tops, quality,
    aniso: Math.min(quality === 'hi' ? 8 : 4, renderer.capabilities.getMaxAnisotropy()),
    tex: (u) => {
      let t;
      textures.push(new Promise((res) => { t = tl.load(BASE + u, res, undefined, res); }));
      t.flipY = false;
      return t;
    },
  });

  const world = { layout, env, base: BASE, doors: [] };
  const byName = {};
  files.forEach((f, i) => {
    const group = GLB[i];
    for (const node of [...f.scene.children]) {
      byName[node.name] = node;
      if (group === 'seat' || node.name.startsWith('key_')) continue;
      node.traverse((o) => {
        if (o.isMesh) o.material = o.material.name === 'glass' ? glass() : mats.get(o.material.name, group);
      });
      scene.add(node);
    }
  });

  // 椅子を、弾きやすいようにピアノへ寄せる。椅子はピアノと同じモデルに入っている
  pullBench(byName.piano);
  for (const b of layout.colliders) if (b.tag === 'bench') { b.x0 += BENCH_SHIFT; b.x1 += BENCH_SHIFT; }

  // 同じ形の物(客席・鍵盤)はまとめて描く
  const instances = (name, group, grid, items) => {
    const meshes = [];
    byName[name].traverse((o) => { if (o.isMesh) meshes.push(o); });
    return meshes.map((src) => {
      const geo = src.geometry.clone();
      const off = new Float32Array(items.length * 2);
      const im = new THREE.InstancedMesh(geo, mats.get(src.material.name, group, grid), items.length);
      const m = new THREE.Matrix4();
      items.forEach(({ i, pos }, k) => {
        off.set(cell(i, grid), k * 2);
        im.setMatrixAt(k, m.makeTranslation(...pos));
      });
      geo.setAttribute('lmOffset', new THREE.InstancedBufferAttribute(off, 2));
      im.computeBoundingSphere();
      scene.add(im);
      return im;
    });
  };
  const n = layout.seats.length;
  // 客席は前後左右の4つに分け、画面に入らないかたまりは描かない
  const zs = layout.seats.map((p) => p[2]), middle = (Math.min(...zs) + Math.max(...zs)) / 2;
  const blocks = (name, items) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const part = items.filter(({ pos }) => (pos[0] < 0 ? -1 : 1) === x && (pos[2] < middle ? -1 : 1) === z);
      if (part.length) instances(name, 'seat', SEAT_GRID, part);
    }
  };
  blocks('seat', layout.seats.map((pos, i) => ({ i, pos })));
  blocks('seat_end', layout.seatEnds.map((pos, i) => ({ i: n + i, pos })));
  world.keys = [0, 1].map((black) => {
    const items = layout.keys.map((k, i) => ({ i, midi: k[0], black: k[1], pos: k.slice(2) })).filter((k) => k.black === black);
    return { mesh: instances(black ? 'key_black' : 'key_white', 'keys', KEY_GRID, items)[0], items };
  });

  for (const [name, side] of [['door_L', -1], ['door_R', 1]]) {
    const node = byName[name];
    node.position.set(side * layout.door.halfWidth, 0, layout.door.z);
    world.doors.push({ node, side });
  }

  /** 壁の向こうで見えない部屋は描かない。at はカメラの場所、shut は扉が閉まっているか */
  world.cull = (at, shut) => {
    byName.backstage.visible = !(shut && at.z > 9.3);
    byName.lobby.visible = !(shut && at.x < -6.4 && at.z < -8.9);
  };

  await Promise.all(textures);
  if (failed.length) throw new Error('読み込めないファイル: ' + failed.join(', '));
  return world;
}
