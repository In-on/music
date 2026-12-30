// 魚を撮る水槽。http://localhost:5180/tools/fish-studio.html?shot=side&fish=guppy  動画は frame(秒) を1こまずつ呼んで撮る
import * as THREE from 'three';
import { Tropical } from '../src/tropical.js';

const q = new URLSearchParams(location.search), W = +(q.get('w') ?? 1280), H = +(q.get('h') ?? 720);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; Math.random = rnd;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.18; r.shadowMap.enabled = true; document.body.append(r.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, W / H, .05, 60);
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
// 映り込み用のまわり。上から明るい照明、下は砂の照り返し
{ const env = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: canvas(16, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); for (const [k, c] of [[0, '#e8fbff'], [.22, '#8fcad6'], [.48, '#2c6a72'], [.62, '#1c4a4a'], [.8, '#6a6248'], [1, '#8a7c58']]) l.addColorStop(k, c); g.fillStyle = l; g.fillRect(0, 0, w, h); }) }));
  env.add(dome); for (const [x, z, s] of [[-3, 2, 3.4], [3.4, 1, 2.4], [0, -4, 2.6]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(s, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9.6, 10), side: THREE.DoubleSide })); o.position.set(x, 6, z); o.lookAt(0, 0, 0); env.add(o); }
  scene.environment = new THREE.PMREMGenerator(r).fromScene(env, .02).texture; scene.environmentIntensity = .62; }
