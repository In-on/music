import * as THREE from 'three';

// 鍵を弾くと、ピアノから音符やト音記号と光の粒が流れ出る。動きは全部GPU側で計算する
const MAX = 300, CELL = 128;
const COLORS = [0xffd977, 0x8fd0ff, 0xff9fc4, 0xc3a6ff, 0x8ff0cf, 0xfff3c9].map((c) => new THREE.Color(c));

/** 絵の一覧を1枚に描く: 0 四分音符, 1 八分音符, 2 連桁の音符, 3 ト音記号, 4 光の粒, 5 四方にのびる星 */
function atlas() {
  const c = document.createElement('canvas');
  c.width = CELL * 6; c.height = CELL;
  const g = c.getContext('2d');
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineCap = g.lineJoin = 'round';
  const cell = (i, draw, glow = 7) => {
    g.save();
    g.beginPath(); g.rect(i * CELL, 0, CELL, CELL); g.clip();
    g.translate(i * CELL + CELL / 2, CELL / 2);
    if (glow) g.scale(.78, .78);           // にじみが升目からはみ出さないように
    g.shadowColor = '#fff';
    for (const b of glow ? [glow * 1.6, 0] : [0]) { g.shadowBlur = b; draw(); }
    g.restore();
  };
  const head = (x, y) => { g.beginPath(); g.ellipse(x, y, 14, 10, -.38, 0, 7); g.fill(); };
  const line = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  cell(0, () => { head(-6, 28); line(5, 6, 25, 6, -40); });
  cell(1, () => { head(-12, 30); line(5, 0, 27, 0, -40); g.beginPath(); g.moveTo(0, -42); g.bezierCurveTo(4, -20, 34, -16, 22, 14); g.bezierCurveTo(24, -4, 10, -10, 0, -14); g.fill(); });
  cell(2, () => { head(-26, 32); head(20, 24); line(5, -14, 29, -14, -30); line(5, 32, 21, 32, -38); line(11, -13, -28, 31, -36); });
  cell(3, () => {
    // ト音記号: うずまきから上へのび、軸を通って下の丸で終わる
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(4, 24);
    g.bezierCurveTo(-12, 24, -13, 4, 4, 3);
    g.bezierCurveTo(24, 2, 26, 32, 2, 33);
    g.bezierCurveTo(-32, 33, -32, 2, -10, -14);
    g.bezierCurveTo(8, -28, 14, -36, 10, -47);
    g.bezierCurveTo(6, -56, -5, -44, -4, -30);
    g.lineTo(9, 44);
    g.bezierCurveTo(10, 57, -8, 57, -9, 48);
    g.stroke();
    g.beginPath(); g.arc(-7, 47, 5.5, 0, 7); g.fill();
  });
  const dot = (r, stops) => { const f = g.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([a, o]) => f.addColorStop(a, `rgba(255,255,255,${o})`)); g.fillStyle = f; g.fillRect(-CELL / 2, -CELL / 2, CELL, CELL); g.fillStyle = '#fff'; };
  cell(4, () => dot(46, [[0, 1], [.16, .85], [.4, .22], [1, 0]]), 0);
  cell(5, () => {
    dot(40, [[0, .8], [.2, .3], [1, 0]]);
    g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 56, a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.fill();
  }, 0);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

