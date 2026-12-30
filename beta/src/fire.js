import * as THREE from 'three';
import { halo } from './nature.js';

// 暖炉の火。炎の形を計算で作り、2枚重ねてゆらめかせる。火の粉と、薪の赤い光もここで描く
const NOISE = `
  float hash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
  float soft( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  float fbm( vec2 p ) { float v = 0., a = .5; for ( int i = 0; i < 4; i ++ ) { v += a * soft( p ); p = p * 2.03 + 17.1; a *= .5; } return v; }`;

const flame = (time, seed, tall, power) => new THREE.ShaderMaterial({
  uniforms: { time, seed: { value: seed }, tall: { value: tall }, power: { value: power } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  fragmentShader: `varying vec2 vUv; uniform float time, seed, tall, power; ${NOISE}
    void main() {
      float t = time * 1.15 + seed, y = vUv.y, x = ( vUv.x - .5 ) * 2.;
      x += ( fbm( vec2( x * 1.3 + seed, y * 1.7 - t * 1.1 ) ) - .47 ) * ( .15 + y * 1.25 );                 // 上へ行くほど、大きくゆれる
      float tongue = fbm( vec2( x * 2.3 + seed * 3., t * .75 ) ), lick = fbm( vec2( x * 3.4, y * 2.6 - t * 2.1 ) );
      float top = tall * ( .45 + 1.05 * tongue ) * ( 1. - pow( min( 1., abs( x ) / .84 ), 2.4 ) );
      float v = ( top - y ) * 2.3 + ( lick - .5 ) * 1.7 * ( .25 + y );
      v *= smoothstep( 0., .07, y ) * smoothstep( 1., .80, y ) * smoothstep( 1., .82, abs( vUv.x - .5 ) * 2. );
      float a = smoothstep( .02, .42, v );
      vec3 c = mix( vec3( .74, .10, .02 ), vec3( 1., .40, .05 ), smoothstep( .05, .40, v ) );
      c = mix( c, vec3( 1., .74, .20 ), smoothstep( .38, .85, v ) ); c = mix( c, vec3( 1., .95, .70 ), smoothstep( .85, 1.55, v ) );
      gl_FragColor = vec4( c * a, a * .78 ) * power;
    }`,
});

export class Fire {
  /** at は薪の上の真ん中 */
  constructor(at, phone) {
    this.root = new THREE.Group(); this.root.position.copy(at); this.time = { value: 0 }; this.light = 1;
    const plane = (w, h) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), add = (geo, mat, z, order) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; o.renderOrder = order; this.root.add(o); return o; };
    this.coal = add(new THREE.PlaneGeometry(1.15, .85), new THREE.MeshBasicMaterial({ map: halo(), color: 0xff5a18, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), .02, 4); this.coal.position.y = .14;
    this.flames = [add(plane(.86, .80), flame(this.time, 0, .82, .92), -.05, 5), add(plane(.62, .58), flame(this.time, 5.7, .74, 1), .06, 6)];
    // 火の粉。ひと粒ずつ、ちがう時に舞い上がって消える
    const n = phone ? 14 : 24, g = new THREE.BufferGeometry(), seed = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.sparks = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { time: this.time, dot: { value: halo() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float time; varying float vA; void main() { float k = fract( time * ( .28 + .30 * position.y ) + position.x * 7. ), w = position.z * 6.28;
        vec3 p = vec3( ( position.x - .5 ) * .42 + .07 * sin( k * 7. + w ) * k, .10 + k * ( .40 + .42 * position.z ), .04 + .05 * sin( w + k * 5. ) );
        vA = ( 1. - k ) * smoothstep( 0., .12, k ) * ( .55 + .45 * sin( time * 23. + w * 3. ) ); vec4 m = modelViewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * m; gl_PointSize = projectionMatrix[ 1 ][ 1 ] * ( 9. + 9. * position.y ) / - m.z * 1.6; }`,
      fragmentShader: 'uniform sampler2D dot; varying float vA; void main() { gl_FragColor = vec4( vec3( 1., .62, .22 ) * texture2D( dot, gl_PointCoord ).a * vA * 1.5, 1. ); }' }));
    this.sparks.frustumCulled = false; this.sparks.renderOrder = 7; this.root.add(this.sparks);
  }

  /** 見ている人のほうへ、少しだけ向ける。light は、部屋を照らす強さ */
  update(dt, camera) {
    const t = this.time.value += dt; if (camera) this.root.rotation.y = Math.max(-.6, Math.min(.6, Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z)));
    this.light = .90 + .09 * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1) + .07 * Math.sin(t * 13.7 + 2) + .05 * Math.sin(t * 23.1); this.coal.material.opacity = .62 * this.light;
  }
}