const sun = new THREE.DirectionalLight(0xfff6e6, 1.9); sun.position.set(-1.2, 5, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 12 }); sun.shadow.radius = 6; scene.add(sun, new THREE.HemisphereLight(0xbfeaf2, 0x5a5236, .55)); const rim = new THREE.DirectionalLight(0x9fe6ff, 1.2); rim.position.set(2, 2, -4); scene.add(rim);
scene.fog = new THREE.Fog(0x14565b, 5.0, 10.4);
// 奥の水の色、砂、水草
const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, map: canvas(512, 512, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); for (const [k, c] of [[0, '#5fb9bd'], [.3, '#267f86'], [.65, '#0f4d52'], [1, '#0a3233']]) l.addColorStop(k, c); g.fillStyle = l; g.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = rnd() * w, y = h * (.35 + .6 * rnd()), R = 20 + rnd() * 60, b = g.createRadialGradient(x, y, 0, x, y, R); b.addColorStop(0, `rgba(${40 + rnd() * 50 | 0},${110 + rnd() * 60 | 0},${50 + rnd() * 30 | 0},.30)`); b.addColorStop(1, 'rgba(30,90,50,0)'); g.fillStyle = b; g.fillRect(0, 0, w, h); } }) })); back.position.z = -6.5; scene.add(back);
const sandMap = canvas(1024, 1024, (g, w, h) => { g.fillStyle = '#b09a70'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60000; i++) { const s = .8 + rnd() * 2.4, v = rnd(); g.fillStyle = v < .5 ? `rgba(90,72,44,${.2 + .4 * rnd()})` : v < .9 ? `rgba(226,206,160,${.2 + .5 * rnd()})` : 'rgba(250,244,226,.8)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, s, s * .75, rnd() * 3, 0, 7); g.fill(); } }); sandMap.wrapS = sandMap.wrapT = THREE.RepeatWrapping; sandMap.repeat.set(7, 5); sandMap.anisotropy = 8;
const sg = new THREE.PlaneGeometry(24, 12, 80, 40).rotateX(-Math.PI / 2), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) sp.setY(i, .08 * Math.sin(sp.getX(i) * 1.7) * Math.cos(sp.getZ(i) * 1.3) + Math.max(0, -sp.getZ(i) - 1) * .10); sg.computeVertexNormals();
const FLOOR = -1.35, wind = { value: 0 }; const sand = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: sandMap, roughness: .95, color: 0x9a9684 })); sand.position.y = FLOOR; sand.receiveShadow = true; scene.add(sand);
const leaf = canvas(128, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.bezierCurveTo(w * 1.02, h * .3, w * .92, h * .8, w * .60, h); g.lineTo(w * .40, h); g.bezierCurveTo(w * .08, h * .8, -w * .02, h * .3, w / 2, 0); g.clip(); const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#a6d65a'); l.addColorStop(.5, '#5fa53a'); l.addColorStop(1, '#2f6a2a'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(220,250,160,.55)'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.lineWidth = 1.5; for (let y = 10; y < h; y += 17) for (const m of [1, -1]) { g.beginPath(); g.moveTo(w / 2, y + 22); g.quadraticCurveTo(w / 2 + m * w * .25, y + 12, w / 2 + m * w * .5, y - 8); g.stroke(); } });
const lg = new THREE.PlaneGeometry(1, 1, 2, 12).translate(0, .5, 0), lm = new THREE.MeshPhysicalMaterial({ map: leaf, alphaTest: .4, side: THREE.DoubleSide, roughness: .5, emissive: '#fff', emissiveMap: leaf, emissiveIntensity: .10 });
lm.onBeforeCompile = (sh) => { sh.uniforms.wind = wind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace('#include <begin_vertex>', 'vec3 transformed = position; float hh = position.y; vec3 seat = instanceMatrix[3].xyz; transformed.z += hh * hh * ( .22 + .05 * sin( wind * .9 + seat.x * 3. + seat.z ) ); transformed.x += hh * hh * .5 * sin( wind * .7 + seat.x * 2. + hh * 2. ) * .35;'); };
const plants = new THREE.InstancedMesh(lg, lm, 460), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(); let at = 0;
for (let b = 0; b < 30; b++) { const x = (b / 29 - .5) * 11 + (rnd() - .5) * .5, z = -1.7 - rnd() * 3.0, tall = (.8 + 1.5 * rnd()) * (.7 + .5 * Math.abs(x) / 5), thin = rnd() < .5, hue = rnd(); for (let k = 0; k < 15 && at < 460; k++) { Q.setFromEuler(E.set((rnd() - .5) * .3, rnd() * 6.3, (rnd() - .5) * .35)); const s = tall * (.6 + .5 * rnd()); M.compose(new THREE.Vector3(x + (rnd() - .5) * .35, FLOOR + Math.max(0, -z - 1) * .10 - .05, z + (rnd() - .5) * .35), Q, new THREE.Vector3(thin ? .055 : .17, s, s)); plants.setMatrixAt(at, M); plants.setColorAt(at++, C.setHSL(.24 + .08 * hue, .5, .55 + .25 * rnd())); } }
plants.count = at; plants.castShadow = plants.receiveShadow = true; plants.frustumCulled = false; scene.add(plants);
// 光のすじと、ただよう小さな粒、水面のゆらぎの影
sand.material.onBeforeCompile = (sh) => { sh.uniforms.wind = wind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = position.xz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFloor; uniform float wind;
    float net( vec2 p, float t ) { vec2 q = p; float s = 0.; for ( int i = 0; i < 4; i++ ) { q += vec2( sin( q.y * 1.7 + t ), cos( q.x * 1.6 - t * .8 ) ) * .55; q = mat2( .8, .6, -.6, .8 ) * q * 1.18; s += pow( 1. - abs( sin( q.x ) * cos( q.y ) ), 6. ); } return s * .25; }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3( .9, 1., .86 ) * 1.5 * smoothstep( .25, .85, net( vFloor * 1.6, wind * .6 ) );'); };
const ray = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: wind }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }', fragmentShader: 'varying vec2 u; uniform float t; void main(){ float x = u.x * 9. + ( 1. - u.y ) * 1.6, a = .5 + .5 * sin( x * 2.1 + t * .23 ) * sin( x * 3.7 - t * .17 + 1. ); gl_FragColor = vec4( vec3( .55, .9, .85 ) * pow( a, 3. ) * u.y * u.y * .20, 1. ); }' })); ray.position.set(0, 1, -2.2); scene.add(ray);
const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 540 }, (_, i) => (rnd() - .5) * [8, 4, 5][i % 3]), 3)), new THREE.PointsMaterial({ size: .012, color: 0xcff4ee, transparent: true, opacity: .45, depthWrite: false })); scene.add(dust);

