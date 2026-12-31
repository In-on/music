import { perform } from './express.js';

// 自分で作った曲。1ページは2小節。1つ1つの音符は {d: 長さ(拍), n: [真ん中のドからの半音]}。n が空なら休符
const BARS = 2, KEPT = 'mysongs', MOST = 200;
export const LENGTHS = [.25, .5, .75, 1, 1.5, 2, 3, 4];
/** 配置ごとの音の範囲と呼び名。15音は白鍵だけ */
export const KINDS = { simple: { low: 0, high: 24, name: '15音' }, full: { low: -12, high: 24, name: '3オクターブ' } };
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
export const isWhite = (n) => WHITE.has(((n % 12) + 12) % 12);
export const keysOf = (layout) => { const { low, high } = KINDS[layout], a = []; for (let n = low; n <= high; n++) if (layout === 'full' || isWhite(n)) a.push(n); return a; };

export const room = (song) => BARS * song.beat;
export const used = (page) => page.reduce((t, s) => t + s.d, 0);
const copy = (x) => JSON.parse(JSON.stringify(x));

/** 壊れたデータや、よそから来たデータを直す。使えなければ null */
export function clean(x) {
  if (!x || !KINDS[x.layout] || !Array.isArray(x.pages)) return null;
  const ok = new Set(keysOf(x.layout)), beat = x.beat === 3 ? 3 : 4;
  const song = { id: String(x.id ?? Date.now()), title: String(x.title ?? '').trim().slice(0, 30) || '自分の曲', layout: x.layout, beat, bpm: Math.min(200, Math.max(40, Math.round(+x.bpm) || 96)), pages: [] };
  song.pages = x.pages.slice(0, MOST).filter(Array.isArray).map((p) => {
    let left = room(song);
    return p.filter((s) => s && s.d > 0 && Array.isArray(s.n)).map((s) => { const d = Math.min(Math.round(s.d * 4) / 4, left); left -= d; return { d, n: [...new Set(s.n)].filter((n) => ok.has(n)).sort((a, b) => a - b) }; }).filter((s) => s.d > 0);
  });
  if (!song.pages.length) song.pages = [[]];
  return song;
}

export const isEmpty = (song) => song.pages.every((p) => p.every((s) => !s.n.length));

/** 練習曲と同じ形にする。休符は前の音のあとの間にまとめる。hold は音をのばす長さ */
export function toPlay(song) {
  const steps = [];
  for (const { d, n } of song.pages.flat()) {
    if (n.length) steps.push({ notes: [...n], beats: d, hold: d });
    else if (steps.length) steps.at(-1).beats += d;
  }
  return { title: song.title, by: '自分で作った曲', bpm: song.bpm, layout: song.layout, steps };
}

/**
 * 妄想モードで弾ける形にする。どのボタンでも1回押すごとに、書いた音がそのまま鳴る。
 * 押す間が .3 秒より短くなる速い所は、1回でまとめて進み、細かい音は自動で続く
 */
export function toDream(song) {
  const notes = [];
  let t = 0;
  for (const { d, n } of song.pages.flat()) {
    if (notes.length || n.length) { for (const k of n) notes.push({ t, midi: 60 + k, dur: d }); t += d; }
  }
  const tap = [.25, .5, 1].find((x) => x * 60 / song.bpm >= .3) ?? 1;
  return { title: song.title, by: '自分で作った曲', bpm: song.bpm, tap, own: true, notes: perform(notes, { dyn: [[0, .6]], beats: song.beat }) };
}

/** 端末への保存 */
export class MySongs {
  constructor(store) {
    this.store = store;
    this.all = [];
    try { this.all = JSON.parse(store.getItem(KEPT) ?? '[]').map(clean).filter(Boolean); } catch { /* 読めないときは空から */ }
  }

