// グランドピアノ(ヤマハC5)を短3度おきに録音した Salamander Grand Piano を鳴らす。間の音は近い録音の速さを変えて作る
import { ASSETS as BASE } from './site.js';
const FILES = new Map();         // midi -> ファイル名
for (let o = 1; o <= 7; o++) ['C', 'Ds', 'Fs', 'A'].forEach((n, i) => FILES.set(12 * (o + 1) + i * 3, n + o));
const LEVEL = 0.9, WET = 0.5, LIMIT = -9;
const TRIM = { 75: 1.3, 81: 1.15, 84: 1.4 };   // 隣より弱く録れている音の補正

/** hz より低い音を取り除くフィルターを2段つなぐ(1オクターブ下がるごとに24dB)。[入口, 出口] */
export function highpass(ctx, hz) {
  const f = [0.5412, 1.3066].map((q) => {
    const b = ctx.createBiquadFilter();
    b.type = 'highpass';
    b.frequency.value = hz;
    b.Q.value = 20 * Math.log10(q);
    return b;
  });
  f[0].connect(f[1]);
  return f;
}

// 長い計算の途中で、ときどき画面とタップに順番をゆずる
let turn = 0;
const yieldTurn = async () => { if (performance.now() - turn > 5) { await new Promise((r) => setTimeout(r)); turn = performance.now(); } };
const CHUNK = 24000;

/** 録音の波形から、hz より低い音を取り除く */
async function cutLow(d, hz, sr) {
  const w = 2 * Math.PI * hz / sr, cos = Math.cos(w);
  for (const q of [0.5412, 1.3066]) {
    const al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = (1 + cos) / 2 / a0, a1 = -2 * cos / a0, a2 = (1 - al) / a0;
    let z1 = 0, z2 = 0;
    for (let from = 0; from < d.length; from += CHUNK) {
      await yieldTurn();
      for (let i = from, to = Math.min(d.length, from + CHUNK); i < to; i++) {
        const x = d[i], y = b0 * x + z1;
        z1 = -2 * b0 * x - a1 * y + z2;
        z2 = b0 * x - a2 * y;
        d[i] = y;
      }
    }
  }
}

export class PianoSound {
  constructor() {
    this.notes = new Map();      // 計算で作った音
    this.files = new Map();      // 録音の midi -> 届いたファイル(Promise)
    this.taps = new Map();       // 録音の midi -> 鳴らせる状態の音
    this.queue = Promise.resolve();
    this.patience = 600;         // 音が動き出すのを待つ長さ(ミリ秒)
    // iPhoneの消音モードでも鳴るようにする(対応しているiOSのみ)。音を始めるのと同時に変えると鳴り出さないことがあるので、先に決めておく
    if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'playback';
  }

  // スマホでは画面に触れた瞬間にしか音を始められないので、最初の操作で呼ぶ
  start() {
    if (this.ctx) { this.wake(); return; }
    this.open();
    this.ready();
    if (this.ctx.state !== 'running') this.ctx.resume?.()?.catch?.(() => {});
    this.probe();   // 開いた直後から、動いているように見えて止まっていることがある
  }

  /** ピアノに着くまでに、最初に使う音を開いておく */
  ready() {
    this.prepare(Array.from({ length: 25 }, (_, i) => 60 + i));
    this.prepare(Array.from({ length: 36 }, (_, i) => 59 - i));
  }

