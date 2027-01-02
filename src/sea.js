import * as THREE from 'three';
import { HOURS, Sky } from './nature.js';

// 海の結婚式場のまわり。空、海、花や葉(光を焼き込んだ頂点の色だけで描く)
const c = (h) => new THREE.Color(h), SUN = new THREE.Vector3(.34, .36, -1).normalize();
const BLUE = { ...HOURS.day, sun: [.5, .80, -.35], top: c(0x0f58c4), mid: c(0x2f8be6), low: c(0x9fd2f6), cloud: c(0xffffff), shade: c(0xa9c6e6), halo: c(0xfff0cc), fog: c(0x93c8ee), cover: .17 };
const MILD = { ...BLUE, top: c(0x86a6c8), mid: c(0xa9bfd4), low: c(0xd6dfe4), fog: c(0xd0d8da), cover: .5 };      // どうぶつや金具にうつす空。青く染まりすぎないように、色をおさえる
const TOP = 1.5;                                 // 頂点の色 1.0 にあたる明るさ(blender/soft.py の TOP)
const WIDE = 320;

/** 釣り場としての海。front は岸のふち、pier は桟橋 [左, 右, 先]。away は水ぎわからの距離(水の中はマイナス) */
export function seaside({ level, front, pier: [x0, x1, end] }) {
  const away = (x, z) => {
    if (z >= front) return z - front + (x > x0 && x < x1 ? .0 : 0);
    const dx = Math.min(x - x0, x1 - x), dz = z - end;
    if (dx >= 0 && dz >= 0) return Math.min(dx, dz);
    return -Math.min(front - z, Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, end - z)));
  };
  /** 投げる向きを決める、水の中の点。桟橋では先か、近い方の横 */
  const mid = (x, z) => {
    if (z > front - .1 || x < x0 || x > x1) return [x, Math.min(z, front) - 5];
    if (z - end < 1.9) return [x, end - 5];
    return x - x0 < x1 - x ? [x0 - 5, z - 1.5] : [x1 + 5, z - 1.5];
  };
  return { name: '海', level, away, mid, room: 1.28, scenic: [0, front + 2], ground: (x, z) => (z > front || away(x, z) > 0 ? 0 : level) };
}

export class Seaside {
  constructor(renderer, quality, sea) { this.renderer = renderer; this.quality = quality; this.time = { value: 0 }; this.sea = sea; this.spot = seaside(sea); }

