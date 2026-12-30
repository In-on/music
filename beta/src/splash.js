import { ASSETS } from './site.js';
import { dab, plop, reel, splash } from './water.js';

// 釣りの音。本物の水とリールの録音(tools/water-sounds.py でまとめたもの)を、鳴らすたびに少しずつ高さと強さを変えて使う。
// 録音を読み込めなかったときだけ、water.js で作った波形で鳴らす
export const FILE = 'sound/lake.mp3?v=1', START = .2;      // START は1つ目が鳴り始める時刻
/** リール(tools/reel-sounds.py)。糸と歯車の音で巻く音、糸だけの音で糸が出ていく音。どちらも2秒でつながる。at は切り出す所 */
export const REEL = { file: 'sound/reel-9.mp3?v=1', loop: 2, at: { wind: .15, run: 2.65 }, long: 5 };
/** 引き合いの間、小さく流れる曲(tools/fishing-song.py)。24秒でひと回り */
export const SONG = { file: 'sound/chase.mp3?v=1', from: .2, loop: 24, long: 24.6, level: .26 };
export const CLIPS = { splash: [[.2, 1.35], [1.7, 1.552], [3.41, 1.239]], plop: [[4.8, .95], [5.9, .95], [7.01, .95], [8.11, .95]], dab: [[9.21, .2], [9.56, .2], [9.91, .221]] };
/** MP3は、開く環境によって頭に短い無音が付く。1つ目の鳴り始めから、そのずれ(秒)を出す */
export const shift = (d, sr) => { let i = 0; while (i < d.length && Math.abs(d[i]) < .04) i++; return i < d.length ? Math.min(.12, Math.max(-.05, i / sr - START - .003)) : 0; };
const KINDS = { plop: [plop, 1.0, 3], splash: [splash, 1.25, 3], dab: [dab, .34, 4] };

export class Splash {
  constructor(sound) { this.sound = sound; this.bank = {}; }

  /** 湖に近づいたときに、少しずつ作っておく */
  async prepare() {
    const { ctx } = this.sound; if (!ctx || this.rate === ctx.sampleRate) return; this.song();
    const sr = this.rate = ctx.sampleRate, rest = () => new Promise((ok) => setTimeout(ok, 12)), make = (long, f) => { const b = ctx.createBuffer(1, Math.floor(sr * long), sr); f(b.getChannelData(0)); return b; };
    try {
      const load = async (f) => { const r = await fetch(ASSETS + f); if (!r.ok) throw new Error(r.status); return ctx.decodeAudioData(await r.arrayBuffer()); };
      const [all, line] = await Promise.all([load(FILE), load(REEL.file)]), d = all.getChannelData(0), off = shift(d, sr), bank = {};
      const cut = (at, long) => make(long, (b) => { const i0 = Math.round((at + off) * sr); b.set(d.subarray(i0, i0 + b.length)); });
      for (const name of Object.keys(KINDS)) bank[name] = CLIPS[name].map(([at, long]) => cut(at, long));
      const turn = (at) => make(REEL.loop, (b) => { const i0 = Math.round(at * sr); b.set(line.getChannelData(0).subarray(i0, i0 + b.length)); }); this.bank = bank; this.loops = { wind: turn(REEL.at.wind), run: turn(REEL.at.run) }; this.real = true; return;
    } catch (e) { console.warn('水の音を読み込めないので、作った音で鳴らします', e); }
    for (const [name, [f, long, n]] of Object.entries(KINDS)) { const list = []; for (let i = 0; i < n; i++) { list.push(make(long, (d) => f(d, sr, Math.random))); await rest(); } this.bank[name] = list; }
    this.loops = { wind: make(1, (d) => reel(d, sr, Math.random)), run: make(1, (d) => reel(d, sr, Math.random, { teeth: 46, tone: 1.12, body: .45 })) };
  }

