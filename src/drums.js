import * as THREE from 'three';
import { DrumSound } from './drum-sound.js';
import { halo } from './nature.js';

// 音楽室のドラム。いすに座り、画面のまるいボタンか、キーか、ドラムそのものに触れてたたく。
// 太鼓の形は blender/school.py、場所は classroom.json の drums。シンバルとスティックは、動くのでここで作る
/** たたける物。part は classroom.json の名前、x y は画面の中の位置(%)、size は大きさ、key はキー、hand はふだん使う手(-1 右手、1 左手)、pan は左右 */
export const PADS = [
  { id: 'crash', part: 'crash', name: 'クラッシュ', x: 15, y: 17, size: .92, keys: ['KeyW', 'KeyU'], hand: 1, pan: -.35 },
  { id: 'hat', part: 'hat', name: 'ハイハット', x: 7.5, y: 50, size: 1, keys: ['KeyA', 'KeyJ'], hand: 1, pan: -.4 },
  { id: 'open', part: 'hat', name: 'ハイハット\n開く', x: 21, y: 48, size: .8, keys: ['KeyQ'], hand: 1, pan: -.4 },
  { id: 'snare', part: 'snare', name: 'スネア', x: 14.5, y: 82, size: 1.12, keys: ['KeyS', 'KeyK'], hand: 1, pan: -.12 },
  { id: 'tom1', part: 'tom1', name: 'タム 高', x: 33, y: 20, size: .86, keys: ['KeyE'], hand: 1, pan: -.15 },
  { id: 'tom2', part: 'tom2', name: 'タム 低', x: 67, y: 20, size: .86, keys: ['KeyR'], hand: -1, pan: .15 },
  { id: 'ride', part: 'ride', name: 'ライド', x: 85, y: 17, size: .92, keys: ['KeyT', 'KeyI'], hand: -1, pan: .35 },
  { id: 'floor', part: 'floor', name: 'フロアタム', x: 92.5, y: 50, size: 1, keys: ['KeyD', 'KeyL'], hand: -1, pan: .35 },
  { id: 'kick', part: 'kick', name: 'バスドラム', x: 84, y: 82, size: 1.2, keys: ['Space', 'KeyF'], hand: 0, pan: 0 },
];
const STICK = .56, GRIP = .07, SEATED = .644 * .055, V = THREE.Vector3, UP = new V(0, 1, 0);

export class Drums {
  constructor({ sound, avatar, button, kit }) { Object.assign(this, { avatar, button, kit, on: false, voice: new DrumSound(sound) }); this.pads = new Map(); this.build(); }

