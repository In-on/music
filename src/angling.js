// 釣りの決まりごとと、釣った魚の記録。画面や three.js には頼らない(tests/fishing.mjs で確かめる)

/** 釣れる魚。cm は大きさの幅。big から上は大物。rare はレア度で、引き合いの難しさ(LEVELS)が決まる */
export const FISH = [
  { id: 'trout', name: 'ニジマス', rare: 1, cm: [18, 52], big: 42, image: 'fish/kit/nijimasu.webp', place: '妄想の湖と川',
    text: '体の横の、虹のような赤い帯が目印。きれいで冷たい水が好き。海へ下って、大きく育って帰ってくるものもいる。' },
  { id: 'koi_showa', name: 'ニシキゴイ 赤黒', rare: 1, cm: [50, 60], big: 57, image: 'fish/kit/koi_showa.webp', place: '川',
    text: '昭和三色とよばれる品種。黒い体に、赤と白のもよう。昭和のはじめに、新潟で生まれた。' },
  { id: 'koi_ogon', name: 'ニシキゴイ 金色', rare: 1, cm: [50, 60], big: 57, image: 'fish/kit/koi_ogon.webp', place: '川',
    text: '全身が金色にかがやくニシキゴイ。人になれやすく、手からえさを食べることもある。' },
  { id: 'ginbuna', name: 'フナ', rare: 1, cm: [15, 25], big: 22, image: 'fish/kit/ginbuna.webp', place: '川',
    text: '川や池でおなじみの魚。これは銀色のギンブナ。ほとんどがメスで、メスだけでもふえることができる。' },
  { id: 'yaritanago', name: 'ヤリタナゴ', rare: 1, cm: [7, 10], big: 9.1, image: 'fish/kit/yaritanago.webp', place: '川',
    text: '生きた二枚貝の中に、卵を産む。春になると、オスのひれのふちが赤くそまる。' },
  { id: 'baratanago', name: 'バラタナゴ', rare: 1, cm: [5, 7], big: 6.4, image: 'fish/kit/baratanago.webp', place: '川',
    text: 'バラ色にかがやく、ひし形の小さな魚。正しくはタイリクバラタナゴ。大陸から来て、日本の川や池に広がった。' },
  { id: 'oikawa_male2', name: 'オイカワ', rare: 1, cm: [12, 15], big: 14.1, image: 'fish/kit/oikawa_male2.webp', place: '川',
    text: '夏になると、オスは青緑とオレンジのはでな色になる。浅い流れを、すばやく泳ぐ。' },
  { id: 'yamame', name: 'ヤマメ', rare: 1, cm: [15, 22], big: 19.9, image: 'fish/kit/yamame.webp', place: '川',
    text: 'きれいで冷たい流れにすむ、渓流の女王。体の横のだ円のもようは、パーマークとよばれる。' },
  { id: 'iwana', name: 'イワナ', rare: 1, cm: [20, 35], big: 30.5, image: 'fish/kit/iwana.webp', place: '川',
    text: '川のいちばん上流にすむ魚。背中の白い点が目印で、雨の日には地面をはって動くこともある。' },
  { id: 'blackbass', name: 'ブラックバス', rare: 1, cm: [30, 40], big: 37, image: 'fish/kit/blackbass.webp', place: '川',
    text: '大きな口で、小魚もザリガニもひと飲み。北アメリカの生まれで、引きが強い。' },
  { id: 'bluegill', name: 'ブルーギル', rare: 1, cm: [15, 20], big: 18.5, image: 'fish/kit/bluegill.webp', place: '川',
    text: 'えらぶたのはしが、青黒いのが名前のもと。オスは川底に丸い巣を作り、卵を守る。' },
  // ここから下は Fish Kit の魚(shoal.js)。id は、模型の名前と同じ
  { id: 'neontetra', name: 'ネオンテトラ', rare: 1, cm: [3, 4], big: 3.7, image: 'fish/kit/neontetra.webp', place: '妄想の湖',
    text: '青く光る線と、おなかの赤が目印。暗い水の中でもよく目立ち、仲間とはぐれないのに役立つといわれる。アマゾンの生まれ。' },
  { id: 'penguintetra', name: 'ペンギンテトラ', rare: 1, cm: [5, 6], big: 5.7, image: 'fish/kit/penguintetra.webp', place: '妄想の湖',
    text: '体の横から尾びれの下まで、黒い線が続く。頭を少し上げて、ななめに泳ぐのがくせ。' },
  { id: 'congotetra', name: 'コンゴテトラ', rare: 1, cm: [7, 8], big: 7.7, image: 'fish/kit/congotetra.webp', place: '妄想の湖',
    text: 'アフリカのコンゴ川の生まれ。うろこが虹色に光り、オスは尾びれの先が長くのびる。' },
  { id: 'glowlight', name: 'グローライトテトラ', rare: 1, cm: [3, 4], big: 3.7, image: 'fish/kit/glowlight.webp', place: '妄想の湖',
    text: '体の横に、灯りのようなオレンジ色の線が通る。おとなしく、群れで泳ぐのが好き。' },
  { id: 'piranha', name: 'ピラニア', rare: 1, cm: [20, 30], big: 27, image: 'fish/kit/piranha.webp', place: '妄想の湖',
    text: 'するどい歯で知られる、赤いおなかの魚。本当は臆病で、群れになって身を守っている。' },
  { id: 'goldarowana', name: 'アロワナ 金色', rare: 1, cm: [50, 70], big: 64, image: 'fish/kit/arowana_gold.webp', place: '妄想の湖',
    text: '大きなうろこが金色にかがやく、古代魚のなかま。水面から飛びはねて虫をとる。オスが口の中で、卵と子どもを守る。' },
  { id: 'wakin', name: '金魚', rare: 1, cm: [12, 20], big: 17.6, image: 'fish/kit/wakin.webp', place: '妄想の湖',
    text: 'いちばんなじみのある金魚で、和金ともよばれる。先祖はフナ。じょうぶで、およぐのも速い。' },
  { id: 'comet', name: 'コメット', rare: 1, cm: [15, 20], big: 18.5, image: 'fish/kit/comet.webp', place: '妄想の湖',
    text: '長くのびた尾びれが、ほうき星のよう。琉金の中からアメリカで生まれた、泳ぎの速い金魚。' },
  { id: 'ryukin', name: '琉金', rare: 1, cm: [12, 18], big: 16.2, image: 'fish/kit/ryukin.webp', place: '妄想の湖',
    text: '丸い体と、ひらひらの長い尾びれ。むかし、琉球を通って日本に来たので、この名前。' },
  { id: 'oranda', name: 'オランダシシガシラ', rare: 1, cm: [14, 18], big: 16.8, image: 'fish/kit/oranda.webp', place: '妄想の湖',
    text: '頭に、獅子のたてがみのようなこぶが育つ。名前にオランダとあるけれど、生まれは中国といわれる。' },
  { id: 'ranchu', name: 'ランチュウ', rare: 1, cm: [10, 15], big: 13.5, image: 'fish/kit/ranchu.webp', place: '妄想の湖',
    text: '背びれがなく、ころんと丸い体。金魚の王様ともよばれ、上からながめて楽しむ。' },
  { id: 'kakurekumanomi', name: 'カクレクマノミ', rare: 1, cm: [7, 10], big: 9.1, image: 'fish/kit/kakurekumanomi.webp', place: '妄想の湖と海',
    text: 'オレンジに白い帯が3本。毒のあるイソギンチャクの中を、すみかにしてくらす。' },
  { id: 'debasuzume', name: 'デバスズメダイ', rare: 1, cm: [6, 8], big: 7.4, image: 'fish/kit/debasuzume.webp', place: '妄想の湖と海',
    text: '青緑にかがやく小さな魚。枝のようなサンゴのまわりに群れ、おどろくと一度にかくれる。' },
  { id: 'hatatate', name: 'ハタタテハゼ', rare: 1, cm: [6, 8], big: 7.4, image: 'fish/kit/hatatate.webp', place: '妄想の湖と海',
    text: '背びれの先が、旗のように長くのびる。海の底の近くにふわふわ浮かび、あぶないと穴へ逃げこむ。' },
  { id: 'rurisuzume', name: 'ルリスズメダイ', rare: 1, cm: [5, 8], big: 7.1, image: 'fish/kit/rurisuzume.webp', place: '妄想の湖と海',
    text: '目のさめるような青い魚。色素ではなく、光のはね返り方で青く見えている。' },
  { id: 'royalgramma', name: 'ロイヤルグラマ', rare: 1, cm: [6, 8], big: 7.4, image: 'fish/kit/royalgramma.webp', place: '妄想の湖と海',
    text: '前は紫、うしろは黄色。カリブ海の岩かげで、おなかを岩に向けて、さかさまに泳ぐこともある。' },
  { id: 'akanehanagoi', name: 'アカネハナゴイ', rare: 1, cm: [8, 10], big: 9.4, image: 'fish/kit/akanehanagoi.webp', place: '妄想の湖と海',
    text: '夕焼けのような色の魚。生まれたときはメスで、群れの中の1匹がオスに変わる。' },
  { id: 'tatejima', name: 'タテジマキンチャクダイ', rare: 1, cm: [25, 40], big: 35.5, image: 'fish/kit/tatejima.webp', place: '妄想の湖と海',
    text: '黄色と青のしまもようが美しい。子どものころは、うずまきもようで、まるで別の魚に見える。' },
  { id: 'togecho', name: 'トゲチョウチョウウオ', rare: 1, cm: [15, 20], big: 18.5, image: 'fish/kit/togecho.webp', place: '妄想の湖と海',
    text: '背びれのうしろが、糸のように長くのびる。大人になると、2匹でよりそって泳ぐことが多い。' },
  { id: 'nanyouhagi', name: 'ナンヨウハギ', rare: 1, cm: [20, 30], big: 27, image: 'fish/kit/nanyouhagi.webp', place: '妄想の湖と海',
    text: 'あざやかな青に、黄色い尾びれ。尾のつけねに、身を守るするどいトゲをかくしている。' },
  { id: 'mongara', name: 'モンガラカワハギ', rare: 1, cm: [25, 35], big: 32, image: 'fish/kit/mongara.webp', place: '妄想の湖と海',
    text: 'おなかに大きな白い水玉もよう。じょうぶな歯で、貝やウニもかみくだく。' },
  { id: 'mebaru', name: 'メバル', rare: 1, cm: [17, 33], big: 28.2, image: 'fish/kit/mebaru.webp', place: '妄想の湖と海',
    text: '大きな目が名前のもと。春を告げる魚ともよばれ、岩場で少し上を向いて、えさを待つ。' },
  { id: 'seabass', name: 'スズキ', rare: 1, cm: [50, 95], big: 81.5, image: 'fish/kit/seabass.webp', place: '妄想の湖と海',
    text: '大きくなるにつれて、セイゴ、フッコ、スズキと名前が変わる。川をのぼってくることもある。' },
  { id: 'nodoguro', name: 'ノドグロ', rare: 1, cm: [20, 35], big: 30.5, image: 'fish/kit/nodoguro.webp', place: '妄想の湖と海',
    text: '口の奥が黒いので、この名前。本当の名前はアカムツ。あぶらがのった高級魚。' },
  { id: 'madai', name: 'マダイ', rare: 1, cm: [28, 90], big: 71.4, image: 'fish/kit/madai.webp', place: '妄想の湖と海',
    text: 'お祝いの席でおなじみの、桜色の魚。エビやカニを食べることで、体が赤くなる。' },
  { id: 'kurodai', name: 'クロダイ', rare: 1, cm: [28, 65], big: 53.9, image: 'fish/kit/kurodai.webp', place: '妄想の湖と海',
    text: 'チヌともよばれる。用心深いけれど食いしんぼうで、貝やカニ、海そうまで食べる。' },
  { id: 'kinmedai', name: 'キンメダイ', rare: 1, cm: [25, 40], big: 35.5, image: 'fish/kit/kinmedai.webp', place: '妄想の湖と海',
    text: '深い海にすみ、大きな目が金色に光る。わずかな光でも、よく見える目をしている。' },
  { id: 'shimaaji', name: 'シマアジ', rare: 1, cm: [30, 50], big: 44, image: 'fish/kit/shimaaji.webp', place: '妄想の湖と海',
    text: '体の横の黄色い線が目印。口がやわらかく、釣るとちぎれやすいので、釣り人泣かせの魚。' },
  { id: 'saba', name: 'サバ', rare: 1, cm: [20, 40], big: 34, image: 'fish/kit/saba.webp', place: '妄想の湖と海',
    text: '背中の波のようなもようは、水面のゆらめきにまぎれるため。いつも泳ぎ続けている。' },
  { id: 'buri', name: 'ブリ', rare: 1, cm: [40, 100], big: 82, image: 'fish/kit/buri.webp', place: '妄想の湖と海',
    text: 'ワカシ、イナダ、ワラサ、ブリと、名前が変わる出世魚。冬は、あぶらがのっておいしい。' },
  { id: 'kuromaguro', name: 'マグロ', rare: 1, cm: [70, 90], big: 84, image: 'fish/kit/kuromaguro.webp', place: '妄想の湖と海',
    text: '海を何千キロも旅するクロマグロ。止まると息ができないので、ねむる間も泳ぐ。' },
  { id: 'tatsunootoshigo', name: 'タツノオトシゴ', rare: 1, cm: [7, 10], big: 9.1, image: 'fish/kit/tatsunootoshigo.webp', place: '妄想の湖と海',
    text: 'これでも魚のなかま。海そうに尾を巻きつけてくらす。オスがおなかの袋で、卵を育てる。' },
  { id: 'kusafugu', name: 'フグ', rare: 1, cm: [10, 15], big: 13.5, image: 'fish/kit/kusafugu.webp', place: '妄想の湖と海',
    text: 'あぶないと水をのんで、まんまるにふくらむ。これはクサフグで、毒があるので食べられない。' },
  // ここから下は Squid & Shrimp Kit(guests.js)
  { id: 'aoriika', name: 'アオリイカ', rare: 1, cm: [25, 45], big: 39, image: 'fish/kit/aoriika.webp', place: '妄想の湖と海',
    text: '大きなひれを波うたせて泳ぐ、イカの王様。気分で体の色がころころ変わり、あぶないと墨をはいて、うしろへにげる。' },
  { id: 'akaebi', name: '赤エビ', rare: 1, cm: [2, 3], big: 2.8, image: 'fish/kit/akaebi.webp', place: '妄想の湖',
    text: '赤と白のしまがかわいい、とても小さなエビ。正しくはレッドビーシュリンプ。小さなはさみで、こけをつまんで食べる。' },
];

