// 釣りの音。水と竿の音を、その場で計算して鳴らす
export class Splash {
  constructor(sound) { this.sound = sound; }

  /** 雑音をしぼって鳴らす。hz は [始め, 途中, 終わり] の高さ */
  hiss(long, hz, level, { type = 'bandpass', q = .8, rise = .02, wait = 0, room = .1 } = {}) {
    const { ctx, out, send } = this.sound; if (!ctx) return;
    if (this.noise?.sampleRate !== ctx.sampleRate) { const b = this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), r = ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(hz[0], t); f.frequency.exponentialRampToValueAtTime(hz[1], t + long * .45); f.frequency.exponentialRampToValueAtTime(hz[2] ?? hz[1], t + long);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + rise); g.gain.exponentialRampToValueAtTime(.0004, t + long);
    r.gain.value = room; s.connect(f).connect(g).connect(out); g.connect(r).connect(send); s.start(t, Math.random() * .8); s.stop(t + long + .03);
  }

  /** 高さの動く短い音。水の泡や合図に使う */
  blip(from, to, long, level, { type = 'sine', wait = 0, room = .15 } = {}) {
    const { ctx, out, send } = this.sound; if (!ctx) return;
    const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain(), r = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long * .7);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .006); g.gain.exponentialRampToValueAtTime(.0004, t + long);
    r.gain.value = room; o.connect(g).connect(out); g.connect(r).connect(send); o.start(t); o.stop(t + long + .02);
  }

  swing() { this.hiss(.34, [420, 2100, 700], .16, { rise: .13, wait: .34, q: 1.1 }); }
  /** ウキが落ちる「ぽちゃん」 */
  plop(k = 1) { this.blip(420, 1050, .10, .20 * k); this.blip(300, 760, .16, .16 * k, { wait: .07 }); this.hiss(.24, [2600, 1500, 800], .07 * k); }
  nibble() { this.blip(720, 1250, .07, .085); }
  bite() { this.plop(1.25); this.blip(988, 988, .16, .10, { type: 'triangle', wait: .02 }); this.blip(1319, 1319, .26, .12, { type: 'triangle', wait: .12 }); }
  splash(k = 1) { this.hiss(.55, [1500, 2600, 900], .17 * k, { q: .5, rise: .015 }); this.blip(260, 620, .14, .10 * k, { wait: .05 }); this.blip(380, 900, .10, .07 * k, { wait: .16 }); }
  /** 引きよせている間の「きりきり」 */
  reel(k) { this.blip(560 + 520 * k, 520 + 480 * k, .035, .030, { type: 'triangle', room: .02 }); }
  snap() { this.hiss(.09, [3800, 2400], .16, { rise: .002 }); this.blip(640, 170, .38, .10, { type: 'triangle' }); }
  away() { this.blip(500, 230, .30, .08, { type: 'triangle' }); }
  /** 釣れたときの、短いピアノの合図 */
  got(big) { const { sound } = this, { ctx } = sound; if (!ctx) return; (big ? [67, 72, 76, 79, 84, 88] : [67, 71, 74, 79]).forEach((m, i) => { const t = i * .10; setTimeout(() => { const stop = sound.play(m, .5, .62 + .05 * i); setTimeout(() => stop?.(), i > 2 ? 900 : 320); }, t * 1000); }); }
}
