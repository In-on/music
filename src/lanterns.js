import * as THREE from 'three';
import { C, GROUND, LAKE, height, random } from './land.js';
import { air } from './nature.js';

// 空に浮かぶ紙の提灯。中の火で紙が透けて光り、ゆっくり漂う。動きは全部 GPU で付けるので、数があっても軽い

/** 時間帯ごとの見え方。lit 火の明るさ、sun 外の光で見える紙の明るさ、halo にじみ、pool 地面に落ちる灯り、haze 遠くで溶けこむ色 */
const LOOK = {
  day: { lit: .46, sun: 1.0, halo: .17, pool: 0, haze: 0xe6e4c0 },
  dusk: { lit: .92, sun: .45, halo: .25, pool: .16, haze: 0xd9a878 },
  night: { lit: 1.0, sun: .20, halo: .37, pool: .20, haze: 0x2c3a5c },
};
// 火の色にそろえた、近い色どうし。ところどころに淡い桃色と藤色
const TINTS = [0xffb765, 0xffc987, 0xffa85c, 0xffd6a0, 0xffb08e, 0xffc987, 0xffb765, 0xf7b6bd, 0xffc07a, 0xdcc0ee];

const MOVE = `
  attribute vec4 seat;      // 場所と、ずれ
  attribute vec4 trait;     // 大きさ、のぼる高さ(0 はその場で漂う)、のぼる速さ、にじみの強さ
  attribute vec3 tint;
  uniform float uTime;
  varying vec3 vTint; varying float vFlame, vHaze;
  vec3 place( out float size ) {
    float a = seat.w * 6.2832, k = trait.y > 0. ? fract( seat.w + uTime * trait.z / trait.y ) : .5;
    size = trait.x * smoothstep( 0., .10, k ) * ( 1. - smoothstep( .86, 1., k ) );      // のぼる物は、小さく生まれて小さく消える
    vec3 p = seat.xyz + vec3( sin( uTime * .13 + a ) * .55, sin( uTime * .31 + a * 3. ) * .20 + ( trait.y > 0. ? k * trait.y : 0. ), cos( uTime * .11 + a * 2. ) * .55 );
    vTint = tint;
    vFlame = .93 + .05 * sin( uTime * 5.3 + a * 5. ) + .04 * sin( uTime * 8.9 + a * 9. );
    vHaze = 1. - exp( - pow( length( p - cameraPosition ) * .021, 2. ) );
    return p;
  }`;