/** レア度ごとの、引き合いの難しさ。1つ目がいちばん簡単。レアな魚を足すときに、続きを書き足す。時間は秒
 * turn リールの針がひと回りする時間、gap 印どうしの、いちばん短い間、two ひと回りに丸が2つ出る割合(残りは1つ)、best/good ぴったり・まずまずと数えるずれ、
 * gain 合ったときに寄る量、loss のがしたときに一気に離れる量、drain 何もしなくても1秒に離れていく量 */
/** 引き合いの始まりの、魚の近さ。0 で逃げられ、1 で釣れる */
export const HALF = .5;
/** リールの右斜め下。押す親指にかくれて見えにくいので、丸は置かず、いつも同じ長押しにする(針の向き。0 が上、.25 が右、.5 が下) */
export const SIDE = [.22, .52];
export const LEVELS = [
  { turn: 3.2, gap: .62, two: .55, best: .12, good: .26, gain: [.066, .088], loss: .08, drain: .02 },
];
export const levelOf = (id) => LEVELS[Math.min(LEVELS.length, FISH.find((k) => k.id === id)?.rare ?? 1) - 1];

const between = (r, a, b) => a + (b - a) * r(), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** 釣りの流れ。idle 構え → charge ねらう → cast 投げる → wait 待つ → bite 食いついた → fight 引き合い → land 釣り上げ → show 見せる */
export class Angler {
  static CAST = .86; static BITE = 1.2; static LAND = .95; static LEAP = 1.15; static FULL = .62;
  constructor(tell = () => {}, rnd = Math.random) { this.tell = tell; this.rnd = rnd; this.reset(); }

