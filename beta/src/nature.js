import * as THREE from 'three';
import { C, GROUND, LIVE } from './land.js';

// 音楽の草原の材質と空。風、苔、葉の透け、ランタンの灯りを、three.js の材質に足して作る
export const LAMPS = 11;
// 霧を、奥行きではなく距離で付ける。景色を6面に写したとき、面の境目が出ないようにするため
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length( mvPosition.xyz );\n#endif';
/** 全部の材質で共有する値。ここを変えると、草原全体に効く */
export const air = {
  uTime: { value: 0 }, uLamp: { value: new THREE.Color(0, 0, 0) }, uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: new THREE.Color() }, uHeight: { value: null }, uMask: { value: null }, uBlades: { value: null }, uDirt: { value: null }, uLeaf: { value: null }, uSpan: { value: 104 },
  uCenter: { value: new THREE.Vector2(C.x, C.z) }, uEye: { value: new THREE.Vector4(0, 0, 40, 0) }, uWalker: { value: new THREE.Vector3(0, -9, 0) },
};
const WORLD = `
  varying vec3 vWorld;
  uniform float uTime;
  vec3 breeze( vec3 p ) {            // 風。広い波が草原を渡っていく
    float a = uTime * .9 + p.x * .22 + p.z * .16, b = uTime * 2.3 + p.x * .9 - p.z * .7;
    return vec3( sin( a ) * .6 + sin( b ) * .22 + .25, 0., cos( a * .83 ) * .32 + cos( b * 1.1 ) * .18 );
  }`;
const LIT = `
  varying vec3 vWorld;
  uniform vec4 uLamps[ ${LAMPS} ];
  uniform vec3 uLamp, uSun, uGlow;
  vec3 lampLight( vec3 n ) {         // ランタンの灯り。本物の点光源を並べるより軽い
    vec3 sum = vec3( 0. );
    if ( uLamp.r > .001 ) for ( int i = 0; i < ${LAMPS}; i ++ ) {
      vec3 d = uLamps[ i ].xyz - vWorld; float q = dot( d, d );
      if ( q > 90. ) continue;
      vec3 l = ( viewMatrix * vec4( d, 0. ) ).xyz / sqrt( q );
      sum += uLamps[ i ].w * ( .30 + .70 * max( 0., dot( n, l ) ) ) / ( .35 + q * .75 ) * ( 1. - smoothstep( 30., 90., q ) );
    }
    return sum * uLamp;
  }`;
/** 草と地面で同じ色を使い、遠くの草が途切れて見えないようにする */
const MEADOW = `
  vec3 meadow( vec2 p ) {
    float n = .5 + .25 * sin( p.x * .21 + sin( p.y * .17 ) * 2. ) + .25 * sin( p.y * .29 + sin( p.x * .13 ) * 2. );
    return mix( vec3( .100, .195, .030 ), vec3( .235, .325, .060 ), n );
  }`;
const PLAIN_NORMAL = 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;';   // 裏から見ても、かたまりの丸みどおりの明るさにする

