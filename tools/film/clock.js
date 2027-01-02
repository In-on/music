// 撮影用の時計。ゲームより先に読み込み、音・待ち時間・乱数を、1コマずつ進む時計に合わせる
(() => {
  const F = window.FILM = { now: 0, on: false, jobs: [], seconds: 130 }, set = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window); let id = 1e8, seed = 20270102;
  window.setTimeout = (f, ms = 0, ...a) => { if (!F.on) return set(f, ms, ...a); F.jobs.push({ id: ++id, at: F.now + ms / 1000, f: () => f(...a) }); return id; };
  window.clearTimeout = (k) => { if (k > 1e8) F.jobs = F.jobs.filter((j) => j.id !== k); else clear(k); };
  F.tick = () => { for (let n = 0; n < 5000; n++) { const j = F.jobs.filter((q) => q.at <= F.now + 1e-6).sort((a, b) => a.at - b.at)[0]; if (!j) return; F.jobs.splice(F.jobs.indexOf(j), 1); j.f(); } };
  F.real = (ms) => new Promise((ok) => set(ok, ms));
  F.seed = (s) => { seed = s; }; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // 音はその場で鳴らさず、全部を1本の録音へ書きこむ
  const Off = window.OfflineAudioContext, made = [];
  window.AudioContext = window.webkitAudioContext = function () { const c = new Off(2, 48000 * F.seconds, 48000); for (const [k, g] of [['currentTime', () => F.now], ['state', () => 'running']]) Object.defineProperty(c, k, { get: g }); c.resume = c.suspend = c.close = async () => {}; made.push(c); F.ctx = c; return c; };
  for (const P of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) for (const k of ['start', 'stop']) { const own = P[k]; P[k] = function (when = 0, ...a) { return own.call(this, Math.max(when, F.now), ...a); }; }
  const v = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value'); Object.defineProperty(AudioParam.prototype, 'value', { get: v.get, set(x) { if (F.now > 0) this.setValueAtTime(x, F.now); else v.set.call(this, x); } });
  // 文字などの飾りの動きも、同じ時計で進める
  const seen = new Map(); F.css = () => { for (const a of document.getAnimations()) { if (!seen.has(a)) { a.pause(); seen.set(a, F.now); } a.currentTime = (F.now - seen.get(a)) * 1000; } };
  F.wav = async () => {
    const b = await F.ctx.startRendering(), n = Math.ceil(F.now * 48000), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(n * 2); let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i]));
    const k = .89 / Math.max(top, .01), fade = 48000 * 1.2; for (let i = 0; i < n; i++) { const g = k * Math.min(1, (n - i) / fade) * 32767; o[i * 2] = L[i] * g; o[i * 2 + 1] = R[i] * g; }
    F.pcm = new Uint8Array(o.buffer); return { bytes: F.pcm.length, top };
  };
  F.part = (i, size) => { let s = ''; const p = F.pcm.subarray(i, i + size); for (let k = 0; k < p.length; k += 8192) s += String.fromCharCode(...p.subarray(k, k + 8192)); return btoa(s); };
})();
