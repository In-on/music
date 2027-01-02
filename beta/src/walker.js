import { C, DOCK, LIVE, REACH, SHORE, STUMP, TOP, WATER, height as land, lakeAway, limit, onDock, turn, unturn } from './land.js';

// 草原を三人称で歩く。地形の高さと、丸や四角の当たり判定だけを相手にする。player.js と同じ使い方ができる
const RADIUS = .27, STEP = .30, BODY = 1.1, WALK = 2.5, RUN = 4.8, JUMP = 4.6, FALL = 11.8;      // 高さ約0.9m、着地まで約0.78秒
const WADE = .34;                                // 水につかる深さ
const NEAR = 1.5, FAR = 9;

export class Walker {
  /** room は部屋の中を歩くとき。{reach 歩ける半径, wall カメラが出られる半径, top カメラの高さの上限}。中心は (0, 0)、床は 0。
   *  四角い部屋は {half 横幅の半分, z: [奥, 手前], top}。カメラだけもっと遠くへ出てよいときは cam に同じ形で書く。solids の四角には box と plain(草原のピアノのように回さない)を付ける */
  constructor({ solids, boxes = [], room = null }, spawn, yaw = 0) {
    this.room = room; this.middle = room ? { x: 0, z: 0 } : C; this.edge = room?.reach ?? REACH;
    this.solids = [...solids, ...boxes.map((b) => ({ ...b, box: true }))];
    this.pos = { x: spawn[0], y: 0, z: spawn[1] };
    this.pos.y = this.floor();
    this.vel = { x: 0, z: 0 };
    this.fall = 0; this.air = false; this.wish = 0; this.aloft = 0;
    this.yaw = yaw; this.pitch = -.07;             // カメラの向き
    this.face = yaw + Math.PI;                     // 体の向き(模型は +z が顔)
    this.zoom = this.want = 5; this.reach = 5; this.eye = this.pos.y;
    this.speed = 0; this.stride = 0;
  }

  look(dx, dy) { this.yaw -= dx; this.pitch = Math.max(-1.2, Math.min(.42, this.pitch - dy)); }
  /** k が1より小さいと近づく */
  dolly(k) { this.want = Math.max(NEAR, Math.min(FAR, this.want * k)); }
  /** 跳ぶ。着地の直前や、段差で足が浮いた直後に押しても、ちゃんと跳ぶ */
  jump() { this.wish = .16; }

  teleport(x, y, z) { Object.assign(this.pos, { x, y, z }); this.vel.x = this.vel.z = this.fall = this.speed = this.wish = 0; this.air = false; this.eye = y; }

