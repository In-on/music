import { beatAt, bend } from './express.js';

// 妄想モード。どのボタンを押しても、楽譜どおりの音で曲が進む
/**
 * 1回押すごとに鳴らすまとまりに分ける。notes は {t, midi, dur, vel}(t と dur は拍)。
 * tap 拍ごとに区切り、その中の細かい音は、押す速さに合わせて自動で続ける
 */
export function groupNotes(notes, tap) {
  const out = [];
  let key = null;
  for (const n of [...notes].sort((a, b) => a.t - b.t || a.midi - b.midi)) {
    const k = Math.floor(n.t / tap + 0.12);     // 拍の直前の装飾音は、次のまとまりに入れる
    if (k !== key) { out.push({ t: n.t, notes: [] }); key = k; }
    out.at(-1).notes.push(n);
  }
  return out;
}

/** 「聴く」で、選んでから最初の音が鳴るまでの秒数。ピアニストが手を運んで構える時間 */
export const LEAD = 2;

export class Dream {
  /** on: { now() 音の時計(秒), strike(midi, vel, いつ) → {release(いつ), cancel()}, show(何番目, 全部で), tapped() 押されて進んだ, end(最後まで行ったか) } */
  constructor(on) { this.on = on; this.song = null; }

  start(song, listen) {
    this.stop();
    this.song = song;
    this.listen = listen;
    this.groups = groupNotes(song.notes, song.tap);
    this.at = 0;
    this.rate = 1;                // 元の速さに対する1拍の長さ。押す速さに合わせて変わる
    this.last = null;
    this.held = [];               // 鳴っている音 {end: 終わる拍, voice}
    this.wait = [];               // このまとまりの、まだ鳴っていない音
    this.on.show(0, this.groups.length);
    if (listen) { this.due = this.on.now() + LEAD; this.auto(); }
  }

  stop() {
    if (!this.song) return;
    clearTimeout(this.timer);
    const now = this.on.now();
    for (const w of this.wait) if (w.at > now) w.voice.cancel();
    for (const h of this.held) h.voice.release(now);
    this.song = null;
    this.on.end(false);
  }

  /** 弾いている途中でほかの画面へ移った。鳴っている音を止め、次に押されたら続きから弾く */
  rest() {
    if (!this.song || this.at >= this.groups.length) return;
    const now = this.on.now();
    for (const w of this.wait) if (w.at > now) w.voice.cancel();
    for (const h of this.held) h.voice.release(now);
    this.held = [];
    this.wait = [];
    this.last = null;
  }

  /** その拍での、元の速さの1拍の秒数。tempo は途中で速さが変わる曲の [拍, 速さ]。人の演奏から測った曲(played)は、その間の取り方のまま */
  base(t) {
    if (this.song.played && t < (this.song.played.until ?? Infinity) - .01) return beatAt(this.song.played.clock, t);
    let { bpm } = this.song;
    for (const [at, b] of this.song.tempo ?? []) if (t >= at - 0.2) bpm = b;
    return 60 / (bpm * bend(this.song, t));
  }

  /** ボタンが押された */
  tap() {
    if (!this.song || this.listen) return;
    this.advance(this.on.now());
    this.on.tapped?.();
  }

  advance(now) {
    const { groups } = this, g = groups[this.at];
    if (!g) return;
    if (this.last !== null && !this.listen) {
      // 押した間隔から速さを読む。長く止まったときは、元の速さのまま待つ
      const before = groups[this.at - 1].t, rate = (now - this.last) / ((g.t - before) * this.base(before));
      if (rate < 2.4) this.rate += (Math.max(0.5, Math.min(1.9, rate)) - this.rate) * 0.55;
      // 早めに押されたら、残りの細かい音を飛ばさずすぐ鳴らす
      for (const w of this.wait) if (w.at > now + 0.001) {
        w.voice.cancel();
        const voice = this.on.strike(w.n.midi, w.n.vel * 0.8, now);
        const h = this.held.find((x) => x.voice === w.voice);
        if (h) h.voice = voice;
        else voice.release(now + Math.max(0.06, w.n.dur * this.base(w.n.t) * this.rate));   // すぐ終わる短い音
      }
    }
    this.last = now;
    const spb = this.base(g.t) * this.rate;
    const next = groups[this.at + 1], until = next ? next.t : Infinity;
    // 楽譜の長さが終わった音を止める。ゆっくり押しても、次を押すまでは響かせておく
    this.held = this.held.filter((h) => {
      if (h.end > g.t + 0.02) return true;
      h.voice.release(now);
      return false;
    });
    this.wait = [];
    const lead = Math.max(...g.notes.filter((n) => n.t < g.t + .01).map((n) => n.midi));
    for (const n of g.notes) {
      // 自分で押したときは、旋律の音を押した瞬間に鳴らす。和音をほどくずれも、遅れに聞こえない長さまで
      const late = this.listen ? n.late ?? 0 : n.t < g.t + .01 && n.midi === lead ? 0 : Math.min(n.late ?? 0, .008);
      const at = now + (n.t - g.t) * spb + late, end = n.t + n.dur;
      // 同じ鍵を打ち直すときは、前の音を止める
      this.held = this.held.filter((h) => { if (h.midi !== n.midi) return true; h.voice.release(at); return false; });
      const voice = this.on.strike(n.midi, n.vel, at);
      this.wait.push({ n, at, voice });
      if (end < until - 0.02) voice.release(Math.max(at + .03, now + (end - g.t) * spb));
      else this.held.push({ midi: n.midi, end, voice });
    }
    this.at++;
    this.on.show(this.at, groups.length);
    if (next) return;
    const left = Math.max(...g.notes.map((n) => n.t + n.dur)) - g.t;
    this.listen = true;           // 最後の音が消えるまでは、もう進まない
    this.timer = setTimeout(() => {
      for (const h of this.held) h.voice.release(this.on.now());
      this.song = null;
      this.on.end(true);
    }, (now - this.on.now() + left * spb) * 1000);
  }

  /** 自動演奏。画面の描画で遅れないよう、少し先の時刻を指定して鳴らす */
  auto() {
    const g = this.groups[this.at];
    if (!this.song || !g) return;
    const ahead = this.due - this.on.now() - 0.12;
    if (ahead > 0) { this.timer = setTimeout(() => this.auto(), ahead * 1000); return; }
    this.advance(Math.max(this.due, this.on.now()));
    const next = this.groups[this.at];
    if (!next) return;
    this.due += (next.t - g.t) * this.base(g.t);
    this.auto();
  }
}
