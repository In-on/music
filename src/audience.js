import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { highpass } from './sound.js';

// 採点モードの観客。丸い頭と円柱の体だけの、顔も模様もない人型が客席の半分に座る
const SEAT_TOP = .47, FRONT = -.15;            // 座面の高さと、席の中心からどれだけ前に座るか(m)

/** 毎回同じ並びにするための乱数 */
function seeded(s) { return () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }; }

/** 座る席の番号を count 個選ぶ。前の列ほど少し埋まりやすい */
export function pickSeats(seats, count, rnd = seeded(20)) {
  const z = seats.map((s) => s[2]), lo = Math.min(...z), hi = Math.max(...z);
  return seats.map((s, i) => ({ i, k: rnd() + .3 * (s[2] - lo) / (hi - lo || 1) })).sort((a, b) => a.k - b.k).slice(0, count).map((x) => x.i);
}

/** 座った人の形。正面は -z(ステージ側)。hand は手に近いほど1、side は左右 */
function person(hi) {
  const parts = [], R = hi ? 18 : 12;
  const add = (g, hand = () => 0, side = 0) => {
    const p = g.attributes.position, clap = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { clap[i * 2] = hand(p.getX(i), p.getY(i), p.getZ(i)); clap[i * 2 + 1] = side; }
    g.setAttribute('clap', new THREE.BufferAttribute(clap, 2));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  /** 2点を結ぶ、端の丸い円柱 */
  const limb = (a, b, r, hand, side) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CapsuleGeometry(r, d.length(), hi ? 4 : 2, hi ? 10 : 7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    g.translate(...A.add(B).multiplyScalar(.5).toArray());
    add(g, hand, side);
  };
  add(new THREE.SphereGeometry(.125, R, hi ? 14 : 9).translate(0, .70, -.02));
  // 肩を丸めた円柱の体
  const body = [[0, 0], [.16, 0], [.172, .03], [.172, .47], [.160, .525], [.125, .562], [.06, .582], [0, .585]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(body, R));
  for (const s of [-1, 1]) {
    limb([s * .085, .055, -.08], [s * .095, .055, -.40], .068);
    limb([s * .095, .03, -.41], [s * .095, -.38, -.43], .052);
    const from = -.06, to = -.29;
    const hand = (x, y, z) => THREE.MathUtils.clamp((z - from) / (to - from), 0, 1);
    limb([s * .19, .46, -.02], [s * .19, .30, -.10], .046, hand, s);
    limb([s * .19, .30, -.10], [s * .085, .36, -.31], .042, hand, s);
  }
  return mergeGeometries(parts);
}

export class Audience {
  constructor(world, scene, quality) {
    const { seats } = world.layout, rnd = seeded(7), who = pickSeats(seats, Math.round(seats.length / 2));
    const geo = person(quality === 'hi'), beat = new Float32Array(who.length * 2);
    const mat = new THREE.MeshStandardMaterial({ roughness: .82, envMap: world.env.hall, envMapIntensity: .75 });
    this.time = { value: 0 };
    this.power = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.time = this.time;
      sh.uniforms.power = this.power;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 clap, beat;\nuniform float time, power;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float on = clamp( power * 1.6 - beat.y * .6, 0.0, 1.0 ), open = .5 + .5 * sin( time * beat.x + beat.y * 40.0 );
          float w = clap.x * clap.x;
          transformed.x -= clap.y * w * on * ( .055 - .10 * open );      // 手を開いて、合わせる
          transformed.y += w * ( on * .10 - ( 1.0 - on ) * .22 );         // たたかないときは、ひざの上
          transformed.y += on * .008 * open + sin( time * .9 + beat.y * 30.0 ) * .002 * step( .2, position.y );`);
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, who.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    who.forEach((i, k) => {
      const [x, y, z] = seats[i], size = .93 + rnd() * .13;
      q.setFromAxisAngle(up, Math.atan2(x + .3, z + 6.5) * .45 + (rnd() - .5) * .16);     // ピアノの方を向く
      this.mesh.setMatrixAt(k, m.compose(new THREE.Vector3(x, y + SEAT_TOP, z + FRONT), q, new THREE.Vector3(size, size, size)));
      const v = .042 + rnd() * .03;
      this.mesh.setColorAt(k, c.setRGB(v, v * .97, v * 1.12));
      beat.set([20 + rnd() * 7, rnd()], k * 2);
    });
    geo.setAttribute('beat', new THREE.InstancedBufferAttribute(beat, 2));
    this.mesh.computeBoundingSphere();
    this.mesh.visible = false;
    this.left = 0;
    // 客席のモデルは座面をたたんだ形なので、座っている席には開いた座面を足す
    const pad = new THREE.InstancedMesh(new THREE.BoxGeometry(.46, .07, .40), new THREE.MeshStandardMaterial({ roughness: .9, envMap: world.env.hall, envMapIntensity: .55 }), who.length);
    pad.material.color.setRGB(.36, .016, .02);
    // 人のひざの分の当たり判定。採点モードの間だけ効く
    this.boxes = who.map((i, k) => {
      const [x, y, z] = seats[i];
      pad.setMatrixAt(k, m.makeTranslation(x, y + SEAT_TOP - .04, z - .24));
      return { x0: x - .2, x1: x + .2, y0: 0, y1: 1.3, z0: z - .62, z1: z - .15, off: true };
    });
    world.layout.colliders.push(...this.boxes);
    pad.computeBoundingSphere();
    this.mesh.add(pad);
    scene.add(this.mesh);
  }

  show(on) {
    this.mesh.visible = on;
    for (const b of this.boxes) b.off = !on;
    if (!on) { this.left = this.power.value = 0; this.hush(); }
  }

  /** 拍手の音を作っておく */
  prepare(sound) {
    this.sound = sound;
    const { ctx } = sound;
    if (!ctx || this.wired === ctx) return;
    this.wired = ctx;
    this.voice = null;
    const [cut, out] = highpass(ctx, 420);     // ゴーという低い音は入れない
    this.bus = cut;
    out.connect(sound.out);
    if (this.buffer) return;           // 音の出口だけつなぎ直した
    this.buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 7), ctx.sampleRate);
    applause(this.buffer.getChannelData(0), this.buffer.getChannelData(1), ctx.sampleRate);
  }

  /** seconds 秒間、force(0〜1)の強さで拍手する */
  applaud(seconds, force = 1) {
    this.left = seconds;
    this.hush();
    const { ctx } = this.sound ?? {};
    if (!ctx || !this.buffer) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime, end = Math.min(seconds, 6.8);
    src.buffer = this.buffer;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.7 * force, t + .5);
    g.gain.setValueAtTime(1.7 * force, t + end * .55);
    g.gain.linearRampToValueAtTime(0, t + end);
    src.connect(g).connect(this.bus);
    src.start(t);
    src.stop(t + end);
    this.voice = { src, g };
  }

  /** 拍手の音を、すっと止める */
  hush() {
    if (!this.voice) return;
    const { src, g } = this.voice, t = this.sound.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0, t, .12);
    try { src.stop(t + .8); } catch { /* もう鳴り終わっている */ }
    this.voice = null;
  }

  /** 演奏が始まるので静かにする */
  quiet() { this.left = 0; this.hush(); }

  update(dt) {
    if (!this.mesh.visible) return;
    this.time.value = (this.time.value + dt) % 1000;
    this.left = Math.max(0, this.left - dt);
    this.power.value += ((this.left > .8 ? 1 : 0) - this.power.value) * (1 - Math.exp(-dt * 3.5));
  }
}

/** 大勢の拍手。手のひらの音を1つずつ、人ごとの速さと位置で重ねる */
export function applause(L, R, sr, rnd = Math.random) {
  const grains = Array.from({ length: 18 }, () => {
    const d = new Float32Array(Math.floor(sr * .045)), hz = 850 + rnd() * 1100, w = 2 * Math.PI * hz / sr, r = Math.exp(-w / (2 * (1.6 + rnd())));
    let y1 = 0, y2 = 0, peak = 0;
    for (let i = 0; i < d.length; i++) {
      const x = (rnd() * 2 - 1) * Math.exp(-i / (sr * .0045)) * Math.min(1, i / (sr * .0004)), y = x + 2 * r * Math.cos(w) * y1 - r * r * y2;
      y2 = y1; y1 = y; d[i] = y * .8 + x * .5;
      peak = Math.max(peak, Math.abs(d[i]));
    }
    for (let i = 0; i < d.length; i++) d[i] /= peak;
    return d;
  });
  for (let p = 0; p < 44; p++) {
    const step = 1 / (3.3 + rnd() * 1.5), pan = rnd(), near = .25 + .75 * rnd() ** 2, mine = Math.floor(rnd() * grains.length);
    for (let t = rnd() * .7; t < L.length / sr - .06; t += step * (.93 + rnd() * .14)) {
      const g = grains[(mine + (rnd() < .3 ? 1 : 0)) % grains.length], a = near * (.7 + rnd() * .5) * .2, at = Math.floor(t * sr), late = Math.floor((pan - .5) * sr * .0006) + 16;
      const l = a * Math.cos(pan * Math.PI / 2), r = a * Math.sin(pan * Math.PI / 2);
      for (let i = 0; i < g.length && at + i + 40 < L.length; i++) { L[at + i + 16] += g[i] * l; R[at + i + late] += g[i] * r; }
    }
  }
}