  /** 曲。始めはふわっと入り、終わりはゆっくり消える。読み込みは、湖に近づいたとき */
  async song() {
    const { ctx } = this.sound; if (!ctx || this.tune || this.asked) return; this.asked = true;
    try { const r = await fetch(ASSETS + SONG.file); if (!r.ok) throw new Error(r.status); this.tune = await ctx.decodeAudioData(await r.arrayBuffer()); if (this.wants) this.music(true); } catch (e) { this.asked = false; console.warn('釣りの曲を読み込めません', e); }
  }
  music(on) {
    const { ctx, out } = this.sound; this.wants = on; if (!ctx) return; const t = ctx.currentTime;
    if (this.band && (!on || this.band.ctx !== ctx)) { const { s, g } = this.band; this.band = null; if (g.context === ctx) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .35); s.stop(t + 2); } }
    if (!on || this.band) return; if (!this.tune) { this.song(); return; }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.tune; s.loop = true; s.loopStart = SONG.from; s.loopEnd = SONG.from + SONG.loop; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(SONG.level, t, .3); s.connect(g).connect(out); s.start(t, SONG.from); this.band = { s, g, ctx };
  }

  play(name, level, pitch = 1, wait = 0, room = .16) {
    const { ctx, out, send } = this.sound, list = this.bank[name]; if (!ctx || !list) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(), r = ctx.createGain(); s.buffer = list[Math.floor(Math.random() * list.length)]; s.playbackRate.value = pitch * (.94 + Math.random() * .12);
    g.gain.value = level * (.88 + Math.random() * .24); r.gain.value = room; s.connect(g).connect(out); g.connect(r).connect(send); s.start(ctx.currentTime + wait);
  }

  /** 竿が風を切る「ひゅっ」 */
  swing() {
    const { ctx, out } = this.sound; if (!ctx) return;
    if (this.noise?.sampleRate !== ctx.sampleRate) { const b = this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + .22, long = .34, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(1500, t + long * .5); f.frequency.exponentialRampToValueAtTime(480, t + long);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + long * .45); g.gain.linearRampToValueAtTime(0, t + long); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + long + .02);
  }

  /** やわらかい木琴のような合図 */
  chime(notes, level = .09, gap = .09) {
    const { ctx, out, send } = this.sound; if (!ctx) return;
    notes.forEach((m, i) => { const t = ctx.currentTime + i * gap, hz = 440 * 2 ** ((m - 69) / 12); for (const [k, a, long] of [[1, 1, .30], [3.93, .16, .07]]) { const o = ctx.createOscillator(), g = ctx.createGain(), r = ctx.createGain(); o.frequency.value = hz * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * a, t + .008); g.gain.exponentialRampToValueAtTime(.0003, t + long); r.gain.value = .3; o.connect(g).connect(out); g.connect(r).connect(send); o.start(t); o.stop(t + long + .02); } });
  }

  /** 印に合ったときの、オルゴールのようなひと粒。つながるほど高くなる。曲と合う5つの音から選ぶ */
  ping(best, combo = 0, long = false) {
    const { ctx, out, send } = this.sound; if (!ctx) return;
    const row = [72, 74, 76, 79, 81, 84, 86, 88], m = row[Math.min(4, combo >> 1) + Math.floor(Math.random() * 4)], t0 = ctx.currentTime;
    const tone = (n, wait, level, parts) => { const hz = 440 * 2 ** ((n - 69) / 12), t = t0 + wait; for (const [k, a, d] of parts) { const o = ctx.createOscillator(), g = ctx.createGain(), r = ctx.createGain(); o.frequency.value = hz * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * a, t + .003); g.gain.exponentialRampToValueAtTime(.0002, t + d); r.gain.value = .35; o.connect(g).connect(out); g.connect(r).connect(send); o.start(t); o.stop(t + d + .02); } };
    tone(m, 0, .13, [[1, 1, .9], [2, .28, .5], [3.01, .18, .3]]); if (long) { tone(m + 7, .07, .09, [[1, 1, .9], [2, .25, .5]]); tone(m + 12, .14, .08, [[1, 1, 1.0]]); }
    if (best) [100, 103, 108].forEach((n, i) => tone(n, .03 + .035 * i, .022, [[1, 1, .42]]));
  }
  /** 光がゲージに届いて、たまる音。たまっているほど高い */
  fill(k) { const m = [84, 86, 88, 91, 93, 96][Math.min(5, Math.floor(Math.max(0, k) * 6))]; this.chime([m, m + 7], .028, .05); }
  /** 魚が水面であばれる「バシャバシャ」 */
  thrash() { this.play('splash', .20 + .14 * Math.random(), 1.05 + .30 * Math.random()); if (Math.random() < .5) this.play('dab', .20, .85 + .4 * Math.random(), .05); }
  /** 糸がゆるむ。引き出された糸が、するするとおそくなって止まる */
  slack() {
    const { ctx, out } = this.sound; if (!ctx || !this.loops) return; const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.loops.run; s.loop = true; s.playbackRate.setValueAtTime(1.05, t); s.playbackRate.exponentialRampToValueAtTime(.38, t + .62);
    g.gain.setValueAtTime(.12, t); g.gain.linearRampToValueAtTime(.05, t + .40); g.gain.linearRampToValueAtTime(0, t + .66); s.connect(g).connect(out); s.start(t, Math.random()); s.stop(t + .7); this.play('dab', .13, .8, .30);
  }
  slip() { this.chime([64, 60], .05, .08); }
  plop() { this.play('plop', .62); }
  nibble() { this.play('dab', .26, 1.15); }
  bite() { this.play('plop', .75, .84); this.play('dab', .4, .9, .10); this.chime([76, 83], .10, .10); }
  splash(k = 1) { this.play('splash', .52 * k, k > 1 ? .90 : 1.02); }
  land(k = 1) { this.play('splash', .55 * k, .86); this.play('plop', .5 * k, .74, .02); }
  wade() { this.play('dab', .20, .85); }
  away() { this.play('plop', .4, .8); this.chime([67, 62], .06, .13); }
  nice(k = 0) { this.chime([79 + Math.min(k, 4) * 2, 84 + Math.min(k, 4) * 2], .075, .07); }

  /** リール。wind は巻く速さ、run は魚が糸を引き出す速さ(0 で止まる) */
  reel(wind, run) {
    const { ctx, out } = this.sound; if (!ctx || !this.loops) return;
    if (this.wired !== ctx) { this.wired = ctx; this.spin = {}; }
    for (const [name, v, level] of [['wind', wind, this.real ? .15 : .10], ['run', run, this.real ? .13 : .09]]) {
      let q = this.spin[name]; if (!q && !v) continue;
      if (!q) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.loops[name]; s.loop = true; g.gain.value = 0; s.connect(g).connect(out); s.start(); q = this.spin[name] = { s, g }; }
      q.g.gain.setTargetAtTime(v ? level * (.65 + .35 * v) : 0, ctx.currentTime, v ? .03 : .05); if (v) q.s.playbackRate.setTargetAtTime(this.real ? (name === 'wind' ? .62 + .40 * v : .95 + .35 * v) : .55 + .75 * v, ctx.currentTime, .08);
    }
  }
  /** リールの音を止めて片付ける */
  still() { for (const q of Object.values(this.spin ?? {})) { q.g.gain.setTargetAtTime(0, this.sound.ctx.currentTime, .03); q.s.stop(this.sound.ctx.currentTime + .3); } this.spin = {}; }

  /** 釣れたときの、短いピアノの合図 */
  got(big) { const { sound } = this; if (!sound.ctx) return; (big ? [67, 72, 76, 79, 84, 88] : [67, 71, 74, 79]).forEach((m, i) => setTimeout(() => { const stop = sound.play(m, .5, .62 + .05 * i); setTimeout(() => stop?.(), i > 2 ? 900 : 320); }, i * 100)); }
}
