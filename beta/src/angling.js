// 釣りの決まりごとと、釣った魚の記録。画面や three.js には頼らない(tests/fishing.mjs で確かめる)

/** 釣れる魚。cm は大きさの幅。big から上は大物 */
export const FISH = [
  { id: 'trout', name: 'ニジマス', cm: [18, 52], big: 42, image: 'fish/trout.webp?v=1', place: '妄想の湖',
    text: '体の横の、虹のような赤い帯が目印。きれいで冷たい水が好き。海へ下って、大きく育って帰ってくるものもいる。' },
];

const between = (r, a, b) => a + (b - a) * r(), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** 釣りの流れ。idle 構え → charge ねらう → cast 投げる → wait 待つ → bite 食いついた → fight 引き合い → land 釣り上げ → show 見せる */
export class Angler {
  static CAST = 1.15; static BITE = 1.2; static LAND = .95; static LEAP = 1.15; static NICE = [.12, .95];
  constructor(tell = () => {}, rnd = Math.random) { this.tell = tell; this.rnd = rnd; this.reset(); }

  reset() { this.go('idle'); this.power = 0; this.pull = 0; this.strain = 0; this.wild = false; this.fish = null; this.holding = false; this.leap = 0; this.combo = 0; this.good = false; }
  go(state) { this.state = state; this.t = 0; }

  press() {
    this.holding = true;
    const { state } = this;
    if (state === 'idle') { this.go('charge'); this.power = 0; this.tell('charge'); } else if (state === 'wait') {
      const early = this.nibbles > 0 && this.nibbled > 0;          // つついている間に上げると、逃げる
      this.go('idle'); this.tell(early ? 'early' : 'reel');
    } else if (state === 'bite') {
      const quick = this.t < .55;                                  // すばやく合わせると、少し有利に始まる
      this.go('fight'); Object.assign(this, { pull: quick ? .30 : .20, strain: .34, speed: 0, zone: .42, aim: .42, turn: .8, wild: false, over: 0, streak: 0, combo: 0, leaps: 0, leap: 0, perfect: true }); this.tell('hook', quick);
    } else if (state === 'fight' && this.leap > 0 && !this.hit) {
      const t = Angler.LEAP - this.leap; if (t >= Angler.NICE[0] && t <= Angler.NICE[1]) { this.hit = true; this.pull += .15; this.tell('nice'); }
    }
  }
  release() {
    this.holding = false;
    if (this.state === 'charge') { if (this.t < .16) this.power = .4; this.go('cast'); this.tell('cast', this.power); }
  }
  /** 釣った魚を見終わって、もう一度かまえる */
  again() { if (this.state === 'show') this.reset(); }

  static choose(rnd = Math.random) {
    const kind = FISH[Math.floor(rnd() * FISH.length)], [a, b] = kind.cm;
    return { id: kind.id, cm: Math.round((a + (b - a) * rnd() ** 1.6) * 10) / 10 };
  }
  /** 大きさ 0〜1 */
  get heavy() { const [a, b] = FISH.find((k) => k.id === this.fish.id).cm; return (this.fish.cm - a) / (b - a); }
  /** 糸の張りの、ちょうどいい所の半分の広さ。大きい魚ほどせまい */
  get room() { return .185 - .055 * this.heavy; }

  update(dt) {
    this.t += dt;
    const { rnd } = this;
    if (this.state === 'charge') this.power = .5 - .5 * Math.cos(this.t * 2.5); else if (this.state === 'cast' && this.t >= Angler.CAST) {
      this.go('wait'); this.fish = Angler.choose(rnd); this.nibbles = 1 + Math.floor(rnd() * 3.4); this.nibbled = 0; this.next = between(rnd, 4.0, 7.5); this.tell('plop');
    } else if (this.state === 'wait' && this.t >= this.next) {
      if (this.nibbled < this.nibbles) { this.nibbled++; this.next = this.t + between(rnd, .55, 1.5); this.tell('nibble'); } else { this.go('bite'); this.tell('bite'); }
    } else if (this.state === 'bite' && this.t >= Angler.BITE) { this.go('idle'); this.tell('miss'); } else if (this.state === 'fight') this.fight(dt);
    else if (this.state === 'land' && this.t >= Angler.LAND) { this.go('show'); this.tell('got', this.fish); }
  }

