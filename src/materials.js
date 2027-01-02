import * as THREE from 'three';

// ---- 焼き込んだ光を使うためのシェーダー調整 ----
// 拡散光は全部ライトマップに入っているので環境マップからは足さず、映り込みだけ使う。
// 映り込みは (1) 光の届かない所では弱め、(2) 部屋の箱の形に合わせて向きを補正する。
function patch(chunk, from, to) {
  const src = THREE.ShaderChunk[chunk];
  if (!src.includes(from)) throw new Error(`three.jsの版が変わり、${chunk} を調整できません`);
  THREE.ShaderChunk[chunk] = src.replace(from, to);
}
patch('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );',
  '#ifndef USE_LIGHTMAP\n irradiance += getIBLIrradiance( geometryNormal );\n #endif');
patch('lights_fragment_maps', 'radiance += iblRadiance;', `
  #ifdef USE_LIGHTMAP
    iblRadiance *= smoothstep( 0.0, 0.32, max( lightMapIrradiance.r, lightMapIrradiance.g ) );
  #endif
  radiance += iblRadiance;`);
patch('envmap_physical_pars_fragment', 'vec3 getIBLRadiance(', `
  #ifdef ENV_OPEN                    // 草原は屋外なので、部屋の形に合わせない
  vec3 boxProject( vec3 dir ) { return dir; }
  #else
  vec3 boxProject( vec3 dir ) {
    #ifdef ENV_LOBBY
      const vec3 lo = vec3( -3.6, 0.0, 9.2 ), hi = vec3( 3.6, 3.1, 13.2 ), at = vec3( 0.0, 1.6, 11.2 );
    #elif defined( ENV_ROOM )
      const vec3 lo = ENV_LO, hi = ENV_HI, at = ENV_AT;
    #elif defined( ENV_BACK )
      const vec3 lo = vec3( -9.6, 0.5, -11.9 ), hi = vec3( -4.15, 3.7, -7.5 ), at = vec3( -6.9, 2.1, -9.7 );
    #else
      const vec3 lo = vec3( -6.0, 0.0, -8.6 ), hi = vec3( 6.0, 6.0, 9.0 ), at = vec3( 0.0, 2.0, -3.6 );
    #endif
    vec3 p = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
    p = clamp( p, lo + 0.02, hi - 0.02 );
    vec3 t = max( ( hi - p ) / dir, ( lo - p ) / dir );
    return normalize( p + dir * min( min( t.x, t.y ), t.z ) - at );
  }
  #endif
  vec3 getIBLRadiance(`);
patch('envmap_physical_pars_fragment', 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
  'reflectVec = boxProject( reflectVec );\n vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );');

// 1枚が覆う実寸(m)。blender/textures.py の TILE と同じ値
const TILE = { floor: 2.4, stage: 2.4, wood: 1.2, slat: [0.48, 1.92], fabric: 0.16, carpet: 0.6, plaster: 1.5, leaf: 1, gym: 2.4, birch: 1.2, school: 1, parquet: 2.4, tiles: .9, vista: 1, board: 1, marblef: 2.8, marble: 2.2 };

