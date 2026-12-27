// 譜面を作る画面。鍵盤を押すと、選んだ長さの音符が五線譜に入っていく
import { KINDS, LENGTHS, Sheet, isWhite, keysOf } from './mysongs.js';
import { hear, resample } from './hear.js';
import { Mic } from './mic.js';
import { rhythm, write } from './scribe.js';
import { drawPage, drawStrip, nameOf, note, octaveOf, rest } from './staff.js';

const LABEL = { .25: '16分', .5: '8分', .75: '付点8分', 1: '4分', 1.5: '付点4分', 2: '2分', 3: '付点2分', 4: '全' };
const TOGETHER = 90;             // この時間(ミリ秒)以内に続けて押した音は、同時に押した和音とみなす
const LONGEST = 180, SHORTEST = 1.5;    // 録音の長さ(秒)
const icon = (d) => `<svg viewBox="0 0 26 32" width="24" height="29">${note(11, [d >= 4 ? 16 : 25], d, 7, true)}</svg>`;

export class Composer {
  /** on: { sound, box 保存した曲, root 画面を入れる要素, changed() 曲の一覧が変わった, closed() 閉じた } */
  constructor(on) {
    this.on = on;
    this.open = false;
    this.d = 1;
    this.join = false;
    this.down = new Map();       // 押している指 -> 音を止める関数
    this.root = on.root;
    this.root.innerHTML = `
      <div class="home">
        <header><h2>譜面を作る</h2><button data-do="close">✕ 閉じる</button></header>
        <div class="new"><button data-new="simple" data-view="pads">＋ 15音・ボタンで<small>弾くときと同じ並び</small></button><button data-new="simple" data-view="staff">＋ 15音・五線譜で<small>白鍵を押して音符を並べる</small></button><button data-new="full">＋ 3オクターブ<small>黒鍵もある37音</small></button></div>
        <div class="mine"></div>
      </div>
      <div class="edit">
        <header><button data-do="home" class="save">✓ 保存して戻る</button><button data-do="title" class="title"></button>
          <button data-do="prev" aria-label="前のページ" class="flip">‹</button><output></output><button data-do="next" aria-label="次のページ" class="flip"></button>
          <button data-do="view" class="swap"></button><button data-do="listen" class="listen">● 聞き取る</button><button data-do="play">▶ 聴く</button><button data-do="more" aria-label="速さや拍子、ページの操作" aria-expanded="false">⚙</button></header>
        <div class="paper"></div>
        <div class="tools">${LENGTHS.map((d) => `<button data-d="${d}" aria-label="${LABEL[d]}音符">${icon(d)}<small>${LABEL[d]}</small></button>`).join('')}
          <i></i><button data-do="rest" aria-label="休符"><svg viewBox="0 0 26 32" width="24" height="29">${rest(13, 17, 1, 8)}</svg><small>休み</small></button><button data-do="join" aria-pressed="false">重ねる<small>和音</small></button>
          <i></i><button data-do="left" aria-label="左の音符を選ぶ">←</button><button data-do="right" aria-label="右の音符を選ぶ">→</button><button data-do="insert">はさむ</button><button data-do="undo">もどす</button><button data-do="remove" class="del">消す</button></div>
        <div class="board"><button data-do="left" class="side" aria-label="前のページへ">‹<small>前へ</small></button><div class="keys"></div><button data-do="right" class="side go" aria-label="次のページへ">›<small>次へ</small></button></div>
        <div class="more" hidden>
          <h3>曲の速さ</h3><p><button data-do="slow">−</button><output></output><button data-do="fast">＋</button></p>
          <h3>拍子</h3><p><button data-beat="4">4拍子</button><button data-beat="3">3拍子</button></p>
          <h3 class="which"></h3><p><button data-do="copy">うしろにコピー</button><button data-do="drop">消す</button></p>
        </div>
        <div class="hear" hidden></div>
      </div>
      <p class="say" role="status"></p>`;
    this.root.addEventListener('click', (e) => this.click(e));
    this.root.addEventListener('pointerdown', (e) => this.press(e));
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => this.release(e.pointerId));
    addEventListener('keydown', (e) => this.key(e));
    this.mic = new Mic({ onLevel: (top, t) => this.level(top, t), onLost: () => this.heard() });
    addEventListener('resize', () => { if (this.open && this.sheet) this.draw(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.stop(); this.hush(); if (this.mic.on) this.heard(); } });
  }

  $(q) { return this.root.querySelector(q); }

  /** 画面を開く。id があれば、その曲を直す */
  show(id) {
    this.open = true;
    this.root.hidden = false;
    const song = this.on.box.all.find((s) => s.id === id);
    if (song) this.start(song); else this.home();
  }

  close() {
    this.quit();
    this.stop();
    this.hush();
    this.open = false;
    this.sheet = null;
    this.root.hidden = true;
    this.on.closed();
  }

  home() {
    this.quit();
    this.stop();
    this.hush();
    this.sheet = null;
    this.root.className = 'at-home';
    const list = this.$('.mine');
    list.replaceChildren(...this.on.box.all.map((s) => {
      const row = document.createElement('div'), p = document.createElement('p');
      p.textContent = s.title;
      p.insertAdjacentHTML('beforeend', `<small>${KINDS[s.layout].name}・音符${s.pages.flat().filter((x) => x.n.length).length}個</small>`);
      row.append(p);
      row.insertAdjacentHTML('beforeend', `<button data-edit="${s.id}">直す</button><button data-delete="${s.id}" class="del">消す</button>`);
      return row;
    }));
    if (!this.on.box.all.length) list.innerHTML = '<p class="none">作った曲はここに並びます。ピアノを弾くときの「曲を選ぶ」にも入ります。</p>';
  }

  start(song) {
    this.sheet = new Sheet(song);
    this.join = false;
    this.look();
    this.on.sound.prepare(keysOf(song.layout).map((n) => 60 + n));
    // 鍵盤。黒鍵は、左の白鍵との境目に重ねる
    const all = keysOf(song.layout), white = all.filter(isWhite), w = 100 / white.length;
    this.$('.keys').replaceChildren(...all.map((n) => {
      const b = document.createElement('button'), black = !isWhite(n), i = white.filter((x) => x < n).length;
      b.className = `o${octaveOf(n)}${black ? ' black' : ''}`;
      b.dataset.n = n;
      b.style.left = (black ? i * w - w * .32 : i * w) + '%';
      b.style.width = (black ? w * .64 : w) + '%';
      b.setAttribute('aria-label', ['低い', '', '高い', 'さらに高い'][octaveOf(n) + 1] + nameOf(n).replace('♯', 'のシャープ'));
      if (!black) b.innerHTML = `<span>${nameOf(n)}</span>`;
      return b;
    }));
    this.$('.more').hidden = true;
    this.quit();
    this.draw();
    if (!song.pages.some((p) => p.length)) this.hint();
  }

  /** 弾くときと同じボタンの並びで作っているか(15音だけ) */
  get pads() { return this.sheet?.song.layout === 'simple' && this.view === 'pads'; }
  get view() { return this.on.box.store.getItem('sheetview') === 'staff' ? 'staff' : 'pads'; }
  set view(v) { this.on.box.store.setItem('sheetview', v); }
  look() { this.root.className = `at-edit ${this.sheet.song.layout}${this.pads ? ' pads' : ''}`; }
  hint() { this.say(this.pads ? '同時に押す音を選んで、「次へ」で次のページへ進みます' : '音符の長さを選んで、下の鍵盤を押すと入ります'); }

  /** 画面の下に、短い案内を出す */
  say(text) {
    const p = this.$('.say');
    p.textContent = this.pads ? text.replace('ページの終わり', '2小節の終わり').replace('ページに入り', '2小節に入り') : text;
    p.classList.toggle('on', !!text);
    clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => p.classList.remove('on'), 3500);
  }

  draw() {
    const { sheet } = this, { song } = sheet, paper = this.$('.paper'), at = this.playing ? null : sheet.at, now = this.playing;
    const page = now ? now.page : sheet.page, { pads } = this;
    if (pads) {
      // 途中のページのうしろには新しい枚を作れないので、そのページの最後の枚を開く
      if (!now && sheet.at === null && sheet.page < song.pages.length - 1) sheet.open(sheet.cards.findLastIndex(([p]) => p <= sheet.page));
      const { cards } = sheet, k = now ? cards.findIndex(([p, i]) => p === now.page && i === now.i) : sheet.card;
      paper.innerHTML = drawStrip(song, cards, k, Math.max(200, paper.clientWidth), !!now);
      this.$('header output').textContent = `${k + 1}ページ目`;
    } else paper.innerHTML = drawPage(song, page, Math.max(200, paper.clientWidth), Math.max(80, paper.clientHeight), { at: sheet.at === null || now ? null : at, playing: now ? now.i : null });
    this.$('.title').textContent = `${song.title} ✎`;
    if (!pads) this.$('header output').textContent = `${page + 1} / ${song.pages.length}`;
    this.$('.swap').textContent = pads ? '♪ 五線譜' : '▦ ボタン';
    this.$('.which').textContent = pads ? 'この2小節' : 'このページ';
    const last = sheet.page === song.pages.length - 1;
    this.$('[data-do=next]').textContent = last ? '＋' : '›';
    this.$('[data-do=next]').setAttribute('aria-label', last ? '新しいページを足す' : '次のページ');
    this.$('[data-do=next]').disabled = last && !sheet.steps.length;
    this.$('[data-do=prev]').disabled = !sheet.page;
    this.$('[data-do=play]').textContent = now ? '■ 止める' : (sheet.page && !pads) || sheet.at !== null ? '▶ ここから' : '▶ 聴く';
    this.$('[data-do=insert]').disabled = sheet.at === null;
    this.$('[data-do=undo]').disabled = !sheet.past.length;
    for (const b of this.root.querySelectorAll('[data-do=left]')) b.disabled = pads && !sheet.card;
    this.$('[data-do=remove]').disabled = pads && sheet.at === null;
    const d = sheet.at === null ? this.d : sheet.steps[sheet.at].d;
    for (const b of this.root.querySelectorAll('[data-d]')) b.setAttribute('aria-pressed', +b.dataset.d === d);
    this.$('[data-do=join]').setAttribute('aria-pressed', this.join);
    this.$('.more output').textContent = `${song.bpm}`;
    for (const b of this.root.querySelectorAll('[data-beat]')) b.setAttribute('aria-pressed', +b.dataset.beat === song.beat);
    // 選んでいる音の鍵を光らせる
    const lit = now ? song.pages[now.page][now.i].n : sheet.at !== null ? sheet.steps[sheet.at].n : [];
    for (const b of this.root.querySelectorAll('.keys button')) { const on = lit.includes(+b.dataset.n); b.classList.toggle('lit', on); if (pads) b.setAttribute('aria-pressed', on); }
  }

  /** 直すたびに保存する。閉じ忘れても消えない */
  save(said) {
    if (!this.on.box.put(this.sheet.song)) said = 'この端末に保存できませんでした。ブラウザの設定を確かめてください';
    if (said) this.say(said);
    this.draw();
    this.on.changed();
  }

  sing(n) { return this.on.sound.play(60 + n, .35, .85); }

  press(e) {
    if (e.button) return;
    const key = e.target.closest('.keys button');
    if (key && this.sheet) {
      e.preventDefault();
      this.stop();
      this.release(e.pointerId);
      const n = +key.dataset.n, off = this.pads && this.sheet.steps[this.sheet.at]?.n.includes(n);     // 外すときは鳴らさない
      this.down.set(e.pointerId, off ? null : this.sing(n));
      if (!off) key.classList.add('on');
      this.enter(n);
    }
  }

  enter(n) {
    if (this.pads) { const said = this.sheet.toggle(n, this.d); this.save(typeof said === 'string' ? said : ''); return; }
    const now = performance.now(), chord = now - (this.last ?? -1e9) < TOGETHER;
    this.last = now;
    this.save(this.sheet.put(n, this.d, this.join || chord));
  }

  release(id) {
    this.down.get(id)?.();
    if (this.down.delete(id) && !this.down.size) for (const b of this.root.querySelectorAll('.keys .on')) b.classList.remove('on');
  }

  hush() { for (const id of [...this.down.keys()]) this.release(id); }

  click(e) {
    const b = e.target.closest('button'), { sheet } = this, data = b?.dataset;
    if (!b) {
      const step = e.target.closest('[data-i]'), end = e.target.closest('[data-end]'), card = e.target.closest('[data-card]');
      if (sheet && card) { this.stop(); this.$('.more').hidden = true; sheet.open(+card.dataset.card); for (const n of sheet.steps[sheet.at]?.n ?? []) setTimeout(this.sing(n), 350); this.draw(); return; }
      if (!sheet || (!step && !end)) return;
      this.stop();
      this.$('.more').hidden = true;
      sheet.at = step ? +step.dataset.i : null;
      if (step) for (const n of sheet.steps[sheet.at].n) setTimeout(this.sing(n), 350);
      this.draw();
      return;
    }
    if (data.n) { if (!e.detail) { setTimeout(this.sing(+data.n), 350); this.enter(+data.n); } return; }       // キーボードや読み上げからの操作
    if (data.view) this.view = data.view;
    if (data.new) { this.start(this.on.box.make(data.new)); return; }
    if (data.edit) { this.start(this.on.box.all.find((s) => s.id === data.edit)); return; }
    if (data.delete) {
      if (b.classList.contains('sure')) { this.on.box.remove(data.delete); this.on.changed(); this.home(); return; }
      b.classList.add('sure');
      b.textContent = '本当に消す';
      setTimeout(() => { b.classList.remove('sure'); b.textContent = '消す'; }, 3000);
      return;
    }
    if (data.do === 'close') { this.close(); return; }
    if (!sheet) return;
    if (data.hear) { this.hearing(data.hear); return; }
    if (data.do === 'play') { if (this.playing) this.stop(); else this.play(); return; }
    this.stop();
    if (data.d) { this.d = +data.d; if (sheet.at !== null) this.save(sheet.length(this.d)); else this.draw(); return; }
    if (data.beat) { sheet.beat(+data.beat); this.save(); return; }
    const { song } = sheet, act = data.do;
    if (act !== 'more' && !b.closest('.more')) this.$('.more').hidden = true;
    if (act === 'home') {
      const kept = this.on.box.all.some((s) => s.id === song.id);
      this.home();
      if (kept) this.say(`「${song.title}」を保存しました。ピアノの「曲を選ぶ」から弾けます`);
    } else if (act === 'title') {
      const said = prompt('曲の名前', song.title)?.trim().slice(0, 30);
      if (said) { song.title = said; this.save(); }
    } else if (act === 'prev') { sheet.turn(-1); this.draw(); } else if (act === 'next') { sheet.turn(1); this.save(); }
    else if (act === 'rest') this.save(sheet.rest(this.d));
    else if (act === 'join') { this.join = !this.join; this.say(this.join ? '次に押す音を、今の音符に重ねます。もう一度押すと外れます' : ''); this.draw(); }
    else if (act === 'view') { this.view = this.pads ? 'staff' : 'pads'; this.join = false; this.look(); if (!this.pads) sheet.at = null; this.draw(); this.hint(); }
    else if (this.pads && act === 'left') { sheet.open(sheet.card - 1); this.draw(); }
    else if (this.pads && act === 'right') {
      // 何も選ばずに進むと、その枚は休みになる
      if (sheet.at === null) this.save(sheet.rest(this.d) || '休みを入れました'); else { sheet.open(sheet.card + 1); this.draw(); }
    } else if (act === 'left' || act === 'right') { sheet.move(act === 'left' ? -1 : 1); this.draw(); }
    else if (act === 'insert') this.save(sheet.insert(this.d) || '空きを入れました。鍵盤を押すと、ここに入ります');
    else if (act === 'undo') { sheet.undo(); this.save(); }
    else if (act === 'remove') { sheet.remove(); this.save(); }
    else if (act === 'listen') this.ask();
    else if (act === 'more') this.$('.more').hidden = !this.$('.more').hidden;
    else if (act === 'slow' || act === 'fast') { song.bpm = Math.max(40, Math.min(200, song.bpm + (act === 'slow' ? -4 : 4))); this.save(); }
    else if (act === 'copy') { sheet.copyPage(); this.save('同じページをうしろに足しました'); }
    else if (act === 'drop') { sheet.dropPage(); this.save('ページを消しました。「もどす」で戻せます'); }
    this.$('[data-do=more]').setAttribute('aria-expanded', !this.$('.more').hidden);
  }

  /** パソコンのキー操作 */
  key(e) {
    if (!this.open || !this.sheet || e.altKey || !this.$('.hear').hidden) return;
    const act = (e.ctrlKey || e.metaKey) ? (e.code === 'KeyZ' ? 'undo' : '') : { ArrowLeft: 'left', ArrowRight: 'right', Backspace: 'remove', Delete: 'remove', Space: 'play', KeyR: this.pads ? '' : 'rest', Enter: this.pads ? 'right' : '' }[e.code];
    if (!act) return;
    e.preventDefault();
    this.$(`[data-do=${act}]`).click();
  }

  /** 選んでいる音符、なければ開いているページの頭から鳴らす */
  play(song = this.sheet.song) {
    const { sheet } = this, list = [], trial = song !== sheet.song;
    song.pages.forEach((p, page) => p.forEach((s, i) => { if (trial || (this.pads && sheet.at === null) || page > sheet.page || (page === sheet.page && i >= (sheet.at ?? 0))) list.push({ ...s, page, i }); }));
    if (!list.some((s) => s.n.length)) { this.say('鳴らす音符がありません'); return; }
    let due = performance.now() + 60, k = 0, off = [];
    this.cut = () => { for (const f of off) f(); off = []; };
    const next = () => {
      this.cut();
      const s = list[k++];
      if (!s) { this.stop(); return; }
      this.playing = s;
      const top = Math.max(...s.n);
      off = s.n.map((n) => this.on.sound.play(60 + n, .3, n === top ? .9 : .6));
      if (!trial) this.draw();
      due += s.d * 60000 / song.bpm;
      this.timer = setTimeout(next, Math.max(0, due - performance.now()));
    };
    this.timer = setTimeout(next, 60);
  }

  stop() {
    clearTimeout(this.timer);
    this.cut?.();
    this.cut = null;
    if (!this.playing) return;
    this.playing = null;
    if (!this.$('.hear').hidden) this.$('[data-hear=try]')?.replaceChildren('▶ 聴いてみる');
    else if (this.sheet) this.draw();
  }

  // ---- 録音から譜面を作る ----

  pane(html) { const p = this.$('.hear'); p.innerHTML = `<div>${html}</div>`; p.hidden = false; }

  /** 録音の前の案内 */
  ask(problem = '') {
    this.stop();
    this.$('.more').hidden = true;
    this.pane(`<h3>ピアノの音を聞き取って譜面にする</h3>
      <ol><li>別の端末で、ピアノだけの動画や曲を用意します</li><li>「録音を始める」を押してから、曲を流します</li><li>スピーカーを近づけて、静かな所で録ると、よく読めます</li></ol>
      <p class="fine">歌やほかの楽器が入った曲は、うまく読めません。録れるのは3分までで、音はどこにも送りません。</p>
      <p class="bad"></p><p class="row"><button data-hear="cancel">やめる</button><button data-hear="start" class="go">● 録音を始める</button></p>`);
    this.$('.hear .bad').textContent = problem;
  }

  async record() {
    this.on.sound.ctx?.suspend?.()?.catch?.(() => {});         // ゲームの音がマイクに入らないようにする
    this.pane('<h3>マイクを準備しています</h3><p class="fine">マイクを使うか聞かれたら「許可」を押してください。</p><p class="row"><button data-hear="cancel">やめる</button></p>');
    try {
      if (!await this.mic.start()) return;
    } catch (e) { this.sound(); this.ask(e.message); return; }
    this.loudest = 0;
    this.pane('<h3 class="rec">録音中 <output>0:00</output></h3><div class="meter"><i></i></div><p class="tip">曲を流してください</p><p class="row"><button data-hear="cancel">やめる</button><button data-hear="stop" class="go">■ 止めて譜面にする</button></p>');
  }

  level(top, t) {
    const p = this.$('.hear'), bar = p.querySelector('.meter i');
    if (!bar) return;
    this.loudest = Math.max(this.loudest * .995, top);
    bar.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 + Math.log10(top + 1e-5) / 2.6)).toFixed(3)})`;
    p.querySelector('output').textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    p.querySelector('.tip').textContent = this.loudest > .97 ? '音が大きすぎて割れています。少し離すか、音量を下げてください' : this.loudest < .012 ? '音が小さいです。スピーカーを近づけてください' : 'よく聞こえています';
    if (t >= LONGEST) this.heard();
  }

  /** ゲームの音を、また鳴らせるようにする */
  sound() { this.on.sound.sleep(); this.on.sound.wake(); }

  /** 録音を止めて読み取る */
  async heard() {
    const { x, rate } = this.mic.stop(), job = this.job = {}, gone = () => this.job !== job;
    this.sound();
    if (x.length < rate * SHORTEST) { this.ask('録音が短すぎました。もう少し長く録ってください'); return; }
    this.pane('<h3>聞き取っています</h3><div class="meter"><i></i></div><p class="fine">長い曲は、少し時間がかかります。</p><p class="row"><button data-hear="cancel">やめる</button></p>');
    const bar = this.$('.hear .meter i'), progress = (v) => { bar.style.transform = `scaleX(${v})`; if (gone()) throw job; };
    bar.style.transform = 'scaleX(0)';
    let events;
    try {
      events = await hear(await resample(x, rate), { progress });
    } catch (e) { if (e !== job) { console.error(e); if (!gone()) this.ask('読み取れませんでした。もう一度録ってください'); } return; }
    if (gone()) return;
    if (events.length < 3) { this.ask('ピアノの音を見つけられませんでした。スピーカーを近づけて、もう一度録ってください'); return; }
    this.take = { rhythm: rhythm(events), chords: true, grain: 1, clear: true };
    this.offer();
  }

  /** 読み取った結果。入れる前に聴いて、書き方を選べる */
  offer() {
    const { take, sheet: { song } } = this;
    take.made = write(take.rhythm, { layout: song.layout, beat: song.beat, chords: take.chords, grain: take.grain, clear: take.clear });
    const { made } = take, count = made.pages.flat().filter((s) => s.n.length).length, some = song.pages.some((p) => p.length);
    this.pane(`<h3>${count}個の音符を読み取りました<small>${made.pages.length}ページ・速さ ${made.bpm}</small></h3><div class="view">${drawPage({ ...song, ...made }, 0, 520, 104)}</div>
      <p class="row"><span>入れる音</span><button data-hear="chords" aria-pressed="${take.chords}">和音も</button><button data-hear="tune" aria-pressed="${!take.chords}">メロディーだけ</button>
      <span>長さ</span><button data-hear="half"${take.grain <= .5 ? ' disabled' : ''}>短く書く</button><button data-hear="twice"${take.grain >= 2 ? ' disabled' : ''}>長く書く</button></p>
      ${take.chords ? `<p class="row"><span>和音の響き</span><button data-hear="clear" aria-pressed="${take.clear}">自然に直す</button><button data-hear="raw" aria-pressed="${!take.clear}">聞こえたまま</button></p>` : ''}
      <p class="fine">${made.moved % 12 ? '白鍵で弾けるように、全体の高さをずらしました。' : ''}${made.fixed ? `濁った和音を${made.fixed}か所、自然な響きに直しました。` : ''}聞き間違いは、入れたあとで直せます。</p>
      <p class="row"><button data-hear="cancel">やめる</button><button data-hear="start">録り直す</button><button data-hear="try">▶ 聴いてみる</button><button data-hear="take" class="go">${some ? 'うしろに入れる' : '譜面に入れる'}</button></p>`);
  }

  hearing(act) {
    const { take } = this, playing = !!this.playing;
    this.stop();
    if (act === 'cancel') { this.quit(); this.draw(); } else if (act === 'start') this.record(); else if (act === 'stop') this.heard();
    else if (act === 'try') { if (!playing) { this.play({ ...this.sheet.song, ...take.made }); this.$('[data-hear=try]').textContent = '■ 止める'; } } else if (act === 'take') {
      const { made } = take;
      this.quit();
      this.sheet.bring(made.pages, made.bpm);
      this.save('譜面に入れました。音符をタップすると直せます。「もどす」で元に戻ります');
    } else {
      if (act === 'chords' || act === 'tune') take.chords = act === 'chords'; else if (act === 'clear' || act === 'raw') take.clear = act === 'clear'; else take.grain *= act === 'half' ? .5 : 2;
      this.offer();
    }
  }

  /** 録音や読み取りをやめて、窓を閉じる */
  quit() {
    if (this.mic.on) { this.mic.stop(); this.sound(); }
    this.job = this.take = null;
    this.$('.hear').hidden = true;
  }
}
