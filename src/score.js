// 採点: 決まった速さに合わせるのではなく、弾いた人自身の流れを聴いて、音楽として点を付ける
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** 自動演奏で、まとまり i を鳴らしてから次を鳴らすまでの秒数 */
export const pace = (dream) => dream.groups.slice(1).map((g, i) => (g.t - dream.groups[i].t) * dream.base(dream.groups[i].t));
/** 楽譜での、まとまりと次のまとまりの間の拍 */
export const gaps = (dream) => dream.groups.slice(1).map((g, i) => g.t - dream.groups[i].t);

export class Score {
  /** want は自動演奏の間隔(秒)、beats は楽譜の間隔(拍)の一覧 */
  constructor(want, beats) {
    this.beats = beats;
    this.want = want;
    // 間の取り方は2通り認める: 自動演奏のようにゆらす、または一定の速さで弾く
    const even = mean(want) / mean(beats);
    this.ways = [{ gaps: want, tempo: 1 }, { gaps: beats.map((b) => b * even), tempo: 1 }];
    this.i = -1;                 // 最後に押したまとまり
    this.breaks = 0;
    this.hits = [];              // 1回ごとの、流れへの乗り方(0〜1)
    this.got = [];
  }

  /** ほかの画面へ移っていた間は、途切れに数えない */
  rest() { this.last = null; }

  /** 次のまとまりを at 秒に押した */
  tap(at) {
    const i = this.i++, before = this.last ?? at - (this.want[i] ?? 0) * this.ways[0].tempo;    // 休んだあとの1回目は、間を数えない
    this.last = at;
    if (i < 0 || i >= this.want.length) return;
    const got = Math.max(at - before, .001);
    this.got.push(got);
    let miss = Infinity, cut = true;
    for (const way of this.ways) {
      const near = way.gaps[i] * way.tempo, off = Math.log(got / near);
      miss = Math.min(miss, Math.max(0, Math.abs(got - near) - .02) / near);
      // 途切れ: 流れの2倍より長く、しかも0.6秒以上あいた
      const hole = got > near * 2 && got - near > .6;
      if (!hole) {
        cut = false;
        way.tempo = clamp(way.tempo * Math.exp(clamp(off, -.6, .6) * (i < 4 ? .7 : .35)), .3, 3);   // 弾く人の速さについて行く
      }
    }
    this.hits.push(clamp(1 - Math.max(0, miss - .1) / .6, 0, 1));
    if (cut) this.breaks++;
  }

  /** 最後まで弾いたあとの点数。速度感 speed、表現力 feel、リズム感 rhythm、なめらかさ flow、安定感 steady は0〜100、total は最高100点。words は講評 */
  result() {
    const { got, beats, want } = this, n = got.length || 1, rhythm = mean(this.hits);
    // 全体の速さは自由。極端に速い・遅いときだけ下がる
    const ratio = mean(got) / mean(want.slice(0, n)), far = Math.abs(Math.log(ratio));
    const speed = clamp(1 - Math.max(0, far - .4) / 1.1, 0, 1);
    // 速さの波: 近くの6回ずつをならした速さが、どれだけ豊かに動いたか
    const quick = got.map((_, i) => { const a = Math.max(0, i - 3), b = i + 3; return Math.log(mean(beats.slice(a, b)) / mean(got.slice(a, b).map((x) => Math.min(x, 3)))); });
    const mid = mean(quick), wave = Math.sqrt(mean(quick.map((q) => (q - mid) ** 2)));
    const third = Math.max(1, Math.floor(n / 3)), push = mean(quick.slice(-third)) - mean(quick.slice(0, third));
    const real = clamp(rhythm * 1.4, 0, 1) * speed;                     // でたらめな連打は、どの項目も高くしない
    const feel = (.86 + .14 * clamp(wave / .09, 0, 1)) * real, flow = clamp(1 - this.breaks * .05, .3, 1) * real;
    // 曲を4つに分けて、いちばん崩れた所がどれだけ持ちこたえたか
    const part = Math.ceil(n / 4), steady = Math.min(1, .1 + Math.min(...[0, 1, 2, 3].map((k) => mean(this.hits.slice(k * part, (k + 1) * part))).filter(Boolean), 1)) * real;
    const total = Math.floor(100 * (rhythm * .25 + feel * .25 + speed * .15 + flow * .2 + steady * .15) + 1e-6), pct = (x) => Math.round(x * 100);
    return { total, speed: pct(speed), feel: pct(feel), rhythm: pct(rhythm), flow: pct(flow), steady: pct(steady), breaks: this.breaks, words: words({ total, ratio, wave, push, rhythm, breaks: this.breaks, speed }) };
  }
}

/** 弾き方の特徴から、音楽の講評を書く */
function words({ total, ratio, wave, push, rhythm, breaks, speed }) {
  const praise = total >= 95 ? 'ブラボー！客席を引き込む、すばらしい演奏でした。' : total >= 85 ? '音楽の流れがよく伝わる、すてきな演奏でした。' : total >= 70 ? '曲の気持ちが伝わってくる演奏でした。' : '最後まで弾ききりました。';
  const tempo = speed < .7 ? (ratio < 1 ? 'かなりの勢いで駆け抜けました。少し息をつくと、旋律がもっと歌います。' : 'とてもゆっくり。もう少し前へ進むと、流れが生まれます。')
    : push > .15 && wave < .35 ? '後半へ向けて前に進む勢いがあります。' : ratio < .85 ? '軽やかで、生き生きとしたテンポです。' : ratio > 1.2 ? 'ゆったりとしたテンポで、音の余韻を味わえます。' : '自然で心地よいテンポです。';
  const feel = breaks > 3 ? '音と音の間をつなげる意識で、さらに歌う演奏になります。' : rhythm < .6 ? '拍を心の中で感じると、表情がもっとはっきりします。'
    : wave > .09 ? '速さのゆれが豊かで、歌うような表現でした。' : 'まっすぐで端正な表現でした。フレーズの終わりで少しためると、さらに深まります。';
  return [praise, tempo, feel];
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