  /** late: 魚の姿がまだ読み込めていない。その間は食いつかず、つつき始めるのを待つ */
  reset() { this.go('idle'); this.late = false; this.power = 0; this.pull = 0; this.strain = 0; this.wild = false; this.fish = null; this.holding = false; this.leap = 0; this.combo = 0; this.notes = []; this.now = null; this.wind = 0; }
  go(state) { this.state = state; this.t = 0; }

  press() {
    this.holding = true;
    const { state } = this;
    if (state === 'idle') { this.go('charge'); this.power = 0; this.tell('charge'); } else if (state === 'wait') {
      const early = this.nibbles > 0 && this.nibbled > 0;          // つついている間に上げると、逃げる
      this.go('idle'); this.tell(early ? 'early' : 'reel');
    } else if (state === 'bite') {
      const quick = this.t < .55;
      this.go('fight'); Object.assign(this, { pull: HALF, strain: .4, wild: false, turn: 2.6, combo: 0, hits: 0, leaps: 0, leap: 0, perfect: true, notes: [], now: null, wind: 0, full: 0, made: .5, lap: 0, level: levelOf(this.fish.id) }); this.plan(); this.tell('hook', quick);
    } else if (state === 'fight') this.strike();
  }
  release() {
    this.holding = false;
    if (this.state === 'fight' && this.now) this.let();
    if (this.state === 'charge') { if (this.t < .16) this.power = .4; this.go('cast'); this.tell('cast', this.power); }
  }
  /** 釣った魚を見終わって、もう一度かまえる */
  again() { if (this.state === 'show') this.reset(); }

