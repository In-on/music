import * as THREE from 'three';

// 魚ではない獲物(アオリイカと赤エビ)。Squid & Shrimp Kit(squid-kit.js と shrimp-kit.js、CC0)の体を、釣った魚と同じ使い方で動かす。
// Kit の体は、広い水の中を自分で泳ぎまわるように作られている。動きだけを使い、進んだ分は毎回もどして、その場にとどめる
// 魚と同じく、頭(イカは足の先)が +z、上が +y、長さ 1。put は王冠の置き場所 [前後, 高さ, かたむき, 大きさ]
const KIND = {
  aoriika: { crown: [.13, .15, 0, .055], async build(base) {
    const kit = await import('./squid-kit.js'), look = await kit.loadSquidLook('aori', (f) => base + 'squid/' + f); if (!look) throw new Error('イカを読み込めない');
    return () => {
      const body = new kit.Squid('aori', look, 'full'), t = body.target; Object.assign(t, { armGather: .55, armSpread: .06, armCurl: 0, armDroop: 0, finAmp: 1.3 });
      for (let i = 0; i < 90; i++) body.update(1 / 30);
      return { body, root: body.root, size: .49, at: [0, 0, -.042], roll: -.75,      // 大きなひれが見えるように、背中を手前へ傾ける
        move: (dt, wild) => { t.finAmp = wild ? 2 : 1.3; t.finFreq = wild ? 1.7 : .9; t.armWave = wild ? .5 : .2; t.armSpread = wild ? .18 : .06; t.flicker = wild ? .5 : 0; body.update(dt); }, end: () => body.dispose() };
    };
  } },
  akaebi: { crown: [.17, .17, -.08, .05], async build(base) {
    const kit = await import('./shrimp-kit.js'); await kit.createShrimp('redbee', { folder: base }).then((s) => s.dispose());
    return async () => {
      const s = await kit.createShrimp('redbee', { folder: base }); s.setMotion('swim'); for (let i = 0; i < 60; i++) s.update(1 / 60);
      let was = ''; const mode = (m) => { if (m !== was) s.setMotion(was = m); };
      return { body: s.body, root: s.object, side: true, size: .031, at: [0, .0075, -.005], roll: -.12, move: (dt, wild) => { mode(wild ? 'swim' : 'graze'); s.update(dt); }, end: () => s.dispose() };
    };
  } },
};
const made = new Map();
export const isGuest = (id) => Object.hasOwn(KIND, id);
/** 王冠の置き場所。seat() と同じ形 */
export const guestSeat = (id) => { const [x, y, tilt, r] = KIND[id].crown; return { x, y, tilt, r }; };

export class Guest {
  static async load(id, base) { if (!made.has(id)) made.set(id, KIND[id].build(base).catch((e) => { made.delete(id); throw e; })); await made.get(id); }
  static async make(id) { return new Guest(await (await made.get(id))()); }
  constructor(it) {
    this.it = it; this.drive = { speed: 0 }; this.wild = false; this.object = new THREE.Group(); this.hold = new THREE.Group(); this.hold.matrixAutoUpdate = false; this.object.add(this.hold); this.hold.add(it.root);
    it.root.traverse((o) => { o.frustumCulled = false; }); this.update(.016);
  }
  setMotion(m) { this.wild = m === 'hooked'; }
  update(dt) {
    const { it, hold } = this, { root } = it; root.parent = null; it.move(dt, this.wild); root.parent = hold;      // 計算の間だけ、どこにも入っていない体として動かす
    const k = 1 / it.size, turn = it.side ? -Math.PI / 2 - it.body.heading : 0;
    hold.matrix.makeRotationZ(it.roll).scale(new THREE.Vector3(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-it.at[0], -it.at[1], -it.at[2])).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(-root.position.x, -root.position.y, -root.position.z)); hold.matrixWorldNeedsUpdate = true;
  }
  dispose() { this.object.removeFromParent(); this.it.end(); }
}