/** 材質に、灯り・風・苔などを足す */
export function dress(m, { wind = 0, moss, leaf = 0, round = false, ground = false, edge = false, grass = false, extra } = {}) {
  m.defines = { ...m.defines, ENV_OPEN: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, air, moss ? { uMoss: { value: moss } } : {});
    let v = sh.vertexShader.replace('#include <common>', `#include <common>\n${WORLD}${grass ? MEADOW + 'attribute vec4 seat; uniform sampler2D uHeight, uMask; uniform float uSpan; uniform vec2 uCenter; uniform vec4 uEye; uniform vec3 uWalker; varying vec3 vTint;' : ''}`);
    if (grass) {
      v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( vec3( normal.x * .25, 1., normal.z * .25 ) );').replace('#include <begin_vertex>', `
        vec2 spot = mod( seat.xy * uEye.z - uEye.xy, uEye.z ) - uEye.z * .5 + uEye.xy;
        vec2 suv = ( spot - uCenter ) / uSpan + .5;
        float thick = texture2D( uMask, suv ).a, far = length( spot - uEye.xy ) / ( uEye.z * .5 );
        float big = ( .75 + .75 * fract( seat.z * 7.3 ) ) * uEye.w * step( seat.z, thick ) * ( 1. - smoothstep( .72, 1., far ) ) * ( .65 + .35 * thick );
        float cs = cos( seat.w ), sn = sin( seat.w );
        vec3 transformed = vec3( position.x * cs - position.z * sn, position.y, position.x * sn + position.z * cs ) * big;
        vec3 root = vec3( spot.x, texture2D( uHeight, suv ).r, spot.y );
        float up = transformed.y;
        transformed += breeze( root ) * up * up * 1.6;
        vec2 push = root.xz - uWalker.xz; float near = 1. - smoothstep( .10, .55, length( push ) );       // 歩くと草がよける
        transformed.xz += normalize( push + 1e-4 ) * near * up * .9; transformed.y *= 1. - .55 * near * step( abs( uWalker.y - root.y ), .5 );
        transformed += root;
        vTint = meadow( spot ) * ( .82 + .36 * fract( seat.z * 31.7 ) );
        vWorld = transformed;`);
    } else v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 place = modelMatrix * instanceMatrix;
        #else
          mat4 place = modelMatrix;
        #endif
        vWorld = ( place * vec4( transformed, 1. ) ).xyz;
        ${wind ? `{ vec3 w = breeze( vWorld ) * ${wind === 'tree' ? '( .010 + .0045 * transformed.y ) ' : wind === 'reed' ? 'transformed.y * max( 0., transformed.y ) * .16 ' : 'transformed.y * max( 0., transformed.y ) * 1.1 '};
          ${wind === 'tree' ? 'w += .022 * sin( uTime * vec3( 2.1, 2.7, 1.9 ) + vWorld.yzx * 3.1 );' : ''}
          mat3 r = mat3( place ); transformed += transpose( r ) * w / dot( r[ 0 ], r[ 0 ] ); }` : ''}`);
    sh.vertexShader = v;
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\n${LIT}${grass ? 'varying vec3 vTint;' : ''}${ground ? MEADOW + 'uniform sampler2D uMask, uBlades, uDirt; uniform float uSpan; uniform vec2 uCenter;' : ''}${moss ? 'uniform sampler2D uMoss;' : ''}`);
    if (moss) f = f.replace('#include <color_fragment>', `
        float mv = texture2D( uMoss, vWorld.xz * .8 + vWorld.y * .45 ).r, mk = smoothstep( .42, .62, vColor.g + ( mv - .45 ) * .7 );
        diffuseColor.rgb *= .84 + .32 * vColor.b;
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( .055, .095, .018 ), vec3( .20, .27, .055 ), mv * 1.25 ), mk ) * vColor.r;`);
    if (grass) f = f.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint * vColor.r;');
    if (ground) f = f.replace('#include <color_fragment>', `
        vec2 mp = ( vWorld.xz - uCenter ) / uSpan + .5; vec4 mask = texture2D( uMask, mp );
        float edge = smoothstep( .47, .5, max( abs( mp.x - .5 ), abs( mp.y - .5 ) ) ); mask = mix( mask, vec4( 0., 0., 1., .4 ), edge );
        float bl = texture2D( uBlades, vWorld.xz * .55 ).r, b2 = texture2D( uBlades, vWorld.zx * .13 ).r;
        vec3 lawn = meadow( vWorld.xz ) * ( .62 + .40 * bl + .28 * b2 );
        vec3 dirt = mix( texture2D( uDirt, vWorld.xz * .16, 5. ).rgb, texture2D( uDirt, vWorld.xz * .16 ).rgb, .45 ) * 1.12;
        vec3 woods = mix( vec3( .060, .100, .022 ), vec3( .13, .17, .045 ), bl * b2 * 2.2 );
        lawn = mix( lawn, woods, mask.b * .75 );
        vec3 mud = mix( vec3( .19, .165, .125 ), vec3( .36, .33, .27 ), texture2D( uDirt, vWorld.xz * .9 ).g * 1.2 - .2 );
        diffuseColor.rgb = mix( lawn, dirt * ( .82 + .3 * bl ), smoothstep( .22, .72, mask.r + ( b2 - .45 ) * .35 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, mud, smoothstep( .30, .75, mask.g + ( bl - .45 ) * .35 ) );
        float rim = length( vWorld.xz - uCenter ); diffuseColor.rgb *= 1. - .55 * smoothstep( 4.35, 3.3, rim );        // 切り株の根もとの影
        ${edge ? `if ( rim > ${LIVE.toFixed(1)} + 3. * bl ) discard;` : ''}`);
    if (round) f = f.replace('#include <normal_fragment_begin>', PLAIN_NORMAL);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * lampLight( normal );
        ${leaf ? `{ vec3 L = ( viewMatrix * vec4( uSun, 0. ) ).xyz, V = normalize( vViewPosition ); float thru = pow( max( 0., dot( V, - L ) ), 3. ) * ${leaf.toFixed(2)} + ${(leaf * .22).toFixed(3)} * max( 0., - dot( normal, L ) );
          totalEmissiveRadiance += diffuseColor.rgb * uGlow * thru; }` : ''}`);
    if (extra) f = extra(f);
    sh.fragmentShader = f;
  };
  const key = JSON.stringify([wind, !!moss, leaf, round, ground, edge, grass, extra?.toString() ?? '']);
  m.customProgramCacheKey = () => 'meadow' + key;
  return m;
}

