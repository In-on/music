import * as THREE from 'three';
import { halo } from './nature.js';

/** はじけ飛ぶ粒。水しぶきと、釣れたときのきらめき */
export class Burst {
  constructor(n, o) {
    this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-99), 3));
    this.mesh = new THREE.Points(this.g, new THREE.PointsMaterial({ map: halo(), transparent: true, depthWrite: false, ...o })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
    this.bits = Array.from({ length: n }, () => ({ life: 0 })); this.at = 0;
  }
  add(p, v, life) { Object.assign(this.bits[this.at++ % this.bits.length], { x: p.x, y: p.y, z: p.z, vx: v[0], vy: v[1], vz: v[2], life }); this.mesh.visible = true; }
  update(dt, fall, floor) {
    if (!this.mesh.visible) return;
    const a = this.g.attributes.position; let any = false;
    this.bits.forEach((b, i) => { if (b.life > 0) { b.life -= dt; b.vy -= fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < floor && b.vy < 0) b.life = 0; any = true; } a.setXYZ(i, b.x ?? 0, b.life > 0 ? b.y : -99, b.z ?? 0); });
    a.needsUpdate = true; this.mesh.visible = any;
  }
}
