// 初めて開いたときだけ出す、譜面作りの案内。押す場所を光らせて、そばに短い説明を出す
const KEY = 'tour', GAP = 14, EDGE = 10;
const STEPS = {
  open: { n: 1, at: '#compose', text: '<b>自分の譜面を作れます</b>まず、右上のこのボタンを押してください。', pc: 'パソコンは、Escキーでマウスを戻してから押します。' },
  type: { n: 2, at: '#sheet .new', text: '<b>譜面のタイプを選びます</b>迷ったら、左の「15音・ボタンで」がおすすめです。' },
  listen: { n: 3, at: '#sheet .listen', text: '<b>録音して譜面にできます</b>「聞き取る」を押して、ピアノの曲を録音すると、自動で譜面になります。', next: '次へ' },
  name: { n: 4, at: '#sheet .title', text: '<b>曲の名前を変えられます</b>左上の曲名を押して、好きな名前を入れてください。', next: 'わかった' },
};

/** 今の画面で出す案内。無ければ null。listened: 録音の説明まで済んだか */
export function stepFor({ sheet, editing, hearing, saying, button, listened }) {
  if (!sheet) return button && !listened ? 'open' : null;
  if (!editing) return listened ? null : 'type';
  if (hearing || saying) return null;
  return listened ? 'name' : 'listen';
}

export class Tour {
  /** hud: 案内を重ねる要素、store: 見終わったことを覚える所 */
  constructor({ hud, composer, store }) {
    Object.assign(this, { hud, composer, store, listened: false, step: null });
    this.active = !store.getItem(KEY);
  }

  start() {
    if (!this.active || this.box) return;
    this.ring = Object.assign(document.createElement('div'), { id: 'tourring', hidden: true });
    this.box = Object.assign(document.createElement('div'), { id: 'tour', hidden: true });
    this.box.setAttribute('role', 'status');
    this.hud.append(this.ring, this.box);
    this.box.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.tour;
      if (act === 'next' && this.step === 'listen') { this.listened = true; this.update(); } else if (act) this.end();
    });
    // 録音した譜面を入れたら名前の案内へ、曲名を押したらおしまい
    this.hud.addEventListener('click', this.tap = (e) => {
      if (e.target.closest('[data-hear=take]')) this.listened = true;
      if (this.step === 'name' && e.target.closest('[data-do=title]')) this.end(); else setTimeout(() => this.update());
    });
    this.timer = setInterval(() => this.update(), 250);
    this.update();
  }

  end() {
    this.active = false;
    this.store.setItem(KEY, '1');
    clearInterval(this.timer);
    this.hud.removeEventListener('click', this.tap);
    this.box?.remove();
    this.ring?.remove();
  }

  update() {
    if (!this.active) return;
    const { composer: c, hud } = this, find = (q) => hud.querySelector(q);
    const id = stepFor({ sheet: c.open, editing: !!c.sheet, hearing: !find('#sheet .hear').hidden, saying: find('#sheet .say').classList.contains('on'), button: !find('#compose').hidden, listened: this.listened });
    const s = STEPS[id], el = s && find(s.at);
    this.box.hidden = this.ring.hidden = !el;
    if (id !== this.step) {
      this.step = id;
      if (s) this.box.innerHTML = `<p>${s.text}${s.pc ? `<span class="pc">${s.pc}</span>` : ''}</p><div><small>${s.n} / 4</small><button data-tour="end">案内を閉じる</button>${s.next ? `<button data-tour="next" class="go">${s.next}</button>` : ''}</div>`;
    }
    if (!el) return;
    // 縦持ちで画面を回しているときも合うように、画面ではなく hud の中での位置を測る
    let x = 0, y = 0;
    for (let e = el; e && e !== hud; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    const w = el.offsetWidth, h = el.offsetHeight, mid = x + (id === 'name' ? Math.min(w, 130) : w) / 2, mine = this.box.offsetWidth, left = Math.max(EDGE, Math.min(hud.clientWidth - mine - EDGE, mid - mine / 2));
    Object.assign(this.ring.style, { left: x - 5 + 'px', top: y - 5 + 'px', width: w + 10 + 'px', height: h + 10 + 'px' });
    Object.assign(this.box.style, { left: left + 'px', top: y + h + GAP + 'px' });
    this.box.style.setProperty('--tip', Math.max(16, Math.min(mine - 16, mid - left)) + 'px');
  }
}
