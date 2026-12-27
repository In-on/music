// 採点: 「聴く」で流れるお手本に、間の取り方・速さ・速さのゆれがどれだけ近いかで点を付ける
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** 自動演奏で、まとまり i を鳴らしてから次を鳴らすまでの秒数 */
export const pace = (dream) => dream.groups.slice(1).map((g, i) => (g.t - dream.groups[i].t) * dream.base(dream.groups[i].t));
/** 差 x が free までなら満点の1、そこから span 広がると0 */
const near = (x, free, span) => clamp(1 - Math.max(0, x - free) / span, 0, 1);

// お手本への近さ(0〜1)から、出す点(0〜100)へ。ふつうに弾けていれば80点を超え、100点はお手本とほぼ同じときだけ
const CURVE = [[0, 10], [.15, 50], [.35, 80], [.7, 90], [.88, 95], [1, 100]];
const grade = (x) => { const i = Math.max(1, CURVE.findIndex(([a]) => a >= x)), [a, p] = CURVE[i - 1], [b, q] = CURVE[i]; return p + (q - p) * (x - a) / (b - a); };

export class Score {
  /** want はお手本(自動演奏)の、押してから次を押すまでの秒数の一覧 */
  constructor(want) {
    this.want = want;
    this.slip = .015 + .035 * clamp(1 - mean(want) / .34, 0, .4);      // 次々に押す速い曲では、同じ指のぶれが大きく響くので、数えないずれ(秒)を少し広げる
    this.tempo = 1;              // お手本に対する、弾く人のいまの速さ。大きいほどゆっくり
    this.i = -1;                 // 最後に押したまとまり
    this.breaks = 0;
    this.hits = [];              // 1回ごとの、お手本の間への近さ(0〜1)
    this.got = [];
  }

  /** ほかの画面へ移っていた間は、途切れに数えない */
  rest() { this.last = null; }

  /** 次のまとまりを at 秒に押した */
  tap(at) {
    const i = this.i++, before = this.last ?? at - (this.want[i] ?? 0) * this.tempo;    // 休んだあとの1回目は、間を数えない
    this.last = at;
    if (i < 0 || i >= this.want.length) return;
    const got = Math.max(at - before, .001), goal = this.want[i] * this.tempo;
    this.got.push(got);
    // 指で押すときに必ず出る小さなずれ(ふつうは0.015秒と、間の長さの3%)は、ずれに数えない
    this.hits.push(near(Math.max(0, Math.abs(got - goal) - this.slip) / goal, .03, .3));
    // 途切れ: お手本の2倍より長く、しかも0.6秒以上あいた
    if (got > goal * 2 && got - goal > .6) this.breaks++;
    else this.tempo = clamp(this.tempo * Math.exp(clamp(Math.log(got / goal), -.6, .6) * (i < 4 ? .5 : .2)), .5, 2);   // 全体の速さの違いは、速度感の方で見る
  }

  /** 最後まで弾いたあとの点数。速度感 speed、表現力 feel、リズム感 rhythm、なめらかさ flow、安定感 steady は0〜100、total は最高100点。words は講評 */
  result() {
    const { got, want } = this, n = got.length || 1;
    const ratio = mean(got) / mean(want.slice(0, n)), speed = near(Math.abs(Math.log(ratio)), .025, 1);
    // お手本の3倍ほどの速さで押し続けるのは、でたらめな連打とみる
    const rhythm = clamp(mean(this.hits) / .98, 0, 1) * (.5 + .5 * speed) * clamp((ratio - .3) / .1, 0, 1);
    // 表現: 近くの6回ずつをならした速さのゆれが、お手本のゆれとどれだけ重なるか
    const around = (a, i) => mean(a.slice(Math.max(0, i - 3), i + 3));
    const apart = got.map((_, i) => clamp(Math.log(around(got, i) / around(want, i)), -1, 1)), mid = mean(apart);
    const drift = Math.sqrt(mean(apart.map((x) => (x - mid) ** 2)));
    const real = clamp(rhythm * 1.1, 0, 1) * (.35 + .65 * speed);      // でたらめな連打は、どの項目も高くしない
    const feel = near(drift, .025, .4) * real, flow = clamp(1 - this.breaks * .08, .2, 1) * real;
    // 曲を4つに分けて、いちばん崩れた所がどれだけ持ちこたえたか
    const part = Math.ceil(n / 4), steady = clamp(Math.min(...[0, 1, 2, 3].map((k) => this.hits.slice(k * part, (k + 1) * part)).filter((h) => h.length).map(mean), 1) / .97, 0, 1) * real;
    const total = Math.floor(grade(Math.min(1, rhythm * .3 + feel * .25 + speed * .2 + flow * .1 + steady * .15)) + 1e-6), pct = (x) => Math.round(grade(x));
    return { total, speed: pct(speed), feel: pct(feel), rhythm: pct(rhythm), flow: pct(flow), steady: pct(steady), breaks: this.breaks, words: words({ total, ratio, drift, rhythm, breaks: this.breaks, speed }) };
  }
}

/** お手本との違いから、音楽の講評を書く */
function words({ total, ratio, drift, rhythm, breaks, speed }) {
  const praise = total >= 95 ? 'ブラボー！お手本そのもののような、すばらしい演奏でした。' : total >= 88 ? 'お手本の流れをよくつかんだ、すてきな演奏でした。' : total >= 80 ? '曲の気持ちが伝わってくる演奏でした。' : '最後まで弾ききりました。';
  const tempo = speed > .95 ? 'お手本とほぼ同じ、心地よいテンポです。' : ratio < 1 ? (speed < .6 ? 'かなりの勢いで駆け抜けました。もっと落ち着いて弾くと、お手本に近づきます。' : 'お手本より少し速めです。ひと息つくと、旋律がもっと歌います。')
    : speed < .6 ? 'とてもゆっくりでした。もっと前へ進むと、お手本に近づきます。' : 'お手本より少しゆっくりです。もう少し前へ進んでみましょう。';
  const feel = breaks > 2 ? '音と音の間をつなげる意識で、さらに歌う演奏になります。' : rhythm < .7 ? '「聴く」で間の取り方を覚えると、リズムがもっとはっきりします。'
    : drift > .07 ? '速くなる所と、ためる所をお手本からまねると、表情が深まります。' : '速さのゆれまで、お手本の歌い方をよくとらえています。';
  return [praise, tempo, feel];
}

const KEPT = 'scores2';           // 採点の付け方を変えたら名前を変え、前の甘い点と混ざらないようにする
/** 曲ごとの最高点。この端末のブラウザに残す */
export class Best {
  constructor(store) {
    this.store = store;
    this.all = {};
    try { this.all = JSON.parse(store.getItem(KEPT)) ?? {}; } catch { /* 保存できない環境では、開いている間だけ */ }
  }

  get(title) { return Number.isFinite(this.all[title]) ? this.all[title] : null; }

  /** 記録を更新したら true */
  put(title, total) {
    if (total <= (this.get(title) ?? -1)) return false;
    this.all[title] = total;
    try { this.store.setItem(KEPT, JSON.stringify(this.all)); } catch { /* 同上 */ }
    return true;
  }
}
