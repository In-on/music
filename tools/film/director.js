// 撮り方(FILM.pass): 曲は途切れないように 'music' で別に録る。会場は、重ねて切り替えられるように、1つおきに 'a'(ホール・体育館)と 'b'(音楽室・式場) の2回に分けて撮る
// 紹介動画の台本。歩く → 弾く(4つの会場) → 海釣り → 自慢 → 終わりの文字
import * as THREE from 'three';
import { ASSETS as BASE } from '/src/site.js';
import { BIG, GRAND } from '/src/land.js';
import { Angler, FISH, LEVELS } from '/src/angling.js';
import { DREAMS, openDream } from '/src/songs.js';
import { Burst } from '/src/burst.js';
import { halo } from '/src/nature.js';
import { LONG as ENDING, SHINE, title } from './title.js';

const F = window.FILM, H = window.hall, V = THREE.Vector3, DT = 1 / 60, cam = H.camera, rend = H.renderer, $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (k) => { k = clamp(k); return k * k * k * (k * (k * 6 - 15) + 10); }, soft = (k) => { k = clamp(k); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const real = async (f) => { F.on = false; try { return await f(); } finally { F.on = true; } };      // 読み込みの間だけ、本当の時計に戻す
const show = (html) => { const d = document.createElement('div'); d.style.cssText = html; document.body.append(d); return d; };
const TILL = 65.2, CUTS = [20, 36, 52], LAP = .8, VENUES = ['hall', 'music', 'gym', 'wedding'], SKINS = ['penguin', 'panda', 'cat-chatora', 'rabbit'], SWAP = [2.5, 4.6, 6.8];
const SEAT = new V(-1.21, 1.0 - .055 * .46, -7.05);

// ---------- 準備 ----------
const css = document.createElement('style'); css.textContent = '#start, #veil, #note, #corner, #compose, #jump, #tray, #act, #stick, #play, #area, #reelout, #cast, #fishsay, #power, #got, #tour, .tour { display: none !important } #boast { zoom: 1.7 } #hud { display: block } * { cursor: none !important }'; document.head.append(css);
$('start').hidden = true; $('hud').hidden = false;
const flash = show('position:fixed;inset:0;z-index:90;pointer-events:none;background:radial-gradient(circle,#fff8e6,#ffe3ad);opacity:0'), black = show('position:fixed;inset:0;z-index:95;pointer-events:none;background:#000;opacity:1');
const words = document.createElement('canvas'); words.width = 2880; words.height = 1620; words.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;pointer-events:none'; document.body.append(words);
await H.avatarReady; H.sound.start(); H.steps.prepare(); H.fishing.noise.prepare(); { const own = H.steps.play.bind(H.steps); H.steps.play = (f, force = 1, when) => own(f, force * 2.3, when); }
await H.travel('hall'); rend.setAnimationLoop(null);
const song = { ...DREAMS.find((s) => s.title === '愛の挨拶') }; { const s = DREAMS.find((q) => q.title === song.title); await openDream(s); Object.assign(song, s); } song.notes = song.notes.filter((n) => n.t <= TILL).map((n) => (n.t >= 63.9 ? { ...n, dur: 72 - n.t } : n));      // 転調の前の、落ち着いた和音まで。最後は響かせておく
await H.sound.prepare(song.notes.map((n) => n.midi)); await H.sound.queue;
await H.avatar.load(BASE, 'rabbit'); const rabbit = H.avatar, Actor = rabbit.constructor, env = rabbit.env, hall = H.scene;
const actor = async (id) => { const a = new Actor({ env: { hall: env } }, H.piano, 'hi'); await a.load(BASE, id); a.show(true); return a; };
const cast = [...await Promise.all(SKINS.slice(0, 3).map(actor)), rabbit], angler = await actor('rabbit');

// 曲の長さと、会場を切り替える時刻。旋律の区切りにそろえて、ほぼ4等分する
H.dream.on.end = () => {}; const D = H.dream, own = D.base, base = D.base = (t) => own.call({ song }, t) * (t >= 64 ? 1.3 : t >= 63 ? 1.1 : 1), MUSIC = F.pass === 'music';
{ const play = H.sound.play.bind(H.sound), strike = D.on.strike; let hush = false; H.sound.play = (...a) => (hush ? Object.assign(() => {}, { cancel() {} }) : play(...a)); D.on.strike = (...a) => { hush = !MUSIC; try { return strike(...a); } finally { hush = false; } }; }      // 映像を撮る回では、曲の音を出さない
const beats = [0]; { const ts = [...new Set(song.notes.map((n) => n.t))].sort((a, b) => a - b); song.time = new Map(); let at = 0; ts.forEach((t, i) => { if (i) at += (t - ts[i - 1]) * base(ts[i - 1]); song.time.set(t, at); }); song.last = at; song.ts = ts; }
const SONG = song.last + 3.6, cuts = CUTS.map((t) => song.time.get(t));

// ---------- 歩く道 ----------
const ROAD = new THREE.CatmullRomCurve3([[-2.2, .5], [-2.2, -1.2], [-2.2, -3.2], [-2.75, -4.3], [-4.1, -4.72], [-5.1, -5.3], [-5.3, -6.0], [-4.95, -6.36], [-4.2, -6.38], [-3.1, -6.55], [-2.12, -7.0]].map(([x, z]) => new V(x, 0, z)), false, 'centripetal'), LONG = ROAD.getLength(), PACE = 1.36;
const WALK = LONG / PACE + .55, HOP = WALK + .18, SIT = HOP + .58, PLAY = SIT + .75, FLY = PLAY + SONG, tall = (x, z) => (z > -5.7 ? 0 : x > -4.0 ? .5 : x > -4.3 ? .333 : x > -4.6 ? .167 : 0);
const walker = { pos: { x: 0, y: 0, z: 0 }, speed: 0, face: Math.PI, air: false, landed: 0 }, small = new THREE.Group(); small.scale.setScalar(1 / BIG); hall.add(small);
for (const a of cast) { a.settleIn(hall, env, false); a.follow(walker, small); a.show(true); }
const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo(), color: 0x120b06, transparent: true, depthWrite: false })); blob.renderOrder = 3; hall.add(blob);
// 変身: 足もとから頭へ光の輪が上がり、輪の下だけが次のどうぶつになる
rend.localClippingEnabled = true; const under = new THREE.Plane(new V(0, -1, 0), 0), over = new THREE.Plane(new V(0, 1, 0), 0), stars = new Burst(220, { size: .075, color: 0xffdf8a, blending: 2, fog: false }); hall.add(stars.mesh);
const ring = new THREE.Mesh(new THREE.TorusGeometry(.40, .011, 10, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), glow = new THREE.Mesh(new THREE.TorusGeometry(.40, .045, 10, 72).rotateX(Math.PI / 2), ring.material.clone()); glow.material.opacity = .25; hall.add(ring, glow);
const clip = (a, p) => { for (const m of a.mats) { if ((m.clippingPlanes?.[0] ?? null) !== p) { m.clippingPlanes = p ? [p] : null; m.needsUpdate = true; } } }, TURN = .62;
let gone = 0, high = 0;
function walk(t) {
  const go = Math.min(soft(t / .7), soft((WALK - t) / .45)), v = PACE * go, was = { ...walker.pos }; gone = Math.min(LONG - .001, gone + v * DT); const u = gone / LONG, p = ROAD.getPointAt(u), d = ROAD.getTangentAt(u);
  const to = Math.atan2(d.x, d.z); walker.face += Math.atan2(Math.sin(to - walker.face), Math.cos(to - walker.face)) * (1 - Math.exp(-DT * 9)); high += (tall(p.x + d.x * .12, p.z) - high) * (1 - Math.exp(-DT * 16));
  walker.at = new V(p.x, high, p.z); Object.assign(walker.pos, { x: p.x * BIG, y: high * BIG, z: p.z * BIG }); walker.speed = v * BIG;
  const moved = Math.hypot(walker.pos.x - was.x, walker.pos.z - was.z) / BIG; if (t > .05) H.steps.update(DT, { x: p.x, y: high, z: p.z }, Math.min(moved, .1));
  const i = SWAP.findLastIndex((s) => t >= s - TURN / 2), k = i < 0 ? 1 : clamp((t - SWAP[i] + TURN / 2) / TURN), line = high - .02 + 1.02 * soft(k); under.constant = line; over.constant = -line;
  cast.forEach((a, n) => { const now = n === i + 1, before = n === i && k < 1; a.update(DT); a.root.visible = now || before; clip(a, k >= 1 ? null : now ? under : before ? over : null); });
  ring.visible = glow.visible = k < 1; if (k < 1) { ring.position.set(p.x, line, p.z); glow.position.copy(ring.position); const w = (.72 + .40 * Math.sin(Math.PI * Math.min(1, k * .9 + .1))); ring.scale.set(w, 1, w); glow.scale.copy(ring.scale); ring.material.opacity = Math.sin(Math.PI * k) ** .5; glow.material.opacity = .28 * ring.material.opacity; for (let q = 0; q < 5; q++) { const a = Math.random() * 7; stars.add({ x: p.x + Math.cos(a) * .36 * w, y: line, z: p.z + Math.sin(a) * .36 * w }, [Math.cos(a) * .45, .25 + Math.random() * .7, Math.sin(a) * .45], .45 + Math.random() * .4); } }
  if (i >= 0 && walk.rang !== i) { walk.rang = i; H.fishing.noise.chime([[76, 79, 84], [77, 81, 86], [79, 84, 88]][i], .07, .10); }
  stars.update(DT, 1.2, -9); shade();
}
const shade = () => { const a = walker.at, lift = walker.up ?? 0; blob.position.set(a.x, tall(a.x, a.z) + .012, a.z); blob.scale.setScalar(.95 * (1 - .3 * lift)); blob.material.opacity = .55 * (1 - lift); };
// いすへ、ぴょんと跳びのる
function hop(t) {
  const k = clamp((t - HOP) / (SIT - HOP)); if (!hop.from) { hop.from = walker.at.clone(); hop.face = walker.face; rabbit.follow(null, hall); H.sound.pop(); H.steps.spring('stage', true); for (const a of cast.slice(0, 3)) a.root.removeFromParent(); }
  const e = soft(k), r = rabbit.root, up = Math.sin(Math.PI * Math.min(1, k * 1.04)) * .34; r.position.lerpVectors(hop.from, SEAT, e); r.position.y = mix(hop.from.y, SEAT.y, clamp(k * 1.5)) + Math.max(0, up); r.rotation.set(0, mix(hop.face, Math.PI / 2, e), 0); r.updateMatrixWorld(true); rabbit.unroot.copy(r.matrixWorld).invert();
  rabbit.update(DT); walker.at.lerpVectors(hop.from, SEAT, e); walker.up = clamp(k * 2); shade(); if (k >= 1 && !hop.done) { hop.done = true; H.steps.play('stage', .9); rabbit.poise(song.notes); H.notes.mesh.visible = true; }
}

// ---------- 弾いている間のカメラ。ピアノのまわりを回り続ける ----------
const AIM = new V(-.72, 1.34, -7.05), AZ = [[142, 284], [40, 150], [152, 277], [40, 148]], edges = [0, ...cuts, SONG + .4], EDGE = 1.2;
const bounds = { hall: { x: [-5.5, 5.5], z: [-8.2, 8.5] } };      // カメラが動ける範囲(ホールの座標)
function limits(id) { const { info } = H.room, [px, , pz] = info.piano, X = (x) => (x - px) / GRAND - .3, Z = (z) => (z - pz) / GRAND - 7.05, hx = id === 'gym' ? 5.9 : info.half[0] - .3; bounds[id] = id === 'wedding' ? { x: [-99, 99], z: [-99, 99] } : id === 'gym' ? { x: [X(px - hx), X(px + hx)], z: [Z(info.z[0] + .35), 99] } : { x: [X(-hx), X(hx)], z: [Z(info.z[0] + .3), Z(info.z[1] - .3)] }; }
const scene = (s) => { const [a, b, c] = cuts, L = LAP + .1; return F.pass === 'a' ? (s < a + L ? 0 : 2) : F.pass === 'b' ? (s < a - L ? 0 : s < b + L ? 1 : 3) : s < a ? 0 : s < b ? 1 : s < c ? 2 : 3; };
const WIDE = [3.15, 3.0, 3.3, 3.2], LIFT = [15, 13, 12, 11];
const spin = (s, i = scene(s)) => { const k = (s - edges[i]) / (edges[i + 1] - edges[i]); return mix(...AZ[i], k); };      // 向き(度)
let radius = null;
function plan() {                                      // 壁までの近さから、なめらかに変わる距離を先に決めておく
  radius = VENUES.map((id, i) => {
    const b = bounds[id], from = edges[i] - EDGE, frames = Math.ceil((edges[i + 1] - edges[i] + EDGE * 2) / DT), W = 72, raw = Array.from({ length: frames }, (_, f) => { const a = spin(from + f * DT, i) * Math.PI / 180, c = Math.cos(a), q = Math.sin(a), e = Math.cos(LIFT[i] * Math.PI / 180); return Math.min(WIDE[i], (c > 0 ? b.x[1] - AIM.x : AIM.x - b.x[0]) / Math.max(.01, Math.abs(c)) / e, (q > 0 ? b.z[1] - AIM.z : AIM.z - b.z[0]) / Math.max(.01, Math.abs(q)) / e); });
    const near = (f, g) => { const o = []; for (let d = -W; d <= W; d++) o.push(g(clamp(f + d, 0, frames - 1), d)); return o; }, low = raw.map((_, f) => Math.min(...near(f, (q) => raw[q])));
    return low.map((_, f) => { const o = near(f, (q, d) => [low[q], Math.cos(d / (W + 1) * Math.PI / 2) ** 2]), n = o.reduce((s, q) => s + q[1], 0); return o.reduce((s, q) => s + q[0] * q[1], 0) / n; });
  });
}
function orbit(s, out) {
  const a = spin(s) * Math.PI / 180, i = scene(s), front = soft((Math.cos(a) - .2) / .6), up = mix(LIFT[i], 21, front) * Math.PI / 180, r = radius[i][clamp(Math.floor((s - edges[i] + EDGE) / DT), 0, radius[i].length - 1)] * mix(1, .88, front);
  out.pos.set(AIM.x + Math.cos(a) * Math.cos(up) * r, AIM.y + .05 + Math.sin(up) * r, AIM.z + Math.sin(a) * Math.cos(up) * r); out.aim.copy(AIM); out.aim.y += .16 * clamp((2.3 - r) / 1.0); if (H.room) { H.room.stand.localToWorld(out.pos); H.room.stand.localToWorld(out.aim); } return out;
}

// ---------- 歩いている間のカメラ [時刻, 場所, 見る所(どうぶつからのずれ)] ----------
const SHOT = [[0, [-1.95, 1.60, 3.5], [.25, .85, -1.6]], [1.25, [-.75, 2.35, .5], [.10, .55, -.5]], [2.5, [-1.55, 1.55, -4.35], [0, .46, 0]], [3.8, [-3.2, 1.45, -6.3], [0, .46, 0]], [5.2, [-3.9, 1.45, -7.0], [0, .46, 0]], [6.8, [-2.7, 1.48, -6.2], [.05, .48, 0]], [8.1, [-1.2, 1.62, -5.05], [.35, .50, 0]]];
const track = (k) => new THREE.CatmullRomCurve3(SHOT.map((q) => new V(...q[k]))), ta = track(1), tb = track(2), when = (t) => { let i = 0; while (i < SHOT.length - 2 && t >= SHOT[i + 1][0]) i++; return clamp((i + clamp((t - SHOT[i][0]) / (SHOT[i + 1][0] - SHOT[i][0]))) / (SHOT.length - 1)); };
const view = { pos: new V(), aim: new V() }, goal = { pos: new V(), aim: new V() }, calm = { pos: null, aim: null };
function shoot(t) {
  const u = when(t); view.pos.copy(ta.getPoint(u)); view.aim.copy(tb.getPoint(u)).add(walker.at);
  const k = ease((t - 8.0) / (PLAY + .3 - 8.0)); if (k > 0) { orbit(Math.max(0, t - PLAY), goal); view.pos.lerp(goal.pos, k); view.aim.lerp(goal.aim, k); }
  const q = t < PLAY + 2 ? 1 - Math.exp(-DT * (7 + 60 * Math.max(0, t - PLAY) ** 2)) : 1;      // 弾き始めても、カメラが跳ねないように追いつかせる
  if (!calm.pos || q === 1) { calm.pos = view.pos.clone(); calm.aim = view.aim.clone(); } else { calm.pos.lerp(view.pos, q); calm.aim.lerp(view.aim, q); }
  cam.position.copy(calm.pos); cam.up.set(0, 1, 0); cam.lookAt(calm.aim); lens(t < PLAY ? mix(50, 46, soft((t - 7) / 3)) : 46);
}
const lens = (f) => { if (Math.abs(cam.fov - f) > .001) { cam.fov = f; cam.updateProjectionMatrix(); } };

// ---------- 演奏 ----------
let stage = 0, room = null;
async function venue(i) {
  const id = VENUES[i]; await real(() => H.travel(id)); rend.setAnimationLoop(null); room = H.room; room.busy = true; stage = i; limits(id); rabbit.follow(null, room.stand); rabbit.show(true); H.notes.mesh.visible = true;
  if (id === 'wedding') { const w = H.fishing.walker; w.teleport(9.4, 0, -17.6); angler.settleIn(room.scene, room.env, true, room.shine); angler.follow(w, room.scene); angler.show(false); for (const a of [rabbit, angler]) for (const m of a.mats) m.envMapIntensity *= 1.5; waves(PLAY + cuts[2] - LAP); await real(async () => { H.fishing.avatar = H.boast.avatar = angler; for (const f of [H.fishing.fish]) { f.top(true); await f.wear('kuromaguro'); } H.boast.prepare('kuromaguro', true); for (let n = 0; n < 200 && !H.boast.fish.ready; n++) await F.real(50); }); }
}
function perform(s) { if (!perform.on) { perform.on = true; D.start(song, true); clearTimeout(D.timer); D.due = F.now + .12; D.auto(); } rabbit.update(DT); H.piano.update(DT); H.notes.update(DT); }
/** とても小さな波の音 */
function waves(at) {
  const c = F.ctx, n = 48000 * 4, b = c.createBuffer(1, n, 48000), d = b.getChannelData(0), s = c.createBufferSource(), g = c.createGain(), lo = c.createBiquadFilter(), hi = c.createBiquadFilter(); let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * .35; d[i] = l; } for (let i = 0; i < 9600; i++) { const k = i / 9600; d[i] = d[i] * k + d[n - 9600 + i] * (1 - k); }
  s.buffer = b; s.loop = true; s.loopEnd = (n - 9600) / 48000; lo.type = 'lowpass'; lo.frequency.value = 1900; hi.type = 'highpass'; hi.frequency.value = 420; s.connect(hi).connect(lo).connect(g).connect(H.sound.out); at = Math.max(at, F.now); g.gain.value = 0; g.gain.setValueAtTime(0, at); for (let k = 0; k < 26; k++) g.gain.linearRampToValueAtTime(k % 2 ? .014 : .055, at + 2 + k * 2.3); s.start();
}