export class Notes {
  /** light は、光の粒を少なめにする(スマホ) */
  constructor(scene, light = false) {
    this.light = light;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.from = attr('from', 4);       // 出る場所, 始まりの時刻
    this.go = attr('go', 4);           // 向かう速さ, 寿命
    this.look = attr('look', 4);       // 絵の番号, 大きさ, 回り始めの角度, ゆれ方
    this.tint = attr('tint', 3);
    this.from.array.fill(-99);
    g.instanceCount = MAX;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() }, time: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 from, go, look; attribute vec3 tint; uniform float time;
        varying vec2 vUv; varying vec3 vC; varying float vA, vStar;
        void main() {
          float age = time - from.w, k = age / go.w;
          vStar = step( 3.5, look.x );
          vUv = vec2( ( look.x + position.x * 0.5 + 0.5 ) / 6.0, position.y * 0.5 + 0.5 );
          vC = tint;
          vA = smoothstep( 0.0, 0.10, k ) * ( 1.0 - smoothstep( 0.60, 1.0, k ) ) * mix( 1.0, 0.55 + 0.45 * sin( age * 11.0 + look.w * 9.0 ), vStar );
          // 勢いよく出て、ゆるやかに昇りながら渦を巻く
          float slow = ( 1.0 - exp( -age * 1.5 ) ) / 1.5, turn = look.w * 6.283 + age * 1.5, wide = 0.16 * smoothstep( 0.0, 1.6, age );
          vec3 p = from.xyz + go.xyz * slow + vec3( cos( turn ) * wide, 0.11 * age + 0.02 * sin( age * 3.0 + look.w * 20.0 ), sin( turn ) * wide );
          float s = look.y * ( 0.35 + 0.65 * smoothstep( 0.0, 0.22, k ) ), a = look.z + sin( age * 2.2 + look.w * 12.0 ) * 0.28;
          vec4 v = modelViewMatrix * vec4( p, 1.0 ); s *= length( modelMatrix[ 0 ].xyz );
          vA *= smoothstep( 0.35, 0.95, -v.z );        // カメラのすぐ前を横切るときは消す
          v.xy += mat2( cos( a ), sin( a ), -sin( a ), cos( a ) ) * position.xy * s;
          gl_Position = ( k < 0.0 || k > 1.0 ) ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * v;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying vec3 vC; varying float vA, vStar;
        void main() {
          float t = texture2D( map, vUv ).a * vA, core = smoothstep( 0.55, 1.0, t );
          // 縁は色、芯は白く光る。光の粒は下の絵に足し込む
          gl_FragColor = vec4( mix( vC, vec3( 1.0 ), core * mix( 0.45, 0.8, vStar ) ) * t * 1.15, t * mix( 0.55, 0.0, vStar ) );
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.next = 0;
    this.time = 0;
    this.budget = 0;
  }

  one(x, y, z, vx, vy, vz, life, kind, size, angle, color) {
    const i = this.next = (this.next + 1) % MAX;
    this.from.setXYZW(i, x, y, z, this.time + Math.random() * .05);
    this.go.setXYZW(i, vx, vy, vz, life);
    this.look.setXYZW(i, kind, size, angle, Math.random());
    this.tint.setXYZ(i, color.r, color.g, color.b);
    for (const a of [this.from, this.go, this.look, this.tint]) a.needsUpdate = true;
  }

  /** z: 弾いた鍵の位置。弦の上から、ふわっと流れ出る */
  play(z, vel = .6) {
    const r = Math.random, color = COLORS[Math.floor(r() * COLORS.length)];
    const x = -.45 + r() * .75, y = 1.42;
    if (this.budget < 5) {             // 速い曲では、音符の数をおさえる
      this.budget++;
      const p = r(), kind = p < .22 ? 3 : p < .5 ? 1 : p < .8 ? 2 : 0;
      this.one(x, y, z, (r() - .62) * .7, .75 + vel * .6 + r() * .3, (r() - .42) * .8, 2.6 + r() * 1.4, kind, (kind === 3 ? .125 : .092) * (.8 + vel * .35 + r() * .2), (r() - .5) * .4, color);
    }
    const n = this.light ? 1 + Math.round(vel * 2.5) : 2 + Math.round(vel * 4);
    for (let i = 0; i < n; i++) {
      this.one(i % 2 ? -.86 + r() * .08 : x, i % 2 ? 1.27 : y, z + (r() - .5) * .08, (r() - .5) * .8, .35 + r() * .9, (r() - .5) * .8, 1 + r() * 1.3, r() < .6 ? 4 : 5, .012 + r() * .024, r(), r() < .4 ? COLORS[5] : color);
    }
  }

  update(dt) {
    this.time += dt;
    this.budget = Math.max(0, this.budget - dt * 9);
    this.mat.uniforms.time.value = this.time;
  }

  clear() { this.from.array.fill(-99); this.from.needsUpdate = true; }
}
