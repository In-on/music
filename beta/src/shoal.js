import * as THREE from 'three';
import { Trout } from './fish.js';
import { addFishGloss } from './fish-gloss.js';
import { ASSETS } from './site.js';
import { Crown, seat } from './crown.js';
import { Guest, guestSeat, isGuest } from './guests.js';

// 釣った魚の姿。 Fish Kit(fish-kit.js と assets/fish/kit、CC0)の模型と動きをそのまま使う。
// Kit は大きいので、魚が決まったときに、その1種類だけを読み込む。読めないときのために、画像のいらないニジマス(fish.js)を控えにする
const KEEP = 5;                                  // 模型を手もとに残しておく種類の数。画像が大きいので、古い物から手放す
let kit = null; const loads = new Map(), shown = new Set();
/** 図鑑の id と、模型の名前がちがう魚 */
export const MODEL = { trout: 'nijimasu', goldarowana: 'asianarowana' };
/** 1種類の模型を読み込む。読めなければ、次に呼ばれたときにやり直す */
function load(id) {
  if (isGuest(id)) return Guest.load(id, ASSETS + 'fish/kit/');
  if (!loads.has(id)) loads.set(id, (async () => {
    kit ??= await import('./fish-kit.js');
    await kit.loadFish(ASSETS + 'fish/kit/', [id]);
    if (!kit.fishStats(id)) throw new Error('魚を読み込めない: ' + id);
  })().catch((e) => { loads.delete(id); throw e; }));
  else { const p = loads.get(id); loads.delete(id); loads.set(id, p); }      // 使った順に並べ直す
  const wait = loads.get(id);
  return wait.then(() => { for (const old of [...loads.keys()].slice(0, -KEEP)) if (![...shown].some((c) => c.model === old)) { loads.delete(old); kit.dropFish(old); } });
}

