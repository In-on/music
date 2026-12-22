import * as THREE from 'three';

const KEYS = 'KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon'.split(' ');   // ド(C4)から半音ずつ

/** ピアノの前に座って鍵盤を弾くモード */
export class Piano {
  constructor(world, sound) {
    this.at = world.layout.piano;
    this.keys = world.keys;
    this.sound = sound;
    this.active = false;
    this.octave = 0;             // 表示する音域。0 が真ん中のド付近
    this.state = new Map();      // midi -> {row, k, pos, held, dip}
    this.keys.forEach((row) => row.items.forEach((it, k) => this.state.set(it.midi, { row, k, pos: it.pos, held: 0, dip: 0 })));
    this.ray = new THREE.Raycaster();
    this.stops = new Map();      // 押しているもの(指やキー) -> {midi, stop}
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.p = new THREE.Vector3();
    this.axis = new THREE.Vector3(0, 0, 1);
    this.one = new THREE.Vector3(1, 1, 1);
  }

  near(p) { return p.y > 0.4 && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 1.9; }

  press(who, midi) {
    const cur = this.stops.get(who);
    if (cur?.midi === midi) return;
    this.release(who);
    if (!this.state.has(midi)) return;
    this.state.get(midi).held++;
    this.stops.set(who, { midi, stop: this.sound.play(midi) });
  }

  release(who) {
    const cur = this.stops.get(who);
    if (!cur) return;
    this.state.get(cur.midi).held--;
    cur.stop();
    this.stops.delete(who);
  }

  releaseAll() { for (const who of [...this.stops.keys()]) this.release(who); }

  keyboard(code, down) {
    const i = KEYS.indexOf(code);
    if (i < 0) return false;
    if (down) this.press(code, 60 + 12 * this.octave + i); else this.release(code);
    return true;
  }

  /** 音域を動かす。端では止まる */
  shift(d) { this.octave = Math.max(-4, Math.min(3, this.octave + d)); }

  /** 鍵盤を見下ろすカメラ。鍵1つが大きく、かつ奥行きも画面に収まる幅を選ぶ */
  view(camera, dt) {      // 遠くから望遠で見ると、端の鍵もまっすぐ並ぶ
    const pitch = 1.225 / 52, half = 1.225 / 2;
    const span = Math.max(13.5 * pitch, 0.152 * camera.aspect);
    const mid = (this.octave * 7 + 0.5) * pitch + 0.012;      // 画面中央に来る位置(真ん中のド〜その上のド を基準)
    const limit = Math.max(0, half - span / 2 + 0.01);
    const goal = Math.max(-limit, Math.min(limit, mid + 3 * pitch));
    this.pan = this.pan === undefined || dt === 0 ? goal : this.pan + (goal - this.pan) * (1 - Math.exp(-dt * 12));
    const front = this.at.x + 0.035, top = 1.235, dist = 1.0, tilt = 0.95;
    const ax = front + 0.108, z = this.at.z + this.pan;
    camera.position.set(ax - Math.cos(tilt) * dist, top + Math.sin(tilt) * dist, z);
    camera.rotation.set(-tilt, -Math.PI / 2, 0, 'YXZ');
    camera.fov = 2 * Math.atan(span / 2 / dist / camera.aspect) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** 画面上の位置(-1..1)にある鍵。無ければ null */
  pick(x, y, camera) {
    this.ray.setFromCamera({ x, y }, camera);
    let best = null;
    for (const row of this.keys) {
      const h = this.ray.intersectObject(row.mesh, false)[0];
      if (h && (!best || h.distance < best.d)) best = { d: h.distance, midi: row.items[h.instanceId].midi };
    }
    return best?.midi ?? null;
  }

  update(dt) {
    const k = 1 - Math.exp(-dt * 38);
    for (const s of this.state.values()) {
      const goal = s.held > 0 ? 1 : 0;
      if (Math.abs(goal - s.dip) < 0.002) { if (s.dip === goal) continue; s.dip = goal; } else s.dip += (goal - s.dip) * k;
      // 奥の支点を中心に、手前が約9mm沈む
      const a = s.dip * 0.026, L = 0.36;
      this.q.setFromAxisAngle(this.axis, a);
      this.p.set(s.pos[0] + L * (1 - Math.cos(a)), s.pos[1] - L * Math.sin(a), s.pos[2]);
      s.row.mesh.setMatrixAt(s.k, this.m.compose(this.p, this.q, this.one));
      s.row.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