// ---------- 時間帯 ----------
const c = (h) => new THREE.Color(h);
export const HOURS = {
  day: { name: '昼', sun: [-.50, .74, .44], light: c(0xfff0d2), power: 3.7, sky: c(0xcfe4ff), earth: c(0xb4c284), fill: 1.9, env: .55, fog: c(0xb7d3e6), haze: .0082, lamp: 0, glow: 1.25, expose: 1.0, mote: .55, water: c(0x1c666c),
    top: c(0x2f7fd6), mid: c(0x7fbcf0), low: c(0xdcefF8), cloud: c(0xffffff), shade: c(0xa9c1dc), halo: c(0xfff2cf), cover: .50, stars: 0 },
  dusk: { name: '夕方', sun: [-.80, .27, -.46], light: c(0xffcf9c), power: 3.3, sky: c(0xe6c4d8), earth: c(0x8a9a68), fill: 1.75, env: .55, fog: c(0xecb890), haze: .0092, lamp: .85, glow: 1.5, expose: .95, mote: .7, water: c(0x5a6a86),
    top: c(0x6d5fa8), mid: c(0xf09a78), low: c(0xffbe70), cloud: c(0xffd49c), shade: c(0xb47c9c), halo: c(0xffc070), cover: .52, stars: .0 },
  night: { name: '夜', sun: [.42, .70, .46], light: c(0x9fbcff), power: 1.25, sky: c(0x6d8ad0), earth: c(0x3c5068), fill: 1.35, env: .9, fog: c(0x24396a), haze: .0105, lamp: 1.5, glow: .35, expose: 1.12, mote: 1.0, water: c(0x16304e),
    top: c(0x0a1638), mid: c(0x17305f), low: c(0x35558c), cloud: c(0x3f5a92), shade: c(0x1a2c58), halo: c(0xbcd0ff), cover: .40, stars: 1 },
};

