import * as THREE from 'three';
import { Angler, FISH } from './angling.js';
import { Burst } from './burst.js';
import { shade } from './fish.js';
import { C, DOCK, LAKE, RIVER, WATER as POOL, height, lakeAway, midstream, riverAway } from './land.js';
import { dress } from './nature.js';
import { Catch, seen } from './shoal.js';
import { Splash } from './splash.js';
import { PINK, Wheel } from './wheel.js';

const V = THREE.Vector3, UP = new V(0, 1, 0), $ = (id) => document.getElementById(id);
const ROD = 1.62, RINGS = 15, SIDES = 7, THREAD = 18, FLIGHT = [.415, Angler.CAST], COME = 3.0;      // 竿の長さ、投げたウキが飛んでいる時間、つつき始める何秒前に魚影が現れるか
const ease = (k) => k * k * (3 - 2 * k), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// 釣り場。level は水面の高さ(書かなければ湖と川の高さ)、scenic は背景に入れたい所。海は sea.js の seaside。away は水ぎわからの距離(水の中はマイナス)、mid は水のまん中
const LAKESIDE = { name: LAKE.name, away: (x, z) => lakeAway(x - C.x, z - C.z), mid: () => [C.x + LAKE.u, C.z + LAKE.w], room: .85 };
const RIVERSIDE = { name: RIVER.name, away: (x, z) => riverAway(x - C.x, z - C.z), mid: (x, z) => { const [u, w] = midstream(x - C.x, z - C.z); return [C.x + u, C.z + w]; }, room: .95 };
let here = LAKESIDE, WATER = POOL; const away = (x, z) => here.away(x, z);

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