  build() {
    for (const p of PADS) {
      const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.dataset.hit = p.id; b.style.cssText = `--x:${p.x}%;--y:${p.y}%;--k:${p.size}`; s.textContent = p.name; b.setAttribute('aria-label', p.name.replace('\n', '')); b.append(s); this.kit.append(b); this.pads.set(p.id, b);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.pointerType !== 'mouse' || e.button === 0) this.hit(p.id); });
      b.addEventListener('click', (e) => { if (e.detail === 0) this.hit(p.id); });      // 読み上げやキーボードで押したとき
    }
  }

  /** ドラムのある部屋に入ったら、シンバルとスティックを置く */
  attach(room) {
    this.room = room?.info.drums ? room : null; if (!this.room || this.home === room) { if (this.room) this.voice.prepare(); return; }
    this.home = room; const { scene, env, info: { drums: d } } = room; this.plan = d; this.voice.prepare();
    const gold = new THREE.MeshStandardMaterial({ color: new THREE.Color(.86, .60, .22), metalness: 1, roughness: .27, envMap: env, envMapIntensity: 1.25, side: THREE.DoubleSide }), wood = new THREE.MeshStandardMaterial({ color: new THREE.Color(.72, .47, .25), roughness: .5, envMap: env });
    const plate = (r, flip) => { const g = new THREE.LatheGeometry([[.008, .030], [r * .10, .029], [r * .17, .020], [r * .22, .010], [r * .5, .004], [r * .8, -.004], [r, -.012]].map(([x, y]) => new THREE.Vector2(x, y)), 48); if (flip) g.rotateX(Math.PI); return g; };
    this.parts = Object.fromEntries(Object.entries(d.parts).map(([name, q]) => {
      const at = new V(...q.at), up = new V(...q.up), part = { name, at, up, r: q.r, swing: 0, speed: 0, glow: 0, turn: new THREE.Quaternion().setFromUnitVectors(UP, up) };
      const lit = part.lit = new THREE.Mesh(new THREE.CircleGeometry(q.r * 1.15, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo(), color: 0xffd060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); lit.position.copy(at).addScaledVector(up, q.cymbal ? .035 : .012); lit.quaternion.copy(part.turn); lit.visible = false; lit.renderOrder = 4; scene.add(lit);
      if (q.cymbal) { const c = part.plate = new THREE.Group(); c.add(new THREE.Mesh(plate(q.r), gold)); if (name === 'hat') { const low = new THREE.Mesh(plate(q.r, true), gold); low.position.y = -.022; c.add(low); } c.position.copy(at); c.quaternion.copy(part.turn); scene.add(c); }
      return [name, part];
    }));
    const stick = new THREE.LatheGeometry([[0, -GRIP], [.0125, -GRIP + .006], [.0130, .18], [.0115, .36], [.0066, STICK - .035], [.0060, STICK - .026], [.0095, STICK - .014], [.0080, STICK - .003], [0, STICK]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
    this.sticks = new THREE.Group(); this.hands = [1, -1].map((side) => { const m = new THREE.Mesh(stick, wood); this.sticks.add(m); const part = this.parts[side > 0 ? 'snare' : 'floor']; return { side, m, part, lift: .2, last: 9, tip: part.at.clone().addScaledVector(part.up, .2), grip: new V() }; }); this.sticks.visible = false; scene.add(this.sticks);
  }

  near(p) { const d = this.room && this.plan; return !!d && Math.hypot(p.x - d.seat[0], p.z - d.seat[2] - .35) < 1.9; }

  sit() {
    const { seat } = this.plan; this.on = true; this.time = 0; this.beat = 0; this.nod = 0; this.button.hidden = false; this.sticks.visible = true; this.voice.prepare();
    this.avatar.follow(this.stool = { pos: { x: seat[0], y: seat[1] - SEATED, z: seat[2] }, face: 0, speed: 0, air: false, landed: 0 }, this.room.scene); this.avatar.carry = null;
  }
  stand() { this.on = false; this.button.hidden = true; this.sticks.visible = false; this.avatar.carry = null; for (const b of this.pads.values()) b.classList.remove('on'); }

  hit(id) {
    const p = this.on && PADS.find((q) => q.id === id); if (!p) return false;
    const force = .94 + Math.random() * .12; this.voice.hit(id, force, p.pan);
    const part = this.parts[p.part], b = this.pads.get(id); part.glow = 1; if (part.plate) part.speed += (p.part === 'hat' ? 2.2 : 5.5) * force * (Math.random() < .5 ? -1 : 1);
    b.classList.add('on'); clearTimeout(b.timer); b.timer = setTimeout(() => b.classList.remove('on'), 110);
    if (p.hand) {                                  // 続けてたたくときは、左右の手をかわりばんこに使う
      const [l, r] = this.hands; let h = p.hand > 0 ? l : r; const o = h === l ? r : l; if (h.last < .17 && o.last > h.last && !['hat', 'open'].includes(id)) h = o;
      h.part = part; h.last = 0; h.lift = .01; h.edge = (Math.random() - .5) * .06;
    }
    this.nod = Math.min(1, this.nod + (id === 'kick' || id === 'snare' ? .55 : .3)); return true;
  }
  key(code) { const p = PADS.find((q) => q.keys.includes(code)); return p ? this.hit(p.id) : false; }

  /** 画面に見えているドラムに触れたとき。x y は -1〜1 */
  touch(x, y, camera) {
    const ray = new THREE.Ray(camera.position.clone(), new V(x, y, .5).unproject(camera).sub(camera.position).normalize()), at = new V(); let best = null, near = 99;
    for (const p of Object.values(this.parts)) { const hit = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(p.up, p.at), at); if (hit && at.distanceTo(p.at) < p.r * 1.12 && at.distanceTo(ray.origin) < near) { near = at.distanceTo(ray.origin); best = p.name; } }
    return !!best && this.hit(best);
  }

  /** たたく人の手の行き先を決める。avatar.update の前に呼ぶ */
  update(dt) {
    if (!this.room) return;
    for (const p of Object.values(this.parts)) {
      p.glow *= Math.exp(-dt * 7); p.lit.visible = p.glow > .02; p.lit.material.opacity = p.glow * .75;
      if (p.plate && (Math.abs(p.speed) > .001 || Math.abs(p.swing) > .001)) { p.speed += (-p.swing * 150 - p.speed * 1.9) * dt; p.swing += p.speed * dt; p.plate.quaternion.copy(p.turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.swing * .55, 0, p.swing * .4))); }
    }
    if (!this.on) return;
    this.time += dt; this.nod *= Math.exp(-dt * 7); const { avatar, stool: { pos } } = this, t = this.time, out = {};
    for (const h of this.hands) {
      h.last += dt; if (h.last > 1.6) h.part = this.parts[h.side > 0 ? 'snare' : 'floor'];
      h.lift += ((h.last > 1.6 ? .13 + .012 * Math.sin(t * 2 + h.side) : .20) - h.lift) * (1 - Math.exp(-dt * (h.last < .05 ? 3 : 13)));
      // 手前のふちに近い所をたたく
      const { part } = h, to = new V(pos.x + h.side * .12, part.at.y, pos.z).sub(part.at); to.addScaledVector(part.up, -to.dot(part.up)).normalize(); const goal = part.at.clone().addScaledVector(to, part.r * (part.plate ? .78 : .35) + (h.edge ?? 0)).addScaledVector(part.up, h.lift + (part.plate ? .02 : .01));
      h.tip.lerp(goal, 1 - Math.exp(-dt * (h.last < .12 ? 70 : 20)));
      const elbow = new V(pos.x + h.side * .30, pos.y + .50 + .25 * h.lift, pos.z + .12), dir = h.tip.clone().sub(elbow).normalize(); h.grip.copy(h.tip).addScaledVector(dir, -(STICK - GRIP)); h.dir = dir;
      const own = avatar.root.worldToLocal(h.grip.clone().addScaledVector(dir, -GRIP * .4)); out[h.side > 0 ? 'L' : 'R'] = [own.x, own.y, own.z];
    }
    avatar.carry = { ...out, lean: .07 + .05 * this.nod, nod: .10 + .16 * this.nod, side: .03 * Math.sin(t * 1.7), hop: 0, up: 0 };
  }

  /** どうぶつが動いたあとで、手にスティックを持たせる */
  place() { if (this.on) for (const h of this.hands) { h.m.position.copy(h.grip); h.m.quaternion.setFromUnitVectors(UP, h.dir); } }

  /** たたく人のななめ後ろ上から、ドラムと教室を見わたす */
  view(camera) {
    const { at, seat } = this.plan, s = Math.sin(this.time * .16) * .16; camera.position.set(seat[0] + .62 + s, 2.62, seat[2] - 1.42); camera.lookAt(at[0] - .10, .98, at[2] + .30);
  }
}
