// 採点: 押した間隔を、お手本(自動演奏)の間隔と比べる
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** お手本で、まとまり i を鳴らしてから次を鳴らすまでの秒数 */
export const pace = (dream) => dream.groups.slice(1).map((g, i) => (g.t - dream.groups[i].t) * dream.base(dream.groups[i].t));

export class Score {
  /** want はお手本の間隔(秒)の一覧 */
  constructor(want) {
    this.want = want;
    this.i = -1;                 // 最後に押したまとまり
    this.tempo = 1;              // お手本に対する、いまの間隔の倍率
    this.sum = this.breaks = 0;
    this.got = this.model = 0;
  }

  /** 次のまとまりを at 秒に押した。戻り値は、お手本より 'fast' 'good' 'slow' 'break' のどれか */
  tap(at) {
    const before = this.last, want = this.want[this.i++];
    this.last = at;
    if (want === undefined) return 'good';
    const got = Math.max(at - before, .001), near = want * this.tempo;
    // 途切れ: 次の音までが、流れの1.7倍より長く、しかも0.25秒以上遅れた
    const cut = got > near * 1.7 && got - near > .25;
    const off = Math.log(got / near);
    // 指のわずかなずれ(0.015秒)は、ずれに数えない
    const miss = Math.max(0, Math.abs(got - near) - .015) / near;
    this.sum += clamp(1 - Math.max(0, miss - .02) / .5, 0, 1);
    if (cut) this.breaks++;
    this.got += Math.min(got, want * 2);
    this.model += want;
    // 少しずつ速さが変わるのは表現として認めるが、お手本から大きく離れた速さにはついて行かない
    if (!cut) this.tempo = clamp(this.tempo * Math.exp(clamp(off, -.5, .5) * .3), .75, 1.35);
    return cut ? 'break' : miss < .16 ? 'good' : off < 0 ? 'fast' : 'slow';
  }

  /** 最後まで弾いたあとの点数。rhythm、flow、speed は0〜100、total は最高100点 */
  result() {
    const n = this.want.length || 1, rhythm = this.sum / n;
    const speed = clamp(1 - Math.max(0, Math.abs(Math.log(this.got / (this.model || 1))) - .05) / .45, 0, 1);
    // でたらめに連打しただけでは「つながり」も入らないようにする
    const flow = clamp(1 - this.breaks * .1, 0, 1) * clamp(rhythm * 2, 0, 1);
    const pct = (x) => Math.round(x * 100);
    return { total: Math.floor(100 * (rhythm * .5 + flow * .3 + speed * .2) + 1e-6), rhythm: pct(rhythm), flow: pct(flow), speed: pct(speed), breaks: this.breaks };
  }
}

/** 曲ごとの最高点。この端末のブラウザに残す */
export class Best {
  constructor(store) {
    this.store = store;
    this.all = {};
    try { this.all = JSON.parse(store.getItem('scores')) ?? {}; } catch { /* 保存できない環境では、開いている間だけ */ }
  }

  get(title) { return Number.isFinite(this.all[title]) ? this.all[title] : null; }

  /** 記録を更新したら true */
  put(title, total) {
    if (total <= (this.get(title) ?? -1)) return false;
    this.all[title] = total;
    try { this.store.setItem('scores', JSON.stringify(this.all)); } catch { /* 同上 */ }
    return true;
  }
}
