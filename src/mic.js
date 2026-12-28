// マイクで録音する。音はこの端末の中だけで使い、どこにも送らない
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process([[x]]) { if (x) this.port.postMessage(x.slice()); return true; }
});`;

export class Mic {
  /** onLevel(音の大きさ 0〜1, 秒数, その瞬間の音) を録音中に呼ぶ。onLost は途中でマイクが使えなくなったとき */
  constructor({ onLevel = () => {}, onLost = () => {} } = {}) { this.onLevel = onLevel; this.onLost = onLost; this.on = false; }

  /** 録音を始める。使えないときは、画面に出す文を投げる */
  async start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new Error('このブラウザでは録音できません。SafariかChromeで開いてください');
    this.on = true;
    const turn = this.turn = {}, gone = () => this.turn !== turn;
    // iPhoneでは、鳴らすだけの設定のままだとマイクが使えない
    if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
    try {
      const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
      ctx.resume()?.catch?.(() => {});
      // 通話用の加工は音楽をこわすので、全部切る
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      if (gone()) { stream.getTracks().forEach((t) => t.stop()); return false; }
      this.stream = stream;
      await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
      if (gone()) return false;
      this.rate = ctx.sampleRate;
      this.parts = [];
      this.count = 0;
      const tap = this.tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 1 }), mute = ctx.createGain();
      mute.gain.value = 0;
      let top = 0, n = 0;
      tap.port.onmessage = ({ data }) => {
        if (gone()) return;
        this.parts.push(data);
        this.count += data.length;
        for (const v of data) top = Math.max(top, Math.abs(v));
        if ((n += data.length) > this.rate / 15) { this.onLevel(top, this.count / this.rate); top = n = 0; }
      };
      ctx.createMediaStreamSource(stream).connect(tap).connect(mute).connect(ctx.destination);
      for (const t of stream.getTracks()) t.addEventListener('ended', () => { if (!gone()) this.onLost(); });
      // 録音中に画面が消えると、録音も止まってしまう
      navigator.wakeLock?.request('screen').then((l) => { if (gone()) l.release(); else this.lock = l; }).catch(() => {});
      return true;
    } catch (e) {
      if (gone()) return false;
      this.stop();
      throw new Error({
        NotAllowedError: 'マイクが許可されていません。ブラウザの設定でこのページのマイクを許可してから、もう一度押してください',
        NotFoundError: 'マイクが見つかりません',
        NotReadableError: 'ほかのアプリがマイクを使っています。閉じてから、もう一度押してください',
      }[e.name] ?? '録音を始められませんでした。もう一度押してください');
    }
  }

  /** 録音を止めて、{x: 音, rate} を返す */
  stop() {
    this.turn = null;
    this.on = false;
    const x = new Float32Array(this.count ?? 0);
    let at = 0;
    for (const p of this.parts ?? []) { x.set(p, at); at += p.length; }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.lock?.release().catch(() => {});
    this.ctx?.close?.()?.catch?.(() => {});
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    this.parts = this.stream = this.ctx = this.tap = this.lock = null;
    this.count = 0;
    return { x, rate: this.rate };
  }
}
