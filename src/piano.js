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

  /** ring は離したあとの響きの長さ(秒) */
  press(who, midi, ring, vel) {
    const cur = this.stops.get(who);
    if (cur?.midi === midi) return;
    this.release(who);
    if (!this.state.has(midi)) return;
    this.state.get(midi).held++;
    this.stops.set(who, { midi, stop: this.sound.play(midi, ring, vel) });
    this.onKey?.(midi, true);
  }

  release(who) {
    const cur = this.stops.get(who);
    if (!cur) return;
    const s = this.state.get(cur.midi);
    s.held--;
    cur.stop();
    this.stops.delete(who);
    if (!s.held) this.onKey?.(cur.midi, false);
  }

  /** 時刻(音の時計の秒)を指定して鳴らす。鍵とボタンの動きも合わせる。88鍵の外でも音は鳴る */
  strike(midi, vel, at) {
    const { sound } = this, s = this.state.get(midi);
    const stop = sound.play(midi, 0.3, vel, at);
    const later = (t, f) => setTimeout(f, Math.max(0, (t - sound.ctx.currentTime) * 1000));
    let down = false, up = false;
    const lift = () => {
      if (up) return;
      up = true;
      clearTimeout(timer);
      if (down && s && !--s.held) this.onKey?.(midi, false, true);
    };
    const timer = later(at, () => { down = true; if (s) { s.held++; this.onKey?.(midi, true, true); } });
    return {
      release: (t) => { stop(Math.max(t, at)); later(Math.max(t, at + 0.09), lift); },
      cancel: () => { stop.cancel(); lift(); },
    };
  }

  releaseAll() { for (const who of [...this.stops.keys()]) this.release(who); }

  keyboard(code, down) {
    const i = KEYS.indexOf(code);
    if (i < 0) return false;
    if (down) this.press(code, 60 + 12 * this.octave + i); else this.release(code);
    return true;
  }

  /** 椅子の斜め後ろから、ピアノを画面の上半分に収めるカメラ */
  view(camera) {
    camera.position.set(this.at.x - 1.75, 2.75, this.at.z - 0.95);
    camera.lookAt(this.at.x + 0.25, 0.62, this.at.z);
    camera.fov = 2 * Math.atan(Math.max(0.62, 0.8 / camera.aspect)) * 180 / Math.PI;
    camera.updateProjectionMatrix();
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