/** 空。計算で描いた雲と星を、箱の内側の画像に写して使う(毎回は描かない) */
export class Sky {
  constructor(renderer, size) {
    this.renderer = renderer;
    this.target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camera = new THREE.CubeCamera(.1, 10, this.target);
    this.scene = new THREE.Scene();
    this.u = Object.fromEntries(['top', 'mid', 'low', 'cloud', 'shade', 'halo', 'fog'].map((k) => [k, { value: new THREE.Color() }]));
    Object.assign(this.u, { sun: { value: new THREE.Vector3() }, cover: { value: 0 }, stars: { value: 0 } });
    this.scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 top, mid, low, cloud, shade, halo, fog, sun; uniform float cover, stars;
        float h3( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
        float n3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f );
          return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
        float puff( vec3 p ) { float s = 0., a = .5; for ( int i = 0; i < 6; i ++ ) { float n = n3( p ); s += a * ( i < 2 ? n : 1. - abs( n * 2. - 1. ) ); p = p * 2.07 + 11.3; a *= .5; } return s; }
        // もくもくした雲。下は平ら、上は丸く盛り上がる
        float dens( vec3 d ) { float e = max( d.y, 0. ); vec3 q = vec3( d.x, 0., d.z ) / ( .34 + e * 1.15 ) * 1.35; q.y = e * 3.4; float big = n3( q * .72 + 4.7 );
          return puff( q * 1.15 + 2. ) * .72 + big * .55 - ( .90 - cover * .62 ) - .40 * smoothstep( .55, 1., d.y ) + .20 * smoothstep( .03, .13, d.y ) * ( 1. - smoothstep( .22, .50, d.y ) ); }
        void main() {
          vec3 d = normalize( vDir ); float y = max( d.y, 0. ), s = max( 0., dot( d, sun ) );
          vec3 col = mix( mix( low, mid, smoothstep( .0, .26, y ) ), top, smoothstep( .16, .85, y ) );
          col += halo * ( pow( s, 6. ) * .16 + pow( s, 40. ) * .25 );
          if ( stars > 0. ) { vec3 q = d * 95.; vec3 i = floor( q ); float r = h3( i + 3. ); vec3 o = vec3( h3( i + 7. ), h3( i + 13. ), h3( i + 19. ) ) * .6 + .2; float m = smoothstep( .16, .0, length( fract( q ) - o ) ) * step( .955, r );
            col += stars * m * ( .5 + 2.2 * fract( r * 91. ) ) * smoothstep( .02, .25, d.y ) * vec3( .85, .92, 1.1 );
            float band = exp( - pow( dot( d, normalize( vec3( .55, .35, -.6 ) ) ) * 3.6, 2. ) ); col += stars * band * ( .035 + .06 * n3( d * 9. ) * n3( d * 23. ) ) * vec3( .7, .8, 1.2 );
            col += halo * smoothstep( .9993, .9996, s ) * 2.2; } else col += halo * smoothstep( .9990, .9996, s ) * 3.5;
          float a = dens( d );
          if ( a > -.05 ) { float lit = clamp( ( a - dens( normalize( d + sun * .075 ) ) ) * 3.6 + .56, 0., 1. ), k = smoothstep( .0, .17, a );
            vec3 cc = mix( shade, cloud, lit ) + halo * pow( s, 8. ) * .35; col = mix( col, cc, k * ( 1. - .25 * smoothstep( .12, .02, y ) ) ); }
          col = mix( col, fog, smoothstep( .10, -.02, d.y ) );
          gl_FragColor = vec4( col, 1. ); }` })));
  }

  paint(h) {
    for (const k of ['top', 'mid', 'low', 'cloud', 'shade', 'halo', 'fog']) this.u[k].value.copy(h[k]);
    this.u.sun.value.set(...h.sun).normalize(); this.u.cover.value = h.cover; this.u.stars.value = h.stars;
    this.camera.update(this.renderer, this.scene);
    const pm = new THREE.PMREMGenerator(this.renderer), old = this.env;
    this.env = pm.fromCubemap(this.target.texture).texture;
    pm.dispose(); old?.dispose();
    return this.env;
  }
}

/** 遠くの景色。一度だけ6面に写してぼかし、まわりを囲む面に貼る。木も岩山も、毎回は描かなくてよくなる */
export class Distance {
  static R = 43;
  constructor(renderer, size) {
    this.renderer = renderer; this.size = size;
    this.at = new THREE.Vector3(C.x, GROUND + 1.7, C.z);
    this.soft = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    this.tap = { raw: { value: null } };
    this.wash = new THREE.Scene();
    this.wash.add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending, uniforms: this.tap,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `varying vec3 vDir; uniform samplerCube raw;
        void main() {
          vec3 d = normalize( vDir ), a = normalize( cross( d, abs( d.y ) < .9 ? vec3( 0., 1., 0. ) : vec3( 1., 0., 0. ) ) ), b = cross( d, a ); vec4 sum = vec4( 0. ); float all = 0.;
          for ( int i = 0; i < 25; i ++ ) { float r = sqrt( float( i ) / 25. ), t = float( i ) * 2.39996, w = 1. - .6 * r; vec4 c = textureCube( raw, d + ( a * cos( t ) + b * sin( t ) ) * r * .0085 );
            float k = step( .02, c.a ) * w; sum += vec4( min( c.rgb, 6. ), 1. ) * k; all += w; }
          gl_FragColor = vec4( sum.rgb / max( sum.a, .001 ), sum.a / all ); }` })));
    // 囲む面。下は地面の少し下で平らにし、歩いたときの見え方のずれを小さくする
    const g = new THREE.SphereGeometry(Distance.R, 72, 48), p = g.attributes.position, low = GROUND - 1.7 - this.at.y;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < low) { const k = low / p.getY(i); p.setXYZ(i, p.getX(i) * k, low, p.getZ(i) * k); }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { view: { value: this.soft.texture } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `varying vec3 vDir; uniform samplerCube view;
        void main() { if ( vDir.y < 0. && length( vDir.xz ) < ${(LIVE - 1.5).toFixed(1)} ) discard; gl_FragColor = textureCube( view, vDir );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.mesh.position.copy(this.at); this.mesh.renderOrder = -1; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = true;
  }

  /** 遠くの物だけが見える状態で呼ぶ */
  capture(scene) {
    const { renderer } = this, raw = new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.5, 220, raw), sky = scene.background, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    cam.position.copy(this.at); scene.background = null; renderer.setClearColor(0x000000, 0);
    cam.update(renderer, scene);
    this.tap.raw.value = raw.texture;
    new THREE.CubeCamera(.1, 10, this.soft).update(renderer, this.wash);
    scene.background = sky; renderer.setClearColor(color, alpha); this.tap.raw.value = null; raw.dispose();
  }
}