  /** 足もとの高さ */
  floor(p = this.pos) {
    let g = this.room ? 0 : Math.max(land(p.x, p.z), WATER - WADE);      // 深い水では、体が半分うく
    for (const b of this.solids) {
      if (b.y1 > p.y + STEP || b.y1 < g) continue;
      const [x, z] = b.box && !b.plain ? unturn(p.x, p.z) : [p.x, p.z];
      if (b.box ? x > b.x0 - .06 && x < b.x1 + .06 && z > b.z0 - .06 && z < b.z1 + .06 : (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < (b.r + .04) ** 2) g = b.y1;
    }
    return g;
  }

  pushOut() {
    const p = this.pos;
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const b of this.solids) {
        if (b.y1 <= p.y + STEP || b.y0 >= p.y + BODY) continue;
        let cx, cz, r = RADIUS, [x, z] = b.box && !b.plain ? unturn(p.x, p.z) : [p.x, p.z];      // 四角はピアノと椅子。ピアノと同じ向きにして比べる
        if (b.box) { cx = Math.max(b.x0, Math.min(x, b.x1)); cz = Math.max(b.z0, Math.min(z, b.z1)); } else { cx = b.x; cz = b.z; r += b.r; }
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        hit = true;
        if (d > 1e-6) { x = cx + dx / d * r; z = cz + dz / d * r; } else if (b.box) {
          const e = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], m = e.indexOf(Math.min(...e));
          if (m === 0) x = b.x0 - r; else if (m === 1) x = b.x1 + r; else if (m === 2) z = b.z0 - r; else z = b.z1 + r;
        } else x += r;
        [p.x, p.z] = b.box && !b.plain ? turn(x, z) : [x, z];
      }
      if (!hit) break;
    }
    if (!this.room) this.shore();
    if (this.room?.half) { const { half, z } = this.room; p.x = Math.max(RADIUS - half, Math.min(half - RADIUS, p.x)); p.z = Math.max(z[0] + RADIUS, Math.min(z[1] - RADIUS, p.z)); return; }
    // 草原の端では、森の手前でそっと止める
    const { middle: c } = this, u = p.x - c.x, w = p.z - c.z, r = Math.hypot(u, w), edge = this.room ? this.edge : limit(u, w);
    if (r > edge) { p.x = c.x + u / r * edge; p.z = c.z + w / r * edge; }
  }

  /** 湖の中か。桟橋の上はよい */
  wet(p = this.pos) { const u = p.x - C.x, w = p.z - C.z; return lakeAway(u, w) < SHORE - .02 && !(onDock(u, w, .02) && this.dry(p)); }
  /** 桟橋の板か、その付け根のかわいた岸に立っているか */
  dry(p) { return p.y > DOCK.top - .12 || land(p.x, p.z) > WATER + .1; }
  /** 湖には入れない。岸では水ぎわで、桟橋では板のふちで止めて、ふちに沿ってすべらせる */
  shore() {
    const p = this.pos, u = p.x - C.x, w = p.z - C.z, d = lakeAway(u, w); if (d >= SHORE) return;
    if (this.dry(p)) {                    // 桟橋の高さにいるとき
      if (onDock(u, w)) return;
      const s = Math.sin(DOCK.turn), c = Math.cos(DOCK.turn), x = u - DOCK.u, y = w - DOCK.w, a = x * c - y * s, l = x * s + y * c, A = DOCK.wide / 2 - .05, B = DOCK.long / 2, a1 = Math.max(-A, Math.min(A, a)), l1 = Math.max(.08 - B, Math.min(B + .25, l));
      if (Math.hypot(a - a1, l - l1) < SHORE - d + .02) { p.x = C.x + DOCK.u + a1 * c + l1 * s; p.z = C.z + DOCK.w - a1 * s + l1 * c; return; }
    }
    const e = .02, gx = lakeAway(u + e, w) - lakeAway(u - e, w), gz = lakeAway(u, w + e) - lakeAway(u, w - e), g = Math.hypot(gx, gz) || 1; p.x += gx / g * (SHORE - d); p.z += gz / g * (SHORE - d);
  }

  update(dt, mx, mz, run) {
    if (this.wish > 0) {
      if (!this.air || (this.fall > 0 && this.aloft < .14)) { this.fall = -JUMP; this.air = this.hopped = true; this.wish = 0; this.aloft = 9; } else this.wish -= dt;
    }
    this.aloft = this.air ? this.aloft + dt : 0;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const top = (run ? RUN : WALK), s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 - Math.exp(-dt * (this.air ? 3 : 10)), old = { ...this.pos };
    this.vel.x += ((mx * c - mz * s) * top - this.vel.x) * k;
    this.vel.z += ((-mx * s - mz * c) * top - this.vel.z) * k;
    // 草原の端では、急に止めずに、外へ向かう速さだけをだんだん弱める
    const eu = this.pos.x - C.x, ew = this.pos.z - C.z, er = Math.hypot(eu, ew), end = this.room ? 0 : limit(eu, ew), out = !this.room && er > end - 1.4 ? (this.vel.x * eu + this.vel.z * ew) / er : 0;
    if (out > 0) { const cut = out - Math.min(out, (end - er) * 2.4); this.vel.x -= cut * eu / er; this.vel.z -= cut * ew / er; }
    const n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / .07));
    for (let i = 0; i < n; i++) {
      const { x, z } = this.pos;
      this.pos.x += this.vel.x * dt / n; this.pos.z += this.vel.z * dt / n;
      this.pushOut(); if (!this.room && this.wet() && !this.wet({ x, y: this.pos.y, z })) { this.pos.x = x; this.pos.z = z; }
      // 岩山のような急な坂は登れない
      if (!this.room && !this.air && land(this.pos.x, this.pos.z) - land(x, z) > 1.6 * Math.hypot(this.pos.x - x, this.pos.z - z) + .002 && this.floor() - this.pos.y > .02 && land(this.pos.x, this.pos.z) > .4) { this.pos.x = x; this.pos.z = z; }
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
    const tx = this.pos.x, ty = this.eye + .80 + .05 * this.zoom, tz = this.pos.z, cp = Math.cos(this.pitch), dx = Math.sin(this.yaw) * cp, dy = -Math.sin(this.pitch), dz = Math.cos(this.yaw) * cp;
    let free = this.zoom;
    for (let q = .5; q <= this.zoom; q += .16) {
      const x = tx + dx * q, y = ty + dy * q, z = tz + dz * q;
      if (this.solids.some((b) => !b.box && b.r > .3 && y < b.y1 && y > b.y0 && (x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + .22) ** 2) || this.solids.some((b) => b.tall && y < b.y1 && y > b.y0 && x > b.x0 - .22 && x < b.x1 + .22 && z > b.z0 - .22 && z < b.z1 + .22)) { free = Math.max(.7, q - .25); break; }
    }
    if (this.room?.half) {                         // 四角い部屋
      const { half, z, top } = this.room.cam ?? this.room, cut = (d, from, lo, hi) => { if (Math.abs(d) > 1e-3) free = Math.min(free, ((d > 0 ? hi : lo) - from) / d); };
      cut(dx, tx, .2 - half, half - .2); cut(dz, tz, z[0] + .2, z[1] - .2); cut(dy, ty, -9, top); free = Math.max(.5, free);
    } else if (this.room) {                               // 部屋では、壁と天井の内側まで
      const { wall, top } = this.room, a = dx * dx + dz * dz, b = tx * dx + tz * dz;
      if (a > 1e-6) free = Math.min(free, (-b + Math.sqrt(Math.max(0, b * b - a * (tx * tx + tz * tz - wall * wall)))) / a);
      if (dy > 1e-3) free = Math.min(free, (top - ty) / dy);
      free = Math.max(.5, free);
    }
    if (!this.room && Math.hypot(tx - C.x, tz - C.z) > REACH) {      // 川の岸では、そのまま描いている広さの外へカメラが出ないようにする
      const u = tx - C.x, w = tz - C.z, a = dx * dx + dz * dz, b = u * dx + w * dz, R = LIVE + .4; if (a > 1e-6) free = Math.max(1.2, Math.min(free, (-b + Math.sqrt(Math.max(0, b * b - a * (u * u + w * w - R * R)))) / a));
    }
    this.reach += (free - this.reach) * (1 - Math.exp(-dt * (free < this.reach ? 18 : 4)));
    let x = tx + dx * this.reach, z = tz + dz * this.reach; if (this.room?.half) { const { half, z: [a, b] } = this.room.cam ?? this.room; x = Math.max(.14 - half, Math.min(half - .14, x)); z = Math.max(a + .14, Math.min(b - .14, z)); }      // 近づくのが遅れても、壁は抜けない
    const over = this.room ? this.solids.reduce((m, b) => (b.wide && x > b.x0 - .15 && x < b.x1 + .15 && z > b.z0 - .15 && z < b.z1 + .15 ? Math.max(m, b.y1) : m), 0) : Math.hypot(x - C.x, z - C.z) < STUMP + .3 ? TOP : land(x, z);
    camera.position.set(x, Math.max(this.room?.half ? Math.min((this.room.cam ?? this.room).top, ty + dy * this.reach) : ty + dy * this.reach, over + .22, this.room ? 0 : WATER + .3), z);
    camera.lookAt(tx, ty, tz);
  }
}