/** 妄想の湖での釣り。波紋はいつも動き、on の間は竿・魚影・カメラも受け持つ */
export class Fishing {
  constructor({ meadow, avatar, walker, sound, bag, phone, closed }) {
    Object.assign(this, { meadow, avatar, walker, sound, bag, phone, closed });
    this.on = false; this.spots = [LAKESIDE, RIVERSIDE]; this.noise = new Splash(sound); this.time = 0; this.game = new Angler((what, data) => this.hear(what, data)); this.wheel = new Wheel(); this.wheel.reached = () => this.noise.fill(this.wheel.shown);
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
    this.float.scale.setScalar(1.35); this.fish = new Catch(meadow.warm);
    const mark = document.createElement('canvas'), g = mark.getContext('2d'); mark.width = mark.height = 128; g.font = '900 112px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = '#5a1a08'; g.strokeText('!', 64, 68); g.fillStyle = '#ffd23e'; g.fillText('!', 64, 68);
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mark), transparent: true, depthTest: false, fog: false, toneMapped: false })); this.mark.renderOrder = 9;
    // リール。胴と、回る取っ手
    this.reel = new THREE.Group(); this.crank = new THREE.Group(); this.wound = 0; this.whirl = 0;
    const metal = dress(new THREE.MeshStandardMaterial({ color: 0xb9a26a, roughness: .35, metalness: .55 })), dark = dress(new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: .6 }));
    const part = (to, g, m, x, y, z, turn) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); if (turn) o.rotation.z = Math.PI / 2; to.add(o); return o; };
    part(this.reel, new THREE.CylinderGeometry(.050, .050, .012, 18), metal, -.026, 0, 0, true); part(this.reel, new THREE.CylinderGeometry(.050, .050, .012, 18), metal, .026, 0, 0, true); part(this.reel, new THREE.CylinderGeometry(.034, .034, .044, 14), dress(new THREE.MeshLambertMaterial({ color: 0xe9e4d2 })), 0, 0, 0, true); part(this.reel, new THREE.BoxGeometry(.018, .05, .03), dark, 0, .05, 0);
    part(this.crank, new THREE.BoxGeometry(.008, .012, .085), metal, 0, 0, 0); part(this.crank, new THREE.CylinderGeometry(.011, .013, .034, 10), dark, -.018, 0, .036, true); this.crank.position.x = -.040; this.reel.add(this.crank);
    // 投げる先を示す輪
    const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, fog: false, toneMapped: false }); this.spot = new THREE.Mesh(new THREE.RingGeometry(.25, .30, 40).rotateX(-Math.PI / 2), rm); this.spot.add(new THREE.Mesh(new THREE.CircleGeometry(.045, 16).rotateX(-Math.PI / 2), rm)); this.spot.renderOrder = 5;
    this.gear = [this.rod, this.line, this.float, this.mark, this.reel, this.spot]; for (const o of this.gear) { o.visible = false; o.frustumCulled = false; }
    // 魚影。ふだんはいない。投げてしばらくすると、ウキの近くに1匹現れる
    this.shadow = { m: shade('しずく'), x: 0, z: 0, face: 0, show: 0, phase: 0, gone: 0 }; this.shadow.m.visible = false; scene.add(this.shadow.m); this.prey = null;
    scene.add(this.rings.mesh, this.drops.mesh, this.stars.mesh, this.fish.root, ...this.gear);
    this.tip = new V(); this.bob = new V(); this.from = new V(); this.hung = 1; this.land = new V(); this.grip = new V(); this.look = new V(); this.eye = new V(); this.hook = new V(); this.start = new V(); this.wag = 0;
    this.bow = new V(); this.fling = new V();      // 糸のふくらみ、投げた瞬間の速さ
    this.basis = new THREE.Matrix4(); this.raise = 1; this.raiseV = 0; this.bend = 0; this.bendV = 0;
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
  release() { $('cast').classList.remove('down'); if (this.on) this.game.release(); }
  /** キーボードの決定。魚を見せているときは、もう一度かまえる */
  key(down) { if (!down) this.release(); else if (this.game.state === 'show') { if (this.game.t > .6) this.again(); } else this.press(); }
  again() { this.game.again(); this.stow(); this.label(); }

  say(text, kind = '') { const el = $('fishsay'); if (el.textContent !== text) el.textContent = text; el.className = kind; }
  label() {
    const g = this.game, { state } = g, b = $('cast'), words = { idle: '投げる', charge: 'はなす', cast: '', wait: 'あげる', bite: '引く！', fight: 'まく', land: '', show: '' }[state];
    if (b.textContent !== words) b.textContent = words;
    b.hidden = state === 'show'; b.classList.toggle('off', !words); b.dataset.now = state;
    $('pull').hidden = state !== 'fight'; $('power').hidden = state !== 'charge'; $('got').hidden = state !== 'show'; $('fishsay').hidden = state === 'show' || state === 'land';
    if (state === 'idle') this.say(this.told ?? (this.phone ? '「投げる」を長く押すと、遠くへ飛びます' : 'スペースキーか「投げる」を長く押すと、遠くへ飛びます'));
    else if (state === 'charge') this.say('輪の所へ飛びます。好きな所で、はなしてください');
    else if (state === 'wait') this.say(this.told ?? (this.prey ? '魚が来ました！ ウキが深くしずんだら、すぐに引いてください' : '魚が来るのを、待ちましょう'));
    else if (state === 'bite') this.say('今です！', 'hot');
    else if (state === 'fight') this.say(g.hits < 3 ? '針が丸に来たら押す。右下の青い所は、押し続ける' : '');
  }

  // ---------- 始める・やめる ----------
  /** 釣りができる場所にいるか。水ぎわか、桟橋の上 */
  near(p) { return !this.on && !this.walker.air && p.y > WATER - .02 && !!this.beside(p); }
  /** 釣りをする世界を移る。room は海のある場所、null は森 */
  move(room, walker) {
    const spot = room?.shore?.spot, scene = spot ? room.scene : this.meadow.scene; this.walker = walker; this.spots = spot ? [spot] : [LAKESIDE, RIVERSIDE]; here = this.spots[0]; WATER = here.level ?? POOL; this.sea = !!spot;
    if (scene === this.scene) return;
    this.scene = scene; scene.add(this.shadow.m, this.rings.mesh, this.drops.mesh, this.stars.mesh, this.fish.root, ...this.gear); this.prey = null; this.shadow.show = 0;
    // 式場には灯りを置いていないので、まわりの景色の明るさで見える材質に替える
    for (const g of this.gear) g.traverse((o) => { if (!o.isMesh) return; o.userData.lake ??= o.material; if (o.userData.lake.isMeshLambertMaterial) { const { color, vertexColors } = o.userData.lake; o.userData.open ??= new THREE.MeshStandardMaterial({ color, vertexColors, roughness: .7 }); o.material = spot ? o.userData.open : o.userData.lake; } });
  }
  beside(p) { return this.spots.find((s) => s.away(p.x, p.z) < s.room && s.away(...s.mid(p.x, p.z)) < -.8); }      // 橋の真横では、糸を投げる所がない

  enter() {
    const { walker: w } = this, u = w.pos.x - C.x - DOCK.u, v = w.pos.z - C.z - DOCK.w, s = Math.sin(DOCK.turn), c = Math.cos(DOCK.turn), along = u * s + v * c, side = u * c - v * s;
    here = this.beside(w.pos) ?? this.spots[0]; this.game.water = here.name;
    this.on = true; this.time = 0; this.told = null; this.game.reset(); w.vel.x = w.vel.z = 0; w.speed = 0;
    // 桟橋にいるときは、水に近い端へ寄る
    this.step = here === LAKESIDE && Math.abs(side) < DOCK.wide / 2 + .1 && Math.abs(along) < DOCK.long / 2 + .1 ? { x: C.x + DOCK.u - s * 1.08 - c * .12, z: C.z + DOCK.w - c * 1.08 + s * .12 } : null;
    const from = this.step ?? w.pos, mid = here.mid(from.x, from.z), ax = mid[0] - from.x, az = mid[1] - from.z;
    this.toward = Math.atan2(ax, az); if (this.step) { const q = DOCK.turn + Math.PI; this.toward = q + .5 * Math.atan2(Math.sin(this.toward - q), Math.cos(this.toward - q)); }      // 桟橋では、まっすぐ前と湖の真ん中の間を向く
    this.view(from); this.turn = { az: 0, el: 0 };
    this.sound.prepare([67, 71, 72, 74, 76, 79, 84, 88]); this.noise.prepare(); this.shine('');
    this.stow(); this.label(); $('fish').hidden = false;
    this.focus = new V(w.pos.x, w.pos.y + .9, w.pos.z); this.camAz = Math.atan2(this.eye.x - w.pos.x, this.eye.z - w.pos.z); this.camEl = .25; this.camD = 4.2; this.fresh = true;
  }

  leave() {
    if (!this.on) return;
    this.on = false; this.game.reset(); this.wheel.clear(); this.noise.still(); this.noise.music(false); this.avatar.carry = null; for (const o of this.gear) o.visible = false; this.fish.root.visible = false; $('fish').hidden = true;
    const { walker: w } = this; w.yaw = this.camAz; w.pitch = -.16; w.want = 5; w.zoom = w.reach = this.camD;
    this.free(); this.closed();
  }

  /** うしろの左右どちらかから映す。物にじゃまされず、舞台や滝が見える方を選ぶ */
  view(p) {
    let best = -9;
    for (const q of [.92, -.92, .6, -.6, 1.2, -1.2]) {
      const a = this.toward + Math.PI + q; let free = 3.7;
      for (let d = .8; d < 3.8; d += .15) { const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (this.walker.solids.some((b) => b.r > .05 && b.y1 > p.y + .5 && (b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + .3) ** 2)) { free = d - .3; break; } }
      const lx = (here.scenic?.[0] ?? C.x + 4) - p.x, lz = (here.scenic?.[1] ?? C.z - 6) - p.z, score = free * .6 - (Math.sin(a) * lx + Math.cos(a) * lz) / Math.hypot(lx, lz) - Math.abs(Math.abs(q) - .92) * .5;
      if (score > best) { best = score; this.back = a; this.far = free; }
    }
  }

  stow() { this.fish.root.visible = false; this.float.visible = this.line.visible = this.rod.visible = true; this.hung = 1; this.free(); }
  free() { this.prey = null; }

  // ---------- 決まりごとからの知らせ ----------
  hear(what, data) {
    const { noise, bob } = this, buzz = (ms) => navigator.vibrate?.(ms), end = (text) => { this.told = text; this.say(text); this.flee(); };
    switch (what) {
      case 'charge': this.told = null; break;
      case 'cast': this.aim(); noise.swing(); noise.reel(0, 1); this.told = null; this.say(''); break;
      case 'plop': {
        noise.plop(); this.splash(bob, 16, 1); for (const [r, p, w] of [[.5, .6, 0], [.85, .45, .14], [1.2, .28, .30]]) this.rings.add(bob.x, bob.z, r, p, w);
        this.shadow.show = 0; this.prey = null; this.bring();
        break;
      }
      case 'nibble': noise.nibble(); this.dip = .32; this.rings.add(bob.x, bob.z, .30, .5); break;
      case 'bite': noise.bite(); buzz([70, 40, 70]); this.splash(bob, 14, 1); this.rings.add(bob.x, bob.z, .6, .7); this.bendV += 5; this.pop = 0; break;
      case 'hook': noise.splash(.8); buzz(40); this.raiseV += 7; this.bendV += 7; this.splash(bob, 18, 1.3); this.hook.copy(bob); this.start.copy(bob); this.flap = .3; $('pull').hidden = false; this.wheel.open(this.game.pull); noise.music(true); if (data) { this.shine('すばやい！'); noise.nice(); } break;
      case 'flee': noise.splash(.55); this.flap = .14; this.bendV += 4; this.splash(this.hook, 14, 1.2); this.rings.add(this.hook.x, this.hook.z, .9, .6); break;
      case 'leap': noise.splash(1.1); buzz([40, 30, 40]); this.bendV += 6; this.splash(this.hook, 30, 1.7); this.rings.add(this.hook.x, this.hook.z, 1.0, .8); this.cm = this.game.fish.cm; this.spin = Math.random() < .5 ? -1 : 1; break;
      case 'slack': noise.slack(); this.bendV -= 3; break;
      case 'hold': noise.ping(data.best, this.game.combo); buzz(15); this.bendV += 2; break;
      case 'hit': noise.ping(data.best, data.combo, !!data.n.long); buzz(data.best ? 25 : 12); this.raiseV += 1.6; this.bendV += 2.5; this.wheel.hit(this.game.dial(data.n.long ? Math.min(this.game.t, data.n.t + data.n.long) : data.n.t), { best: data.best, combo: data.combo, long: !!data.n.long, gain: data.gain }); break;
      case 'slip': noise.slip(); this.wheel.slip(); break;
      case 'stray': noise.play('dab', .10, 1.3); break;
      case 'fell': noise.land(.8); this.splash(this.hook, 26, 1.5); this.rings.add(this.hook.x, this.hook.z, 1.2, .8); this.rings.add(this.hook.x, this.hook.z, .8, .5, .14); break;
      case 'lost': noise.away(); noise.music(false); end('逃げられました。針が丸に重なったときに押すと、魚が寄ってきます'); break;
      case 'miss': noise.away(); end('逃げられました。ウキが深くしずんだら、すぐに引いてください'); break;
      case 'early': noise.nibble(); end('少し早かったようです。つついているだけの間は、待ちましょう'); break;
      case 'reel': noise.nibble(); this.told = 'ウキをあげました。もう一度投げられます'; this.free(); break;
      case 'up':
        noise.music(false); this.wheel.win(this.game.perfect ? 'フルコンボ！' : 'つれた！'); noise.land(1.1); buzz(80); this.splash(this.hook, 34, 1.9); this.rings.add(this.hook.x, this.hook.z, 1.2, .8); this.rings.add(this.hook.x, this.hook.z, .8, .6, .12);
        this.fish.root.visible = true; this.float.visible = this.line.visible = false; this.cm = this.game.fish.cm; this.shadow.show = 0; this.free(); break;
      case 'got': this.got(data); break;
    }
    this.label();
  }
  /** ほめる言葉を、ぽんと出す */
  shine(text) { if (text) { this.wheel.size(); this.wheel.say(text, { pal: PINK }); } }

  got(f) {
    const kind = FISH.find((k) => k.id === f.id), { first, record } = this.bag.add(f), big = f.cm >= kind.big, tag = f.crown ? '王冠サイズ！ 図鑑に王冠がつきました' : first ? '初めて釣った！ 図鑑にのりました' : record ? '最高記録！' : big ? '大物！' : this.game.perfect ? 'フルコンボ！ 一度も外しませんでした' : '';
    this.caught?.(first);
    this.noise.got(big || first || record);
    for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, v = 1.1 + Math.random() * 1.1; this.stars.add(this.fish.root.position, [Math.cos(a) * v, .5 + Math.random() * 1.6, Math.sin(a) * v], .7 + Math.random() * .6); }
    $('gotname').textContent = kind.name; $('gotname').style.cssText = `white-space: nowrap; font-size: ${Math.min(24, 206 / kind.name.length).toFixed(1)}px`; $('gotcm').textContent = f.cm.toFixed(1); $('gottag').textContent = tag; $('gottag').hidden = !tag; $('gotbest').textContent = `これまでに ${this.bag.get(f.id).n}匹　最高 ${this.bag.get(f.id).best.toFixed(1)} cm`;
  }

  /** 体の向き。見まわすと、投げる向きも変わる */
  get heading() { return this.toward + this.turn.az * .75; }
  /** 落とす場所。強さで遠さが決まる */
  aim() {
    const { walker: w } = this, a = this.heading, at = (d) => away(w.pos.x + Math.sin(a) * d, w.pos.z + Math.cos(a) * d); let near = 0, far = 0, best = [1e9, 1.8];
    for (let d = 1.0; d < 6.2; d += .1) { const q = at(d); if (q < -.5) { near ||= d; far = d; } else if (far) break; if (q < best[0]) best = [q, d]; }
    const d = far ? near + (Math.min(far, near + 4.4) - near) * this.game.power : best[1]; this.land.set(w.pos.x + Math.sin(a) * d, WATER, w.pos.z + Math.cos(a) * d); this.thrown = false; this.long = d;
  }

  splash(p, n, up) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = (.25 + Math.random() * .7) * up ** .5; this.drops.add({ x: p.x, y: WATER + .02, z: p.z }, [Math.cos(a) * v, (.9 + Math.random() * 1.5) * up, Math.sin(a) * v], 1.2); } }
  /** 今回の魚の姿を用意する。間に合わない・読めないときは、いつでも出せるニジマスにする */
  async bring() {
    const { game, fish } = this, one = game.fish; game.late = true;
    const ok = await Promise.race([(fish.top(one.crown), fish.wear(one.id)), new Promise((r) => setTimeout(r, 15000, false))]);
    if (game.fish !== one) return;
    if (!ok) { game.fish = Angler.choose(Math.random, 'trout'); fish.top(game.fish.crown); fish.wear('trout', true); }
    game.late = false;
  }
  /** 魚影が、さっと逃げる */
  flee() { if (this.prey) this.shadow.gone = 1; this.free(); }
  /** ウキから少しはなれた、水の深い所に現れる */
  come() {
    const f = this.shadow, { bob } = this; let best = -9;
    for (let k = 0; k < 14; k++) { const a = Math.random() * Math.PI * 2, r = 1.25 + Math.random() * .5, x = bob.x + Math.cos(a) * r, z = bob.z + Math.sin(a) * r, deep = Math.min(.9, -away(x, z)) + Math.random() * .3; if (deep > best) { best = deep; f.x = x; f.z = z; } }
    f.face = Math.atan2(-(bob.z - f.z), bob.x - f.x) + (Math.random() - .5) * 1.6; f.show = 0; f.gone = 0; f.dir = Math.random() < .5 ? -1 : 1; f.held = 0; this.prey = f; this.label();
  }

  // ---------- 毎回の動き ----------
  /** いつも動く物。魚影、波紋、しぶき */
  water(dt) {
    const { rings } = this, hour = this.sea ? 'day' : this.meadow.hour, bright = hour === 'night' ? .5 : 1; this.wag += dt;
    const f = this.shadow, g = this.game, { bob } = this;
    if (this.on && g.state === 'wait' && !this.prey && (g.nibbled || g.next - g.t < COME)) this.come();
    if (this.prey && g.state === 'fight') { f.x = this.hook.x; f.z = this.hook.z; f.show = 0; } else if (this.prey || f.show > .02) {
      const dx = f.x - bob.x, dz = f.z - bob.z, d = Math.hypot(dx, dz) || 1, half = f.m.scale.x / 2; let want, sp;
      let quick = 5;
      if (this.prey) {                                             // ウキの周りをぐるぐる回り、つつく少し前に向きを変えて突っ込む
        const left = g.state === 'wait' ? g.next - g.t : 0, poke = this.dip > .10 || g.state === 'bite' || left < .40, gap = d - half;
        if (poke) { want = Math.atan2(dz, -dx); quick = 13; sp = gap > 0 ? Math.min(2.4, gap / Math.max(.07, left)) : Math.max(-.6, gap * 6); } else {
          if (away(f.x, f.z) > -.22 && !(f.held > 0)) { f.dir = -f.dir; f.held = 1.2; } f.held -= dt;      // 岸に近づいたら、逆に回る
          const R = half + .40, e = clamp((d - R) / .35, -1.6, 1.6), ux = dx / d, uz = dz / d, vx = -uz * f.dir - ux * e, vz = ux * f.dir - uz * e;
          want = Math.atan2(-vz, vx) + .10 * Math.sin(this.wag * 2.1); quick = 7; sp = .95 + .22 * Math.sin(this.wag * 1.7);
        }
      } else { f.gone -= dt; want = f.face + Math.sin(this.wag * 6) * .2; sp = 1.7 * Math.max(.25, f.gone); if (away(f.x, f.z) > -.5) { const mid = here.mid(f.x, f.z); want = Math.atan2(-(mid[1] - f.z), mid[0] - f.x); } }      // さっと逃げて、消える
      f.face += clamp(Math.atan2(Math.sin(want - f.face), Math.cos(want - f.face)), -1, 1) * (1 - Math.exp(-dt * quick)); f.x += Math.cos(f.face) * sp * dt; f.z -= Math.sin(f.face) * sp * dt;
      f.show += ((this.prey ? 1 : 0) - f.show) * (1 - Math.exp(-dt * (this.prey ? 1.6 : 2.6))); f.phase -= dt * (3.2 + Math.abs(sp) * 11);
    }
    f.m.position.set(f.x, WATER + .006, f.z); f.m.rotation.y = f.face; if (g.fish) f.m.scale.setScalar(.50 + .30 * g.heavy); f.m.material.uniforms.wag.value = f.phase; f.m.material.uniforms.dark.value = (hour === 'night' ? .34 : .50) * f.show; f.m.visible = f.show > .02;
    // 水の中を歩くと、輪ができる
    const p = this.walker.pos; if (!this.on && p.y < WATER - .04) { this.wade = (this.wade ?? 0) - dt * (.5 + this.walker.speed); if (this.wade < 0) { this.wade = .42; rings.add(p.x, p.z, .75, .4); } }
    // 海では、桟橋に小さな波がときどき当たる
    if (this.sea && !this.on) { this.lap = (this.lap ?? 2) - dt; if (this.lap < 0) { this.lap = 2.5 + Math.random() * 4; const far = Math.abs(away(p.x, p.z)); if (far < 6) this.noise.play('dab', .05 * (1 - far / 6), .6 + .3 * Math.random()); } }
    rings.update(dt, bright); this.drops.update(dt, 7.5, WATER); this.stars.update(dt, 2.2, -9);
  }

  update(dt, camera) {
    const { walker: w, game, avatar } = this; this.time += dt;
    if (this.step) { const k = 1 - Math.exp(-dt * 7); w.pos.x += (this.step.x - w.pos.x) * k; w.pos.z += (this.step.z - w.pos.z) * k; w.pos.y += (w.floor() - w.pos.y) * k; }
    const was = game.state; game.update(dt); const { state, t } = game; if (state !== was) this.label();
    const show = state === 'show', held = show || (state === 'land' && t > .35), face = held ? this.camAz + .12 : this.heading;
    w.face += Math.atan2(Math.sin(face - w.face), Math.cos(face - w.face)) * (1 - Math.exp(-dt * (held ? 7 : 9)));

    // 竿の角度。1 はまっすぐ上、0 は水平。ばねで追いかけて、しなりを残す
    let to = .62, stiff = 11, damp = .75;
    if (state === 'charge') { to = .72 + .55 * game.power; stiff = 10; } else if (state === 'cast') { if (t < .27) { to = 1.40; stiff = 14; damp = .8; } else if (t < .50) { to = .36; stiff = 25; damp = .74; } else { to = .32; stiff = 9; } } else if (state === 'wait') to = .32; else if (state === 'bite') to = .22; else if (state === 'fight') { to = game.leap > 0 ? .98 : (game.wild ? .56 : .66) + .34 * game.strain; stiff = 9; } else if (state === 'land') { to = 1.2; stiff = 13; }
    const steps = Math.ceil(dt / .008); for (let i = 0; i < steps; i++) { const h = dt / steps; this.raiseV += ((to - this.raise) * stiff * stiff - 2 * damp * stiff * this.raiseV) * h; this.raise += this.raiseV * h; const bend = state === 'fight' ? .20 + .34 * game.strain + (game.wild ? .10 : 0) : state === 'bite' ? .16 : 0; this.bendV += ((bend + this.raiseV * (state === 'cast' ? .024 : -.045) - this.bend) * 420 - 13 * this.bendV) * h; this.bend = clamp(this.bend + this.bendV * h, -.6, .8); }
    this.dip = Math.max(0, (this.dip ?? 0) - dt);

    // 手と体。竿は右手で持ち、左手をそえる
    const k = clamp(this.raise, 0, 1.45), len = seen(this.cm ?? 30) / .644, reach = clamp(len * .24, .08, .36);
    avatar.carry = held ? { L: [reach + .06, .655, .72], R: [-reach - .06, .655, .72], lean: -.07, nod: -.04 } : { R: [-.20 - .06 * k, .54 + .26 * k, .70 - .34 * Math.max(0, k - .55)], L: [.13, .46 + .22 * k, .70 - .30 * Math.max(0, k - .55)], lean: state === 'fight' ? -.08 - .10 * game.strain + (game.wild ? .03 * Math.sin(this.time * 38) : 0) : .03 - .10 * clamp(k - .6, 0, 1), nod: state === 'wait' ? .10 : 0 };
    // リールを巻く。左手が取っ手を回す
    const fight = state === 'fight', wind = fight ? (game.now ? 1 : game.wind > 0 ? .75 : 0) : 0, run = fight && !(game.leap > 0) && !wind && game.wild ? .8 : state === 'cast' && t > FLIGHT[0] ? 1 : 0;
    this.whirl += ((wind ? 17 : run ? -12 : 0) - this.whirl) * (1 - Math.exp(-dt * 12)); this.wound += this.whirl * dt; this.noise.reel(wind, run);
    // 逃げている間は、水面でバシャバシャ。落ち着くと、ときどき小さく水音がする
    if (fight && !(game.leap > 0)) { this.flap -= dt; if (this.flap < 0) { this.flap = game.wild ? .13 + .13 * Math.random() : .9 + .9 * Math.random(); if (game.wild) this.noise.thrash(); else this.noise.play('dab', .10, .9 + .3 * Math.random()); } }
    if (!held && avatar.carry.L && (fight || state === 'wait')) { avatar.carry.L[1] += .035 * Math.sin(-this.wound); avatar.carry.L[2] += .035 * Math.cos(this.wound); }
    avatar.update(dt);
    this.pole(dt, camera, held); if (held || state === 'land') this.lift(dt, t, state); else if (fight) this.jump(dt);
    if (fight) {
      if (game.hits !== this.wasHits) { this.wasHits = game.hits; this.label(); }
      const near = this.wheel.meter(dt, game.pull); $('pulled').style.transform = `scaleX(${near})`; $('swimmer').style.left = `${near * 100}%`; $('pull').classList.toggle('low', near < .22);
    }
    // ねらい
    this.spot.visible = state === 'charge'; if (state === 'charge') { this.aim(); this.spot.position.set(this.land.x, WATER + .02, this.land.z); this.spot.scale.setScalar(1 + .08 * Math.sin(this.time * 9)); $('powered').style.transform = `scaleX(${game.power})`; }
    // 食いついた合図
    this.mark.visible = state === 'bite'; if (state === 'bite') { this.pop = Math.min(1, (this.pop ?? 0) + dt * 6); const s = .55 * (1 + .5 * Math.sin(this.pop * Math.PI)); this.mark.scale.set(s, s, 1); this.mark.position.set(w.pos.x, w.pos.y + 1.42 + .03 * Math.sin(this.time * 20), w.pos.z); }
    this.shoot(dt, camera, held);
    let line = null; if (fight) { camera.updateMatrixWorld(); const { W, H } = this.wheel, a = this.look.copy(this.bob).project(camera), q = [(a.x + 1) / 2 * W, (1 - a.y) / 2 * H], b = a.copy(this.tip).project(camera); line = [...q, (b.x + 1) / 2 * W, (1 - b.y) / 2 * H]; }
    this.wheel.update(dt, game, line);
  }

  /** 竿・糸・ウキ */
  pole(dt, camera, held) {
    const { walker: w, avatar, bob, tip } = this, { state, t } = this.game, root = avatar.root, f = new V(Math.sin(w.face), 0, Math.cos(w.face)), e = this.raise * Math.PI / 2;
    this.rod.visible = this.reel.visible = !held; if (held) { this.line.visible = this.float.visible = false; return; }
    const axis = f.clone().multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e)), right = new V().crossVectors(f, UP).normalize(), grip = root.localToWorld(this.grip.set(...avatar.carry.R)).addScaledVector(axis, .02);
    const pull = state === 'cast' ? f.clone().multiplyScalar(Math.sin(e)).addScaledVector(UP, -Math.cos(e)) : state === 'idle' || state === 'charge' ? new V(0, -1, 0).addScaledVector(f, .3) : bob.clone().sub(tip).normalize(), side = new V().crossVectors(axis, right).normalize(), at = (u, o) => o.copy(grip).addScaledVector(axis, (u * ROD - .24) * (1 - .22 * Math.max(0, this.bend) * u)).addScaledVector(pull, this.bend * u * u * ROD * .55);
    const p = this.rod.geometry.attributes.position, n = this.rod.geometry.attributes.normal, c = new V(), d = new V();
    for (let i = 0; i < RINGS; i++) { const u = i / (RINGS - 1), r = u < .13 ? .025 : .0195 * (1 - u) ** .8 + .0048 + (i % 3 === 1 ? .0018 : 0); at(u, c); for (let j = 0; j < SIDES; j++) { const a = j / SIDES * Math.PI * 2; d.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); p.setXYZ(i * SIDES + j, c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); n.setXYZ(i * SIDES + j, d.x, d.y, d.z); } }
    p.needsUpdate = n.needsUpdate = true; at(1, tip);
    if (side.y > 0) side.negate(); this.reel.position.copy(at(.21, c)).addScaledVector(side, .075); this.reel.quaternion.setFromRotationMatrix(this.basis.makeBasis(right, side.clone().negate(), d.crossVectors(right, c.copy(side).negate()))); this.crank.rotation.x = this.wound;
    if (this.fresh) { this.fresh = false; this.hung = 1; }
    // ウキと糸。構えている間は付けず、投げた瞬間に竿先から現れる。あげたときは、竿先まで戻って消える
    const ready = state === 'idle' || state === 'charge' || (state === 'cast' && t < FLIGHT[0]); let sag = 0, soft = 14; const deep = WATER + .012 + .008 * Math.sin(this.time * 2.3);
    if (ready) {
      if (!this.hung) this.from.copy(bob); this.hung = Math.min(1, this.hung + dt * 4.5); bob.lerpVectors(this.from, tip, ease(this.hung));
    } else if (state === 'cast') {
      // 手をはなれたあとは、投げた勢いと重さだけで飛ぶ。竿先から水面へ、低くまっすぐに近い線になる
      const T = FLIGHT[1] - FLIGHT[0]; if (!this.thrown) { this.thrown = true; bob.copy(tip); this.start.copy(tip); this.bow.set(0, 0, 0); this.fling.copy(this.land).sub(bob).divideScalar(T); this.fling.y += 9.8 * T / 2; }
      const s = clamp(t - FLIGHT[0], 0, T); bob.lerpVectors(this.start, this.land, 1 - (1 - s / T) ** 1.18); bob.y = this.start.y + this.fling.y * s - 4.9 * s * s; this.hung = 0;
      // 糸はウキのうしろに引かれて出ていくので、ウキの通った道のほうへ少しふくらむ
      d.copy(this.fling); d.y -= 9.8 * s; const far = bob.distanceTo(tip); c.copy(bob).addScaledVector(d.normalize(), -far * .45); this.bow.lerpVectors(tip, bob, .5).sub(c).multiplyScalar(-.5 * clamp(s / .12)); soft = 0;
    } else if (state === 'wait') { const dip = this.dip > 0 ? Math.sin(this.dip / .32 * Math.PI) : 0; bob.set(this.land.x + .02 * Math.sin(this.time * .6), deep - .055 * dip, this.land.z + .02 * Math.cos(this.time * .5)); sag = .16; soft = 3.2; } else if (state === 'bite') { bob.y += (WATER - .16 - bob.y) * (1 - Math.exp(-dt * 16)); bob.x = this.land.x + .05 * Math.sin(this.time * 15); sag = .03; } else if (state === 'fight') {
      // 魚は左右に走りながら、だんだん岸へ寄ってくる
      const g = this.game, near = new V(w.pos.x, WATER, w.pos.z).addScaledVector(f, .95), run = g.wild ? .70 : .30, a = this.time * (g.wild ? 3.6 : 1.5), x = new V().lerpVectors(this.land, near, clamp((g.pull - .5) * 1.8, -.22, .86)).addScaledVector(right, Math.sin(a) * run).addScaledVector(f, Math.cos(a * 1.3) * run * .4);
      for (let q = 0; q < 12 && away(x.x, x.z) > -.35; q++) { const mid = here.mid(x.x, x.z); x.x += (mid[0] - x.x) * .08; x.z += (mid[1] - x.z) * .08; }
      this.hook.lerp(x, 1 - Math.exp(-dt * 6)); this.hook.y = WATER; if (g.leap > 0) bob.copy(this.fish.root.position); else bob.set(this.hook.x, WATER - .05 + .03 * Math.sin(this.time * 22), this.hook.z);
      this.foam = (this.foam ?? 0) - dt; if (this.foam < 0 && !(g.leap > 0)) { this.foam = g.wild ? .11 : .30; this.rings.add(bob.x, bob.z, g.wild ? .55 : .36, g.wild ? .55 : .34); if (g.wild) { this.splash(bob, 5, 1 + Math.random() * .5); } }
    }
    if (soft) { const k = 1 - Math.exp(-dt * soft); this.bow.multiplyScalar(1 - k); this.bow.y -= sag * k; }      // 着水すると、浮いていた糸がゆっくり水面へおりる
    this.float.position.copy(bob); const tilt = state === 'wait' ? .16 : 0; this.float.rotation.set(tilt * Math.sin(this.time * 1.7), 0, tilt * Math.cos(this.time * 1.3)); const out = !ready || this.hung < 1; this.float.visible = out && bob.y > WATER - .12 && !(state === 'fight' && this.game.leap > 0);
    // 糸。どこから見ても同じ細さに見えるようにする
    const g = this.line.geometry.attributes.position, q = new V(), prev = new V(), eye = camera.position, w1 = new V(), end = bob.clone(); end.y = Math.max(end.y + .05, WATER - .02);
    for (let i = 0; i < THREAD; i++) { const u = i / (THREAD - 1); q.lerpVectors(tip, end, u); q.addScaledVector(this.bow, 4 * u * (1 - u)); if (state === 'cast' || state === 'wait') q.y = Math.max(q.y, WATER + .004); if (!i) prev.lerpVectors(tip, end, -.05); w1.copy(q).sub(prev).cross(d.copy(eye).sub(q)).normalize().multiplyScalar(.0011 * q.distanceTo(eye)); g.setXYZ(i * 2, q.x + w1.x, q.y + w1.y, q.z + w1.z); g.setXYZ(i * 2 + 1, q.x - w1.x, q.y - w1.y, q.z - w1.z); prev.copy(q); }
    g.needsUpdate = true; this.line.visible = out;
  }

  /** 引き合いの途中で、水からはね上がる */
  jump(dt) {
    const { fish, hook, game } = this, o = fish.root, k = clamp(1 - game.leap / Angler.LEAP); o.visible = game.leap > 0; if (!o.visible) return;
    const face = Math.atan2(this.walker.pos.x - hook.x, this.walker.pos.z - hook.z), s = this.spin, go = (k - .5) * .7;
    o.scale.setScalar(seen(this.cm) * 1.1); o.position.set(hook.x + Math.cos(face) * go * s, WATER - .10 + 4 * (.62 + .25 * game.heavy) * k * (1 - k), hook.z - Math.sin(face) * go * s);
    o.rotation.set(Math.sin(k * 13) * .45, face + (s > 0 ? 0 : Math.PI), (k - .5) * -2.1, 'YXZ'); fish.swim(dt, .7, 30); if (Math.random() < .8) this.drops.add(o.position, [(Math.random() - .5) * .9, .3, (Math.random() - .5) * .9], .9);
  }

  /** 釣り上げた魚。水から飛び出し、両手におさまる */
  lift(dt, t, state) {
    const { fish, avatar, walker: w, hook } = this, size = seen(this.cm), hold = avatar.root.localToWorld(new V(0, .70, .69 + .22 * Math.max(0, size - .6))), o = fish.root;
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
    const { walker: w } = this, { state, t } = this.game, f = [Math.sin(this.heading), Math.cos(this.heading)], fight = state === 'fight' || state === 'bite', k = 1 - Math.exp(-dt * (held ? 4 : 2.6)), a = this.back + this.turn.az;
    const long = held ? Math.max(0, seen(this.cm) - .8) : 0, far = held ? Math.min(this.far, 2.35) + long * 1.25 : Math.min(this.far, 3.7), ahead = held ? 0 : fight ? 1.15 : 1.35, el = (held ? .17 : .36) + this.turn.el;
    this.camAz += Math.atan2(Math.sin(a - this.camAz), Math.cos(a - this.camAz)) * k; this.camEl += (el - this.camEl) * k; this.camD += (far - this.camD) * k;
    const rx = Math.cos(this.camAz), rz = -Math.sin(this.camAz), shift = held ? -.42 - long * .28 : 0;      // 見せるときは、左に出る札をよけて右寄りに映す
    this.focus.lerp(this.look.set(w.pos.x + f[0] * ahead + rx * shift, w.pos.y + (held ? .56 : .40), w.pos.z + f[1] * ahead + rz * shift), k);
    const shake = state === 'fight' && this.game.wild ? .012 : 0, c = Math.cos(this.camEl) * this.camD, x = this.focus.x + Math.sin(this.camAz) * c, z = this.focus.z + Math.cos(this.camAz) * c;
    camera.position.set(x + shake * Math.sin(this.time * 41), Math.max(this.focus.y + Math.sin(this.camEl) * this.camD, Math.max(WATER, here.ground ? here.ground(x, z) : height(x, z)) + .28) + shake * Math.sin(this.time * 53), z); camera.lookAt(this.focus);
  }
}