  /** 押すと糸が張り、はなすとゆるむ。動く緑の所に合わせている間、魚が寄ってくる。はねたときに押すと、ぐっと寄る */
  fight(dt) {
    const { rnd, heavy, room } = this;
    this.speed += (this.holding ? 2.7 : -2.5) * dt; this.speed *= Math.exp(-dt * 3.4); this.strain += this.speed * dt;
    if (this.strain < 0 || this.strain > 1) { this.strain = clamp(this.strain); this.speed = 0; }
    if (this.leap > 0) {                                           // はねている間は、張りを気にしなくてよい
      this.leap -= dt; this.over = 0; if (this.leap <= 0) { this.leap = 0; this.turn = .7; this.wild = false; this.aim = this.zone = clamp(this.strain, .28, .68); this.tell('fell'); }
    } else {
      this.turn -= dt;
      if (this.turn < 0) { this.wild = !this.wild && rnd() < .30 + .35 * heavy; this.turn = this.wild ? between(rnd, .8, 1.3) : between(rnd, 1.0, 1.9); this.aim = this.wild ? (this.zone > .5 ? between(rnd, .20, .36) : between(rnd, .62, .78)) : clamp(this.zone + between(rnd, -.22, .22), .24, .72); this.tell(this.wild ? 'thrash' : 'calm'); }
      const step = (this.wild ? .42 + .16 * heavy : .17 + .06 * heavy) * dt; this.zone += clamp(this.aim - this.zone, -step, step);
      const was = this.good; this.good = Math.abs(this.strain - this.zone) < room;
      if (this.good) { this.streak += dt; this.pull += dt * (.135 - .03 * heavy) * (1 + .22 * this.combo); if (this.combo < 4 && this.streak > 1.3 * (this.combo + 1)) { this.combo++; this.tell('combo', this.combo); } } else { this.streak = 0; if (this.t > 1.4) { this.perfect = false; this.pull -= dt * .075; } if (was && this.combo) this.combo = 0; }
      this.over = this.strain > .93 && !this.good ? this.over + dt : Math.max(0, this.over - dt * 2);
      if ((this.leaps === 0 && this.pull > .45) || (this.leaps === 1 && this.pull > .74 && heavy > .35)) { this.leaps++; this.leap = Angler.LEAP; this.hit = false; this.wild = true; this.tell('leap'); }
    }
    if (this.over > .75) { this.go('idle'); this.tell('snap'); } else if (this.pull <= 0) { this.go('idle'); this.tell('lost'); } else if (this.pull >= 1 && this.leap <= 0) { this.go('land'); this.tell('up'); }
  }
}

/** 持ち物と図鑑。釣った数、いちばん大きい記録、初めて釣った日を端末に残す */
export class Bag {
  constructor(store) {
    this.store = store; this.all = {};
    try { const d = JSON.parse(store.getItem('fish') ?? '{}'); for (const { id } of FISH) if (d?.[id]?.n > 0 && d[id].best > 0) this.all[id] = { n: Math.floor(d[id].n), best: +d[id].best, first: String(d[id].first ?? '') }; } catch { /* 壊れた記録は使わない */ }
  }
  get(id) { return this.all[id] ?? null; }
  add({ id, cm }, day = new Date()) {
    const old = this.all[id], first = !old, record = !!old && cm > old.best;
    this.all[id] = { n: (old?.n ?? 0) + 1, best: Math.max(cm, old?.best ?? 0), first: old?.first || `${day.getFullYear()}.${day.getMonth() + 1}.${day.getDate()}` };
    this.store.setItem('fish', JSON.stringify(this.all));
    return { first, record };
  }
}