  /** 大物が釣れたとき、王冠サイズになる確率 */
  static CROWN = .2;
  /** water は釣り場の名前。そこにすむ魚から選ぶ */
  static choose(rnd = Math.random, id = null, water = '') {
    const all = FISH.filter((k) => k.place.includes(water)), kind = FISH.find((k) => k.id === id) ?? all[Math.floor(rnd() * all.length)], [a, b] = kind.cm;
    const cm = Math.round((a + (b - a) * rnd() ** 1.6) * 10) / 10;
    return { id: kind.id, cm, crown: cm >= kind.big && rnd() < Angler.CROWN };
  }
  /** 大きさ 0〜1 */
  get heavy() { const [a, b] = FISH.find((k) => k.id === this.fish.id).cm; return (this.fish.cm - a) / (b - a); }
  update(dt) {
    this.t += dt;
    const { rnd } = this;
    if (this.state === 'charge') this.power = .5 - .5 * Math.cos(this.t * 2.5); else if (this.state === 'cast' && this.t >= Angler.CAST) {
      this.go('wait'); this.fish = Angler.choose(rnd, null, this.water); this.nibbles = 1 + Math.floor(rnd() * 3.4); this.nibbled = 0; this.next = between(rnd, 4.0, 7.5); this.tell('plop');
    } else if (this.state === 'wait' && this.t >= this.next) {
      if (this.late && !this.nibbled) { this.next = this.t + .4; return; }
      if (this.nibbled < this.nibbles) { this.nibbled++; this.next = this.t + between(rnd, .55, 1.5); this.tell('nibble'); } else { this.go('bite'); this.tell('bite'); }
    } else if (this.state === 'bite' && this.t >= Angler.BITE) { this.go('idle'); this.tell('miss'); } else if (this.state === 'fight') this.fight(dt);
    else if (this.state === 'land' && this.t >= Angler.LAND) { this.go('show'); this.tell('got', this.fish); }
  }

