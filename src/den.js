import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LAMPS, air, dress, halo } from './nature.js';
import { Fire } from './fire.js';
import { ASSETS as BASE } from './site.js';
import { BIG } from './land.js';

// 大木の中の部屋。床の中心が (0, 0, 0)、扉は +z。広さと家具の当たり判定は land.js、形は blender/meadow.py の den
// [x, y, z, 明るさ]。つり下げた3つ、暖炉、机、炉の上
const LIGHTS = [[0, 2.55, -.2, 1.5], [-1.25, 2.8, .75, 1.1], [1.35, 2.9, .35, 1.1], [0, .55, -3.0, 1.9], [2.75, 1.05, 1.1, .5], [.6, 1.6, -3.3, .5]];
const FIRE = 3;

export class Den {
  /** 材質と時間は草原と共通 */
  constructor(meadow) { this.meadow = meadow; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x120a06); this.exposure = 1.0; }

  async load() {
    const { scene, meadow } = this, tl = new THREE.TextureLoader(), [{ scene: room }, ...maps] = await Promise.all([new GLTFLoader().loadAsync(BASE + 'models/den.glb?v=1'), ...['plank', 'bark'].map((n) => tl.loadAsync(BASE + `meadow/${n}_soft.webp?v=1`))]);
    // 壁・天井・柱・木の家具は、木目をぼかしたやわらかい絵にする(tools/soft-wood.py)
    const soft = Object.fromEntries(['plank', 'bark'].map((n, i) => { const map = maps[i]; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return [n, dress(new THREE.MeshLambertMaterial({ map, color: 0xfff2e2, vertexColors: true }), { moss: meadow.maps.blades })]; }));
    room.traverse((o) => { if (o.isMesh) o.material = soft[o.material.name] ?? meadow.mats[o.material.name]; });
    this.sky = new THREE.HemisphereLight(0xfff0da, 0x9a7656, 1.7); this.sun = new THREE.DirectionalLight(0xffe8c8, 1.2); this.sun.position.set(3, 6, 4);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo(), color: 0x140a04, transparent: true, depthWrite: false })); this.blob.renderOrder = 3;
    // 灯りのにじみ
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LIGHTS.flatMap(([x, y, z]) => [x, y, z]), 3));
    this.glows = new THREE.Points(g, new THREE.PointsMaterial({ map: halo(), size: 1.5, color: 0xff9a48, transparent: true, opacity: .30, depthWrite: false, blending: THREE.AdditiveBlending }));
    // 模型に入っている動かない炎をかくして、ゆらめく火に替える。奥の黒い板は、石が突き出ないよう少し手前へ
    room.traverse((o) => { const p = o.geometry?.attributes.position; if (o.material === meadow.mats.paint) { for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getY(i) - .44) < .5 && Math.abs(p.getZ(i) + 3.575) < .012) p.setZ(i, -3.545); p.needsUpdate = true; } if (o.material !== meadow.mats.glow) return; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < .3 && p.getY(i) < .65 && p.getZ(i) < -3.3) p.setXYZ(i, 0, -5, 0); p.needsUpdate = true; });
    this.fire = new Fire(new THREE.Vector3(0, .10, -3.42), !meadow.hi); scene.add(this.fire.root);
    scene.add(room, this.sky, this.sun, this.blob, this.glows);
  }

  /** 灯りは草原と同じ仕組みで計算するので、入っている間だけ、部屋の灯りに入れ替える */
  enter() {
    this.kept ??= { lamps: air.uLamps.value.map((v) => v.clone()), color: air.uLamp.value.clone(), glow: this.meadow.mats.glow.emissiveIntensity };
    for (let i = 0; i < LAMPS; i++) { const l = LIGHTS[i]; if (l) air.uLamps.value[i].set(...l); else air.uLamps.value[i].set(0, -99, 0, 0); }
    air.uLamp.value.setRGB(1, .74, .48).multiplyScalar(.72); this.meadow.mats.glow.emissiveIntensity = 1.25;
    this.scene.environment = this.meadow.scene.environment; this.scene.environmentIntensity = .3;
    this.sun.intensity = this.meadow.hour === 'night' ? .5 : 1.2; this.sky.intensity = this.meadow.hour === 'night' ? 1.2 : 1.7;
  }

  leave() {
    if (!this.kept) return;
    this.kept.lamps.forEach((v, i) => air.uLamps.value[i].copy(v)); air.uLamp.value.copy(this.kept.color); this.meadow.mats.glow.emissiveIntensity = this.kept.glow;
    this.kept = null;
  }

  update(dt, walker, camera) {
    const t = air.uTime.value += dt, { pos } = walker, g = walker.floor(), k = 1 / (1 + (pos.y - g) * 1.2);
    air.uLamps.value[FIRE].w = LIGHTS[FIRE][3] * this.fire.light;      // 暖炉の火のゆらぎ
    this.fire.update(dt, camera);
    this.blob.position.set(pos.x, g + .035, pos.z); this.blob.scale.setScalar(.95 * BIG * k); this.blob.material.opacity = .5 * k;
  }
}
