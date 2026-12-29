import { C, REACH, STUMP, TOP, WATER, height as land } from './land.js';

// 草原を三人称で歩く。地形の高さと、丸や四角の当たり判定だけを相手にする。player.js と同じ使い方ができる
const RADIUS = .2, STEP = .24, BODY = .8, WALK = 2.3, RUN = 4.6, JUMP = 4.3, FALL = 12.5, FLOAT = .30;
const NEAR = 1.5, FAR = 9;

export class Walker {
  constructor({ solids, bridge, boxes = [] }, spawn, yaw = 0) {
    this.solids = [...solids, ...boxes.map((b) => ({ ...b, box: true }))];
    this.bridge = bridge;
    this.pos = { x: spawn[0], y: 0, z: spawn[1] };
    this.pos.y = this.floor();
    this.vel = { x: 0, z: 0 };
    this.fall = 0; this.air = false;
    this.yaw = yaw; this.pitch = -.07;             // カメラの向き
    this.face = yaw + Math.PI;                     // 体の向き(模型は +z が顔)
    this.zoom = this.want = 4; this.reach = 4; this.eye = this.pos.y;
    this.speed = 0; this.stride = 0;
  }

  look(dx, dy) { this.yaw -= dx; this.pitch = Math.max(-1.2, Math.min(.42, this.pitch - dy)); }
  /** k が1より小さいと近づく */
  dolly(k) { this.want = Math.max(NEAR, Math.min(FAR, this.want * k)); }
  jump() { if (this.air || this.swim) return false; this.fall = -JUMP; this.air = true; return true; }

  teleport(x, y, z) { Object.assign(this.pos, { x, y, z }); this.vel.x = this.vel.z = this.fall = this.speed = 0; this.air = false; this.eye = y; }

  /** 橋の板の上の高さ。橋の外なら null */
  deck(x, z) {
    const b = this.bridge, dx = x - b.x, dz = z - b.z, l = dx * b.c - dz * b.s, w = dx * b.s + dz * b.c;
    return Math.abs(l) < 2.42 && Math.abs(w) < .68 ? b.y + .44 * (1 - (l / 2.45) ** 2) + .02 : null;
  }

  /** 足もとの高さ */
  floor(p = this.pos) {
    let g = land(p.x, p.z);
    this.swim = false;
    const d = this.deck(p.x, p.z);
    if (d !== null && p.y > d - .4) g = Math.max(g, d);
    else if (g < WATER - FLOAT) { g = WATER - FLOAT; this.swim = true; }          // 深い所では浮く
    for (const b of this.solids) {
      if (b.y1 > p.y + STEP || b.y1 < g) continue;
      if (b.box ? p.x > b.x0 - .06 && p.x < b.x1 + .06 && p.z > b.z0 - .06 && p.z < b.z1 + .06 : (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < (b.r + .04) ** 2) g = b.y1;
    }
    return g;
  }

  pushOut() {
    const p = this.pos;
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const b of this.solids) {
        if (b.y1 <= p.y + STEP || b.y0 >= p.y + BODY) continue;
        let cx, cz, r = RADIUS;
        if (b.box) { cx = Math.max(b.x0, Math.min(p.x, b.x1)); cz = Math.max(b.z0, Math.min(p.z, b.z1)); } else { cx = b.x; cz = b.z; r += b.r; }
        const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        hit = true;
        if (d > 1e-6) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else if (b.box) {
          const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = e.indexOf(Math.min(...e));
          if (m === 0) p.x = b.x0 - r; else if (m === 1) p.x = b.x1 + r; else if (m === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
        } else p.x += r;
      }
      if (!hit) break;
    }
    // 草原の端では、森の手前でそっと止める
    const u = p.x - C.x, w = p.z - C.z, r = Math.hypot(u, w);
    if (r > REACH) { p.x = C.x + u / r * REACH; p.z = C.z + w / r * REACH; }
  }

  update(dt, mx, mz, run) {
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const top = (run ? RUN : WALK) * (this.swim ? .6 : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 - Math.exp(-dt * (this.air ? 3 : 10)), old = { ...this.pos };
    this.vel.x += ((mx * c - mz * s) * top - this.vel.x) * k;
    this.vel.z += ((-mx * s - mz * c) * top - this.vel.z) * k;
    const n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / .07));
    for (let i = 0; i < n; i++) {
      const { x, z } = this.pos;
      this.pos.x += this.vel.x * dt / n; this.pos.z += this.vel.z * dt / n;
      this.pushOut();
      // 岩山のような急な坂は登れない
      if (!this.air && land(this.pos.x, this.pos.z) - land(x, z) > 1.6 * Math.hypot(this.pos.x - x, this.pos.z - z) + .002 && this.floor() - this.pos.y > .02 && land(this.pos.x, this.pos.z) > .4) { this.pos.x = x; this.pos.z = z; }
      this.settle(dt / n);
    }
    const moved = Math.hypot(this.pos.x - old.x, this.pos.z - old.z);
    this.speed += (moved / Math.max(dt, .001) - this.speed) * (1 - Math.exp(-dt * 12));
    this.stride += moved;
    if (len > .05) {                               // 進む方へ体を向ける
      const to = Math.atan2(mx * c - mz * s, -mx * s - mz * c), d = Math.atan2(Math.sin(to - this.face), Math.cos(to - this.face));
      this.face += d * (1 - Math.exp(-dt * 9));
    }
  }

  settle(dt) {
    const g = this.floor(), p = this.pos;
    if (this.fall < 0 || p.y > g + (this.air ? .001 : .12)) {
      this.fall += FALL * dt; p.y += -this.fall * dt; this.air = true;
      if (this.fall >= 0 && p.y <= g) { p.y = g; this.landed = this.fall; this.fall = 0; this.air = false; }
    } else { p.y += (g - p.y) * (1 - Math.exp(-dt * 16)); if (Math.abs(p.y - g) < .002) p.y = g; this.fall = 0; this.air = false; }
  }

  /** うしろ上から追うカメラ。木や地面に入らないよう、近づけて避ける */
  apply(camera, dt = .016) {
    this.zoom += (this.want - this.zoom) * (1 - Math.exp(-dt * 9));
    this.eye += (this.pos.y - this.eye) * (1 - Math.exp(-dt * (this.air ? 7 : 11)));
    const tx = this.pos.x, ty = this.eye + .62 + .05 * this.zoom, tz = this.pos.z, cp = Math.cos(this.pitch), dx = Math.sin(this.yaw) * cp, dy = -Math.sin(this.pitch), dz = Math.cos(this.yaw) * cp;
    let free = this.zoom;
    for (let q = .5; q <= this.zoom; q += .16) {
      const x = tx + dx * q, y = ty + dy * q, z = tz + dz * q;
      if (this.solids.some((b) => !b.box && b.r > .3 && y < b.y1 && y > b.y0 && (x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + .22) ** 2)) { free = Math.max(.7, q - .25); break; }
    }
    this.reach += (free - this.reach) * (1 - Math.exp(-dt * (free < this.reach ? 18 : 4)));
    const x = tx + dx * this.reach, z = tz + dz * this.reach, over = Math.hypot(x - C.x, z - C.z) < STUMP + .3 ? TOP : land(x, z);
    camera.position.set(x, Math.max(ty + dy * this.reach, over + .22, WATER + .3), z);
    camera.lookAt(tx, ty, tz);
  }
}
