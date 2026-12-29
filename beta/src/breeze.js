import { C, POND, STREAM, random } from './land.js';

// 草原の環境音。風、小川、滝、小鳥、夜の虫を計算で作り、近さと時間帯で音量を変える
const near = (d, far) => Math.max(0, 1 - d / far) ** 2;

export class Breeze {
  constructor(sound) { this.sound = sound; this.next = 1; this.level = 0; this.rnd = random(Date.now()); }

  /** 音の出口ができてから呼ぶ。作り直されたときも同じ */
  prepare() {
    const { ctx, out } = this.sound;
    if (!ctx || this.wired === ctx) return;
    this.wired = ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(out);
    const sr = ctx.sampleRate, n = Math.floor(sr * 5), over = Math.floor(sr * .6), noise = ctx.createBuffer(1, n, sr), d = noise.getChannelData(0);
    let a = 0, b = 0; const raw = new Float32Array(n + over);
    for (let i = 0; i < raw.length; i++) { const w = Math.random() * 2 - 1; a = .985 * a + .015 * w; b = .86 * b + .14 * w; raw[i] = a * 3.2 + b * .55; }
    for (let i = 0; i < n; i++) d[i] = i < over ? raw[i] * (i / over) + raw[n + i] * (1 - i / over) : raw[i];      // つなぎ目を重ねて、切れ目を消す
    const loop = (rate, ...filters) => {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; g.gain.value = 0;
      let at = s; for (const [type, hz, q] of filters) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; at.connect(f); at = f; }
      at.connect(g).connect(this.bus); s.start(0, Math.random() * 4); return g;
    };
    this.wind = loop(.7, ['highpass', 160, .5], ['lowpass', 620, .4]);
    this.brook = loop(1.25, ['highpass', 420, .6], ['peaking', 1150, 1.2], ['lowpass', 3600, .5]);
    this.fall = loop(.95, ['highpass', 220, .5], ['lowpass', 2400, .4]);
  }

  chirp(t0, f, len, up, vol, pan) {
    const { ctx } = this.sound, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * up, t0 + len * .55); o.frequency.exponentialRampToValueAtTime(f * (1 + (up - 1) * .3), t0 + len);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + len * .25); g.gain.linearRampToValueAtTime(0, t0 + len);
    if (p) { p.pan.value = pan; o.connect(g).connect(p).connect(this.bus); } else o.connect(g).connect(this.bus);
    o.start(t0); o.stop(t0 + len + .02);
  }

  /** on が false なら、だまる(譜面作りの録音中やホールの中) */
  update(dt, pos, hour, on, soft) {
    const { ctx } = this.sound;
    if (!ctx || this.wired !== ctx) return;
    const now = ctx.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, now, .35), u = pos.x - C.x, w = pos.z - C.z;
    set(this.bus, on ? (soft ? .35 : 1) : 0);
    if (!on) return;
    this.t = (this.t ?? 0) + dt;
    set(this.wind, .055 + .03 * Math.sin(this.t * .31) + .018 * Math.sin(this.t * .83 + 1));
    set(this.brook, .085 * near(Math.min(...STREAM.map(([a, b]) => Math.hypot(a - u, b - w))), 15));
    set(this.fall, .17 * near(Math.hypot(POND.at[0] - u, POND.at[1] - w), 34));
    if ((this.next -= dt) > 0) return;
    const r = this.rnd, pan = r() * 1.6 - .8, t = now + .05;
    if (hour === 'night') { const f = 3900 + r() * 700, n = 3 + Math.floor(r() * 3), v = .004 + r() * .005; for (let i = 0; i < n; i++) this.chirp(t + i * .07, f, .05, 1.02, v, pan); this.next = .8 + r() * 2.2; return; }
    const kind = Math.floor(r() * 3), f = 2300 + r() * 1300, v = (.008 + r() * .014) * (hour === 'dusk' ? .6 : 1);
    if (kind === 0) for (let i = 0; i < 3 + r() * 3; i++) this.chirp(t + i * .13, f * (1 + .05 * r()), .09, 1.28, v, pan);
    else if (kind === 1) { this.chirp(t, f * 1.1, .22, .82, v, pan); this.chirp(t + .30, f * .92, .30, 1.12, v, pan); }
    else for (let i = 0; i < 7; i++) this.chirp(t + i * .062, f * 1.15 * (i % 2 ? 1 : 1.14), .05, 1.1, v * .8, pan);
    this.next = 2.2 + r() * 6;
  }
}