  /** soft は花・葉・布の glb、wave は水面の凹凸の絵 */
  build(scene, soft, wave) {
    const sky = this.sky = new Sky(this.renderer, this.quality === 'hi' ? 1024 : 512); sky.paint(BLUE); scene.background = sky.target.texture;
    wave.wrapS = wave.wrapT = THREE.RepeatWrapping; wave.anisotropy = 4;
    const { level, front, pier } = this.sea, n = (x) => x.toFixed(3);
    const water = this.water = new THREE.Mesh(new THREE.CircleGeometry(WIDE, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uTime: this.time, uWave: { value: wave }, sky: { value: sky.target.texture }, sun: { value: SUN }, haze: { value: BLUE.fog } },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4( position, 1. ); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vAt; uniform float uTime; uniform sampler2D uWave; uniform samplerCube sky; uniform vec3 sun, haze;
        float rect( vec2 p, vec2 lo, vec2 hi ) { vec2 d = max( lo - p, p - hi ); return length( max( d, 0. ) ) + min( max( d.x, d.y ), 0. ); }
        vec2 tap( vec2 p ) { return texture2D( uWave, p ).xy * 2. - 1.; }
        void main() {
          vec2 p = vAt.xz; vec3 v = normalize( cameraPosition - vAt ); float d = length( cameraPosition.xz - p );
          float near = exp( - d * .030 ), t = uTime;
          vec2 big = tap( p * .021 + vec2( .006, .010 ) * t ) + tap( p * vec2( .033, .045 ) - vec2( .009, -.006 ) * t );
          vec2 small = tap( p * .13 + vec2( .020, .026 ) * t ) + tap( p * .31 - vec2( .035, -.022 ) * t ) * .8;
          vec2 s = big * ( .10 + .10 * near ) + small * ( .035 + .10 * near );
          vec3 N = normalize( vec3( s.x, 1., s.y ) ), R = reflect( - v, N ); R.y = abs( R.y ) + .02;
          float f = .02 + .98 * pow( 1. - max( 0., dot( N, v ) ), 5. ); f = min( f, .40 );
          float shore = min( rect( p, vec2( -12., ${n(front)} ), vec2( 12., 40. ) ), rect( p, vec2( ${n(pier[0])}, ${n(pier[2])} ), vec2( ${n(pier[1])}, ${n(front)} ) ) + .8 );
          float shallow = exp( - max( 0., shore ) * .085 );
          vec3 body = mix( vec3( .006, .105, .30 ), vec3( .018, .34, .42 ), shallow * .85 ); body *= 1. + .55 * ( big.x + small.y * .5 ) * .6;
          body = mix( body, vec3( .012, .15, .42 ), smoothstep( 20., 160., d ) * .7 );
          vec3 col = mix( body, min( textureCube( sky, R, 3.5 ).rgb, 1.3 ), f );
          // 日の光の道。波の面ひとつずつが、きらきら光る
          vec2 k = normalize( p - cameraPosition.xz ); float road = pow( max( 0., dot( k, normalize( sun.xz ) ) ), 26. );
          float spark = smoothstep( .52, .95, tap( p * .23 + vec2( .05, .03 ) * t ).x * .5 + tap( p * .19 - vec2( .04, .05 ) * t ).y * .5 + .22 + .25 * road );
          col += vec3( 1., .95, .82 ) * ( spark * ( .05 + 1.5 * road ) * smoothstep( 3., 22., d ) );
          // 石のふちで、白くよせる波
          float wob = tap( p * .22 + vec2( .03, .02 ) * t ).x * .30 + .10 * sin( t * .9 + p.x * .5 ), foam = smoothstep( .42 + wob, .05 + wob * .5, shore ) * ( .55 + .45 * smoothstep( -.2, .35, small.x ) );
          float crest = smoothstep( 1.08, 1.40, big.x + big.y * .4 + small.x * .35 ) * .22 * smoothstep( 90., 14., d );
          col = mix( col, vec3( .86, .94, .96 ), clamp( foam * .75 + crest, 0., 1. ) );
          col = mix( col, haze * .92, smoothstep( 130., ${n(WIDE)}, d ) * .55 );
          gl_FragColor = vec4( col, 1. );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    water.position.set(0, level, front); water.renderOrder = -2; water.frustumCulled = false; scene.add(water);

    // 花・葉・布。葉と布は、風で少しゆれる
    const sway = { leaf: '.022 * smoothstep( 1., 5., w.y ) * ( 1. + w.y * .25 ) * vec3( sin( uTime * 1.3 + w.x * .7 + w.z * .4 ) + .35 * sin( uTime * 3.1 + w.z * 2.3 ), .55 * sin( uTime * 1.7 + w.x * 1.1 ), cos( uTime * 1.1 + w.z * .8 ) ) + .004 * sin( uTime * 2.2 + w.yzx * 5. )',
      veil: '.030 * sin( uTime * 1.15 + w.x * 1.3 + w.y * 1.7 + w.z ) * vec3( .7, .0, 1. ) * smoothstep( .0, .6, fract( w.y * .001 + .5 ) * 2. )' };
    for (const o of [...soft.scene.children]) {
      const kind = o.name, m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.color.setScalar(TOP);
      if (kind === 'veil') { m.transparent = true; m.opacity = .86; m.depthWrite = true; }
      if (sway[kind]) { m.onBeforeCompile = (sh) => { sh.uniforms.uTime = this.time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n { vec3 w = transformed; transformed += ${sway[kind]}; }`); }; m.customProgramCacheKey = () => 'sea-' + kind; }
      o.traverse((q) => { if (q.isMesh) { q.material = m; q.frustumCulled = false; if (kind === 'veil') q.renderOrder = 2; } }); scene.add(o);
    }
  }

  /** うつりこみ用の、色をおさえた空にする・もどす */
  mild(on) { this.sky.paint(on ? MILD : BLUE); }
  update(dt) { this.time.value = (this.time.value + dt) % 3600; }
  dispose() { this.sky?.target.dispose(); this.sky?.env?.dispose(); this.water?.material.dispose(); }
}