  /** 新しい曲。音を入れて put するまでは保存しない */
  make(layout) {
    let k = 1;
    while (this.all.some((s) => s.title === `自分の曲 ${k}`)) k++;
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: `自分の曲 ${k}`, layout, beat: 4, bpm: 96, pages: [[]] };
  }

  /** 保存できたら true */
  put(song) {
    const i = this.all.findIndex((s) => s.id === song.id), s = copy(song);
    if (i >= 0) this.all[i] = s; else if (isEmpty(song)) return true; else this.all.push(s);
    return this.write();
  }

  remove(id) { this.all = this.all.filter((s) => s.id !== id); return this.write(); }

  write() { return this.store.setItem(KEPT, JSON.stringify(this.all)) !== false; }
}

/** 譜面を書く。page は開いているページ、at は選んでいる音符(選んでいなければ null で、うしろに足していく)。直した内容は song に入る */
export class Sheet {
  constructor(song) { this.song = copy(song); this.page = 0; this.at = null; this.past = []; this.fresh = false; }

  get steps() { return this.song.pages[this.page]; }
  get left() { return room(this.song) - used(this.steps); }
  /** 和音で音を重ねる相手。選んでいる音符か、最後に入れた音符 */
  get base() { return this.steps[this.at ?? this.steps.length - 1]; }

  keep() { this.past.push(JSON.stringify([this.song, this.page, this.at])); if (this.past.length > 100) this.past.shift(); }
  undo() {
    if (!this.past.length) return false;
    [this.song, this.page, this.at] = JSON.parse(this.past.pop());
    return true;
  }

  /** うしろに足す場所を用意する。ページがいっぱいなら次のページへ。足せないときは理由を返す */
  space() {
    if (this.left > 0) return '';
    if (this.page < this.song.pages.length - 1) return 'このページはいっぱいです。次のページは右の矢印で開けます';
    if (this.song.pages.length >= MOST) return `ページは${MOST}枚までです`;
    this.song.pages.push([]);
    this.page++;
    return '';
  }

  /** 音を入れる。join なら前の音符に重ねる(同じ音なら外す)。戻り値は、伝えることがあればその文 */
  put(n, d, join = false) {
    this.keep();
    const base = this.base;
    if (join && base?.n.length) {
      const has = base.n.includes(n);
      if (has && base.n.length === 1) { this.past.pop(); return ''; }
      base.n = has ? base.n.filter((x) => x !== n) : [...base.n, n].sort((a, b) => a - b);
      return '';
    }
    if (this.at !== null) { this.steps[this.at].n = [n]; return ''; }
    return this.add([n], d);
  }

  rest(d) {
    this.keep();
    if (this.at !== null) { this.steps[this.at].n = []; return ''; }
    return this.add([], d);
  }

  add(n, d) {
    const full = this.space();
    if (full) { this.past.pop(); return full; }
    const fit = Math.min(d, this.left);
    this.steps.push({ d: fit, n });
    return fit < d ? 'ページの終わりに合わせて短くしました' : '';
  }

  /** 選んでいる音符の長さを変える */
  length(d) {
    if (this.at === null) return '';
    const s = this.steps[this.at], fit = Math.min(d, s.d + this.left);
    if (fit === s.d) return fit < d ? 'これより長くすると、ページに入りません' : '';
    this.keep();
    this.steps[this.at].d = fit;
    return fit < d ? 'ページの終わりに合わせて短くしました' : '';
  }

  /** 選んでいる音符の前に、空きを1つ入れて選ぶ */
  insert(d) {
    if (this.at === null) return '';
    if (this.left <= 0) return 'このページはいっぱいです。どれかを短くするか消してください';
    this.keep();
    this.steps.splice(this.at, 0, { d: Math.min(d, this.left), n: [] });
    return '';
  }

  remove() {
    if (!this.steps.length) { if (this.at === null && this.page > 0) { if (this.song.pages.length > 1) this.dropPage(); this.at = null; } return; }
    this.keep();
    this.steps.splice(this.at ?? -1, 1);
    if (this.at !== null && this.at >= this.steps.length) this.at = null;
  }

