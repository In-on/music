import { FISH } from './angling.js';
import { ASSETS } from './site.js';
import { ANIMALS, face } from './animals.js';

// 右端の真ん中から開くスマホ。アプリを選ぶと、横向きになって画面いっぱいに広がる
const svg = (body, box = 48) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${body}</svg>`;
const ICONS = {
  bag: svg('<path d="M20 11V9.5a4 4 0 0 1 8 0V11" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M12 22a12 12 0 0 1 24 0v15a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4Z" fill="#fff"/><path d="M8.5 27.5v8M39.5 27.5v8" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M17 21h14" stroke="#d98032" stroke-width="2.4" stroke-linecap="round"/><rect x="16.5" y="27" width="15" height="9.5" rx="3" fill="none" stroke="#d98032" stroke-width="2.4"/><path d="M24 27v4" stroke="#d98032" stroke-width="2.4" stroke-linecap="round"/>'),
  book: svg('<path d="M24 13c-4-3-9-3.6-14-3v25c5-.6 10 0 14 3 4-3 9-3.6 14-3V10c-5-.6-10 0-14 3Z" fill="#fff"/><path d="M24 13v25" stroke="#2f8f9d" stroke-width="2"/><path d="M27.5 24c2-2.6 5-2.6 7 0-2 2.6-5 2.6-7 0Zm7 0 2-1.800v3.600Z" fill="#2f8f9d"/><path d="M13 18.500h7M13 23h7M13 27.500h5" stroke="#2f8f9d" stroke-width="1.8" stroke-linecap="round"/>'),
  who: svg('<ellipse cx="24" cy="31" rx="9" ry="7.5" fill="#fff"/><ellipse cx="12.500" cy="23" rx="4" ry="5" fill="#fff"/><ellipse cx="35.500" cy="23" rx="4" ry="5" fill="#fff"/><ellipse cx="19" cy="15.500" rx="4" ry="5.300" fill="#fff"/><ellipse cx="29" cy="15.500" rx="4" ry="5.300" fill="#fff"/>'),
  map: svg('<path d="m8 13 10-4 12 4 10-4v26l-10 4-12-4-10 4Z" fill="#fff" fill-opacity=".45"/><path d="M18 9v26M30 13v26" stroke="#fff" stroke-width="1.8"/><path d="M24 34c-6-7-8.5-10.5-8.5-14.500a8.5 8.5 0 0 1 17 0C32.5 23.5 30 27 24 34Z" fill="#fff"/><circle cx="24" cy="19.5" r="3.5" fill="#3a9a56"/>'),
  sky: svg('<circle cx="19" cy="20" r="8" fill="#ffd84d"/><path d="M19 6.500v3M19 30.500v3M5.5 20h3M29.5 20h3M9.5 10.500l2 2M28.5 10.500l-2 2M9.5 29.500l2-2" stroke="#ffd84d" stroke-width="2.6" stroke-linecap="round"/><path d="M38.5 32.500A10.5 10.5 0 1 1 28 21a8.5 8.5 0 0 0 10.5 11.500Z" fill="#fff"/>'),
  sheet: svg('<path d="M18 33V13l18-4v20" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><path d="m18 18 18-4" stroke="#fff" stroke-width="3.2"/><ellipse cx="13.5" cy="33.5" rx="5.5" ry="4.3" fill="#fff"/><ellipse cx="31.5" cy="29.5" rx="5.5" ry="4.3" fill="#fff"/>'),
  help: svg('<path d="M17 18a7 7 0 1 1 10.5 6c-2.5 1.5-3.5 2.7-3.5 5.5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="36.5" r="2.7" fill="#fff"/>'),
};
const APPS = [['bag', '持ち物'], ['book', '図鑑'], ['who', 'どうぶつ'], ['map', '移動'], ['sky', '時間'], ['sheet', '譜面'], ['help', '遊び方']];
const ROD = svg('<path d="M8 40 38 8" stroke="#b98a3c" stroke-width="3" stroke-linecap="round"/><path d="m8 40 7-7.5" stroke="#5a2414" stroke-width="5" stroke-linecap="round"/><path d="M38 8c3 8 2 15 1 22" fill="none" stroke="#8a93a0" stroke-width="1.2"/><circle cx="39" cy="32" r="3.6" fill="#fff" stroke="#c9b39d" stroke-width=".6"/><path d="M35.4 32a3.6 3.6 0 0 1 7.2 0Z" fill="#d8301c"/>');
const FISHY = svg('<path d="M6 24c6-10 20-12 29-2l7-6c-1.500 5-1.500 11 0 16l-7-6C26 36 12 34 6 24Z" fill="#4fb3c4" stroke="#1f7588" stroke-width="1.800" stroke-linejoin="round"/><circle cx="14" cy="22" r="2" fill="#17343b"/><path d="M20 18c2 4 2 8 0 12" fill="none" stroke="#1f7588" stroke-width="1.600" stroke-linecap="round"/>');
const SPOTS = {                                                  // 行き先の絵
  piano: ['#3f7d3a', svg('<path d="M10 30h28v-9c0-6-6-4-8-9s-6-6-10-6-10 2-10 9Z" fill="#fff"/><path d="M13 30v10M35 30v10M24 30v8" stroke="#fff" stroke-width="3"/>')],
  river: ['#4f8f5a', svg('<path d="M15 9c9 5-3 10 5 15s-4 9 3 15M29 9c9 5-3 10 5 15s-4 9 3 15" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>')],
  lake: ['#2f8f9d', svg('<path d="M10 20c4 0 5-3 9.3-3s5.4 3 9.4 3 5.3-3 9.3-3M10 28c4 0 5-3 9.3-3s5.4 3 9.4 3 5.3-3 9.3-3M10 36c4 0 5-3 9.3-3s5.4 3 9.4 3 5.3-3 9.3-3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>')],
  tree: ['#6b8f2f', svg('<path d="M24 6a10 10 0 0 1 10 9 8 8 0 0 1-2 15H16a8 8 0 0 1-2-15 10 10 0 0 1 10-9Z" fill="#fff"/><path d="M20 28h8v14h-8Z" fill="#fff"/>')],
  den: ['#a05f2c', svg('<path d="M15 41V22a9 9 0 0 1 18 0v19Z" fill="#fff"/><circle cx="29" cy="31" r="1.8" fill="#a05f2c"/>')],
  gym: ['#3f6ea8', svg('<path d="M7 40V20Q24 6 41 20v20Z" fill="#fff"/><path d="M15 40V28h18v12Z" fill="#3f6ea8"/><path d="M15 28h18v4c-3 3-6 3-9 0-3 3-6 3-9 0Z" fill="#ffd27a"/>')],
  music: ['#a8642f', svg('<rect x="7" y="10" width="34" height="22" rx="2.5" fill="#fff"/><path d="M11 16h26M11 20h26M11 24h26" stroke="#a8642f" stroke-width="1.4"/><path d="M20 26v-10l9-2v10" fill="none" stroke="#a8642f" stroke-width="2.4"/><ellipse cx="18" cy="26.500" rx="3" ry="2.300" fill="#a8642f"/><ellipse cx="27" cy="24.500" rx="3" ry="2.300" fill="#a8642f"/><path d="M13 32l-3 9M35 32l3 9" stroke="#fff" stroke-width="3" stroke-linecap="round"/>')],
  hall: ['#8a2c3a', svg('<path d="M8 18 24 8l16 10v3H8Z" fill="#fff"/><path d="M12 23h4v13h-4zM22 23h4v13h-4zM32 23h4v13h-4zM9 38h30v3.500H9Z" fill="#fff"/>')],
};

/** 図鑑の左上の王冠マーク */
const CROWN = '<svg class="crown" viewBox="0 0 40 32" role="img" aria-label="王冠サイズを釣った"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe17a"/><stop offset=".55" stop-color="#ffb62a"/><stop offset="1" stop-color="#d98200"/></linearGradient><radialGradient id="cl"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff6c8" stop-opacity=".95"/><stop offset="1" stop-color="#ffd040" stop-opacity="0"/></radialGradient></defs><path d="M5 27 3 10l9 7 8-13 8 13 9-7-2 17z" fill="url(#cg)" stroke="#a65f00" stroke-width="1.400" stroke-linejoin="round"/><rect x="5" y="24.500" width="30" height="5" rx="2" fill="url(#cg)" stroke="#a65f00" stroke-width="1.200"/><g fill="#ffe9a6" stroke="#b87a14" stroke-width=".8"><circle cx="3.500" cy="9.500" r="2.400"/><circle cx="20" cy="4" r="2.600"/><circle cx="36.500" cy="9.500" r="2.400"/></g><circle cx="20" cy="17.500" r="9" fill="url(#cl)"/></svg>';
export class Phone {
  /** on: {spots(), here(), go(id), hours(), hour(), setHour(id), who() いまのどうぶつ, be(id) どうぶつを変える, take(id), look(id, 枠) 図鑑の魚を3Dで見せる(null でやめる), compose(), opened(), closed()} */
  constructor({ button, pack, root, bag, phone, on }) {
    Object.assign(this, { button, pack, root, box: bag, touch: phone, on, open: false, app: null, seen: true });
    root.innerHTML = `<div class="case"><div class="screen"><div class="bar"><time></time><i></i><span>${svg('<path d="M3 17h3v4H3zM8.5 13h3v8h-3zM14 9h3v12h-3zM19.5 5h3v16h-3z" fill="currentColor"/>', 26)}${svg('<rect x="2" y="7" width="20" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="4.5" y="9.5" width="13" height="7" rx="1.6" fill="currentColor"/><path d="M24 11v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>', 26)}</span></div><div class="body"></div><button class="home" aria-label="ホームへもどる"></button></div></div>`;
    this.body = root.querySelector('.body');
    button.addEventListener('click', () => { button.blur(); this.toggle(); });
    pack.addEventListener('click', () => { pack.blur(); this.show('bag'); });
    root.addEventListener('click', (e) => {
      if (e.target === root) { this.close(); return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close !== undefined) this.close(); else if (b.classList.contains('home')) { if (this.app && !this.direct) this.draw(null); else this.close(); } else if (b.dataset.app) this.launch(b.dataset.app); else if (b.dataset.back !== undefined) this.draw(b.dataset.back || null);
      else if (b.dataset.fish) this.draw('book', b.dataset.fish); else if (b.dataset.tab) { this.tab = b.dataset.tab; this.pick = null; this.draw('bag'); } else if (b.dataset.pick) { this.pick = b.dataset.pick; this.draw('bag'); } else if (b.dataset.take) { this.close(); on.take(b.dataset.take); } else if (b.dataset.go) { this.close(); on.go(b.dataset.go); } else if (b.dataset.hour) { this.close(); on.setHour(b.dataset.hour); } else if (b.dataset.who) { this.close(); on.be(b.dataset.who); }
    });
    this.clock = () => { const d = new Date(); root.querySelector('time').textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  }

  toggle() { if (this.open) this.close(); else this.show(); }
  /** app を渡すと、そのアプリをじかに開く(持ち物ボタン) */
  show(app = null) {
    if (this.open) return;
    this.open = true; this.pick = null; this.direct = !!app; this.clock(); this.timer = setInterval(this.clock, 5000); this.draw(app);
    this.root.hidden = false; this.button.setAttribute('aria-expanded', 'true'); this.on.opened();
  }
  close() {
    if (!this.open) return;
    this.open = false; this.on.look(null); clearInterval(this.timer); this.root.hidden = true; this.button.setAttribute('aria-expanded', 'false'); this.on.closed();
  }
  launch(id) { if (id === 'sheet') { this.close(); this.on.compose(); } else this.draw(id); }
  /** 図鑑に新しい魚がのったら、アイコンに印を付ける */
  news() { this.seen = false; this.button.classList.add('new'); }

  draw(app, more) {
    const list = this.app === 'book' && !this.fish, now = this.roll()?.scrollTop ?? 0; if (list) this.shelf = now; else if (app !== 'book') this.shelf = 0;
    const fish = app === 'book' && more ? more : null, was = fish ? 0 : app === 'book' ? this.shelf : this.app === app ? now : 0; this.app = app; this.fish = fish; this.on.look(null); if (app !== 'bag') this.pick = null; this.root.classList.toggle('wide', !!app);
    if (app === 'book') { this.seen = true; this.button.classList.remove('new'); }
    const title = APPS.find(([k]) => k === app)?.[1], page = app && this[app](more), back = fish ? 'book' : '';
    this.root.querySelector('.screen').dataset.app = app ?? '';
    this.body.innerHTML = app ? `<header>${this.direct ? '' : `<button data-back="${back}" aria-label="${fish ? '一覧へもどる' : 'もどる'}">‹</button>`}<h2>${title}</h2><button data-close aria-label="閉じる">×</button></header><div class="page ${app}${fish ? ' one' : ''}">${page}</div>`
      : `<div class="apps">${APPS.map(([k, name]) => `<button data-app="${k}"><span class="icon ${k}">${ICONS[k]}${k === 'book' && !this.seen ? '<b></b>' : ''}</span>${name}</button>`).join('')}</div>`;
    if (was) this.roll().scrollTop = was;
    const stage = this.body.querySelector('.stage'); if (stage) this.on.look(fish, stage);
  }

  /** 一覧のうち、上下に動く所。選び直しても、見ていた場所のままにする */
  roll() { return this.body.querySelector('.page'); }

  // ---------- アプリの中身 ----------
  caught() { return FISH.map((f) => [f, this.box.get(f.id)]).filter(([, r]) => r); }
  /** 上で道具と魚を選び、下にその中身を並べる */
  bag() {
    const inside = (pic, name, about, n = '') => `<span class="pic">${pic}</span><b>${name}</b><small>${about}</small>${n && `<em>${n}</em>`}`, fish = this.caught(), held = fish.find(([f]) => f.id === this.pick);
    const tab = this.tab ?? 'tool', tabs = [['tool', '道具', ROD], ['fish', '魚', FISHY]].map(([id, name, pic]) => `<button data-tab="${id}" aria-pressed="${id === tab}">${pic}${name}</button>`).join('');
    return `<div class="tabs">${tabs}</div>${tab === 'tool' ? `<div class="tiles"><div class="item">${inside(ROD, '竹の釣り竿', '妄想の湖と川で使えます')}</div></div>` : fish.length ? `<div class="tiles">${fish.map(([f, r]) => `<button class="item" data-pick="${f.id}" aria-pressed="${f === held?.[0]}">${inside(`<img src="${ASSETS + f.image}" alt="" loading="lazy">`, f.name, `最高 ${r.best.toFixed(1)} cm`, `×${r.n}`)}</button>`).join('')}</div><div class="take">${held ? `<p><b>${held[0].name}</b>頭の上にかかげて、自慢します</p><button data-take="${held[0].id}">取り出す</button>` : '<p>魚を選ぶと、取り出せます</p>'}</div>` : '<p class="none">まだありません。<br>湖か川で釣ってみましょう</p>'}`;
  }
  help() {
    const rows = this.touch ? [['左側をドラッグ', '歩く・走る'], ['右側をスワイプ', '見まわす'], ['2本の指', '近づく・離れる'], ['ジャンプ', '右下のボタン']] : [['W A S D', '歩く'], ['Shift', '走る'], ['スペース', 'ジャンプ'], ['E', 'ピアノ・扉・釣り'], ['Q', 'スマホ'], ['B', '持ち物'], ['ホイール', '近づく・離れる']];
    return `<section><h3>歩く</h3><dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section><section><h3>釣り</h3><ol><li>湖か川のそばで「釣りをする」</li><li>「投げる」を長く押し、好きな所ではなす</li><li>しばらく待つと、魚の影が来てウキをつんつんする</li><li>ウキが深くしずんだら、すぐ「引く！」</li><li>リールの針が丸に来たら押す。青い所は押し続ける</li><li>うまく押すと、上の魚が右へ進む。のがすと左へ下がり、左のはしまで行くと逃げられる</li></ol></section>`;
  }
  map() {
    const here = this.on.here();
    return `<div class="list">${this.on.spots().map(([id, name, about]) => `<button data-go="${id}"${id === here ? ' disabled' : ''}><span class="spot" style="background:${SPOTS[id][0]}">${SPOTS[id][1]}</span><span><b>${name}</b><small>${id === here ? 'いまいる場所' : about}</small></span></button>`).join('')}</div>`;
  }
  sky() { const now = this.on.hour(); return `<div class="hours">${this.on.hours().map(([id, name]) => `<button data-hour="${id}" class="${id}" aria-pressed="${id === now}">${name}</button>`).join('')}</div><p class="hint">草原の空と明かりが変わります</p>`; }
  who() { const now = this.on.who(); return `<div class="cards">${ANIMALS.map((a) => `<button data-who="${a.id}" aria-pressed="${a.id === now}"><img src="${ASSETS + face(a.id)}" alt=""><b>${a.name}</b><small>${a.coat ?? '&nbsp;'}</small></button>`).join('')}</div>`; }
  /** 魚の絵を並べた一覧。id を渡すと、その魚を大きく見せる */
  book(id) {
    if (!id) return `<p class="count">魚　${this.caught().length} / ${FISH.length} 種類</p><div class="cards">${FISH.map((k) => { const q = this.box.get(k.id); return `<button data-fish="${k.id}" class="${q ? '' : 'unknown'}">${q?.crown ? CROWN : ''}<img src="${ASSETS + k.image}" alt="" loading="lazy"><b>${q ? k.name : '？？？'}</b></button>`; }).join('')}</div>`;
    const f = FISH.find((k) => k.id === id), r = this.box.get(id), img = `<img src="${ASSETS + f.image}" alt="${r ? f.name : ''}">`;
    return r ? `<div class="big stage"><canvas></canvas>${img}<span class="turn">${svg('<path d="M9 18c3-4 9-6 15-6 9 0 16 4 16 9s-7 9-16 9c-3 0-6-.4-8.500-1.200" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="m21 23-7 5.500 6.500 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')}横になぞると回ります</span></div><div class="about"><div class="read"><h3>${f.name}</h3><p>${f.text}</p><dl><div><dt>最高記録</dt><dd>${r.best.toFixed(1)} cm</dd></div><div><dt>釣った数</dt><dd>${r.n}匹</dd></div><div><dt>すみか</dt><dd>${f.place}</dd></div><div><dt>初めて釣った日</dt><dd>${r.first || 'まだ'}</dd></div></dl></div><button class="show" data-take="${f.id}">自慢する</button></div>`
      : `<div class="big unknown">${img}</div><div class="about"><h3>？？？</h3><p>まだ釣ったことがない魚です。${f.place}で釣れるようです。</p></div>`;
  }
}
