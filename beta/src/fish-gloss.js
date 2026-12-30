// 魚のツヤ（うろこの凹凸・光沢・流れる水中の光）。three.js r152 以降（r187 で確認）、WebGL2 用。
// 写真テクスチャ(map)を貼った MeshStandardMaterial / MeshPhysicalMaterial の魚なら、どれにでも足せる。
//   const gloss = addFishGloss(fish);            // fish: Object3D。シーンに入れて大きさを決めたあとに1回だけ呼ぶ
//   gloss.update(dt);                            // 毎フレーム。流れる光を動かす
//   gloss.water = 0;                             // 流れる光だけ消す（0〜1）
import * as THREE from 'three';

const HEAD = /* glsl */`
varying vec3 vGlossP;
uniform vec4 uGloss;       // x：凹凸の強さ  y：光沢の強さ  z：魚の全長（モデルの座標で）  w：うろこの有無（0/1）
uniform vec4 uGlossLook;   // x：凹凸の深さ  y：つやの細さ(roughness)  z：直接光の照り  w：映りこみ
uniform vec4 uGlossWater;  // x：時刻  y：強さ  z：背中の照り  w：ゆらぎの光
uniform vec2 uGlossBase;   // もとの素材の、直接光の照り・映りこみの倍率
float glossAmt = 0.0, glossShine = 0.0, glossLen = 1.0;
vec3 glossTint = vec3(1.0);
// 写真の細かい明暗だけを取り出す（ぼかした写真との差。大きなもようや色の差は消える）
#define glossH(uv) dot(textureGrad(map, uv, u0, u1).rgb - textureGrad(map, uv, u0 * 10.0, u1 * 10.0).rgb, vec3(0.299, 0.587, 0.114))
// 水面のゆらぎでできる、光の網（0〜1）
float glossNet(vec2 p, float t) {
  p += 0.55 * vec2(sin(p.y * 1.3 + t * 0.9), cos(p.x * 1.1 - t * 0.7));
  p += 0.3 * vec2(sin(p.y * 2.7 - t * 1.1), cos(p.x * 2.3 + t * 0.8));
  float a = abs(sin(p.x + t * 0.35) + sin(p.x * 0.5 + p.y * 0.87 - t * 0.3) + sin(p.x * 0.5 - p.y * 0.87 + t * 0.25));
  return pow(1.0 - a / 3.0, 5.0);
}
`;

// ① 法線が決まったあと、光の計算の前：写真のうろこを凹凸にして、つやの細さと色を決める
const NORMAL = /* glsl */`
#ifdef USE_MAP
{
  vec2 u0 = dFdx(vMapUv), u1 = dFdy(vMapUv);
  vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), m0 = dFdx(vGlossP);
  glossLen = uGloss.z * length(e0) / max(length(m0), 1e-7);      // 画面に出ている魚の全長
  glossAmt = uGloss.y;
  float h0 = glossH(vMapUv);
  vec2 dH = vec2(glossH(vMapUv + u0) - glossH(vMapUv - u0), glossH(vMapUv + u1) - glossH(vMapUv - u1)) * 0.5;
  vec3 r1 = cross(e1, normal), r2 = cross(normal, e0);
  float det = dot(e0, r1);
  vec3 g = sign(det) * (dH.x * r1 + dH.y * r2) * glossLen * uGlossLook.x * 10.0 * uGloss.x / max(abs(det), 1e-9);
  g *= 1.0 / (1.0 + length(g) * 1.6);                            // もようの境目で折れすぎないように
  g *= smoothstep(0.1, 0.45, abs(dot(normal, normalize(vViewPosition))));
  normal = normalize(normal - g);
  glossShine = uGloss.w > 0.5 ? clamp(0.4 + h0 * 13.0, 0.12, 2.4) : 0.8;   // うろこの山だけがキラッと光る
  glossAmt *= clamp(1.0 + h0 * 4.0, 0.4, 1.6);                   // うろこの中央は照り、ふちは沈む
  roughnessFactor = mix(roughnessFactor, uGlossLook.y, min(glossAmt, 1.0));
  float sv = abs(dot(normal, normalize(vViewPosition)));
  glossTint = mix(vec3(1.0), 0.8 + 0.4 * cos(6.2832 * (sv * 1.3 + vec3(0.0, 0.33, 0.67))), 0.35);   // 見る角度で少し色づく
  glossTint *= mix(vec3(1.0), diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.05), 0.6);   // 照りに魚の色をのせる
}
#endif
`;

