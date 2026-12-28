/** 曲のお手本。次に押すボタンを光らせる。play は正しく押すまで待ち、listen は自動で弾く */
export class Guide {
  /** on: { show(今の音[], 次の音[], 何番目, 全部で), press(音, 強さ), release(音), end(最後まで行ったか) } */
  constructor(on) { this.on = on; this.song = null; }

  start(song, listen) {
    this.stop();
    this.song = song;
    this.listen = listen;
    this.at = -1;
    if (listen) { this.due = performance.now() + 900; this.next(false); this.timer = setTimeout(() => this.auto(), 900); } else this.next();
  }

  stop() {
    if (!this.song) return;
    clearTimeout(this.timer);
    clearTimeout(this.cut);
    this.hush();
    this.song = null;
    this.on.end(false);
  }

  next() {
    this.at++;
    const { steps } = this.song;
    if (this.at >= steps.length) {
      this.song = null;
      this.on.end(true);
      return;
    }
    this.left = new Set(steps[this.at].notes);
    this.show();
  }

  show() {
    const { steps } = this.song;
    this.on.show([...this.left], steps[this.at + 1]?.notes ?? [], this.at, steps.length);
  }

  /** 利用者がボタンを押した。和音は全部押したら次へ進む(押す順番は自由) */
  hit(n) {
    if (!this.song || this.listen || !this.left.delete(n)) return;
    if (this.left.size) this.show(); else this.next();
  }

  hush() { for (const n of this.held ?? []) this.on.release(n); this.held = []; }

  auto() {
    this.hush();
    const { steps, bpm } = this.song;
    const s = steps[this.at];
    this.held = s.notes;
    // 旋律(いちばん高い音)を立たせ、低音は控えめに。拍ごとに少し揺らして機械っぽさを減らす
    const top = s.lead ?? Math.max(...s.notes);
    for (const n of s.notes) this.on.press(n, (n === top ? 1 : .62) * (.94 + Math.random() * .1));
    this.due += s.beats * 60000 / bpm;       // 遅れがたまらないよう、予定の時刻から数える
    const wait = this.due - performance.now();
    // 次の音まで休みがあるときは、音の長さで離す
    clearTimeout(this.cut);
    if (s.hold < s.beats) this.cut = setTimeout(() => this.hush(), Math.max(20, wait - (s.beats - s.hold) * 60000 / bpm));
    this.timer = setTimeout(() => {
      this.hush();
      this.next();
      if (this.song) this.timer = setTimeout(() => this.auto(), Math.max(0, this.due - performance.now()));
    }, Math.max(20, wait - Math.min(60, wait * .25)));   // 少し早く離し、次のボタンを先に光らせる
  }
}
