import * as THREE from 'three';
import { Angler, FISH } from './angling.js';
import { Trout, shade } from './fish.js';
import { C, DOCK, LAKE, WATER, height, lakeAway } from './land.js';
import { dress, halo } from './nature.js';
import { Splash } from './splash.js';

const V = THREE.Vector3, UP = new V(0, 1, 0), $ = (id) => document.getElementById(id);
const ROD = 1.62, RINGS = 15, SIDES = 7, THREAD = 18, FLIGHT = [.50, 1.15];      // 竿の長さ、投げたウキが飛んでいる時間
const ease = (k) => k * k * (3 - 2 * k), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const away = (x, z) => lakeAway(x - C.x, z - C.z);

/** はじけ飛ぶ粒。水しぶきと、釣れたときのきらめき */
class Burst {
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

/** 水面に広がる輪 */
class Rings {
  constructor(n) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = cv.height = 128;
    const f = g.createRadialGradient(64, 64, 30, 64, 64, 63); for (const [k, a] of [[0, 0], [.40, .06], [.62, .14], [.76, .50], [.84, .16], [.93, .30], [1, 0]]) f.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), n);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.all = Array.from({ length: n }, () => ({ t: 1 })); this.at = 0; this.m = new THREE.Matrix4(); this.c = new THREE.Color();
    this.all.forEach((_, i) => { this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c.setScalar(0)); });
  }
  add(x, z, size = .7, power = .5, wait = 0) { Object.assign(this.all[this.at++ % this.all.length], { x, z, size, power, t: -wait }); }
  update(dt, bright) {
    let any = false;
    this.all.forEach((r, i) => {
      if (r.t >= 1) return;
      any = true; r.t += dt / (.7 + r.size * .7); const k = clamp(r.t), s = k >= 1 || r.t < 0 ? 0 : r.size * (.12 + 1.9 * (1 - (1 - k) ** 2));
      this.mesh.setMatrixAt(i, this.m.makeScale(s, 1, s).setPosition(r.x, WATER + .012, r.z)); this.mesh.setColorAt(i, this.c.setScalar(r.power * bright * (1 - k) ** 1.5));
    });
    this.mesh.visible = any; if (any) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
}

