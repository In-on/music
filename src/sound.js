// 音源ファイルを使わず、倍音を重ねてピアノらしい音を作る
export class PianoSound {
  constructor() { this.notes = new Map(); }

  // スマホでは画面に触れた瞬間にしか音を始められないので、最初の操作で呼ぶ
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    // iPhoneの消音モードでも鳴るようにする(対応しているiOSのみ)
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.gain.value = 0.55;
    this.dry.connect(out);
    // 小ホールの残響
    const len = ctx.sampleRate * 1.9;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * t);
        d[i] = lp * Math.exp(-6 * t) * (i < 500 ? i / 500 : 1);
      }
    }
    const rev = ctx.createConvolver(), wet = ctx.createGain();
    rev.buffer = ir;
    wet.gain.value = 0.32;
    this.dry.connect(rev).connect(wet).connect(out);
  }

  buffer(midi) {
    if (this.notes.has(midi)) return this.notes.get(midi);
    const sr = this.ctx.sampleRate;
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    const dur = Math.max(1.2, 6.5 - (midi - 21) * 0.055);
    const n = Math.floor(sr * dur);
    const buf = this.ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const B = 0.00025 * 2 ** ((midi - 60) / 14);
    for (let k = 1; k <= 14; k++) {
      const f = f0 * k * Math.sqrt(1 + B * k * k);
      if (f > sr * 0.42) break;
      const amp = Math.abs(Math.sin(k * Math.PI / 8.2)) * Math.exp(-k * (0.16 + (midi - 21) * 0.0045)) + 0.004;
      const tau = dur / (3.2 + k * 0.75);
      for (const [det, a] of [[1, 0.6], [1.0006, 0.4]]) {   // 弦2本のわずかなずれ
        const w = 2 * Math.PI * f * det / sr, c = 2 * Math.cos(w);
        let s1 = -Math.sin(w), s0 = 0;
        const dec = Math.exp(-1 / (sr * tau));
        let e = amp * a;
        for (let i = 0; i < n; i++) { d[i] += s0 * e; const s = c * s0 - s1; s1 = s0; s0 = s; e *= dec; }
      }
    }
    let lp = 0;
    for (let i = 0; i < sr * 0.03; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.12; d[i] += lp * 0.35 * Math.exp(-i / (sr * 0.007)); }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    const atk = sr * 0.0025, rel = sr * 0.15;
    for (let i = 0; i < n; i++) d[i] *= (0.75 / peak) * Math.min(1, i / atk, (n - i) / rel);
    this.notes.set(midi, buf);
    return buf;
  }

  /** 弾いた瞬間に遅れないよう、音を先に作っておく */
  prepare(midis) {
    const next = () => { if (this.ctx && midis.length) { this.buffer(midis.shift()); setTimeout(next, 10); } };
    next();
  }

  play(midi, ring = 0.12) {
    const { ctx } = this;
    if (!ctx) return () => {};
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = this.buffer(midi);
    src.connect(g).connect(this.dry);
    src.start();
    return () => { g.gain.setTargetAtTime(0, ctx.currentTime, ring); src.stop(ctx.currentTime + ring * 8); };
  }
}