  /** リールの針の向き(0〜1でひと回り)。印も、押す時刻をこれで置き場所に直す */
  dial(t = this.t) { return SIDE[1] + t / this.level.turn; }      // 右斜め下を過ぎた所から始まる
  /** ひと回りごとに、見える所へ丸を1つか2つ、でたらめな間で置き、右斜め下には決まった長押しを置く */
  plan() {
    const { rnd, level: l, notes } = this;
    while (this.made < this.t + l.turn * .82) {
      const side = (++this.lap + SIDE[0] - SIDE[1]) * l.turn, long = (SIDE[1] - SIDE[0]) * l.turn, many = this.lap > 1 && rnd() < l.two ? 2 : 1, spare = side - this.made - (many + 1) * l.gap;
      Array.from({ length: many }, () => rnd() * spare).sort((a, b) => a - b).forEach((s, i) => notes.push({ t: this.made + (i + 1) * l.gap + s, long: 0, state: 'wait' }));
      notes.push({ t: side, long, side: true, state: 'wait' }); this.made = side + long;
    }
  }
  /** 押した。いちばん近い印と、どれだけずれたかで決まる */
  strike() {
    if (this.full > 0) return;                                     // もう、たまりきっている
    const { t, level: l } = this, n = this.notes.find((q) => q.state === 'wait' && Math.abs(q.t - t) <= l.good);
    if (!n) { this.pull -= .03; this.tell('stray'); return; }      // 何もない所で押すと、少しだけ離れる
    n.best = Math.abs(n.t - t) <= l.best;
    if (n.long) { n.state = 'held'; this.now = n; this.tell('hold', n); } else this.land(n, 1);
  }
  /** 青い所の途中で、はなした。だいたい最後まで押していればよい */
  let() { const n = this.now, k = (this.t - n.t) / n.long; this.now = null; if (k > .72) this.land(n, 1.45); else this.slip(n); }
  land(n, k) {
    n.state = 'done'; this.combo++; this.hits++; this.wind = .22; const gain = Math.min(1 - this.pull, this.level.gain[n.best ? 1 : 0] * k * (1 + .04 * Math.min(8, this.combo))); this.pull += gain; this.tell('hit', { n, best: n.best, combo: this.combo, gain });
  }
  slip(n) { n.state = 'gone'; this.combo = 0; this.perfect = false; this.pull -= this.level.loss; this.run(1.2); this.tell('slip', n); }
  /** 魚が走る */
  run(long) { if (this.leap > 0) return; const was = this.wild; this.wild = true; this.turn = Math.max(long, was ? this.turn : 0); if (!was) this.tell('flee'); }

