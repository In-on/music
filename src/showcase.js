import * as THREE from 'three';
import { Catch } from './shoal.js';

// 図鑑で魚を大きく見せる。横になぞると、ぐるりと360度まわせる。
// 画面をもう1つ作るとスマホの負担が大きいので、いつもの描画の道具で描いて、図鑑の中の紙に写す。その間、うしろの景色は止め絵にする
const FOV = 26, TAU = Math.PI * 2;
/** 幅の半分 r、高さ h の魚が、どの向きでもちょうどおさまるカメラの距離 */
export const fit = (r, h, aspect) => { const t = Math.tan(FOV * Math.PI / 360); return Math.max(h / 2 / t, r / (t * aspect)) * 1.12 + r * .12; };
/** 横に dx 動かしたときに回る角度。はしからはしまでで、ちょうど1周 */
export const spin = (dx, width) => dx / Math.max(1, width) * TAU;

export class Showcase {
  /** point(e): 画面に触れた位置を、横画面の中での位置に直す */
  constructor(renderer, point) { this.renderer = renderer; this.point = point; this.on = false; }

  prepare() {
    const s = this.scene = new THREE.Scene(), c = document.createElement('canvas'), g = c.getContext('2d'), q = (c.width = c.height = 256, g.createRadialGradient(128, 104, 0, 128, 104, 190));
    q.addColorStop(0, '#f1fbfc'); q.addColorStop(.55, '#c3e6ec'); q.addColorStop(1, '#8fcbd7'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); s.background = new THREE.CanvasTexture(c); s.background.colorSpace = THREE.SRGBColorSpace;
    // 映りこむ明るい部屋。上と左右に、白い明かりの板を置く
    const room = new THREE.Scene(), put = (color, k, size, at) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...at); room.add(m); };
    put('#a9c3cc', .55, [20, 14, 20], [0, 0, 0]); put('#ffffff', 5, [9, .1, 5], [0, 6.5, 1]); put('#fff4e2', 3, [.1, 4, 7], [-9.5, 2, 2]); put('#e2f4ff', 3, [.1, 4, 7], [9.5, 2, 2]);
    const pm = new THREE.PMREMGenerator(this.renderer); s.environment = pm.fromScene(room, .03).texture; pm.dispose(); room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); s.environmentIntensity = .75;
    const key = new THREE.DirectionalLight(0xfff6e8, 2.1), sky = new THREE.HemisphereLight(0xffffff, 0x9fc4cc, .9); key.position.set(-1.5, 3, 4); s.add(key, sky);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, .05, 60); this.turn = new THREE.Group(); s.add(this.turn);
    this.fish = new Catch((o) => { s.add(o); o.visible = false; return Promise.race([this.renderer.compileAsync(o, this.camera, s), new Promise((ok) => setTimeout(ok, 3000))]).then(() => { o.visible = true; }); }); this.turn.add(this.fish.root);
  }

  /** stage は図鑑の中の枠。中に canvas と、読みこむまで見せておく絵が入っている */
  open(id, stage, crown = false) {
    if (!this.scene) this.prepare();
    Object.assign(this, { on: true, stage, cv: stage.querySelector('canvas'), yaw: 0, speed: 0, idle: true, t: 0, from: null, shown: false }); this.g = this.cv.getContext('2d'); this.fish.root.visible = false;
    stage.addEventListener('pointerdown', (e) => { if (this.from) return; e.preventDefault(); stage.setPointerCapture?.(e.pointerId); this.from = { id: e.pointerId, x: this.point(e)[0], at: e.timeStamp }; this.idle = false; this.speed = 0; stage.classList.add('held', 'known'); });
    stage.addEventListener('pointermove', (e) => { const f = this.from; if (f?.id !== e.pointerId) return; const x = this.point(e)[0], a = spin(x - f.x, stage.offsetWidth), dt = Math.max(.004, (e.timeStamp - f.at) / 1000); this.yaw += a; this.speed += (Math.max(-9, Math.min(9, a / dt)) - this.speed) * .5; f.x = x; f.at = e.timeStamp; });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(k, (e) => { if (this.from?.id !== e.pointerId) return; if (e.timeStamp - this.from.at > 90) this.speed = 0; this.from = null; stage.classList.remove('held'); });
    this.fish.top(crown); return this.fish.wear(id).then((ok) => {
      if (!ok || !this.on || this.stage !== stage) return;
      // 体のまん中を軸にして回す
      const { root } = this.fish; root.visible = true; root.position.set(0, 0, 0); this.turn.rotation.y = 0; this.turn.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(this.fish.skin), c = b.getCenter(new THREE.Vector3()), d = b.getSize(new THREE.Vector3()); if (crown) { b.expandByObject(this.fish.crown.body); c.y = b.getCenter(new THREE.Vector3()).y; d.y = b.max.y - b.min.y; }
      root.position.copy(c).negate(); this.r = Math.max(d.x, d.z) / 2; this.h = d.y; this.shown = true;
    });
  }
  close() { this.on = false; this.stage = this.cv = this.g = this.from = null; }

  update(dt) {
    if (!this.shown) return;
    const { renderer, stage, cv, camera } = this, w = stage.offsetWidth, h = stage.offsetHeight; if (!w || !h) return;
    this.t += dt;
    if (this.idle) this.speed += ((this.t > 1 ? .45 : 0) - this.speed) * (1 - Math.exp(-dt * 2)); else if (!this.from) this.speed *= Math.exp(-dt * 2.6);
    if (!this.from) this.yaw += this.speed * dt;
    this.turn.rotation.y = this.yaw; this.fish.swim(dt, .10, 6);
    // いつもの画面の大きさにおさまる中で、できるだけ細かく描く
    const all = renderer.domElement, ratio = renderer.getPixelRatio(), k = Math.min(devicePixelRatio || 1, 2, all.width / w, all.height / h), W = Math.floor(w * k), H = Math.floor(h * k), was = renderer.toneMappingExposure;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    camera.aspect = W / H; camera.updateProjectionMatrix(); const far = fit(this.r, this.h, camera.aspect); camera.position.set(0, far * .09, far); camera.lookAt(0, 0, 0);
    renderer.toneMappingExposure = 1; renderer.setViewport(0, 0, W / ratio, H / ratio); renderer.setScissor(0, 0, W / ratio, H / ratio); renderer.setScissorTest(true);
    renderer.render(this.scene, camera); this.g.drawImage(all, 0, all.height - H, W, H, 0, 0, W, H);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, all.width / ratio, all.height / ratio); renderer.toneMappingExposure = was;
    if (!stage.classList.contains('live')) stage.classList.add('live');
  }
}