const V = THREE.Vector3, shot = q.get('shot') ?? 'side', fish = [], add = (id, size, o = {}) => { const f = new Tropical(id); f.root.scale.setScalar(size); f.root.traverse((m) => { if (m.isMesh && !m.material.transparent) m.castShadow = true; }); scene.add(f.root); const s = { f, p: new V(), v: new V(1, 0, 0), yaw: 0, pitch: 0, size, ...o }; fish.push(s); return s; };
const put = (s) => { s.f.root.position.copy(s.p); s.f.root.rotation.set(0, s.yaw, s.pitch, 'YXZ'); };
let run = () => {};
if (shot === 'side') {                                          // その場で泳ぐ1匹。横から、少しずつまわりこむ
  const id = q.get('fish') ?? 'guppy', s = add(id, 1), mid = id === 'guppy' ? -.33 : -.12, turn = +(q.get('turn') ?? 1), view = q.get('az'); s.p.set(0, 0, 0);
  run = (t, dt) => { const go = .5 + .5 * Math.sin(t * .9); s.p.y = .02 * Math.sin(t * 1.3); s.pitch = .03 * Math.sin(t * .8); s.f.swim(dt, id === 'guppy' ? { power: .75 + .35 * go, beat: 10 + 3 * go, row: 13, fan: 1 + .05 * Math.sin(t * .8), turn: .05 * Math.sin(t * .6) } : { power: .55 + .75 * go ** 3, beat: 8 + 10 * go ** 3, row: 17, turn: .04 * Math.sin(t * .7) }); 
    const a = view ? +view : turn * .95 * Math.sin((t - 1) * .95 - .5), z = THREE.MathUtils.smootherstep(t - 1, 4.4, 6.0) * (view ? 0 : 1), d = +(q.get('d') ?? (id === 'guppy' ? 3.4 : 2.9)) * (1 - .50 * z), x = mid + z * (id === 'guppy' ? .40 : .22) + +(q.get('x') ?? 0);
    s.yaw = a; const px = mid + z * .3; s.p.x = px - px * Math.cos(a); s.p.z = px * Math.sin(a); put(s); cam.position.set(x, .16 + .06 * Math.sin(t * .35), d); cam.lookAt(x, 0, 0); };
} else {                                                       // 群れ。グッピーはゆらゆら、ネオンテトラはそろって、すっと進んでは止まる
  const g = q.get('fish'), many = g === 'guppy' ? [['guppy', 7]] : g === 'neon' ? [['neon', 18]] : [['guppy', 4], ['neon', 14]];
  for (const [id, n] of many) for (let i = 0; i < n; i++) { const neon = id === 'neon', s = add(id, (neon ? .36 : .52) * (.9 + .2 * rnd()), { id, i, burst: rnd(), clock: rnd() * 2, goal: new V(), sp: .2 }); s.p.set(neon ? -1.8 + rnd() * 1.6 : -1.6 + 3.2 * rnd(), neon ? -.55 + rnd() * .8 : -.4 + rnd() * 1.1, neon ? -1.1 + rnd() * 1.4 : -.6 + rnd() * 1.2); s.yaw = rnd() * .5; if (!neon && i % 2) s.yaw += Math.PI; s.goal.copy(s.p); }
  const d = new V(), hold = new V();
  run = (t, dt) => {
    const neon = fish.filter((s) => s.id === 'neon'), lead = new V(1.35 * Math.sin(t * .34 - .9), -.18 + .28 * Math.sin(t * .47), -.45 + .45 * Math.cos(t * .29));
    for (const s of fish) {
      hold.set(0, 0, 0); for (const o of fish) if (o !== s) { d.subVectors(s.p, o.p); d.y *= 1.5; const l = d.length(), R = (s.size + o.size) * (s.id === o.id ? .66 : .95); if (l < R) hold.addScaledVector(d, (R - l) / (l + .01) * 1.6); }
      let want, sp;
      if (s.id === 'neon') {                                    // すっ、すっと短く進む
        s.clock -= dt; if (s.clock < 0) { s.clock = .7 + rnd() * .9; s.push = .5 + .5 * rnd(); }
        s.burst += ((s.clock > .45 ? 0 : 0) - 0); s.push = Math.max(0, (s.push ?? 0) - dt * 1.5);
        want = lead.clone().add(d.set(Math.sin(s.i * 2.4) * .85, Math.cos(s.i * 1.7) * .42, Math.sin(s.i * 4.1) * .60)).sub(s.p).multiplyScalar(1.1).add(hold); const mean = neon.reduce((a, o) => a + Math.cos(o.yaw), 0) / neon.length; want.x += mean * .35; sp = .16 + .50 * s.push + Math.min(.3, want.length() * .15);
        s.f.swim(dt, { power: .35 + 1.0 * s.push, beat: 7 + 15 * s.push, row: 18 - 8 * s.push, turn: s.bend ?? 0 });
      } else {                                                  // のんびり、尾をゆらしながら
        s.clock -= dt; if (s.clock < 0 || s.p.distanceTo(s.goal) < .3) { s.clock = 3 + rnd() * 3; s.goal.set((rnd() - .5) * 3.6, -.35 + rnd() * 1.05, -.7 + rnd() * 1.3); }
        want = s.goal.clone().sub(s.p).multiplyScalar(.8).add(hold); sp = .24 + .10 * Math.sin(t * 1.1 + s.i); s.f.swim(dt, { power: .85 + .25 * Math.sin(t * 1.1 + s.i), beat: 11 + 2 * Math.sin(t * 1.1 + s.i), row: 13, turn: s.bend ?? 0, fan: 1 + .05 * Math.sin(t + s.i) });
      }
      const yaw = Math.atan2(-want.z, want.x), dy = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)), rate = THREE.MathUtils.clamp(dy * 2.2, -2.2, 2.2); s.yaw += rate * dt; s.bend = (s.bend ?? 0) + (rate * .10 - (s.bend ?? 0)) * (1 - Math.exp(-dt * 6));
      const up = THREE.MathUtils.clamp(want.y * .5, -.30, .30); s.pitch += (up - s.pitch) * (1 - Math.exp(-dt * 2.4)); s.sp += (sp - s.sp) * (1 - Math.exp(-dt * 5));
      s.p.x += Math.cos(s.yaw) * Math.cos(s.pitch) * s.sp * dt; s.p.z -= Math.sin(s.yaw) * Math.cos(s.pitch) * s.sp * dt; s.p.y = THREE.MathUtils.clamp(s.p.y + Math.sin(s.pitch) * s.sp * dt, FLOOR + .45, .9); s.p.z = THREE.MathUtils.clamp(s.p.z, -1.4, .9); put(s);
    }
    cam.position.set(.35 * Math.sin(t * .22), .06, 4.15); cam.lookAt(.12 * Math.sin(t * .22), -.12, 0);
  };
}
let now = 0; const STEP = 1 / 60;
/** t 秒の画面を描く(前から順に呼ぶ) */
const mix = document.createElement('canvas'), mg = mix.getContext('2d'); mix.width = W; mix.height = H; document.body.prepend(mix);
const LENS = +(q.get('lens') ?? 26), OPEN = +(q.get('open') ?? (shot === 'side' ? .024 : .055)), eye = new V(), rx = new V(), ry = new V(), fz = new V();
function photo() {
  eye.copy(cam.position); cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(rx, ry, fz); const near = +(q.get('focus') ?? (shot === 'side' ? eye.length() : 4.15)), quat = cam.quaternion.clone(), aim = eye.clone().addScaledVector(fz, -near);
  for (let i = 0; i < LENS; i++) { const a = i * 2.39996, R = OPEN * Math.sqrt((i + .5) / LENS); cam.position.copy(eye).addScaledVector(rx, Math.cos(a) * R).addScaledVector(ry, Math.sin(a) * R); cam.up.copy(ry); cam.lookAt(aim); cam.setViewOffset(W, H, (i * .618) % 1 - .5, (i * .377) % 1 - .5, W, H); r.render(scene, cam); mg.globalAlpha = 1 / (i + 1); mg.drawImage(r.domElement, 0, 0, W, H); }
  mg.globalAlpha = 1; if (q.get('name')) { mg.font = `700 ${H * .052}px "Yu Gothic UI", "Meiryo", sans-serif`; mg.fillStyle = '#fff'; mg.shadowColor = 'rgba(0,30,35,.8)'; mg.shadowBlur = 10; mg.fillText(q.get('name'), H * .06, H * .115); mg.shadowBlur = 0; }
  const long = +(q.get('long') ?? 0), k = long ? Math.max(0, 1 - (now - 1) / .4, 1 - (long - (now - 1)) / .4) : 0; if (k > 0) { mg.globalAlpha = Math.min(1, k); mg.fillStyle = '#03181b'; mg.fillRect(0, 0, W, H); mg.globalAlpha = 1; }
  cam.position.copy(eye); cam.quaternion.copy(quat); cam.up.set(0, 1, 0); cam.clearViewOffset();
}
window.frame = (t) => { while (now < t - 1e-6) { now += STEP; wind.value = now; run(now, STEP); } dust.position.set(.1 * Math.sin(now * .2), .06 * Math.sin(now * .3), 0); photo(); return true; };
window.fish = fish; window.ready = new Promise((ok) => { THREE.DefaultLoadingManager.onLoad = () => ok(true); });
await window.ready; window.frame(+(q.get('t') ?? 1)); window.done = true;
if (q.has('play')) { const t0 = performance.now(), go = () => { window.frame(1 + (performance.now() - t0) / 1000); requestAnimationFrame(go); }; go(); }