/** 遠くで動く物。まわりの景色と同じだけぼかした絵に写し、その絵を動かす */
export class Soft {
  constructor(model, eye) {
    const box = new THREE.Box3().setFromObject(model), far = model.position.distanceTo(eye), half = this.half = Math.max(box.max.y - model.position.y, model.position.y - box.min.y) * 1.25;
    this.model = model; this.far = far;
    this.rt = new THREE.WebGLRenderTarget(320, 320, { type: THREE.HalfFloatType });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { view: { value: this.rt.texture }, wide: { value: .0085 * far / (half * 2) } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `varying vec2 vAt; uniform sampler2D view; uniform float wide;
        void main() {
          vec4 sum = vec4( 0. ); float all = 0.;
          for ( int i = 0; i < 25; i ++ ) { float r = sqrt( float( i ) / 25. ), t = float( i ) * 2.39996, w = 1. - .6 * r; vec4 c = texture2D( view, vAt + vec2( cos( t ), sin( t ) ) * r * wide ); sum += vec4( min( c.rgb, 6. ), 1. ) * step( .02, c.a ) * w; all += w; }
          float a = sum.a / all; if ( a < .004 ) discard;
          gl_FragColor = vec4( sum.rgb / max( sum.a, .001 ), 1. );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4( gl_FragColor.rgb * a, a );
        }` }));
  }

  /** ほかの物が全部見えない状態で呼ぶ */
  capture(renderer, scene) {
    const { model, half } = this, cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, this.far * 2), sky = scene.background, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), was = renderer.getRenderTarget();
    cam.position.copy(model.position).add(new THREE.Vector3(0, 0, this.far).applyQuaternion(model.quaternion)); cam.quaternion.copy(model.quaternion); cam.updateMatrixWorld();
    scene.add(model); scene.background = null; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(was); renderer.setClearColor(color, alpha); scene.background = sky; scene.remove(model);
  }
}