/** 妄想の湖での釣り。魚影と波紋はいつも動き、on の間は竿とカメラも受け持つ */
export class Fishing {
  constructor({ meadow, avatar, walker, sound, bag, phone, closed }) {
    Object.assign(this, { meadow, avatar, walker, sound, bag, phone, closed });
    this.on = false; this.noise = new Splash(sound); this.time = 0; this.game = new Angler((what, data) => this.hear(what, data));
    const scene = this.scene = meadow.scene, lam = (o) => dress(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }));
    this.rings = new Rings(16); this.drops = new Burst(70, { size: .075, color: 0xeaf6ff, opacity: .95 }); this.stars = new Burst(46, { size: .15, color: 0xffd76a, blending: THREE.AdditiveBlending, fog: false });
    // 竹の竿。根もとは糸を巻いた持ち手で、節がある
    const col = [], uv = [], ix = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      const t = i / (RINGS - 1), c = t < .13 ? [.16, .055, .035] : t > .97 ? [.55, .16, .10] : i % 3 === 1 ? [.26, .15, .045] : [.60, .42, .15];
      col.push(...c); uv.push(0, 0); if (i) { const a = (i - 1) * SIDES + j, b = (i - 1) * SIDES + (j + 1) % SIDES; ix.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
    }
    const tube = (n, index) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(index); return g; };
    const rg = tube(RINGS * SIDES, ix); rg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.rod = new THREE.Mesh(rg, lam({}));
    const li = []; for (let i = 1; i < THREAD; i++) { const a = i * 2; li.push(a - 2, a - 1, a, a - 1, a + 1, a); }
    this.line = new THREE.Mesh(tube(THREAD * 2, li), new THREE.MeshBasicMaterial({ color: 0xf4f6ee, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false })); this.line.renderOrder = 4;
    this.float = new THREE.Group();
    const ball = (r, sy, y, color) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), dress(new THREE.MeshStandardMaterial({ color, roughness: .35 }))); o.scale.y = sy; o.position.y = y; this.float.add(o); return o; };
    ball(.036, 1.05, .012, 0xd8301c); ball(.0345, 1.1, -.012, 0xf4eee0); ball(.008, 5.5, .075, 0xffb03a);
    this.float.scale.setScalar(1.35); this.fish = new Trout();
    const mark = document.createElement('canvas'), g = mark.getContext('2d'); mark.width = mark.height = 128; g.font = '900 112px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = '#5a1a08'; g.strokeText('!', 64, 68); g.fillStyle = '#ffd23e'; g.fillText('!', 64, 68);
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mark), transparent: true, depthTest: false, fog: false, toneMapped: false })); this.mark.renderOrder = 9;
    this.gear = [this.rod, this.line, this.float, this.mark]; for (const o of this.gear) { o.visible = false; o.frustumCulled = false; }
    this.shades = Array.from({ length: 3 }, (_, i) => { const m = shade(), a = i * 2.1; scene.add(m); return { m, x: C.x + LAKE.u + Math.cos(a) * 1.1, z: C.z + LAKE.w + Math.sin(a) * 1.1, face: a, speed: .2, to: null, rest: i, size: .30 + .06 * i, show: 1 }; });
    scene.add(this.rings.mesh, this.drops.mesh, this.stars.mesh, this.fish.root, ...this.gear);
    this.tip = new V(); this.bob = new V(); this.bobV = new V(); this.land = new V(); this.grip = new V(); this.look = new V(); this.eye = new V(); this.hook = new V(); this.start = new V(); this.wag = 0;
    this.raise = 1; this.raiseV = 0; this.bend = 0; this.bendV = 0;
    this.buttons();
  }

  // ---------- 画面のボタンと文字 ----------
  buttons() {
    const cast = $('cast');
    cast.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); this.press(); });
    cast.addEventListener('click', (e) => { if (!e.detail) { this.press(); setTimeout(() => this.release(), 160); } });      // 読み上げ機能などからの操作
    for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => this.release());
    $('reelout').addEventListener('click', () => this.leave());
    $('gotagain').addEventListener('click', () => this.again());
    $('gotend').addEventListener('click', () => this.leave());
  }
  press() { if (!this.on || this.game.state === 'show') return; $('cast').classList.add('down'); this.game.press(); this.label(); }
  release() { $('cast').classList.remove('down'); this.game.release(); }
  /** キーボードの決定。魚を見せているときは、もう一度かまえる */
  key(down) { if (!down) this.release(); else if (this.game.state === 'show') { if (this.game.t > .6) this.again(); } else this.press(); }
  again() { this.game.again(); this.stow(); this.label(); }

  say(text, kind = '') { const el = $('fishsay'); if (el.textContent !== text) el.textContent = text; el.className = kind; }
  label() {
    const { state, wild } = this.game, b = $('cast'), words = { idle: '投げる', cast: '', wait: 'あげる', bite: '引く！', fight: wild ? 'はなす！' : '引く', land: '', show: '' }[state];
    if (b.textContent !== words) b.textContent = words;
    b.hidden = state === 'show'; b.disabled = !words; b.dataset.now = state === 'fight' && wild ? 'wild' : state;
    $('pull').hidden = state !== 'fight'; $('got').hidden = state !== 'show'; $('fishsay').hidden = state === 'show' || state === 'land';
    if (state === 'idle' && !this.told) this.say(this.phone ? '「投げる」を押すと、ウキを湖へ投げます' : 'スペースキーか「投げる」で、ウキを湖へ投げます');
    else if (state === 'wait') this.say('ウキが深くしずんだら、すぐに引いてください');
    else if (state === 'bite') this.say('今です！', 'hot');
    else if (state === 'fight') this.say(wild ? 'あばれています！ 指をはなして' : '押し続けて、引きよせてください', wild ? 'hot' : '');
  }

  // ---------- 始める・やめる ----------
  /** 釣りができる場所にいるか。水ぎわか、桟橋の上 */
  near(p) { return !this.on && !this.walker.air && p.y > WATER - .02 && away(p.x, p.z) < .85; }

  enter() {
    const { walker: w } = this, u = w.pos.x - C.x - DOCK.u, v = w.pos.z - C.z - DOCK.w, s = Math.sin(DOCK.turn), c = Math.cos(DOCK.turn), along = u * s + v * c, side = u * c - v * s;
    this.on = true; this.time = 0; this.told = null; this.game.reset(); w.vel.x = w.vel.z = 0; w.speed = 0;
    // 桟橋にいるときは、水に近い端へ寄る
    this.step = Math.abs(side) < DOCK.wide / 2 + .1 && Math.abs(along) < DOCK.long / 2 + .1 ? { x: C.x + DOCK.u - s * .52 - c * .12, z: C.z + DOCK.w - c * .52 + s * .12 } : null;
    const from = this.step ?? w.pos, ax = C.x + LAKE.u - from.x, az = C.z + LAKE.w - from.z;
    this.toward = this.step ? DOCK.turn + Math.PI : Math.atan2(ax, az);
    this.view(from); this.turn = { az: 0, el: 0 };
    this.sound.prepare([67, 71, 72, 74, 76, 79, 84, 88]);
    this.stow(); this.label(); $('fish').hidden = false;
    this.focus = new V(w.pos.x, w.pos.y + .9, w.pos.z); this.camAz = Math.atan2(this.eye.x - w.pos.x, this.eye.z - w.pos.z); this.camEl = .25; this.camD = 4.2; this.fresh = true;
  }

  leave() {
    if (!this.on) return;
    this.on = false; this.game.reset(); this.avatar.carry = null; for (const o of this.gear) o.visible = false; this.fish.root.visible = false; $('fish').hidden = true;
    const { walker: w } = this; w.yaw = this.camAz; w.pitch = -.16; w.want = 5; w.zoom = w.reach = this.camD;
    this.free(); this.closed();
  }

  /** うしろの左右どちらかから映す。物にじゃまされず、舞台や滝が見える方を選ぶ */
  view(p) {
    let best = -9;
    for (const q of [.92, -.92, .6, -.6, 1.2, -1.2]) {
      const a = this.toward + Math.PI + q; let free = 3.7;
      for (let d = .8; d < 3.8; d += .15) { const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (this.walker.solids.some((b) => b.r > .25 && b.y1 > p.y + 1.1 && (b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + .3) ** 2)) { free = d - .3; break; } }
      const lx = C.x + 4 - p.x, lz = C.z - 6 - p.z, score = free * .6 - (Math.sin(a) * lx + Math.cos(a) * lz) / Math.hypot(lx, lz) - Math.abs(Math.abs(q) - .92) * .5;
      if (score > best) { best = score; this.back = a; this.far = free; }
    }
  }

  stow() { this.fish.root.visible = false; this.float.visible = this.line.visible = this.rod.visible = true; this.bob.copy(this.tip); this.bobV.set(0, 0, 0); this.free(); }
  free() { if (this.prey) { this.prey.busy = false; this.prey = null; } }

  // ---------- 決まりごとからの知らせ ----------
  hear(what, data) {
    const { noise, bob } = this, buzz = (ms) => navigator.vibrate?.(ms), hint = (text) => { this.told = text; this.say(text); };
    if (what === 'cast') { noise.swing(); this.aim(); this.told = null; this.say(''); } else if (what === 'plop') {
      noise.plop(); this.splash(bob, 10, .8); this.rings.add(bob.x, bob.z, .55, .55); this.rings.add(bob.x, bob.z, .9, .4, .16);
      this.prey = this.shades.reduce((a, b) => (Math.hypot(a.x - bob.x, a.z - bob.z) > Math.hypot(b.x - bob.x, b.z - bob.z) ? a : b)); this.prey.busy = true;
    } else if (what === 'nibble') { noise.nibble(); this.dip = .32; this.rings.add(bob.x, bob.z, .30, .5); } else if (what === 'bite') {
      noise.bite(); buzz([70, 40, 70]); this.splash(bob, 12, 1); this.rings.add(bob.x, bob.z, .6, .7); this.bendV += 5; this.pop = 0;
    } else if (what === 'hook') { noise.splash(.8); buzz(40); this.raiseV += 7; this.bendV += 7; this.splash(bob, 16, 1.3); this.hook.copy(bob); this.start.copy(bob); this.tick = 0; } else if (what === 'thrash') { noise.splash(1); buzz(60); this.bendV += 5; this.splash(this.hook, 18, 1.4); this.rings.add(this.hook.x, this.hook.z, .9, .6); } else if (what === 'snap') { noise.snap(); this.raiseV += 6; this.bendV -= 12; hint('糸が切れてしまいました。あばれている間は、はなしましょう'); this.flee(); } else if (what === 'lost') { noise.away(); hint('逃げられました。もう少し長く押して、引きよせましょう'); this.flee(); } else if (what === 'miss') { noise.away(); hint('逃げられました。ウキが深くしずんだら、すぐに引いてください'); this.flee(); } else if (what === 'early') { noise.plop(.5); hint('少し早かったようです。つついているだけの間は、待ちましょう'); this.flee(); } else if (what === 'reel') { noise.plop(.4); hint('ウキをあげました。もう一度投げられます'); this.free(); } else if (what === 'up') {
      noise.splash(1.3); buzz(80); this.splash(this.hook, 30, 1.9); this.rings.add(this.hook.x, this.hook.z, 1.2, .8); this.rings.add(this.hook.x, this.hook.z, .8, .6, .12);
      this.fish.root.visible = true; this.float.visible = this.line.visible = false; this.cm = this.game.fish.cm; if (this.prey) this.prey.show = 0; this.free();
    } else if (what === 'got') this.got(data);
    this.label();
  }

  got(f) {
    const kind = FISH.find((k) => k.id === f.id), { first, record } = this.bag.add(f), big = f.cm >= kind.big, tag = first ? '初めて釣った！ 図鑑にのりました' : record ? '最高記録！' : big ? '大物！' : '';
    this.caught?.(first);
    this.noise.got(big || first || record);
    for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, v = 1.1 + Math.random() * 1.1; this.stars.add(this.fish.root.position, [Math.cos(a) * v, .5 + Math.random() * 1.6, Math.sin(a) * v], .7 + Math.random() * .6); }
    $('gotname').textContent = kind.name; $('gotcm').textContent = f.cm.toFixed(1); $('gottag').textContent = tag; $('gottag').hidden = !tag; $('gotbest').textContent = `これまでに ${this.bag.get(f.id).n}匹　最高 ${this.bag.get(f.id).best.toFixed(1)} cm`;
  }

  /** 落とす場所。かまえた向きの、水の中ほど */
  aim() {
    const { walker: w } = this, a = this.toward + (Math.random() - .5) * .42; let far = 1.5, best = [1e9, 1.8];
    for (let d = 1.3; d < 3.5; d += .1) { const q = away(w.pos.x + Math.sin(a) * d, w.pos.z + Math.cos(a) * d); if (q < -.75) far = d; if (q < best[0]) best = [q, d]; }
    const d = best[0] > -.75 ? best[1] : Math.min(far, 1.75 + Math.random() * .7); this.land.set(w.pos.x + Math.sin(a) * d, WATER, w.pos.z + Math.cos(a) * d); this.thrown = false;
  }

  splash(p, n, up) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = (.25 + Math.random() * .7) * up ** .5; this.drops.add({ x: p.x, y: WATER + .02, z: p.z }, [Math.cos(a) * v, (.9 + Math.random() * 1.5) * up, Math.sin(a) * v], 1.2); } }
  /** 魚影が、さっと逃げる */
  flee() { const f = this.prey; if (f) { f.dash = 1.1; f.to = null; } this.free(); }

  // ---------- 毎回の動き ----------
  /** いつも動く物。魚影、波紋、しぶき */
  water(dt) {
    const { rings } = this, hour = this.meadow.hour, bright = hour === 'night' ? .5 : 1; this.wag += dt;
    for (const f of this.shades) {
      const mine = f === this.prey && this.on, { state } = this.game; let sp = .20, tx, tz;
      if (mine && state === 'fight') { f.x = this.hook.x; f.z = this.hook.z; f.show = 0; } else {
        if (mine && state !== 'idle') {                          // ウキへ近づき、手前で様子を見る
          const near = state === 'bite' || this.dip > 0 ? .10 : .42, dx = f.x - this.bob.x, dz = f.z - this.bob.z, d = Math.hypot(dx, dz) || 1, left = this.game.next - this.game.t;
          if (left < 3.2 || this.game.nibbled || state === 'bite') { tx = this.bob.x + dx / d * near; tz = this.bob.z + dz / d * near; sp = Math.min(1.2, Math.max(.06, Math.hypot(tx - f.x, tz - f.z) * (this.dip > 0 ? 5 : 1.3))); }
        }
        if (tx === undefined) {
          f.rest -= dt;
          if (!f.to || Math.hypot(f.to[0] - f.x, f.to[1] - f.z) < .25 || f.rest < 0) { f.rest = 4 + Math.random() * 5; for (let k = 0; k < 20; k++) { const x = C.x + LAKE.u + (Math.random() - .5) * 5, z = C.z + LAKE.w + (Math.random() - .5) * 5; if (away(x, z) < -.85) { f.to = [x, z]; break; } } }
          [tx, tz] = f.to ?? [f.x, f.z]; sp = .12 + .16 * (.5 + .5 * Math.sin(this.wag * .7 + f.size * 40)); if (f.dash > 0) { f.dash -= dt; sp = 1.5 * Math.max(.2, f.dash); }
        }
        const want = Math.atan2(-(tz - f.z), tx - f.x), turn = Math.atan2(Math.sin(want - f.face), Math.cos(want - f.face)); f.face += clamp(turn, -1, 1) * (1 - Math.exp(-dt * (sp > .4 ? 8 : 2.4)));
        const x = f.x + Math.cos(f.face) * sp * dt, z = f.z - Math.sin(f.face) * sp * dt; if (away(x, z) < -.45) { f.x = x; f.z = z; } else f.face += dt * 2.5;
        f.show += ((mine || !f.busy ? 1 : 0) - f.show) * (1 - Math.exp(-dt * .5));
      }
      f.phase = (f.phase ?? f.size * 50) - dt * (3 + sp * 14); f.m.position.set(f.x, WATER + .006, f.z); f.m.rotation.y = f.face; f.m.scale.setScalar(mine && this.game.fish ? this.game.fish.cm / 100 * 1.25 : f.size);
      f.m.material.uniforms.wag.value = f.phase; f.m.material.uniforms.dark.value = (hour === 'night' ? .30 : .44) * f.show; f.m.visible = f.show > .02;
    }
    // ときどき、魚が水面に輪を作る
    this.next = (this.next ?? 3) - dt; if (this.next < 0) { this.next = 4 + Math.random() * 6; const f = this.shades[Math.floor(Math.random() * 3)]; if (!f.busy) { rings.add(f.x, f.z, .32, .30); rings.add(f.x, f.z, .5, .2, .2); } }
    // 水の中を歩くと、輪ができる
    const p = this.walker.pos; if (!this.on && p.y < WATER - .04) { this.wade = (this.wade ?? 0) - dt * (.5 + this.walker.speed); if (this.wade < 0) { this.wade = .42; rings.add(p.x, p.z, .75, .4); } }
    rings.update(dt, bright); this.drops.update(dt, 7.5, WATER); this.stars.update(dt, 2.2, -9);
  }

  update(dt, camera) {
    const { walker: w, game, avatar } = this; this.time += dt;
    if (this.step) { const k = 1 - Math.exp(-dt * 7); w.pos.x += (this.step.x - w.pos.x) * k; w.pos.z += (this.step.z - w.pos.z) * k; w.pos.y += (w.floor() - w.pos.y) * k; }
    const was = game.state; game.update(dt); const { state, t } = game; if (state !== was) this.label();
    const show = state === 'show', held = show || (state === 'land' && t > .35), face = held ? this.camAz + .12 : this.toward;
    w.face += Math.atan2(Math.sin(face - w.face), Math.cos(face - w.face)) * (1 - Math.exp(-dt * (held ? 7 : 9)));

    // 竿の角度。1 はまっすぐ上、0 は水平。ばねで追いかけて、しなりを残す
    let to = .62, stiff = 11, damp = .75;
    if (state === 'cast') { if (t < .40) { to = 1.42; stiff = 11; damp = .9; } else if (t < .62) { to = .10; stiff = 27; damp = .62; } else { to = .30; stiff = 9; } } else if (state === 'wait') to = .32; else if (state === 'bite') to = .22; else if (state === 'fight') { to = game.wild ? .60 : game.holding ? .92 : .72; stiff = 9; } else if (state === 'land') { to = 1.2; stiff = 13; }
    const steps = Math.ceil(dt / .008); for (let i = 0; i < steps; i++) { const h = dt / steps; this.raiseV += ((to - this.raise) * stiff * stiff - 2 * damp * stiff * this.raiseV) * h; this.raise += this.raiseV * h; const bend = state === 'fight' ? .20 + .34 * game.strain + (game.wild ? .10 : 0) : state === 'bite' ? .16 : 0; this.bendV += ((bend - this.raiseV * .045 - this.bend) * 420 - 13 * this.bendV) * h; this.bend = clamp(this.bend + this.bendV * h, -.6, .8); }
    this.dip = Math.max(0, (this.dip ?? 0) - dt);

    // 手と体。竿は右手で持ち、左手をそえる
    const k = clamp(this.raise, 0, 1.45), len = (this.cm ?? 30) / 100 * 1.35 / .644, reach = clamp(len * .26, .14, .24);
    avatar.carry = held ? { L: [reach + .06, .655, .72], R: [-reach - .06, .655, .72], lean: -.07, nod: -.04 } : { R: [-.20 - .06 * k, .54 + .26 * k, .70 - .34 * Math.max(0, k - .55)], L: [.13, .46 + .22 * k, .70 - .30 * Math.max(0, k - .55)], lean: state === 'fight' ? -.10 - .10 * game.strain + (game.wild ? .03 * Math.sin(this.time * 38) : 0) : .03 - .10 * clamp(k - .6, 0, 1), nod: state === 'wait' ? .10 : 0 };
    avatar.update(dt);
    this.pole(dt, camera, held); if (held || state === 'land') this.lift(dt, t, state);
    if (state === 'fight') { this.tick -= dt; if (game.holding && this.tick < 0) { this.tick = .085; this.noise.reel(game.pull); } $('pulled').style.transform = `scaleX(${clamp(game.pull)})`; const s = $('strain'); s.style.transform = `scaleX(${clamp(game.strain)})`; s.style.background = game.strain > .7 ? '#ff5a3c' : game.strain > .4 ? '#ffb03a' : '#7fd56a'; }
    // 食いついた合図
    this.mark.visible = state === 'bite'; if (state === 'bite') { this.pop = Math.min(1, (this.pop ?? 0) + dt * 6); const s = .55 * (1 + .5 * Math.sin(this.pop * Math.PI)); this.mark.scale.set(s, s, 1); this.mark.position.set(w.pos.x, w.pos.y + 1.42 + .03 * Math.sin(this.time * 20), w.pos.z); }
    this.shoot(dt, camera, held);
  }

  /** 竿・糸・ウキ */
  pole(dt, camera, held) {
    const { walker: w, avatar, bob, tip } = this, { state, t } = this.game, root = avatar.root, f = new V(Math.sin(w.face), 0, Math.cos(w.face)), e = this.raise * Math.PI / 2;
    this.rod.visible = !held; if (held) { this.line.visible = this.float.visible = false; return; }
    const axis = f.clone().multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e)), right = new V().crossVectors(f, UP).normalize(), grip = root.localToWorld(this.grip.set(...avatar.carry.R)).addScaledVector(axis, .02);
    const pull = state === 'idle' || state === 'cast' ? new V(0, -1, 0).addScaledVector(f, .3) : bob.clone().sub(tip).normalize(), side = new V().crossVectors(axis, right).normalize(), at = (u, o) => o.copy(grip).addScaledVector(axis, (u * ROD - .24) * (1 - .22 * Math.max(0, this.bend) * u)).addScaledVector(pull, this.bend * u * u * ROD * .55);
    const p = this.rod.geometry.attributes.position, n = this.rod.geometry.attributes.normal, c = new V(), d = new V();
    for (let i = 0; i < RINGS; i++) { const u = i / (RINGS - 1), r = u < .13 ? .025 : .0195 * (1 - u) ** .8 + .0048 + (i % 3 === 1 ? .0018 : 0); at(u, c); for (let j = 0; j < SIDES; j++) { const a = j / SIDES * Math.PI * 2; d.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); p.setXYZ(i * SIDES + j, c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); n.setXYZ(i * SIDES + j, d.x, d.y, d.z); } }
    p.needsUpdate = n.needsUpdate = true; at(1, tip);
    // ウキ。構えている間は竿先からぶら下がり、投げると弧をえがいて飛ぶ
    let sag = 0; const deep = WATER + .012 + .008 * Math.sin(this.time * 2.3);
    if (state === 'idle' || (state === 'cast' && t < FLIGHT[0])) {
      const L = .55, from = bob.distanceTo(tip); this.bobV.y -= 9 * dt; this.bobV.multiplyScalar(Math.exp(-dt * 1.6)); bob.addScaledVector(this.bobV, dt);
      const now = bob.distanceTo(tip); if (now > L) { const want = Math.max(L, from - dt * 4.5), q = bob.clone().sub(tip).multiplyScalar(want / now).add(tip); this.bobV.add(q.clone().sub(bob).divideScalar(Math.max(dt, .004))).clampLength(0, 5); bob.copy(q); }
      const low = away(bob.x, bob.z) < 0 ? WATER + .03 : height(bob.x, bob.z) + .05; if (bob.y < low) { bob.y = low; this.bobV.y = Math.max(0, this.bobV.y); }
    } else if (state === 'cast') {
      if (!this.thrown) { this.thrown = true; this.start.copy(bob); }
      const q = clamp((t - FLIGHT[0]) / (FLIGHT[1] - FLIGHT[0])); bob.lerpVectors(this.start, this.land, 1 - (1 - q) ** 1.25); bob.y = this.start.y + (WATER - this.start.y) * q * q + .75 * Math.sin(Math.PI * q) * (1 - .3 * q); sag = -.10 * Math.sin(Math.PI * q); this.bobV.set(0, 0, 0);
    } else if (state === 'wait') { const dip = this.dip > 0 ? Math.sin(this.dip / .32 * Math.PI) : 0; bob.set(this.land.x + .02 * Math.sin(this.time * .6), deep - .055 * dip, this.land.z + .02 * Math.cos(this.time * .5)); sag = .16; } else if (state === 'bite') { bob.y += (WATER - .16 - bob.y) * (1 - Math.exp(-dt * 16)); bob.x = this.land.x + .05 * Math.sin(this.time * 15); sag = .03; } else if (state === 'fight') {
      // 魚は左右に走りながら、だんだん岸へ寄ってくる
      const g = this.game, near = new V(w.pos.x, WATER, w.pos.z).addScaledVector(f, .95), run = g.wild ? .42 : .20, a = this.time * (g.wild ? 5.2 : 1.9), x = new V().lerpVectors(this.land, near, clamp((g.pull - .1) * .95)).addScaledVector(right, Math.sin(a) * run).addScaledVector(f, Math.cos(a * 1.3) * run * .4);
      for (let q = 0; q < 12 && away(x.x, x.z) > -.35; q++) { x.x += (C.x + LAKE.u - x.x) * .08; x.z += (C.z + LAKE.w - x.z) * .08; }
      this.hook.lerp(x, 1 - Math.exp(-dt * 6)); this.hook.y = WATER; bob.set(this.hook.x, WATER - .05 + .03 * Math.sin(this.time * 22), this.hook.z);
      this.foam = (this.foam ?? 0) - dt; if (this.foam < 0) { this.foam = g.wild ? .11 : .30; this.rings.add(bob.x, bob.z, g.wild ? .55 : .36, g.wild ? .55 : .34); if (g.wild) { this.splash(bob, 5, 1 + Math.random() * .5); if (Math.random() < .28) this.noise.splash(.45); } }
    }
    this.float.position.copy(bob); const tilt = state === 'wait' ? .16 : 0; this.float.rotation.set(tilt * Math.sin(this.time * 1.7), 0, tilt * Math.cos(this.time * 1.3)); this.float.visible = bob.y > WATER - .12;
    // 糸。どこから見ても同じ細さに見えるようにする
    const g = this.line.geometry.attributes.position, q = new V(), prev = new V(), eye = camera.position, w1 = new V(), end = bob.clone(); end.y = Math.max(end.y + .05, WATER - .02);
    for (let i = 0; i < THREAD; i++) { const u = i / (THREAD - 1); q.lerpVectors(tip, end, u); q.y -= sag * 4 * u * (1 - u); if (sag > 0) q.y = Math.max(q.y, WATER + .004); if (!i) prev.lerpVectors(tip, end, -.05); w1.copy(q).sub(prev).cross(d.copy(eye).sub(q)).normalize().multiplyScalar(.0011 * q.distanceTo(eye)); g.setXYZ(i * 2, q.x + w1.x, q.y + w1.y, q.z + w1.z); g.setXYZ(i * 2 + 1, q.x - w1.x, q.y - w1.y, q.z - w1.z); prev.copy(q); }
    g.needsUpdate = true; this.line.visible = true;
  }

  /** 釣り上げた魚。水から飛び出し、両手におさまる */
  lift(dt, t, state) {
    const { fish, avatar, walker: w, hook } = this, size = this.cm / 100 * 1.35, hold = avatar.root.localToWorld(new V(0, .70, .69)), o = fish.root;
    o.scale.setScalar(size);
    if (state === 'land') {
      const k = clamp(t / Angler.LAND), q = ease(k); o.position.lerpVectors(hook, hold, q); o.position.y = hook.y + (hold.y - hook.y) * q + 1.05 * Math.sin(Math.PI * k) * (1 - .25 * k);
      const up = (1 - q) * 1.25; o.rotation.set(Math.sin(k * 9) * .5 * (1 - k), w.face + (1 - q) * 2.6, up, 'YXZ'); fish.swim(dt, .50, 24);
      if (Math.random() < .7) this.drops.add(o.position, [(Math.random() - .5) * .7, .2, (Math.random() - .5) * .7], .9);
    } else { const lively = .5 + .5 * Math.max(0, Math.sin(this.time * 1.4)) ** 3; o.position.copy(hold); o.position.y += .012 * Math.sin(this.time * 2.2); o.rotation.set(0, w.face, .05 + .04 * Math.sin(this.time * 2.1), 'YXZ'); fish.swim(dt, .06 + .20 * lively, 7 + 14 * lively); if (t < 2.2 && Math.random() < .22) this.drops.add(o.position, [(Math.random() - .5) * .3, 0, (Math.random() - .5) * .3], .9); }
  }

  /** 視点。指やマウスで少し見まわせる */
  drag(x, y) { this.turn.az = clamp(this.turn.az - x, -1.1, 1.1); this.turn.el = clamp(this.turn.el + y, -.22, .7); }
  shoot(dt, camera, held) {
    const { walker: w } = this, { state, t } = this.game, f = [Math.sin(this.toward), Math.cos(this.toward)], fight = state === 'fight' || state === 'bite', k = 1 - Math.exp(-dt * (held ? 4 : 2.6)), a = this.back + this.turn.az;
    const far = held ? Math.min(this.far, 2.35) : Math.min(this.far, fight ? 3.35 : 3.7), ahead = held ? 0 : fight ? .95 : .85, el = (held ? .17 : .36) + this.turn.el;
    this.camAz += Math.atan2(Math.sin(a - this.camAz), Math.cos(a - this.camAz)) * k; this.camEl += (el - this.camEl) * k; this.camD += (far - this.camD) * k;
    const rx = Math.cos(this.camAz), rz = -Math.sin(this.camAz), shift = held ? -.42 : 0;      // 見せるときは、左に出る札をよけて右寄りに映す
    this.focus.lerp(this.look.set(w.pos.x + f[0] * ahead + rx * shift, w.pos.y + (held ? .56 : .40), w.pos.z + f[1] * ahead + rz * shift), k);
    const shake = state === 'fight' && this.game.wild ? .012 : 0, c = Math.cos(this.camEl) * this.camD, x = this.focus.x + Math.sin(this.camAz) * c, z = this.focus.z + Math.cos(this.camAz) * c;
    camera.position.set(x + shake * Math.sin(this.time * 41), Math.max(this.focus.y + Math.sin(this.camEl) * this.camD, Math.max(WATER, height(x, z)) + .28) + shake * Math.sin(this.time * 53), z); camera.lookAt(this.focus);
  }
}