// ② 光の計算のあと：光沢を強め、流れる水中の光を足す
const LIGHT = /* glsl */`
{
  float graze = smoothstep(0.05, 0.45, abs(dot(normal, normalize(vViewPosition))));   // 輪郭が白く縁どられるのを防ぐ
  reflectedLight.directSpecular *= graze * uGlossBase.x * (1.0 + uGlossLook.z * glossAmt) * glossTint;
  reflectedLight.indirectSpecular *= graze * (uGlossBase.y + uGlossLook.w * glossAmt * glossTint);
}
if (uGlossWater.y > 0.0) {
  float amt = uGlossWater.y;
  vec3 wV = normalize(vViewPosition);
  vec3 wP = ((vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition) / max(glossLen, 1e-5);   // 魚の全長を1とした場所
  vec3 wN = (vec4(normal, 0.0) * viewMatrix).xyz;
  vec2 wQ = vec2(wP.x + wP.y * 0.35, wP.z * 0.8 + wP.y * 0.45) * 15.0;
  float net = smoothstep(0.1, 0.8, glossNet(wQ, uGlossWater.x));
  float band = 0.5 + 0.5 * sin(wP.x * 5.0 + wP.y * 1.6 - uGlossWater.x * 0.9 + 1.2 * sin(uGlossWater.x * 0.37 + wP.x * 2.0));
  float lit = net * (0.4 + 0.9 * band) * uGlossWater.w;
  float up = smoothstep(-0.5, 0.85, wN.y);
  // 光の色＝当たった所の魚の色を明るく鮮やかにした色（赤い魚は赤く、青い魚は青く光る）
  vec3 wC = diffuseColor.rgb;
  float wL = dot(wC, vec3(0.299, 0.587, 0.114));
  wC = max(mix(vec3(wL), wC, 1.5), 0.0);
  wC = mix(vec3(1.0), wC / max(max(wC.r, max(wC.g, wC.b)), 0.04), 0.8);
  // 上は明るく、下は少し暗く。そこへゆらぎの光が流れる
  vec3 wD = vec3(mix(0.5, 0.74, up)) + wC * (lit * (0.7 + 1.0 * up) + 0.16 * band * up);
  reflectedLight.directDiffuse *= mix(vec3(1.0), wD, amt);
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), wD, amt);
  // 背中の照り：細い照りと、まわりのやわらかいにじみ
  vec3 wH = normalize(normalize((viewMatrix * vec4(0.12, 1.0, 0.2, 0.0)).xyz) + wV);
  float nh = max(dot(normal, wH), 0.0);
  float key = (pow(nh, 60.0) * 1.35 + pow(nh, 16.0) * 0.12) * smoothstep(0.08, 0.5, dot(normal, wV));
  reflectedLight.directSpecular *= mix(1.0, 0.25, amt);
  reflectedLight.indirectSpecular *= mix(1.0, 0.6, amt);
  reflectedLight.directSpecular += wC * key * glossShine * (0.22 + 2.4 * lit + 0.8 * band * band) * uGlossWater.z * amt;
  reflectedLight.directSpecular += wC * lit * up * 0.05 * amt;
  // お腹のふちの照り返し
  float rim = pow(1.0 - max(dot(normal, wV), 0.0), 2.6) * smoothstep(0.1, -0.75, wN.y);
  reflectedLight.directSpecular += (0.25 * wC + diffuseColor.rgb) * rim * 0.45 * amt;
}
`;

const put = (src, chunk, code) => {
  const key = `#include <${chunk}>`;
  if (!src.includes(key)) throw new Error('fish-gloss: シェーダーに ' + key + ' がありません（three.js の版か、ほかの改造を確認）');
  return src.replace(key, key + '\n' + code);
};

/**
 * @param {THREE.Object3D} root 魚
 * @param {object} [o]
 * @param {boolean} [o.scales=true]  うろこのある魚か。サメ・ウナギ・フグなど、うろこの見えない魚は false（ぬれた肌のつやだけ）
 * @param {number}  [o.shine=1]      光沢の強さ。タチウオのような銀色の魚は 1.4
 * @param {number}  [o.water=0.7]    流れる光・背中の照りの強さ（0〜1）
 * @param {(m: THREE.Material, mesh: THREE.Mesh) => boolean} [o.only]  ツヤを付ける素材を選ぶ（目・ヒレ・王冠などを外す）
 */
export function addFishGloss(root, { scales = true, shine = 1, water = .7, only = () => true } = {}) {
  root.updateWorldMatrix(true, true);
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()), len = Math.max(size.x, size.y, size.z), sc = new THREE.Vector3();
  const look = { value: new THREE.Vector4(.0016, .34, 2.3, .55) }, wat = { value: new THREE.Vector4(0, water, .8, .9) }, base = { value: new THREE.Vector2(1, 0) };
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const m of [].concat(mesh.material)) {
      if (!m.isMeshStandardMaterial || !m.map || m.userData.fishGloss || !only(m, mesh)) continue;
      m.userData.fishGloss = true;
      mesh.getWorldScale(sc);
      const amount = { value: new THREE.Vector4(scales ? 1 : .2, shine, len / Math.max(sc.x, sc.y, sc.z), scales ? 1 : 0) };
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey();   // もとの改造（泳ぐ動きなど）を残す
      m.onBeforeCompile = function (sh, r) {
        prev.call(this, sh, r);
        Object.assign(sh.uniforms, { uGloss: amount, uGlossLook: look, uGlossWater: wat, uGlossBase: base });
        sh.vertexShader = put(put(sh.vertexShader, 'common', 'varying vec3 vGlossP;'), 'begin_vertex', 'vGlossP = position;');
        let f = put(sh.fragmentShader, 'common', '');
        f = f.replace('void main() {', HEAD + '\nvoid main() {');
        f = put(f, 'normal_fragment_maps', NORMAL);
        sh.fragmentShader = put(f, 'lights_fragment_end', LIGHT);
      };
      m.customProgramCacheKey = () => key + '-fish-gloss';
      m.needsUpdate = true;
    }
  });
  return {
    look: look.value,                                       // 微調整用：x 凹凸の深さ、y つやの細さ、z 直接光の照り、w 映りこみ
    get water() { return wat.value.y; }, set water(v) { wat.value.y = v; },
    update(dt) { wat.value.x += dt; },
  };
}