// ツヤ(fish-gloss.js)。うろこの見えない魚は、ぬれた肌のつやだけにする
const SMOOTH = new Set(['kusafugu', 'tatsunootoshigo', 'kuromaguro', 'saba']);
const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('魚のツヤ: シェーダーに ' + a + ' がない'); return src.replace(a, () => b); };
/** Kit の魚にツヤを付ける。体と目が同じ素材なので、体とえらぶただけに効かせ、目には付けない(ひれは別の素材) */
export function polish(object, id) {
  const only = (m, mesh) => !mesh.userData.softFin && !mesh.userData.surfShadow, mats = new Set();
  object.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial && only(o.material, o)) mats.add(o.material); });
  // Kit は <begin_vertex> を置きかえているので、fish-gloss が差しこむ場所を、目印として残す
  for (const m of mats) { const kit = m.onBeforeCompile; m.onBeforeCompile = function (sh, r) { kit.call(this, sh, r); sh.vertexShader = swap(sh.vertexShader, 'vec3 transformed = fishP;', 'vec3 transformed = fishP;\n// #include <begin_vertex>'); }; }
  const gloss = addFishGloss(object, { only, scales: !SMOOTH.has(id) });
  if (id === 'goldarowana') gloss.look.x *= .4;          // 絵そのものに金属の細かい照りがあるので、凹凸は控えめにして、ざらつかせない
  for (const m of mats) {
    const all = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = function (sh, r) {
      all.call(this, sh, r); let f = sh.fragmentShader;
      f = swap(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nbool glossSkin = vPart < .5 || ( vPart > 6.5 && vPart < 8.5 ); vec3 glossN = normal; float glossR = roughnessFactor;');
      f = swap(f, '#include <clearcoat_normal_fragment_begin>', 'if ( ! glossSkin ) { normal = glossN; roughnessFactor = glossR; }\n#include <clearcoat_normal_fragment_begin>');
      f = swap(f, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nReflectedLight glossKeep = reflectedLight;');
      sh.fragmentShader = swap(f, 'if (vPart < 0.5) { float graze', 'if ( ! glossSkin ) reflectedLight = glossKeep;\nif (vPart < 0.5) { float graze');
    };
    m.customProgramCacheKey = () => key + '-skin';
  }
  return gloss;
}

/** 見せるときの長さ(m)。大物はアバターの背丈くらいにして迫力を出す。小さな魚も手の中でよく見えるよう大きめに、とても大きな魚は控えめにする */
export const seen = (cm) => (cm < 30 ? .62 * (cm / 30) ** .30 : cm < 70 ? .62 + .73 * (cm - 30) / 40 : 1.35 * (cm / 70) ** .25);

/** いま見せる魚。root は頭が +x、上が +y、長さ 1 */
export class Catch {
  /** warm(物): 初めて映すときに引っかからないよう、先に絵の準備をする */
  constructor(warm) { this.root = new THREE.Group(); this.root.visible = false; this.warm = warm; this.id = null; this.ready = false; this.royal = false; shown.add(this); }

  /** 頭の上に王冠をのせる・外す。wear の前に呼んでも、後に呼んでもよい */
  top(on) { this.royal = !!on; if (this.ready) this.dress(); }
  dress() {
    const c = this.crown, at = this.royal && this.at; if (!at) { c?.root.removeFromParent(); return; }
    this.crown ??= new Crown(); this.root.add(this.crown.put(at).root);
  }

  /** 種類を変える。準備ができると true。途中でほかの種類に変わったときと、読めなかったときは false */
  async wear(id, plain = false) {
    if (this.id === id && (this.ready || this.wait) && (!plain || this.plain)) return this.wait ?? true;
    this.id = id; this.ready = false; this.actor?.dispose(); this.actor = this.gloss = null; this.plain = plain; this.root.clear();
    if (plain) {                                   // 控えのニジマス
      if (!this.trout) { this.trout = new Trout(); this.trout.root.visible = true; this.trout.gloss = addFishGloss(this.trout.root, { only: (m, mesh) => mesh === this.trout.meshes[0] }); }
      this.gloss = this.trout.gloss; this.at = seat(this.trout.root, id); this.root.add(this.trout.root); this.ready = true; this.dress(); this.wait = null; return true;
    }
    const now = () => this.id === id && !this.plain, model = MODEL[id] ?? id; this.model = model;
    return this.wait = load(model).then(async () => {
      if (!now()) return false;
      const guest = isGuest(id), a = guest ? await Guest.make(id) : kit.createFish(model, 100); if (!now()) { a.dispose(); return false; }
      a.object.rotation.y = Math.PI / 2; a.drive = { speed: .8, turnRate: 0 }; a.update(.016);
      this.actor = a; this.gloss = guest ? null : polish(a.object, id); const box = new THREE.Group(); box.add(a.object); this.at = guest ? guestSeat(id) : seat(box, id); if (this.royal) this.crown ??= new Crown();
      await Promise.all([this.warm?.(a.object), this.royal && !this.crown.root.parent && this.warm?.(this.crown.root)]); if (!now()) return false;
      this.root.add(a.object); this.ready = true; this.dress(); this.wait = null; return true;
    }).catch(() => { if (!now()) return false; if (id === 'trout') return this.wear(id, true); this.id = null; this.wait = null; return false; });
  }

  /** 魚の体だけ(王冠をのぞく) */
  get skin() { return this.plain ? this.trout.root : this.actor.object; }

  /** 泳がせる。force は曲がりの大きさ、speed は速さ。はげしいときは、針にかかって暴れる動きにする */
  swim(dt, force, speed) {
    this.gloss?.update(dt); if (this.royal) this.crown?.update(dt);
    if (this.plain) { this.trout?.swim(dt, force, speed); return; }
    const a = this.actor; if (!a || !this.ready) return;
    a.setMotion(force > .3 ? 'hooked' : 'swim'); a.drive.speed = .35 + speed * .07; a.update(Math.min(dt, .05));
  }
}