  /** 選ぶ音符を左右へ動かす。右端の次は、うしろに足す状態 */
  move(d) {
    const n = this.steps.length, i = (this.at ?? n) + d;
    if (i < 0) { if (this.page) { this.page--; this.at = this.steps.length ? this.steps.length - 1 : null; } return; }
    if (i > n) { if (this.page < this.song.pages.length - 1) { this.page++; this.at = this.steps.length ? 0 : null; } return; }
    this.at = i >= n ? null : i;
  }

  // ---- ボタンの並びで作るとき。1枚 = 同時に押す音のまとまり1つ ----

  /** 全部の枚。[ページ, 番号] の一覧 */
  get cards() { return this.song.pages.flatMap((p, page) => p.map((_, i) => [page, i])); }
  /** 開いている枚が何番目か。まだ書いていない新しい枚なら、最後の次 */
  get card() { const all = this.cards, k = this.at === null ? -1 : all.findIndex(([p, i]) => p === this.page && i === this.at); return k < 0 ? all.length : k; }
  /** k 番目の枚を開く。最後の次なら、新しい枚 */
  open(k) {
    const all = this.cards;
    [this.page, this.at] = all[Math.max(0, k)] ?? [this.song.pages.length - 1, null];
  }

  /** 開いている枚の音を、押したり外したりする。押した状態になったら true、伝えることがあればその文 */
  toggle(n, d) {
    this.keep();
    if (this.at === null) {
      const had = this.cards.length, said = this.add([n], d);
      if (this.cards.length > had) this.at = this.steps.length - 1;
      return said || true;
    }
    const s = this.steps[this.at], has = s.n.includes(n);
    s.n = has ? s.n.filter((x) => x !== n) : [...s.n, n].sort((a, b) => a - b);
    return !has;
  }

  /** ページをめくる。最後のページで進むと、新しいページを足す */
  turn(d) {
    const to = this.page + d;
    if (to < 0 || to > this.song.pages.length || to >= MOST) return;
    if (to === this.song.pages.length) { if (!this.steps.length) return; this.keep(); this.song.pages.push([]); }
    this.page = to;
    this.at = null;
  }

  /** 聞き取った譜面を入れる。何か書いてあれば、そのうしろに足す。戻り値は、入れた最初のページ */
  bring(pages, bpm) {
    this.keep();
    const { song } = this, blank = isEmpty(song), had = blank ? [] : song.pages.filter((p) => p.length);
    song.pages = [...had, ...copy(pages)].slice(0, MOST);
    if (blank) song.bpm = bpm;
    this.page = Math.min(had.length, song.pages.length - 1);
    this.at = null;
    return this.page;
  }

  copyPage() { if (this.song.pages.length >= MOST) return; this.keep(); this.song.pages.splice(this.page + 1, 0, copy(this.steps)); this.page++; this.at = null; }
  dropPage() {
    this.keep();
    this.song.pages.splice(this.page, 1);
    if (!this.song.pages.length) this.song.pages = [[]];
    this.page = Math.max(0, Math.min(this.page - (this.page >= this.song.pages.length ? 1 : 0), this.song.pages.length - 1));
    this.at = null;
  }

  /** 拍子を変える。音符は順番のまま、新しい長さのページに並べ直す */
  beat(b) {
    if (b === this.song.beat) return;
    this.keep();
    const all = this.song.pages.flat();
    this.song.beat = b;
    const pages = [[]], most = room(this.song);
    for (const s of all) {
      if (used(pages.at(-1)) >= most) pages.push([]);
      const free = most - used(pages.at(-1));
      if (s.d > free) {            // ページをまたぐ音は分ける
        pages.at(-1).push({ d: free, n: s.n });
        pages.push([{ d: s.d - free, n: [...s.n] }]);
      } else pages.at(-1).push(s);
    }
    this.song.pages = pages;
    this.page = 0;
    this.at = null;
  }
}