// tex: [色, 法線, 粗さ] のテクスチャ名 / c: 色(リニア) / r: 粗さ / m: 金属 / n: 凹凸の強さ / e: 発光
// 色と粗さは blender/materials.py と揃える
const SPEC = {
  floor: { tex: ['floor', 'floor', 'floor'], c: [1, 1, 1], r: 1, n: 0.8 },
  stage: { tex: ['stage', 'stage', 'stage'], c: [1, 1, 1], r: 1, n: 0.7 },
  wood: { tex: ['wood', 'wood', 'wood'], c: [1, 1, 1], r: 1, n: 0.8 },
  wood_dark: { tex: ['wood', 'wood', 'wood'], c: [0.5, 0.43, 0.4], r: 0.85, n: 0.8 },
  slat: { tex: ['slat', 'slat', 'slat'], c: [1, 1, 1], r: 1, n: 1 },
  plaster: { tex: [0, 'plaster', 0], c: [0.72, 0.64, 0.56], r: 0.88, n: 0.8 },
  ceiling: { tex: [0, 'plaster', 0], c: [0.78, 0.71, 0.64], r: 0.95, n: 0.5 },
  velvet: { tex: ['fabric', 'fabric', 0], c: [0.5, 0.022, 0.026], r: 0.85, n: 0.9 },
  curtain: { tex: ['fabric', 'fabric', 0], c: [0.46, 0.022, 0.028], r: 0.8, n: 0.3, two: true },
  carpet: { tex: ['carpet', 'carpet', 0], c: [0.2, 0.17, 0.16], r: 1, n: 1 },
  carpet_red: { tex: ['carpet', 'carpet', 0], c: [0.4, 0.022, 0.028], r: 1, n: 1 },
  piano: { c: [0.006, 0.006, 0.007], r: 0.07 },
  black: { c: [0.018, 0.018, 0.02], r: 0.45 },
  brass: { c: [0.78, 0.53, 0.25], r: 0.28, m: 1 },
  steel: { c: [0.42, 0.42, 0.43], r: 0.35, m: 1 },
  gold: { c: [0.8, 0.52, 0.2], r: 0.38, m: 1 },
  ivory: { c: [0.8, 0.78, 0.72], r: 0.2 },
  felt: { c: [0.3, 0.01, 0.015], r: 0.95 },
  leather: { c: [0.014, 0.012, 0.012], r: 0.42 },
  pot: { c: [0.035, 0.032, 0.032], r: 0.5 },
  pot_white: { c: [0.74, 0.71, 0.66], r: 0.35 },
  soil: { c: [0.035, 0.022, 0.014], r: 1 },
  leaf: { tex: ['leaf', 0, 0], c: [1.5, 1.5, 1.3], r: 0.45, two: true },
  wall_dark: { tex: [0, 'plaster', 0], c: [0.105, 0.075, 0.066], r: 0.8, n: 0.7 },
  mirror: { c: [0.86, 0.87, 0.87], r: 0.03, m: 1 },
  rope: { tex: ['fabric', 'fabric', 0], c: [0.5, 0.4, 0.27], r: 0.95, n: 1 },
  cloth_navy: { tex: ['fabric', 'fabric', 0], c: [0.03, 0.05, 0.13], r: 0.85, n: 0.8 },
  cloth_cream: { tex: ['fabric', 'fabric', 0], c: [0.66, 0.58, 0.46], r: 0.85, n: 0.8 },
  shade: { c: [0.8, 0.7, 0.6], r: 0.8, e: [2.6, 1.75, 1.0] },
  cove: { c: [0.8, 0.7, 0.6], r: 0.8, e: [2.6, 1.8, 1.08] },
  lamp: { c: [0.8, 0.8, 0.8], r: 0.5, e: [4.5, 3.6, 2.6] },
  // 体育館と音楽室
  gym: { tex: ['gym', 'stage', 'stage'], c: [1, 1, 1], r: 0.9, n: 0.5 },
  birch: { tex: ['birch', 'wood', 'wood'], c: [1, 1, 1], r: 1, n: 0.6 },
  school: { tex: ['school', 0, 0], c: [1, 1, 1], r: 0.8 },
  paint_white: { tex: [0, 'plaster', 0], c: [0.8, 0.79, 0.75], r: 0.8, n: 0.5 },
  paint_grey: { c: [0.36, 0.41, 0.42], r: 0.5 },
  paint_cream: { c: [0.74, 0.68, 0.56], r: 0.7 },
  line_w: { c: [0.86, 0.86, 0.84], r: 0.35 },
  line_r: { c: [0.55, 0.07, 0.05], r: 0.35 },
  case_brown: { c: [0.16, 0.065, 0.028], r: 0.42 },
  line_b: { c: [0.05, 0.16, 0.42], r: 0.35 },
  hoop: { c: [0.8, 0.18, 0.03], r: 0.45 },
  mat_blue: { c: [0.05, 0.16, 0.36], r: 0.7 },
  mat_green: { c: [0.06, 0.24, 0.16], r: 0.7 },
  cloth_ivory: { tex: ['fabric', 'fabric', 0], c: [0.74, 0.68, 0.58], r: 0.9, n: 0.6, two: true },
  copper: { c: [0.5, 0.21, 0.1], r: 0.3, m: 1 },
  pane: { c: [0, 0, 0], r: 0.6, e: [1.35, 1.6, 1.85] },
  pane_dusk: { c: [0, 0, 0], r: 0.6, e: [1.7, 1.25, 0.78] },
  wall_cream: { tex: [0, 'plaster', 0], c: [.84, .75, .65], r: 0.85, n: 0.5 },
  metal_grey: { c: [.56, .52, .49], r: 0.5 },
  door_tan: { c: [.50, .37, .29], r: 0.55 },
  cab_white: { c: [.80, .75, .68], r: 0.5 },
  alumi: { c: [.60, .60, .61], r: 0.35, m: 1 },
  chrome: { c: [.72, .72, .74], r: 0.16, m: 1 },
  drum_red: { c: [.46, .012, .020], r: 0.14 },
  skin_w: { c: [.86, .84, .80], r: 0.45 },
  seat_blue: { c: [.075, .105, .23], r: 0.5 },
  frost: { c: [.50, .56, .60], r: 0.22 },
  book_o: { c: [.66, .30, .08], r: 0.6 },
  book_p: { c: [.34, .13, .30], r: 0.6 },
  parquet: { tex: ['parquet', 0, 0], c: [.95, .81, .65], r: .27 },
  tiles: { tex: ['tiles', 0, 0], c: [1, 1, 1], r: .95 },
  board: { tex: ['board', 0, 0], c: [1, 1, 1], r: .75 },
  view: { tex: ['vista', 0, 0], c: [0, 0, 0], r: 1, e: [1.05, 1.05, 1.05], lit: true },
  rail_out: { c: [0, 0, 0], r: 1, e: [.85, .87, .90] },
  sheer: { tex: ['fabric', 'fabric', 0], c: [.86, .82, .76], r: .95, n: .4, two: true },
  rug_grey: { tex: ['carpet', 'carpet', 0], c: [.62, .62, .70], r: 1, n: 1 },
  tube: { c: [0, 0, 0], r: .5, e: [2.6, 2.45, 2.2] },
  highbay: { c: [0, 0, 0], r: 0.5, e: [5, 4.6, 4] },
  // 海の結婚式場
  marblef: { tex: ['marblef', 0, 0], c: [1, 1, 1], r: .13 },
  marble: { tex: ['marble', 0, 0], c: [1, 1, 1], r: .32 },
  stone_w: { tex: [0, 'plaster', 0], c: [.80, .77, .73], r: .8, n: .4 },
  beam: { tex: ['birch', 'wood', 'wood'], c: [.80, .56, .34], r: 1, n: .7 },
  deck: { tex: ['birch', 'wood', 'wood'], c: [.72, .55, .40], r: 1, n: .8 },
  gilt: { c: [.74, .47, .17], r: .42, m: .45 },
  glaze: { c: [.75, .9, .95], r: .05, a: .16 },
  flame: { c: [0, 0, 0], r: .5, e: [3.4, 1.9, .7] },
};

