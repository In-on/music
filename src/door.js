const OPEN = 1.75;          // 開く角度(約100度)

export function doorBoxes({ z, halfWidth: w }) {
  return {
    closed: [{ x0: -w, x1: w, z0: z - 0.05, z1: z + 0.05, y0: 0, y1: 2.35, tag: 'door' }],
    open: [-1, 1].map((s) => ({ x0: Math.min(s * (w - 0.04), s * (w + 0.18)), x1: Math.max(s * (w - 0.04), s * (w + 0.18)), z0: z, z1: z + 0.95, y0: 0, y1: 2.35, tag: 'door', off: true })),
  };
}

export class Door {
  constructor(world, boxes) {
    this.leaves = world.doors;
    this.at = world.layout.door;
    this.box = doorBoxes(this.at);
    boxes.push(...this.box.closed, ...this.box.open);
    this.open = false;
    this.t = 0;
  }

  near(p) { return Math.hypot(p.x, p.z - this.at.z) < 2.3; }

  /** 開け閉めする。扉の動く範囲に人がいて閉められないときは false */
  toggle(p) {
    if (this.open && Math.abs(p.x) < this.at.halfWidth + 0.25 && p.z > this.at.z - 0.3 && p.z < this.at.z + 1.2) return false;
    this.open = !this.open;
    if (!this.open) this.setBoxes();
    return true;
  }

  setBoxes() {
    this.box.closed.forEach((b) => { b.off = this.open; });
    this.box.open.forEach((b) => { b.off = !this.open; });
  }

  update(dt) {
    const goal = this.open ? 1 : 0;
    if (this.t === goal) return;
    this.t = goal > this.t ? Math.min(1, this.t + dt / 1.1) : Math.max(0, this.t - dt / 1.1);
    if (this.open && this.t > 0.55) this.setBoxes();
    const e = this.t * this.t * (3 - 2 * this.t);
    for (const { node, side } of this.leaves) node.rotation.y = side * OPEN * e;
  }
}
