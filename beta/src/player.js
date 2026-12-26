// 歩行と当たり判定。layout.json の箱だけを相手にするので、見た目のモデルとは独立して動く。
const EYE = 1.65;
const RADIUS = 0.2;
const STEP_UP = 0.2;
const BODY = 1.7;
const WALK = 1.9;
const RUN = 3.8;

export class Player {
  constructor(colliders, spawn, yaw = 0) {
    this.boxes = colliders;
    this.pos = { x: spawn[0], y: spawn[1], z: spawn[2] };
    this.vel = { x: 0, z: 0 };
    this.fall = 0;
    this.eyeY = this.pos.y + EYE;
    this.yaw = yaw;
    this.pitch = 0;
    this.stride = 0;
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  teleport(x, y, z) {
    Object.assign(this.pos, { x, y, z });
    this.vel.x = this.vel.z = this.fall = 0;
    this.eyeY = y + EYE;
  }

  // mx: 右が+ / mz: 前が+ (どちらも -1..1)
  update(dt, mx, mz, run) {
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const speed = run ? RUN : WALK;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const k = 1 - Math.exp(-dt * 11);
    this.vel.x += ((mx * c - mz * s) * speed - this.vel.x) * k;
    this.vel.z += ((-mx * s - mz * c) * speed - this.vel.z) * k;

    // 速く動いても薄い物を飛び越えないよう、小刻みに進める
    const dist = Math.hypot(this.vel.x, this.vel.z) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.06));
    for (let i = 0; i < n; i++) {
      this.pos.x += (this.vel.x * dt) / n;
      this.pos.z += (this.vel.z * dt) / n;
      this.pushOut();
      this.settle(dt / n);
    }
    this.eyeY += (this.pos.y + EYE - this.eyeY) * (1 - Math.exp(-dt * 12));
    this.stride += dist;
  }

  pushOut() {
    const p = this.pos;
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const b of this.boxes) {
        if (b.off || b.y1 <= p.y + STEP_UP || b.y0 >= p.y + BODY) continue;
        const cx = Math.max(b.x0, Math.min(p.x, b.x1));
        const cz = Math.max(b.z0, Math.min(p.z, b.z1));
        const dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d >= RADIUS) continue;
        hit = true;
        if (d > 1e-6) {
          p.x = cx + (dx / d) * RADIUS;
          p.z = cz + (dz / d) * RADIUS;
        } else {
          const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z];
          const m = e.indexOf(Math.min(...e));
          if (m === 0) p.x = b.x0 - RADIUS;
          else if (m === 1) p.x = b.x1 + RADIUS;
          else if (m === 2) p.z = b.z0 - RADIUS;
          else p.z = b.z1 + RADIUS;
        }
      }
      if (!hit) break;
    }
  }

  ground() {
    const p = this.pos;
    let g = 0;
    for (const b of this.boxes) {
      if (b.off || b.y1 > p.y + STEP_UP) continue;
      if (p.x > b.x0 - 0.08 && p.x < b.x1 + 0.08 && p.z > b.z0 - 0.08 && p.z < b.z1 + 0.08) g = Math.max(g, b.y1);
    }
    return g;
  }

  settle(dt) {
    const g = this.ground();
    if (this.pos.y > g + 0.001) {
      this.fall += 9.8 * dt;
      this.pos.y = Math.max(g, this.pos.y - this.fall * dt);
    } else {
      this.pos.y = g;
    }
    if (this.pos.y === g) this.fall = 0;
  }

  apply(camera) {
    camera.position.set(this.pos.x, this.eyeY, this.pos.z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