/** 舞い落ちる木の葉。カメラのまわりに降らせ、地面に着いたらしばらく残って消える。動きは全部、描画側で計算する */
export function petals(n) {
  const g = new THREE.InstancedBufferGeometry(), d = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, .34, -.35, .10, .40, .15, .12, 0, 1, -.06, -.40, .15, .12, -.34, -.35, .10, 0, -.1, -.02], 3));
  g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]);
  for (let i = 0; i < d.length; i++) d[i] = Math.random();
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(d, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...Object.fromEntries(['uTime', 'uHeight', 'uSpan', 'uCenter', 'uEye'].map((k) => [k, air[k]])), tint: { value: new THREE.Color() } },
    vertexShader: `attribute vec4 seat; uniform float uTime, uSpan; uniform sampler2D uHeight; uniform vec2 uCenter; uniform vec4 uEye; varying vec3 vC; varying float vL;
      mat2 rot( float a ) { float s = sin( a ), c = cos( a ); return mat2( c, s, -s, c ); }
      void main() {
        const float W = 21., TOP = 6.2;
        float run = uTime * ( .055 + .035 * seat.w ) + seat.z * 7., k = fract( run ), n = floor( run ), t = min( k / .84, 1. ), air = 1. - smoothstep( .94, 1., t );
        vec2 home = fract( seat.xy + n * vec2( .377, .619 ) ) * W, eye = uEye.xy;
        // ひらり、ひらりと左右にすべりながら、風に流されて落ちる
        float sway = t * ( 15. + 9. * seat.x ) + seat.y * 6.28, lead = seat.w * 6.28;
        vec2 p = home + vec2( cos( lead ), sin( lead ) ) * sin( sway ) * .55 + vec2( .9, .35 ) * t * 3.;
        p = mod( p - eye, W ) - W * .5 + eye;
        float ground = max( texture2D( uHeight, ( p - uCenter ) / uSpan + .5 ).r, length( p - uCenter ) < 3.3 ? .5 : -9. );
        float size = ( .055 + .045 * seat.y ) * smoothstep( .0, .05, t ) * ( 1. - smoothstep( .95, 1., k ) ) * ( 1. - smoothstep( .42, .5, length( p - eye ) / W ) );
        vec3 q = position * size;
        q.xy = rot( seat.x * 6.28 + sway * .4 ) * q.xy;
        q.yz = rot( mix( 1.57, 1.57 + cos( sway ) * .95, air ) ) * q.yz;
        q.xz = rot( lead + uTime * .7 * air * ( seat.x - .5 ) ) * q.xz;
        vec3 w = vec3( p.x, ground + .03 + ( 1. - t ) * TOP + .10 * cos( sway * 2. ) * air, p.y );
        float old = fract( seat.z * 13.7 );
        vC = old < .5 ? mix( vec3( .20, .36, .05 ), vec3( .42, .52, .08 ), old * 2. ) : mix( vec3( .66, .55, .09 ), vec3( .72, .34, .07 ), old * 2. - 1. );
        vL = .75 + .4 * abs( cos( sway ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( w + q, 1. );
      }`,
    fragmentShader: `varying vec3 vC; varying float vL; uniform vec3 tint;
      void main() { gl_FragColor = vec4( vC * tint * vL, 1. );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false;
  return o;
}

/** まわりの景色を写して、水面の映り込みに使う */
export function mirror(renderer, scene, at, hide) {
  const t = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.3, 220, t), pm = new THREE.PMREMGenerator(renderer);
  cam.position.copy(at);
  for (const o of hide) o.visible = false;
  cam.update(renderer, scene);
  for (const o of hide) o.visible = true;
  const { texture } = pm.fromCubemap(t.texture);
  pm.dispose(); t.dispose();
  return texture;
}

export const halo = () => {                       // 灯りや綿毛に使う、ふちのやわらかい丸
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 31.5, a = Math.max(0, 1 - r) ** 2.2; d.set([255, 255, 255, a * 255], (y * n + x) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
};