// ---------- 海釣り ----------
LEVELS[0].gain = [.115, .135]; LEVELS[0].two = .9; LEVELS[0].turn = 2.5; FISH.find((k) => k.id === 'kuromaguro').name = 'クロマグロ'; Angler.choose = () => ({ id: 'kuromaguro', cm: 88.6, crown: true });
const from = { pos: new V(), q: new THREE.Quaternion() }, to = { pos: new V(), q: new THREE.Quaternion() }, box = new THREE.Frustum(), mat = new THREE.Matrix4(), log = {};
let swapped = false, brag = 0, press = 0;
/** 投げる所は見せない。ウキが浮かんでいる所から始める */
function afloat(f, g) { f.walker.face = f.heading; g.power = .62; f.aim(); g.go('wait'); g.fish = Angler.choose(); g.nibbles = 3; g.nibbled = 0; g.next = FLIGHT + 5.2; f.bob.copy(f.land); f.hung = 0; f.thrown = true; f.raise = .32; f.raiseV = f.bend = f.bendV = 0; f.shadow.show = 0; f.prey = null; f.bring(); f.label(); }
const FLIGHT = 3.4, POKE = [0, 1.15, .75, 1.05];
function fish(t) {
  const s = t - FLY, f = H.fishing, g = f.game; if (!fish.on) { fish.on = true; from.pos.copy(cam.position); from.q.copy(cam.quaternion); f.enter(); angler.show(false); afloat(f, g); }
  if (!swapped) { rabbit.update(DT); H.piano.update(DT); H.notes.update(DT); }
  if (!brag) {
    f.update(DT, cam); const st = g.state; if (log[st] === undefined) log[st] = t; const since = t - log[st];
    if (st === 'wait' && g.nibbled !== (fish.bit ?? 0)) { fish.bit = g.nibbled; g.next = g.t + POKE[g.nibbled]; } else if (st === 'bite' && since > .45) { f.press(); f.release(); }
    if (st === 'fight') { const n = g.notes.find((q) => q.state === 'wait' && g.t >= q.t - .004); if (n && !press) { f.press(); press = n.long ? n.long + .03 : .09; } else if (press) { press -= DT; if (press <= 0) { press = 0; f.release(); } } }
    if (st === 'show') { brag = t; const w = f.walker; to.pos.copy(cam.position); to.q.copy(cam.quaternion); fish.az = f.camAz; f.leave(); w.yaw = fish.az; H.boast.start(w, 'kuromaguro', 88.6, true); H.boast.t = .20; [[36, 0], [48, 0], [60, .03], [64, .06], [67, .09], [72, .12], [76, .15], [79, .18], [84, .22], [88, .26]].forEach(([n, d]) => H.sound.play(n, .3, .62, F.now + .30 + d)); }
  }
  if (brag) { const b = H.boast, w = f.walker, k = t - brag; if (b.on && b.t > 4.25) b.t = 4.25 - DT; b.update(DT); angler.update(DT); b.place(DT); const a = fish.az - .10 + .05 * k, r = mix(4.3, 3.7, soft(k / 4)); view.pos.set(w.pos.x + Math.sin(a) * r, w.pos.y + 1.02, w.pos.z + Math.cos(a) * r); cam.position.lerpVectors(to.pos, view.pos, ease(k / .9)); const q = to.q.clone(); cam.lookAt(w.pos.x, w.pos.y + 1.22, w.pos.z); cam.quaternion.slerpQuaternions(q, cam.quaternion.clone(), ease(k / .9)); lens(mix(fish.fov, 46, ease(k / .9))); } else { fish.fov = 50; lens(mix(46, 50, ease(s / 3))); }
  const k = s / FLIGHT; if (k < 1) {                         // 曲の余韻の中、海の上を飛んで桟橋へ
    const e = ease(k), p = cam.position.clone(), q = cam.quaternion.clone(); cam.position.lerpVectors(from.pos, p, e); cam.position.y += Math.sin(Math.PI * e) * 1.5; cam.position.z -= Math.sin(Math.PI * e) * 1.0; cam.quaternion.slerpQuaternions(from.q, q, ease(k * 1.25));
    if (!swapped) { cam.updateMatrixWorld(); box.setFromProjectionMatrix(mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const me = room.stand.localToWorld(new V(-1.21, 1.3, -7.05)); if (!box.intersectsSphere(new THREE.Sphere(me, .9))) { swapped = true; log.swap = t; } }
  } else swapped = true;
  if (swapped) { rabbit.show(false); angler.root.visible = true; }
}

// ---------- 1コマずつ ----------
plan_hall(); function plan_hall() { Object.assign(bounds, { music: { x: [-99, 99], z: [-8.1, 99] }, gym: { x: [-4.3, 2.8], z: [-9.2, 99] }, wedding: { x: [-99, 99], z: [-99, 99] } }); }
{ const keep = JSON.parse(JSON.stringify(await (await fetch(BASE + 'musicroom.json')).json())).musicroom, g = (await (await fetch(BASE + 'school.json')).json()).gym; for (const [id, info] of [['music', keep], ['gym', g]]) { const X = (x) => (x - info.piano[0]) / GRAND - .3, Z = (z) => (z - info.piano[2]) / GRAND - 7.05; bounds[id] = id === 'gym' ? { x: [X(info.piano[0] - 5.6), X(info.piano[0] + 5.6)], z: [Z(info.z[0] + .4) + .55, 99] } : { x: [X(.35 - info.half[0]), X(info.half[0] - .35)], z: [Z(info.z[0] + .35), Z(info.z[1] - .35)] }; } } plan();
let tick = 0, END = Infinity;
async function step() {
  const t = tick * DT; F.now = t + 1e-4; tick++; F.tick();
  if (t < HOP) walk(t); else if (t < PLAY) hop(t);
  if (t >= PLAY && t < FLY) { const s = t - PLAY, i = scene(s); if (i !== stage) { await venue(i); } perform(s); }
  if (t < FLY) shoot(t); else fish(t);
  if (H.place === 'hall') { stars.update(t < HOP ? 0 : DT, 1.2, -9); H.cull(); rend.render(hall, cam); } else { if (H.room.shore) H.fishing.water(DT); H.drums.update(DT); H.room.update(DT, H.fishing.walker, cam); H.room.blob.visible = swapped; rend.render(H.room.scene, cam); }
  flash.style.opacity = flash.hit === undefined ? 0 : .62 * Math.max(0, 1 - (t - flash.hit) / .38) ** 2;
  if (brag) END = brag + 4.5; const out = ease((t - END + .55) / .55); black.style.opacity = Math.max(out, 1 - soft(t / .7)); title(words, t - END - .25); if (t > END + .25 + SHINE && !step.rang) { step.rang = true; H.fishing.noise.chime([76, 83, 88, 95], .09, .07); } F.css();
  return t > END + .25 + ENDING;
}
await rend.compileAsync(hall, cam); F.on = true; F.now = 1e-4;
window.ACTION = async (n) => { let over = false; for (let i = 0; i < n && !over; i++) over = await step(); return { over, t: tick * DT }; };
/** 曲だけを、映像と同じ時刻に始めて録る */
window.MUSIC = async () => { F.on = true; for (let i = 0; i * DT < FLY + 9; i++) { F.now = i * DT + 1e-4; F.tick(); if (i * DT >= PLAY && !perform.on) { perform.on = true; D.start(song, true); clearTimeout(D.timer); D.due = F.now + .12; D.auto(); } } return F.now; };
export const facts = { LAP, WALK, SIT, PLAY, SONG, cuts, FLY, long: LONG, log };
window.FACTS = facts;