  open() { this.connect(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })); }

  /**
   * ほかの画面へ移ったときや、マイクを使ったあとに呼ぶ。音が本当に動いているか確かめる。
   * スマホでは、時計は進むのに何も聞こえないことがあり、見分けられない。stale なら、次に触れて指を離したときに必ず作り直す
   */
  sleep(stale = false) {
    this.doubt = true;
    if (stale) this.stale = true;
    // 止めないと、閉じたあとも風や鳥や曲が鳴り続ける
    this.ctx?.suspend?.()?.catch?.(() => {});
  }

  /** 音の出口を作り直す。開いてある録音はそのまま使う */
  renew() {
    const { ctx } = this;
    this.broken = this.stale = false;
    if (ctx.state !== 'closed') ctx.close?.()?.catch?.(() => {});
    this.open();
    this.queue = Promise.resolve();                       // 止まった音の入れ物で開きかけていた録音は、待たずに開き直す
    this.ready();
    this.onReopen?.();
    if (this.ctx.state !== 'running') this.ctx.resume?.()?.catch?.(() => {});
    this.probe();
  }

  /**
   * 画面に触れるたびに呼ぶ。ほかのアプリや電話から戻ると音が止められたままのことがあるので、動かし直す。
   * 動かし直しても時計が進まないときは壊れているので、次に触れたときに作り直す
   */
  wake(lifted = false) {
    const { ctx } = this;
    if (!ctx || globalThis.document?.hidden) return;      // 閉じている間に、次の曲などが音を動かし直さないようにする
    if (this.stale && lifted) { this.renew(); return; }
    // 始まるのが遅かっただけなら、作り直すとまた最初から待つことになるので、そのまま使う
    if (this.broken && ctx.state !== 'closed' && ctx.currentTime !== this.stuck) this.broken = this.doubt = false;
    if (this.broken || ctx.state === 'closed') {
      this.patience = Math.min(4000, this.patience * 2);   // 遅い端末でも、いつかは待ち切れるようにする
      this.renew();
      return;
    }
    if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
    else if (!this.doubt) return;
    this.probe();
  }

  /** 音の時計が進んでいるか、少し待って確かめる */
  probe() {
    const { ctx } = this;
    if (this.probing === ctx) return;
    this.probing = ctx;
    this.doubt = true;
    const at = ctx.currentTime;
    setTimeout(() => {
      if (ctx !== this.ctx) return;
      this.probing = null;
      if (globalThis.document?.hidden) return;
      if (ctx.currentTime === at) { this.broken = true; this.stuck = at; } else { this.doubt = false; this.patience = 600; }
    }, this.patience);
  }

  connect(ctx) {
    this.ctx = ctx;
    // 和音で割れないようにだけ抑え、弾いた瞬間の強さは残す
    const out = this.out = ctx.createDynamicsCompressor();
    out.threshold.value = LIMIT;
    out.knee.value = 8;
    out.ratio.value = 6;
    out.attack.value = 0.004;
    out.release.value = 0.2;
    out.connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.gain.value = LEVEL;
    this.dry.connect(out);
    // 小ホールの残響。高い音ほど早く消える
    const sr = ctx.sampleRate, len = Math.floor(sr * 1.9), pre = Math.floor(sr * 0.014);
    const ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.42 * Math.sqrt(t));
        d[i] = lp * Math.exp(-6.5 * t) * Math.min(1, (i - pre) / 400);
      }
    }
    const rev = this.rev = ctx.createConvolver(), wet = this.wet = ctx.createGain();
    rev.buffer = ir;
    wet.gain.value = WET;
    // 低い成分まで響かせると、ゴーという雑音になるので、響きには入れない。響かせたい音は send につなぐ
    const low = highpass(ctx, 280), send = this.send = ctx.createGain();
    send.gain.value = LEVEL;
    send.connect(low[0]);
    low[1].connect(rev).connect(wet).connect(out);
  }

  file(root) {
    if (!this.files.has(root)) {
      this.files.set(root, fetch(`${BASE}piano/${FILES.get(root)}.mp3`).then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      }).catch(() => { this.files.delete(root); return null; }));   // 次に必要になったとき取り直す
    }
    return this.files.get(root);
  }

  /** 通信だけ先に済ませる。真ん中の音から順に */
  async fetchAll() {
    for (const root of [...FILES.keys()].sort((a, b) => Math.abs(a - 72) - Math.abs(b - 72))) await this.file(root);
  }

  async decode(root) {
    if (this.taps.has(root)) return;
    const data = await this.file(root);
    if (!data) return;
    const full = await this.ctx.decodeAudioData(data.slice(0));
    const sr = full.sampleRate, ch = [0, 1].map((c) => full.getChannelData(Math.min(c, full.numberOfChannels - 1)));
    let peak = 0, from = 0;
    for (let from = 0; from < full.length; from += CHUNK) {
      await yieldTurn();
      for (let i = from, to = Math.min(full.length, from + CHUNK); i < to; i++) peak = Math.max(peak, Math.abs(ch[0][i]));
    }
    while (Math.abs(ch[0][from]) < peak * 0.02 && Math.abs(ch[1][from]) < peak * 0.02) from++;
    // 頭の無音を切って押した瞬間に鳴らし、長すぎる余韻も切ってスマホのメモリを抑える
    const head = Math.floor(sr * 0.002), at = Math.max(0, from - head);
    const n = Math.min(full.length - at, Math.floor(sr * (root < 48 ? 10 : root < 72 ? 8 : 6))), fade = sr * 1.5;
    const buf = this.ctx.createBuffer(2, n, sr);
    for (const [c, src] of ch.entries()) {
      const d = buf.getChannelData(c);
      d.set(src.subarray(at, at + n));
      await cutLow(d, Math.min(400, 440 * 2 ** ((root - 69) / 12) * 0.6), sr);   // 録音に入っている、部屋の低いうなりを消す
      for (let i = 0; i < head; i++) d[i] *= i / head;
      for (let i = Math.max(0, Math.floor(n - fade)); i < n; i++) d[i] *= (n - i) / fade;
    }
    this.taps.set(root, buf);
  }

  /** 録音が届いていないときの代わり。倍音を重ねて作る */
  synth(midi) {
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

  /** ボタンを押したときの「ぽんっ」。泡がはじけるように、高さがすばやく上がって消える */
  pop() {
    const { ctx } = this;
    if (!ctx) return;
    if (this.bubble?.sampleRate !== ctx.sampleRate) {
      const sr = ctx.sampleRate, n = Math.floor(sr * .15), d = (this.bubble = ctx.createBuffer(1, n, sr)).getChannelData(0);
      let p = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        p += 2 * Math.PI * (420 + 480 * (1 - Math.exp(-t / .03))) / sr;
        d[i] = (Math.sin(p) + .08 * Math.sin(2 * p)) * Math.min(1, t / .003, (n - i) / (sr * .01)) * Math.exp(-t / .032);
      }
    }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = this.bubble;
    g.gain.value = .45;
    src.connect(g).connect(this.out);
    src.start();
  }

  static root(midi) { return Math.max(24, Math.min(105, Math.round(midi / 3) * 3)); }

  /** 弾いた瞬間に遅れないよう、使う音を先に開いておく */
  prepare(midis) {
    if (!this.ctx) return this.queue;
    for (const root of new Set(midis.map(PianoSound.root))) this.queue = this.queue.then(() => Promise.race([this.decode(root), new Promise((ok) => setTimeout(ok, 15000))])).catch(() => {});   // 1つが届かなくても、残りは開く
    return this.queue;
  }

  /** ring は離したあと弦が止まるまでの長さ(秒)、vel は強さ(1が標準) */
  play(midi, ring = 0.12, vel = 1, when = 0) {
    const { ctx } = this;
    if (!ctx) return () => {};
    // ちょうどの録音がまだなら、近い録音で代える。その場で音を計算すると鳴るのが遅れるので、1つも無いときだけにする
    const want = PianoSound.root(midi);
    const root = [0, -3, 3, -6, 6, -9, 9, -12, 12, -18, 18, -24, 24].map((d) => want + d).find((r) => this.taps.has(r));
    const src = ctx.createBufferSource(), g = ctx.createGain();
    if (root === undefined) {
      if (!this.notes.has(midi)) this.synth(midi);
      src.buffer = this.notes.get(midi);
      g.gain.value = 0.45 * vel;
    } else {
      src.buffer = this.taps.get(root);
      g.gain.value = vel * (TRIM[root] ?? 1);
      src.playbackRate.value = 2 ** ((midi - root) / 12);
    }
    // 弱く弾いた音は、小さいだけでなく、やわらかい音色になる
    if (vel < .85) {
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.Q.value = -3;
      soft.frequency.value = Math.max(440 * 2 ** ((midi - 69) / 12) * 1.5, 900 + 14000 * vel ** 1.7);
      src.connect(soft).connect(g);
    } else src.connect(g);
    g.connect(this.dry);
    // 打鍵の「コツ」を響かせると風のような雑音になるので、弦の音になってから響きに入れる
    const room = ctx.createGain(), at = Math.max(when, ctx.currentTime);
    room.gain.setValueAtTime(0, at);
    room.gain.setValueAtTime(0, at + 0.03);
    room.gain.linearRampToValueAtTime(1, at + 0.11);
    g.connect(room).connect(this.send);
    src.start(when);
    const stop = (at = ctx.currentTime) => { g.gain.setTargetAtTime(0, at, ring); src.stop(at + ring * 8); };
    stop.cancel = () => { src.stop(); g.disconnect(); };   // まだ鳴り始めていない音を取り消す
    return stop;
  }
}
