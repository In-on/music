// 譜面を作る画面。鍵盤を押すと、選んだ長さの音符が五線譜に入っていく
import { KINDS, LENGTHS, Sheet, isWhite, keysOf } from './mysongs.js';
import { drawPage, nameOf, note, octaveOf, rest } from './staff.js';

const LABEL = { .25: '16分', .5: '8分', .75: '付点8分', 1: '4分', 1.5: '付点4分', 2: '2分', 3: '付点2分', 4: '全' };
const TOGETHER = 90;             // この時間(ミリ秒)以内に続けて押した音は、同時に押した和音とみなす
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
        <div class="new"><button data-new="simple">＋ 15音で作る<small>白鍵だけ。やさしい</small></button><button data-new="full">＋ 3オクターブで作る<small>黒鍵もある37音</small></button></div>
        <div class="mine"></div>
      </div>
      <div class="edit">
        <header><button data-do="home" class="save">✓ 保存して戻る</button><button data-do="title" class="title"></button>
          <button data-do="prev" aria-label="前のページ" class="flip">‹</button><output></output><button data-do="next" aria-label="次のページ" class="flip"></button>
          <button data-do="play">▶ 聴く</button><button data-do="more" aria-label="速さや拍子、ページの操作" aria-expanded="false">⚙</button></header>
        <div class="paper"></div>
        <div class="tools">${LENGTHS.map((d) => `<button data-d="${d}" aria-label="${LABEL[d]}音符">${icon(d)}<small>${LABEL[d]}</small></button>`).join('')}
          <i></i><button data-do="rest" aria-label="休符"><svg viewBox="0 0 26 32" width="24" height="29">${rest(13, 17, 1, 8)}</svg><small>休み</small></button><button data-do="join" aria-pressed="false">重ねる<small>和音</small></button>
          <i></i><button data-do="left" aria-label="左の音符を選ぶ">←</button><button data-do="right" aria-label="右の音符を選ぶ">→</button><button data-do="insert">はさむ</button><button data-do="undo">もどす</button><button data-do="remove" class="del">消す</button></div>
        <div class="keys"></div>
        <div class="more" hidden>
          <h3>曲の速さ</h3><p><button data-do="slow">−</button><output></output><button data-do="fast">＋</button></p>
          <h3>拍子</h3><p><button data-beat="4">4拍子</button><button data-beat="3">3拍子</button></p>
          <h3>このページ</h3><p><button data-do="copy">うしろにコピー</button><button data-do="drop">消す</button></p>
        </div>
      </div>
      <p class="say" role="status"></p>`;
    this.root.addEventListener('click', (e) => this.click(e));
    this.root.addEventListener('pointerdown', (e) => this.press(e));
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => this.release(e.pointerId));
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => { if (this.open && this.sheet) this.draw(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.stop(); this.hush(); } });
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
    this.stop();
    this.hush();
    this.open = false;
    this.sheet = null;
    this.root.hidden = true;
    this.on.closed();
  }

  home() {
    this.stop();
    this.hush();
    this.sheet = null;
    this.root.className = 'at-home';
    const list = this.$('.mine');
    list.replaceChildren(...this.on.box.all.map((s) => {
      const row = document.createElement('div'), p = document.createElement('p');
      p.textContent = s.title;
      p.insertAdjacentHTML('beforeend', `<small>${KINDS[s.layout].name}・${s.pages.length}ページ</small>`);
      row.append(p);
      row.insertAdjacentHTML('beforeend', `<button data-edit="${s.id}">直す</button><button data-delete="${s.id}" class="del">消す</button>`);
      return row;
    }));
    if (!this.on.box.all.length) list.innerHTML = '<p class="none">作った曲はここに並びます。ピアノを弾くときの「曲を選ぶ」にも入ります。</p>';
  }

  start(song) {
    this.sheet = new Sheet(song);
    this.join = false;
    this.root.className = `at-edit ${song.layout}`;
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
    this.draw();
    if (!song.pages.some((p) => p.length)) this.say('音符の長さを選んで、下の鍵盤を押すと入ります');
  }

  /** 画面の下に、短い案内を出す */
  say(text) {
    const p = this.$('.say');
    p.textContent = text;
    p.classList.toggle('on', !!text);
    clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => p.classList.remove('on'), 3500);
  }

  draw() {
    const { sheet } = this, { song } = sheet, paper = this.$('.paper'), at = this.playing ? null : sheet.at, now = this.playing;
    const page = now ? now.page : sheet.page;
    paper.innerHTML = drawPage(song, page, Math.max(200, paper.clientWidth), Math.max(80, paper.clientHeight), { at, playing: now ? now.i : null });
    this.$('.title').textContent = `${song.title} ✎`;
    this.$('header output').textContent = `${page + 1} / ${song.pages.length}`;
    const last = sheet.page === song.pages.length - 1;
    this.$('[data-do=next]').textContent = last ? '＋' : '›';
    this.$('[data-do=next]').setAttribute('aria-label', last ? '新しいページを足す' : '次のページ');
    this.$('[data-do=next]').disabled = last && !sheet.steps.length;
    this.$('[data-do=prev]').disabled = !sheet.page;
    this.$('[data-do=play]').textContent = now ? '■ 止める' : sheet.page || sheet.at !== null ? '▶ ここから' : '▶ 聴く';
    this.$('[data-do=insert]').disabled = sheet.at === null;
    this.$('[data-do=undo]').disabled = !sheet.past.length;
    const d = sheet.at === null ? this.d : sheet.steps[sheet.at].d;
    for (const b of this.root.querySelectorAll('[data-d]')) b.setAttribute('aria-pressed', +b.dataset.d === d);
    this.$('[data-do=join]').setAttribute('aria-pressed', this.join);
    this.$('.more output').textContent = `${song.bpm}`;
    for (const b of this.root.querySelectorAll('[data-beat]')) b.setAttribute('aria-pressed', +b.dataset.beat === song.beat);
    // 選んでいる音の鍵を光らせる
    const lit = now ? song.pages[now.page][now.i].n : sheet.at !== null ? sheet.steps[sheet.at].n : [];
    for (const b of this.root.querySelectorAll('.keys button')) b.classList.toggle('lit', lit.includes(+b.dataset.n));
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
      this.down.set(e.pointerId, this.sing(+key.dataset.n));
      key.classList.add('on');
      this.enter(+key.dataset.n);
    }
  }

  enter(n) {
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
      const step = e.target.closest('[data-i]'), end = e.target.closest('[data-end]');
      if (!sheet || (!step && !end)) return;
      this.stop();
      this.$('.more').hidden = true;
      sheet.at = step ? +step.dataset.i : null;
      if (step) for (const n of sheet.steps[sheet.at].n) setTimeout(this.sing(n), 350);
      this.draw();
      return;
    }
    if (data.n) { if (!e.detail) { setTimeout(this.sing(+data.n), 350); this.enter(+data.n); } return; }       // キーボードや読み上げからの操作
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
    else if (act === 'left' || act === 'right') { sheet.move(act === 'left' ? -1 : 1); this.draw(); }
    else if (act === 'insert') this.save(sheet.insert(this.d) || '空きを入れました。鍵盤を押すと、ここに入ります');
    else if (act === 'undo') { sheet.undo(); this.save(); }
    else if (act === 'remove') { sheet.remove(); this.save(); }
    else if (act === 'more') this.$('.more').hidden = !this.$('.more').hidden;
    else if (act === 'slow' || act === 'fast') { song.bpm = Math.max(40, Math.min(200, song.bpm + (act === 'slow' ? -4 : 4))); this.save(); }
    else if (act === 'copy') { sheet.copyPage(); this.save('同じページをうしろに足しました'); }
    else if (act === 'drop') { sheet.dropPage(); this.save('ページを消しました。「もどす」で戻せます'); }
    this.$('[data-do=more]').setAttribute('aria-expanded', !this.$('.more').hidden);
  }

  /** パソコンのキー操作 */
  key(e) {
    if (!this.open || !this.sheet || e.altKey) return;
    const act = (e.ctrlKey || e.metaKey) ? (e.code === 'KeyZ' ? 'undo' : '') : { ArrowLeft: 'left', ArrowRight: 'right', Backspace: 'remove', Delete: 'remove', Space: 'play', KeyR: 'rest' }[e.code];
    if (!act) return;
    e.preventDefault();
    this.$(`[data-do=${act}]`).click();
  }

  /** 選んでいる音符、なければ開いているページの頭から鳴らす */
  play() {
    const { sheet } = this, { song } = sheet, list = [];
    song.pages.forEach((p, page) => p.forEach((s, i) => { if (page > sheet.page || (page === sheet.page && i >= (sheet.at ?? 0))) list.push({ ...s, page, i }); }));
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
      this.draw();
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
    if (this.sheet) this.draw();
  }
}