  /** リールの針が印に来たら押す。青い所では押し続ける。合うと魚が寄り、のがすと逃げる */
  fight(dt) {
    const { rnd, level: l } = this;
    // いっぱいになったら、光がゲージに届いてたまりきるのを待って、釣り上げる
    if (this.pull >= 1 - 1e-9 && !this.now) { this.pull = 1; this.full += dt; this.notes = []; this.wind = Math.max(0, this.wind - dt); this.leap = Math.max(0, this.leap - dt); if (this.full >= Angler.FULL && this.leap <= 0) { this.go('land'); this.tell('up'); } return; }
    this.plan();
    for (const n of this.notes) if (n.state === 'wait' && this.t > n.t + l.good) this.slip(n);
    if (this.now && this.t >= this.now.t + this.now.long) { const n = this.now; this.now = null; this.land(n, 1.45); }      // 最後まで押せば、はなす時は気にしなくてよい
    while (this.notes.length && this.notes[0].state !== 'wait' && this.notes[0].state !== 'held' && this.t > this.notes[0].t + this.notes[0].long + .6) this.notes.shift();
    this.wind = Math.max(0, this.wind - dt); this.strain += ((this.now ? .85 : this.wind > 0 ? .7 : this.wild ? .55 : .32) - this.strain) * (1 - Math.exp(-dt * 8));
    this.pull += (this.now ? .03 : -l.drain) * dt;      // だんだん離れていく。巻いている間は寄る
    if (this.leap > 0) { this.leap -= dt; if (this.leap <= 0) { this.leap = 0; this.turn = between(rnd, 1.6, 2.6); this.tell('fell'); } } else {
      this.turn -= dt;
      if (this.turn < 0) { if (this.wild) { this.wild = false; this.turn = between(rnd, 2.0, 3.6); this.tell('slack'); } else this.run(between(rnd, .8, 1.4)); }      // 逃げたり、ゆるんだり
      if (!this.wild && ((this.leaps === 0 && this.pull > .64) || (this.leaps === 1 && this.pull > .84 && this.heavy > .35))) { this.leaps++; this.leap = Angler.LEAP; this.wild = false; this.tell('leap'); }
    }
    if (this.pull <= 0) { this.go('idle'); this.now = null; this.tell('lost'); } else if (this.pull > 1) this.pull = 1;
  }
}

/** 持ち物と図鑑。釣った数、いちばん大きい記録、初めて釣った日を端末に残す */
export class Bag {
  /** open は、釣っていない魚と王冠も見せるか。釣った記録そのものは変えない */
  constructor(store, open = false) {
    this.store = store; this.open = open; this.all = {};
    try { const d = JSON.parse(store.getItem('fish') ?? '{}'); for (const { id } of FISH) if (d?.[id]?.n > 0 && d[id].best > 0) this.all[id] = { n: Math.floor(d[id].n), best: +d[id].best, first: String(d[id].first ?? ''), crown: d[id].crown > 0 ? Math.floor(d[id].crown) : 0 }; } catch { /* 壊れた記録は使わない */ }
  }
  get(id) {
    const own = this.all[id] ?? null, kind = this.open && FISH.find((k) => k.id === id);
    return kind ? { n: 0, best: kind.cm[1], first: '', ...own, crown: Math.max(1, own?.crown ?? 0) } : own;
  }
  /** crown は、王冠サイズを釣った数 */
  add({ id, cm, crown }, day = new Date()) {
    const old = this.all[id], first = !old, record = !!old && cm > old.best;
    this.all[id] = { n: (old?.n ?? 0) + 1, best: Math.max(cm, old?.best ?? 0), first: old?.first || `${day.getFullYear()}.${day.getMonth() + 1}.${day.getDate()}`, crown: (old?.crown ?? 0) + (crown ? 1 : 0) };
    this.store.setItem('fish', JSON.stringify(this.all));
    return { first, record };
  }
}