export class Materials {
  /** @param {{tex:(url:string)=>THREE.Texture, env:Record<string,THREE.Texture>, tops:Record<string,number>, quality:string, aniso:number}} o */
  constructor(o) {
    Object.assign(this, o);
    this.maps = new Map();
    this.cache = new Map();
  }

  map(name, kind) {
    const key = `${name}_${kind}`;
    if (!this.maps.has(key)) {
      const t = this.tex(`textures/${this.quality}/${key}.webp`);
      const s = TILE[name];
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / (s[0] ?? s), 1 / (s[1] ?? s));
      t.anisotropy = this.aniso;
      if (kind === 'c') t.colorSpace = THREE.SRGBColorSpace;
      this.maps.set(key, t);
    }
    return this.maps.get(key);
  }

  light(group) {
    const key = `lm/${group}`;
    if (!this.maps.has(key)) {
      const t = this.tex(`light/${this.quality}/${group}.webp`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.channel = 1;
      t.anisotropy = Math.min(4, this.aniso);
      this.maps.set(key, t);
    }
    return this.maps.get(key);
  }

  /** group: ライトマップの名前 / grid: 複製品のとき、升目の数 */
  get(name, group, grid = 0) {
    const key = `${name}|${group}|${grid}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const s = SPEC[name];
    if (!s) throw new Error('未定義の材質: ' + name);
    const m = new THREE.MeshStandardMaterial({ name, roughness: s.r, metalness: s.m ?? 0 });
    m.color.setRGB(...s.c);
    const [c, n, r] = s.tex ?? [];
    if (c) m.map = this.map(c, 'c');
    if (n) { m.normalMap = this.map(n, 'n'); m.normalScale.set(s.n, -s.n); }
    if (r) m.roughnessMap = this.map(r, 'r');
    if (s.a) { m.transparent = true; m.opacity = s.a; m.depthWrite = false; }
    if (s.two) m.side = THREE.DoubleSide;
    if (s.e) m.emissive.setRGB(...s.e);
    if (s.lit) { m.emissiveMap = m.map; m.map = null; }      // 絵そのものが光る(窓の外の景色)
    if (group) m.lightMap = this.light(group);
    if (group) m.lightMapIntensity = Math.PI * this.tops[group] * (name === 'leaf' ? 1.8 : 1);   // 葉は裏からも光が透ける
    m.envMap = this.env[group] ?? this.env.hall;
    if (name === 'piano') m.envMapIntensity = 0.8;     // 映り込みに本体の影が入らない分を抑える
    if (this.room) { const v = (a) => `vec3( ${a.map((x) => x.toFixed(3)).join(', ')} )`; Object.assign(m.defines, { ENV_ROOM: '', ENV_LO: v(this.room.lo), ENV_HI: v(this.room.hi), ENV_AT: v(this.room.at) }); }
    if (group === 'lobby') m.defines.ENV_LOBBY = '';
    if (group === 'backstage') m.defines.ENV_BACK = '';
    if (grid) {
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 lmOffset;')
          .replace('#include <uv_vertex>', `#include <uv_vertex>\n vLightMapUv = lmOffset + LIGHTMAP_UV * ${(0.94 / grid).toFixed(6)};`);
      };
      m.customProgramCacheKey = () => 'grid' + grid;
    }
    this.cache.set(key, m);
    return m;
  }

  /** 映り込みに使う景色を、あとから入れる */
  reflect(env) { for (const m of this.cache.values()) { m.envMap = env; m.needsUpdate = true; } }
}

export const glass = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false });

/** 複製品 i 番目のライトマップ升目 (blender/bake.py の instanced と対) */
export function cell(i, g) {
  return [((i % g) + 0.03) / g, (g - Math.floor(i / g) - 0.97) / g];
}