/** 横顔を回して、紙の袋を作る。下の口は開いている */
function paper(around, rows) {
  const line = new THREE.SplineCurve([[.205, -.40], [.262, -.20], [.300, .04], [.292, .22], [.225, .36], [.110, .425], [.0, .44]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.LatheGeometry(line.getPoints(rows).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), around);
}

export class Lanterns {
  /** blocks は避ける物 {x, z, r, top}。木の葉や舞台に重ならない所だけに浮かべる */
  constructor(hi, blocks) {
    const seats = this.scatter(hi ? 72 : 54, blocks), n = seats.length;
    this.seats = seats; this.group = new THREE.Group();
    this.uniforms = { uTime: air.uTime, uLit: { value: 1 }, uSun: { value: 1 }, uHalo: { value: 1 }, uPool: { value: 0 }, uHaze: { value: new THREE.Color() } };
    const seat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), trait = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), c = new THREE.Color();
    seats.forEach((s, i) => { seat.setXYZW(i, s.x, s.y, s.z, s.phase); trait.setXYZW(i, s.size, s.rise, s.speed, s.soft); c.set(s.tint); tint.setXYZ(i, c.r, c.g, c.b); });
    const many = (g, count = n) => { const o = new THREE.InstancedBufferGeometry(); o.index = g.index; for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setAttribute('seat', seat); o.setAttribute('trait', trait); o.setAttribute('tint', tint); o.instanceCount = count; return o; };
    const mesh = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; this.group.add(o); return o; };
    const mat = (o) => new THREE.ShaderMaterial({ uniforms: this.uniforms, toneMapped: false, ...o });

    this.body = mesh(many(paper(hi ? 24 : 14, hi ? 14 : 9)), mat({ side: THREE.DoubleSide,
      vertexShader: `${MOVE}
        varying vec3 vN, vP, vEye;
        void main() {
          float size; vec3 at = place( size ); float a = seat.w * 40.;
          vec2 lean = vec2( sin( uTime * .43 + a ), cos( uTime * .37 + a * 1.7 ) ) * .07;      // 風でわずかに傾く
          mat3 r = mat3( cos( a ), 0., sin( a ), 0., 1., 0., - sin( a ), 0., cos( a ) );
          vec3 p = r * position, nn = r * normal; p.xz += lean * p.y; vP = position; vN = nn;
          vec3 w = at + p * size; vEye = cameraPosition - w;
          gl_Position = projectionMatrix * viewMatrix * vec4( w, 1. );
        }`,
      fragmentShader: `
        uniform float uLit, uSun; uniform vec3 uHaze;
        varying vec3 vTint, vN, vP, vEye; varying float vFlame, vHaze;
        void main() {
          vec3 n = normalize( vN ), v = normalize( vEye ); float face = abs( dot( n, v ) ), turn = atan( vP.z, vP.x );
          float fire = exp( - pow( ( vP.y + .20 ) * 2.5, 2. ) );                               // 火は下の方。上へ行くほど暗い
          float fold = 1. - .13 * pow( abs( cos( turn * 4. ) ), 24. );                          // 紙の継ぎ目
          float grain = .97 + .03 * sin( turn * 9. + vP.y * 23. ) * sin( vP.y * 41. - turn * 5. );
          vec3 deep = vTint * vec3( .60, .25, .16 ), hot = mix( vTint, vec3( 1., .66, .24 ), .62 );
          vec3 lit = mix( deep, hot, clamp( fire * ( .30 + .70 * face * face ), 0., 1. ) ) * vFlame;
          vec3 day = vTint * ( .50 + .28 * clamp( n.y * .5 + .5, 0., 1. ) );
          vec3 c = ( lit * uLit + day * uSun * ( 1. - uLit ) ) * fold * grain;
          if ( ! gl_FrontFacing ) c = mix( c, hot, .55 * uLit );                               // 下の口からのぞく内側
          float rim = 1. - smoothstep( - .385, - .365, vP.y ); c = mix( c, vec3( .115, .050, .022 ), rim * .85 );   // 口の輪
          gl_FragColor = vec4( mix( c, uHaze, vHaze * .85 ), 1. );
          #include <colorspace_fragment>
        }` }), 0);

    // にじみ。板をいつもカメラへ向ける
    const quad = new THREE.PlaneGeometry(2, 2);
    this.halo = mesh(many(quad), mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `${MOVE}
        varying vec2 vUv2; varying float vSoft;
        void main() {
          float size; vec3 at = place( size ); vUv2 = position.xy; vSoft = trait.w;
          vec4 q = viewMatrix * vec4( at - vec3( 0., .06 * size, 0. ), 1. ); q.xyz *= 1. - .45 * size / max( 1.5, length( q.xyz ) );
          vSoft *= smoothstep( 1.2, 3.5, length( q.xyz ) );                                   // すぐ目の前では、画面を白くしない
          q.xy += position.xy * size * 1.75; gl_Position = projectionMatrix * q;
        }`,
      fragmentShader: `
        uniform float uHalo; varying vec2 vUv2; varying vec3 vTint; varying float vFlame, vHaze, vSoft;
        void main() {
          float r = length( vUv2 ); if ( r > 1. ) discard;
          float a = ( exp( - r * r * 7. ) * .50 + exp( - r * 3.4 ) * .50 ) * pow( 1. - r, 1.4 ) * ( .28 + .72 * smoothstep( .06, .26, r ) );
          gl_FragColor = vec4( mix( vTint, vec3( 1., .46, .14 ), .62 ) * a * uHalo * vFlame * vSoft * ( 1. - vHaze * .7 ), 1. );
          #include <colorspace_fragment>
        }` }), 5);

    // 低い提灯の下の地面に、うっすら落ちる灯り。平らな所だけ
    const low = seats.filter((s) => s.pool), pg = new THREE.InstancedBufferGeometry(), at = new Float32Array(low.length * 4);
    low.forEach((s, i) => at.set([s.x, s.floor + .05, s.z, s.phase], i * 4));
    pg.index = quad.index; pg.setAttribute('position', quad.attributes.position); pg.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); pg.instanceCount = low.length;
    this.pool = mesh(pg, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: `attribute vec4 at; uniform float uTime; varying vec2 vUv2; varying float vFlame;
        void main() { float a = at.w * 6.2832; vUv2 = position.xy; vFlame = .93 + .05 * sin( uTime * 5.3 + a * 5. ) + .04 * sin( uTime * 8.9 + a * 9. );
          gl_Position = projectionMatrix * viewMatrix * vec4( at.x + position.x * 2.1 + sin( uTime * .13 + a ) * .55, at.y, at.z - position.y * 2.1 + cos( uTime * .11 + a * 2. ) * .55, 1. ); }`,
      fragmentShader: `uniform float uPool; varying vec2 vUv2; varying float vFlame;
        void main() { float a = pow( max( 0., 1. - dot( vUv2, vUv2 ) ), 2.2 ); gl_FragColor = vec4( vec3( 1., .56, .20 ) * a * uPool * vFlame, 1. ); }` }), 3);
  }

  scatter(n, blocks) {
    const rnd = random(5150), out = [];
    const clear = (x, z, y0, y1, r) => blocks.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + r || y0 > b.top + r);
    for (let k = 0; k < 9000 && out.length < n; k++) {
      const i = out.length, rises = i % 3 === 2, a = rnd() * Math.PI * 2, q = 4.6 + rnd() ** .62 * 24, u = Math.cos(a) * q, w = Math.sin(a) * q, x = C.x + u, z = C.z + w, floor = Math.max(GROUND - .4, height(x, z)), size = .86 + rnd() * .52;
      const lake = Math.hypot(u - LAKE.u, w - LAKE.w) < LAKE.r + 1, up = i % 3 === 0 && q < 19 && !lake ? 2.7 + rnd() * 1.2 : 3.7 + rnd() * (2.4 + q * .20), y = floor + up, rise = rises ? 7 + rnd() * 4 : 0;
      // 舞台の上は、ピアノとカメラのために広く空ける。たがいにも離す
      if (!clear(x, z, y - .5, y + rise, .95) || out.some((s) => Math.hypot(s.x - x, s.z - z, (s.y - y) * .6) < 2.4)) continue;
      const slope = Math.max(...[[2, 0], [-2, 0], [0, 2], [0, -2]].map(([e, f]) => Math.abs(height(x + e, z + f) - floor)));
      out.push({ x, y, z, floor, size, rise, speed: .16 + rnd() * .10, phase: rnd(), soft: .8 + rnd() * .4, tint: TINTS[i % TINTS.length], pool: !rise && up < 4 && slope < .12 });
    }
    return out;
  }

  setHour(name) {
    const l = LOOK[name], u = this.uniforms;
    u.uLit.value = l.lit; u.uSun.value = l.sun; u.uHalo.value = l.halo; u.uPool.value = l.pool; u.uHaze.value.set(l.haze); this.pool.visible = l.pool > 0;
  }
}
