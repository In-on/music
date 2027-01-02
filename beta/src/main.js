import * as THREE from 'three';
import { Audience } from './audience.js';
import { Avatar, Stage } from './avatar.js';
import { find } from './animals.js';
import { Composer } from './compose.js';
import { Tour } from './tour.js';
import { Breeze } from './breeze.js';
import { Den } from './den.js';
import { Door } from './door.js';
import { Guide } from './guide.js';
import { Input } from './input.js';
import { Key } from './keys.js';
import { Bag } from './angling.js';
import { Boast } from './boast.js';
import { Fishing } from './fishing.js';
import { Phone } from './phone.js';
import { Showcase } from './showcase.js';
import { C, DOCK, FACE, FURNITURE, GATE, HOME as TREE, LAKE, RIVER, ROOM, STUMP, WATER, height, lakeAway, pathAway, riverAway } from './land.js';
import { Meadow } from './meadow.js';
import { MySongs, isEmpty, toDream, toPlay } from './mysongs.js';
import { Notes } from './notes.js';
import { Piano } from './piano.js';
import { Player } from './player.js';
import { PianoSound } from './sound.js';
import { Best, Score, pace } from './score.js';
import { postUrl } from './share.js';
import { ASSETS as BASE, store, OPEN } from './site.js';
import { countUp, drawWeb, gleam } from './web.js';
import { Steps } from './steps.js';
import { SONGS, DREAMS, openDream } from './songs.js';
import { Dream } from './dream.js';
import { Sparkle } from './sparkle.js';
import { Wheel } from './wheel.js';
import { HOURS } from './nature.js';
import { Walker } from './walker.js';
import { loadWorld } from './world.js';
import { VENUES, Venue } from './venue.js';
import { Drums } from './drums.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const phone = matchMedia('(pointer: coarse)').matches;
const quality = query.get('q') ?? (phone ? 'lo' : 'hi');
const EXPOSURE = 1.4;

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = EXPOSURE;
renderer.shadowMap.enabled = true;               // 影を作る光は草原にだけある
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0605);
// いる場所。meadow は三人称で歩く草原、den は大木の中の部屋、gym と music は学校の体育館と音楽室、hall は一人称で歩く音楽ホール
let place = 'meadow';
const camera = new THREE.PerspectiveCamera(50, 1, 0.12, 330);

// 重いときは描画の細かさを自動で下げる
let scale = Math.min(devicePixelRatio, phone ? 1.4 : 2);
const full = scale, minScale = Math.min(scale, 0.8);
// 表示の大きさ。スマホを縦に持っているときは、幅と高さを入れ替えて中身を90度回し、いつも横画面にする
const view = { w: 1, h: 1, turned: false };
// スマホで弾いている間は、きれいさよりタップの速さを優先する。playing 弾いているか、relief タップがまだ待たされるときに軽くする段階
let playing = false, relief = 0, wait = 0, quietUntil = 0;
/** 指が触れてから受け取るまでの待ち時間を測り、長ければ描画をさらに軽くする */
function felt(e) {
  if (!playing) return;
  const now = performance.now(), ms = now - e.timeStamp;
  quietUntil = now + 45;                      // 音と次の指を先に通すため、直後の描画を少し待つ
  if (!(ms >= 0 && ms < 500)) return;
  wait += (ms - wait) * .2;
  if (wait > 18 && relief < 2) { relief++; wait = 8; setTimeout(resize, 60); }
}
function resize() {
  view.turned = phone && innerHeight > innerWidth;
  view.w = view.turned ? innerHeight : innerWidth;
  view.h = view.turned ? innerWidth : innerHeight;
  const root = document.documentElement;
  root.classList.toggle('turn', view.turned);
  root.style.setProperty('--long', view.w + 'px');
  root.style.setProperty('--short', view.h + 'px');
  renderer.setPixelRatio(playing ? Math.min(scale, [1.25, 1, .75][relief]) : scale);
  renderer.setSize(view.w, view.h, false);
  camera.aspect = view.w / view.h;
  camera.fov = place === 'meadow' ? 50 : place === 'den' ? 62 : VENUES[place] ? 56 : camera.aspect < 1 ? 76 : 62;
  [camera.near, camera.far] = place !== 'hall' ? [.12, 330] : [.05, 60];
  camera.updateProjectionMatrix();
}
/** 画面に触れた位置を、横画面の中での位置に直す */
const point = (e) => (view.turned ? [e.clientY, innerWidth - e.clientX, view.w] : [e.clientX, e.clientY, view.w]);
/** 対応している機種では、全画面にして本当に横向きへ固定する(iPhoneは非対応なので回した表示のまま) */
async function landscape() {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch { /* 同上 */ }
}
addEventListener('resize', resize);
resize();

let noteTimer;
function note(text) {
  $('note').textContent = text;
  $('note').classList.add('on');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => $('note').classList.remove('on'), 3200);
}

/** 続けられなくなったとき。ホーム画面から開くと再読み込みのボタンが無いので、押したら読み込み直せるようにする */
let broken = false;
function giveUp(text) {
  broken = true;
  $('start').hidden = false;
  $('go').disabled = false;
  $('go').textContent = text;
  $('go').onclick = () => location.reload();
}
$('view').addEventListener('webglcontextlost', () => giveUp('表示が止まりました。押すと読み込み直します'));

async function boot() {
  const meadow = new Meadow(renderer, quality);
  await meadow.load((f) => { $('go').textContent = `読み込み中 ${Math.min(99, Math.round(f * 100))}%`; });
  const { layout } = meadow;
  const walker = new Walker({ ...meadow.plan, boxes: meadow.boxes }, [C.x - .5, C.z + 8.6]);
  // 音楽ホールは、入るときに読み込む。player は今いる場所を歩く人
  let world = null, door = null, player = walker, boxes = [];
  const sound = new PianoSound();
  sound.fetchAll();
  const steps = new Steps(sound), breeze = new Breeze(sound);
  const piano = new Piano({ layout, keys: meadow.keys }, sound);
  // ピアノを弾くキャラクター。ホールを先に見せ、裏で読み込む。読み込めなくても演奏はできる
  const avatar = new Avatar({ env: { hall: meadow.scene.environment } }, piano, quality), stage = new Stage(), notes = new Notes(meadow.stand, phone);
  const outdoors = () => avatar.settleIn(meadow.scene, meadow.scene.environment, true, meadow.hour === 'night' ? .85 : .62);
  avatar.show(true);
  const avatarReady = avatar.load(BASE, find(store.getItem('animal')).id).catch((e) => { console.warn(e); return avatar.load(BASE); }).then(() => { outdoors(); avatar.follow(walker); return renderer.compileAsync(avatar.root, camera, meadow.scene); }).catch((e) => console.warn('キャラクターを読み込めませんでした', e));
  let target = null;
  // 採点モード。home は元のボタンの配置、greeted はステージに出て拍手をもらったか
  let contest = null, audience = null;
  const best = new Best(store);

  // 音のボタン。n は真ん中のドからの半音、oct はオクターブ(色分けに使う)、x と y は並べる升目
  const STEPS = [0, 2, 4, 5, 7, 9, 11], NAMES = ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ'];
  const white = (i, x, y) => ({ n: 12 * Math.floor(i / 7) + STEPS[(i + 7) % 7], oct: Math.floor(i / 7), deg: (i + 7) % 7, x, y });
  const LAYOUTS = {
    // ドから順に5個ずつ3段
    simple: { min: -3, max: 2, keys: Array.from({ length: 15 }, (_, i) => white(i, i % 5, Math.floor(i / 5))) },
    // 上から高い・真ん中・低いの3段で、それぞれド〜シ
    three: { min: -2, max: 2, keys: [1, 0, -1].flatMap((oct, y) => Array.from({ length: 7 }, (_, d) => white(oct * 7 + d, d, y))) },
    // 21個と同じ3段に、一番上のドと、白鍵の間の黒鍵を足したもの
    full: { min: -2, max: 2, keys: [1, 0, -1].flatMap((oct, y) => {
      const x0 = y ? 0.5 : 0, row = [];
      for (let d = 0; d < (y ? 7 : 8); d++) {
        const k = white(oct * 7 + d, x0 + d, y);
        row.push(k);
        if (d < 7 && d !== 2 && d !== 6) row.push({ ...k, n: k.n + 1, x: k.x + 0.5, black: true });
      }
      return row;
    }) },
  };
  // tone は白鍵だけの配置(15個と21個)の調。sounding はいま鳴らしている調(黒鍵のある配置ではいつもハ長調のまま)
  const HOME = new Key();
  let tone = Key.from(store.getItem('tone')), sounding = HOME;
  const midiOf = (n) => 60 + 12 * piano.octave + sounding.move(n);
  let padAt = new Map();        // 真ん中のドからの半音 -> ボタンの n
  const padOf = (midi) => padAt.get(midi - 60 - 12 * piano.octave);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let layoutName = 'simple';
  if (Object.hasOwn(LAYOUTS, store.getItem('pads') ?? '')) layoutName = store.getItem('pads');
  const sparkle = new Sparkle($('sparkle'), phone);
  addEventListener('resize', () => sparkle.resize(view.w, view.h));
  sparkle.resize(view.w, view.h);
  let pads = new Map();         // n -> ボタン
  const spots = new Map();      // ボタン -> [位置と大きさ, 色]

  function pad(k) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `o${k.oct}${k.black ? ' black' : ''}`;
    el.style.setProperty('--x', k.x);
    el.style.setProperty('--y', k.y);
    el.innerHTML = '<em></em>' + (k.black ? '' : '<span></span>');
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault();
      if (dream.song) tapDream('pad' + e.pointerId, k.n); else piano.press('pad' + e.pointerId, midiOf(k.n), 0.45);
      felt(e);
    });
    // キーボードや読み上げ機能からの操作(指やマウスは pointerdown で鳴らし済み)
    el.addEventListener('click', (e) => {
      if (e.detail) return;
      if (dream.song) { tapDream('key' + k.n, k.n); setTimeout(() => untap('key' + k.n), 150); return; }
      piano.press('key' + k.n, midiOf(k.n), 0.45);
      setTimeout(() => piano.release('key' + k.n), 250);
    });
    return el;
  }
  /** 鳴らす調を変え、ボタンの文字を合わせる */
  function retune(key) {
    piano.releaseAll();
    sounding = key;
    padAt = new Map([...pads.keys()].map((n) => [key.move(n), n]));
    for (const k of LAYOUTS[layoutName].keys) {
      const el = pads.get(k.n), [name, mark] = key.label(k.deg), span = el.querySelector('span');
      el.setAttribute('aria-label', ['低い', '', '高い', 'さらに高い'][k.oct + 1] + name + (k.black ? 'のシャープ' : { '♯': 'のシャープ', '♭': 'のフラット' }[mark] ?? ''));
      if (!span) continue;
      span.className = name.length + mark.length > 2 ? 'long wide' : name.length > 1 ? 'long' : '';
      span.innerHTML = mark ? `<b>${name}<i>${mark}</i></b>` : name;
    }
    shift(0);
  }
  /** 調を選ぶ */
  function choose(key) {
    tone = key;
    store.setItem('tone', `${key}`);
    if (layoutName !== 'full') retune(key);
    showTone();
  }
  function showTone() {
    $('key').textContent = `調: ${tone.english} ${tone.name}`;
    $('keyof').hidden = tone.plain;
    $('keyof').textContent = `いまの調に合わせて、${tone.forSongs.name}で弾きます`;
    for (const b of document.querySelectorAll('[data-minor]')) b.setAttribute('aria-pressed', !!b.dataset.minor === tone.minor);
    $('tones').replaceChildren(...Array.from({ length: 12 }, (_, i) => {
      const key = new Key(i, tone.minor), b = document.createElement('button');
      b.innerHTML = `${key.root}<small><b>${key.english}</b>${key.name}</small>`;
      b.setAttribute('aria-pressed', i === tone.tonic);
      b.addEventListener('click', () => { choose(key); panel(null); });
      return b;
    }));
  }
  /** ボタンの配置を変える。採点モードの間だけの切り替え(keep が false)は保存しない */
  function setLayout(name, keep = true) {
    halt();
    piano.releaseAll();
    layoutName = name;
    if (keep) {
      if (contest) contest.home = name;
      store.setItem('pads', name);
    }
    pads = new Map(LAYOUTS[name].keys.map((k) => [k.n, pad(k)]));
    $('pads').className = name;
    $('pads').replaceChildren(...pads.values());
    spots.clear();
    tools();
    for (const b of document.querySelectorAll('[data-layout]')) b.setAttribute('aria-pressed', b.dataset.layout === name);
    retune(name === 'full' ? HOME : tone);
  }
  /** 曲を選ぶボタンの出し分け。採点モードでは妄想モードの曲だけを選べる */
  function tools() {
    $('dream').hidden = layoutName !== 'full' && !contest;
    $('key').hidden = layoutName === 'full' || !!contest;
    $('pick').hidden = !!contest;
    $('pick').textContent = '♪ 曲を選ぶ';
  }
  /** 開くパネルの id。null なら全部閉じる */
  function panel(id) {
    for (const [p, button] of [['settings', 'gear'], ['songs', 'pick'], ['dreams', 'dream'], ['keys', 'key']]) {
      $(p).hidden = p !== id;
      $(button).setAttribute('aria-expanded', p === id);
    }
  }
  $('gear').addEventListener('click', () => panel($('settings').hidden ? 'settings' : null));
  $('key').addEventListener('click', () => panel($('keys').hidden ? 'keys' : null));
  for (const b of document.querySelectorAll('[data-minor]')) b.addEventListener('click', () => choose(new Key(tone.tonic, !!b.dataset.minor)));
  showTone();

  // 曲の練習
  let song = null, rest = [], gap = 0, awake = null;      // rest は続けて聴く残りの曲、gap は曲間の待ち時間
  const light = (now, next) => pads.forEach((el, n) => {
    el.classList.toggle('now', now.includes(n));
    el.classList.toggle('soon', next.includes(n) && !now.includes(n));
  });
  /** 聴いている間は触らないので、スマホの画面が消えないようにする */
  function keepAwake(on) {
    awake?.then((l) => l?.release()).catch(() => {});
    awake = on && navigator.wakeLock ? navigator.wakeLock.request('screen').catch(() => null) : null;
  }
  function finish() {
    clearTimeout(gap);
    gap = 0;
    rest = [];
    loading = false;
    avatar.poise(null);
    keepAwake(false);
    light([], []);
    $('pads').classList.remove('guided', 'dreaming', 'watch');
    $('now').hidden = true;
    if (layoutName !== 'full' && sounding !== tone) retune(tone);
    tools();
  }
  function halt() { if (guide.song) guide.stop(); else if (gap || loading) finish(); dream.stop(); }

  // 妄想モード: どのボタンでも曲が進む
  const tapped = new Map();      // 押している指やキー -> ボタン
  function tapDream(who, n) {
    if (!dream.listen) dream.tap();
    const el = pads.get(n);
    if (!el) return;
    tapped.set(who, el);
    el.classList.add('tap');
    if (!calm) glitter('tap' + n, el);
  }
  function untap(who) {
    const el = tapped.get(who);
    if (!el || !tapped.delete(who) || [...tapped.values()].includes(el)) return;
    el.classList.remove('tap');
    for (const [n, b] of pads) if (b === el) sparkle.release('tap' + n);
  }
  const dream = new Dream({
    now: () => sound.ctx.currentTime,
    strike: (midi, vel, at) => piano.strike(midi, vel * (.95 + Math.random() * .08), at),
    show(at, total) { $('now').textContent = `${dream.listen ? '♪' : '✦'} ${dream.song.title}　${Math.round(at / total * 100)}%`; },
    tapped() {
      judge?.tap(performance.now() / 1000);
    },
    end(finished) {
      const { title } = dreamed, scored = judge;
      judge = null;
      finish();
      if (finished && scored) { showResult(title, scored.result()); return; }
      if (finished && contest) audience.applaud(4, .7);
      if (finished) note(dreamListen ? '演奏はここまでです' : `ブラボー！「${title}」を弾ききりました`);
    },
  });
  let dreamed = null, dreamListen = false, judge = null;      // judge は採点中の記録
  async function playDream(s, listen) {
    panel(null);
    halt();
    $('result').hidden = true;
    audience?.quiet();
    piano.releaseAll();
    dreamed = s;
    dreamListen = listen;
    $('note').classList.remove('on');
    $('now').hidden = false;
    $('now').textContent = '音を準備しています';
    $('dream').hidden = true;
    $('pick').hidden = false;
    $('pick').textContent = '■ やめる';
    $('pads').classList.add('dreaming');
    $('pads').classList.toggle('watch', listen);
    keepAwake(true);
    // 曲で使う音を先に開く。通信が遅くても、待つのは最長4秒
    loading = true;
    try { await openDream(s); } catch {
      if (loading && dreamed === s) { halt(); note('楽譜を読み込めませんでした。もう一度選んでください'); }
      return;
    }
    if (!loading || dreamed !== s) return;
    avatar.poise(s.notes);       // 音を開いている間に、手を最初の鍵へ運んでおく
    await Promise.race([sound.prepare(s.notes.map((n) => n.midi)), new Promise((ok) => setTimeout(ok, 4000))]);
    if (!loading || dreamed !== s) return;
    loading = false;
    dream.start(s, listen);
    if (contest && !listen) judge = new Score(pace(dream));
    if (!listen) $('now').textContent = `${s.title}　${contest ? 'お手本の速さや間を思い出して弾いてください' : '好きなボタンをリズムよく押してください'}`;
  }
  let loading = false;           // 妄想モードの音を準備している間
  const box = new MySongs(store);      // 自分で作った曲
  $('dream').addEventListener('click', () => panel($('dreams').hidden ? 'dreams' : null));
  const rows = new Map();        // 曲名 -> 一覧の行
  /** 自分で3オクターブの譜面を作った曲も、妄想モードの一覧に並べる。採点モードには出さない */
  function listOwn() {
    const own = box.all.filter((s) => s.layout === 'full' && !isEmpty(s));
    $('owndreams').hidden = !!contest || !own.length;
    $('dreammine').replaceChildren(...own.map((s) => {
      const li = document.createElement('div'), p = document.createElement('p');
      p.textContent = s.title;
      li.append(p);
      for (const [text, listen] of [['▶ 聴く', true], ['弾く', false]]) {
        const b = Object.assign(document.createElement('button'), { textContent: text });
        b.setAttribute('aria-label', s.title + (listen ? 'を聴く' : 'を妄想モードで弾く'));
        b.addEventListener('click', () => playDream(toDream(s), listen));
        li.append(b);
      }
      return li;
    }));
  }
  for (const s of DREAMS) {
    const li = document.createElement('div');
    li.innerHTML = `<p>${s.title}<b class="best"></b><small>${s.by}</small></p><button aria-label="${s.title}を聴く">▶ 聴く</button><button class="go">弾く</button>`;
    const [hear, go] = li.querySelectorAll('button');
    hear.addEventListener('click', () => playDream(s, true));
    go.addEventListener('click', () => playDream(s, false));
    $('dreamlist').append(li);
    rows.set(s.title, li);
  }
  /** 曲名の横の最高点と、ボタンの言葉を今の状態に合わせる */
  function listScores() {
    listOwn();
    for (const [title, li] of rows) {
      const top = best.get(title), go = li.querySelector('.go');
      li.querySelector('.best').textContent = top === null ? '' : `最高${top}点`;
      go.textContent = contest ? '採点' : '弾く';
      go.setAttribute('aria-label', title + (contest ? 'を弾いて採点する' : 'を妄想モードで弾く'));
    }
    $('dreamhint').textContent = contest ? 'どのボタンを押しても、その曲の音が鳴ります。「聴く」の演奏に、速さや間の取り方が近いほど高得点です。'
      : 'どのボタンを押しても、お手本どおりの音で曲が進みます。リズムよく押すだけで演奏できます。';
  }
  function showResult(title, r) {
    const before = best.get(title), record = best.put(title, r.total);
    listScores();
    panel(null);
    $('rtitle').textContent = title;
    countUp($('total').firstElementChild, r.total, calm);
    drawWeb($('web'), r);
    gleam($('gleam'), r.total);
    $('rbest').classList.toggle('new', record);
    $('rbest').textContent = record ? (before === null ? '初めての記録です' : `最高記録を更新！(前回${before}点)`) : `最高${best.get(title)}点`;
    $('words').replaceChildren(...r.words.map((w) => Object.assign(document.createElement('span'), { textContent: w })));
    $('result').hidden = false;
    $('post').href = postUrl(title, r.total);      // X はリンクとして開く
    audience.applaud(3.5 + r.total / 33, .4 + r.total / 170);
  }
  $('again').addEventListener('click', () => playDream(dreamed, false));
  $('other').addEventListener('click', () => { $('result').hidden = true; panel('dreams'); });
  $('shut').addEventListener('click', () => { $('result').hidden = true; });

  /** 採点モードに入る・やめる。入ると舞台裏から始まり、客席に観客が座る */
  function toggleContest() {
    if (piano.active) return;
    if (contest) {
      layoutName = contest.home;
      contest = null;
      audience.show(false);
      note('採点モードを終わりました');
    } else {
      contest = { home: layoutName, greeted: false };
      audience ??= new Audience(world, scene, quality);
      audience.prepare(sound);
      audience.show(true);
      player.teleport(...layout.spawn);
      player.yaw = layout.spawnYaw;
      player.pitch = 0;
      note('採点モード: ステージに出て、ピアノを弾いてください');
    }
    $('compose').hidden = !!contest;
    $('contest').textContent = contest ? '採点をやめる' : '採点モード';
    $('contest').setAttribute('aria-pressed', !!contest);
    listScores();
  }
  listScores();
  $('contest').addEventListener('click', () => { toggleContest(); $('contest').blur(); if (!phone) input.lock(); });
  const guide = new Guide({
    show(now, next, at, total) {
      light(now, next);
      $('now').textContent = `${guide.listen ? '♪ ' : ''}${song.title}　${at + 1} / ${total}`;
    },
    press: (n, vel) => piano.press('demo' + n, midiOf(n), 0.45, vel),
    release: (n) => piano.release('demo' + n),
    end(finished) {
      if (finished && rest.length) {
        light([], []);
        $('now').textContent = `つぎは「${rest[0].title}」`;
        gap = setTimeout(() => play(rest[0], true, rest.slice(1)), 2400);
        return;
      }
      finish();
      if (finished) note(guide.listen ? '演奏はここまでです' : `「${song.title}」を最後まで弾けました！`);
    },
  });
  function play(s, listen, more = []) {
    panel(null);
    setLayout(s.layout ?? 'simple', false);        // 練習曲は15個の配置用。選んである配置は変えない
    if (layoutName === 'simple') retune(tone.forSongs);
    $('key').hidden = true;
    song = s;
    rest = more;
    $('note').classList.remove('on');
    $('now').hidden = false;
    $('pick').textContent = '■ やめる';
    $('pads').classList.add('guided');
    if (listen) keepAwake(true);
    guide.start(s, listen);
  }
  $('pick').addEventListener('click', () => { if (guide.song || gap || dream.song || loading) halt(); else panel($('songs').hidden ? 'songs' : null); });
  $('all').addEventListener('click', () => play(SONGS[0], true, SONGS.slice(1)));
  for (const s of SONGS) {
    const li = document.createElement('div');
    li.innerHTML = `<p>${s.title}<small>${s.by}</small></p><button aria-label="${s.title}を聴く">▶ 聴く</button><button aria-label="${s.title}を弾く">弾く</button>`;
    const [hear, go] = li.querySelectorAll('button');
    hear.addEventListener('click', () => play(s, true));
    go.addEventListener('click', () => play(s, false));
    $('list').append(li);
  }
  // 自分で作った曲
  function listMine() {
    listOwn();
    $('mine').replaceChildren(...box.all.map((s) => {
      const li = document.createElement('div'), p = document.createElement('p'), ready = toPlay(s);
      p.textContent = s.title;
      p.append(Object.assign(document.createElement('small'), { textContent: s.layout === 'full' ? '3オクターブ' : '15音' }));
      li.append(p);
      for (const [text, act] of [['▶ 聴く', () => play(ready, true)], ['弾く', () => play(ready, false)], ...(s.layout === 'full' ? [['✦ 妄想', () => { setLayout('full', false); playDream(toDream(s), false); }]] : []), ['直す', () => compose(s.id)]]) {
        const b = Object.assign(document.createElement('button'), { textContent: text, disabled: text !== '直す' && !ready.steps.length });
        b.setAttribute('aria-label', s.title + 'を' + (text === '✦ 妄想' ? '妄想モードで弾く' : text.replace('▶ ', '')));
        b.addEventListener('click', act);
        li.append(b);
      }
      return li;
    }));
    if (!box.all.length) $('mine').innerHTML = '<p class="none">まだありません。作った曲がここに入ります</p>';
  }
  const composer = new Composer({ sound, box, root: $('sheet'), changed: listMine, closed: () => { input.enabled = true; } });
  const tour = composer.tour = new Tour({ hud: $('hud'), composer, store });
  /** 譜面を作る画面を開く。開いている間は、うしろのホールを描かない */
  function compose(id) {
    halt();
    panel(null);
    input.unlock();
    input.reset();
    input.enabled = false;
    breeze.update(0, player.pos, meadow.hour, false);      // 録音に入らないようにする
    sound.start();
    composer.show(id);
  }
  listMine();
  $('compose').addEventListener('click', () => compose());
  $('write').addEventListener('click', () => compose());
  for (const b of document.querySelectorAll('[data-layout]')) b.addEventListener('click', () => { setLayout(b.dataset.layout); panel(null); });
  // パネルの外に触れたら閉じる
  addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.panel, #gear, #pick, #dream, #key')) panel(null); }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { piano.release('pad' + e.pointerId); untap('pad' + e.pointerId); });
  // ボタンの位置と色は、押すたびに測ると画面の並べ直しが起きて遅れるので、覚えておく
  addEventListener('resize', () => spots.clear());
  function glitter(id, el) {
    if (!spots.has(el)) {
      const box = $('pads');
      spots.set(el, [{ x: (view.w - box.offsetWidth) / 2 + el.offsetLeft, y: box.offsetTop + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }, getComputedStyle(el).getPropertyValue('--c').trim()]);
    }
    sparkle.burst(id, ...spots.get(el));
  }
  // song は妄想モードの曲が鳴らした音。ボタンを光らせるだけにする
  piano.onKey = (midi, on, song, vel) => {
    avatar.key(midi, on, vel);
    if (on && !calm) notes.play(piano.state.get(midi).pos[2], vel);
    const n = padOf(midi), el = pads.get(n);
    if (!el) return;
    el.classList.toggle('on', on);
    if (song) return;
    if (calm) { /* 動きを減らす設定では出さない */ } else if (on) {
      glitter(midi, el);
    } else sparkle.release(midi);
    if (on) guide.hit(n);
    if (on && !calm) el.firstElementChild.animate([{ opacity: .9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.12)' }], { duration: 320, easing: 'ease-out' });
  };

  function sit() {
    boast.stop();
    piano.active = true;
    playing = phone;
    avatar.follow(null, place === 'meadow' ? meadow.stand : room ? room.stand : scene); if (room) room.busy = true;
    piano.sight = room ? room.keys : place === 'hall' ? world.keys : null;
    avatar.show(true);
    stage.reset();
    notes.mesh.visible = true;
    input.unlock();
    piano.octave = 0;
    resize();
    sound.start();
    if (contest) setLayout('full', false); else setLayout(layoutName);
    panel(contest ? 'dreams' : null);
    $('play').hidden = false;
    $('corner').hidden = $('compose').hidden = $('jump').hidden = $('tray').hidden = true;
    if (!contest) note(phone ? 'ボタンを押すと音が鳴ります' : 'クリックか A〜K キーで演奏、← → で音域、Escで席を立つ');
  }
  function shift(d) {
    piano.releaseAll();
    const { keys } = LAYOUTS[layoutName], notes = keys.map((k) => sounding.move(k.n));
    // 88鍵(21〜108)からはみ出さない範囲
    const min = Math.max(LAYOUTS[layoutName].min, Math.ceil((21 - 60 - Math.min(...notes)) / 12)), max = Math.min(LAYOUTS[layoutName].max, Math.floor((108 - 60 - Math.max(...notes)) / 12));
    const o = piano.octave = Math.max(min, Math.min(max, piano.octave + d));
    $('lower').disabled = o <= min;
    $('higher').disabled = o >= max;
    $('pitch').textContent = o ? `${Math.abs(o)}オクターブ${o > 0 ? '高い' : '低い'}` : '標準';
    sound.prepare(keys.map((k) => midiOf(k.n)));
  }
  function stand() {
    if (!piano.active) return;
    halt();
    piano.active = playing = false;
    piano.releaseAll();
    sparkle.clear();
    avatar.show(place !== 'hall');
    if (place === 'meadow') avatar.follow(walker, meadow.scene); else if (room) { room.busy = false; avatar.follow(player, room.scene); }
    notes.clear();
    notes.mesh.visible = false;
    const at = new THREE.Vector3(...layout.piano.leave), out = place === 'meadow';
    if (out) meadow.stand.localToWorld(at); else if (room) room.stand.localToWorld(at);
    player.teleport(at.x, at.y, at.z);
    player.yaw = (out ? FACE : 0) - Math.PI / 2;
    player.pitch = -0.1;
    player.face = player.yaw + Math.PI;
    $('play').hidden = $('result').hidden = true;
    $('corner').hidden = false;
    $('compose').hidden = !!contest;
    $('tray').hidden = false;
    showPlace();
    resize();
  }
  /** ドラムのいすに座る・立つ */
  function sitDrums() {
    if (drums.on || busy) return;
    boast.stop(); input.unlock(); input.reset(); room.busy = true; sound.start(); drums.sit();
    for (const id of ['corner', 'compose', 'jump', 'tray', 'act']) $(id).hidden = true;
    note(phone ? 'まるいボタンか、ドラムに触れるとたたけます' : 'スペース バス、S スネア、A ハイハット、Q 開く、W クラッシュ、E R タム、D フロア、T ライド');
  }
  function standDrums() {
    const [x, y, z] = drums.plan.leave; drums.stand(); room.busy = false; avatar.follow(player, room.scene);
    player.teleport(x, y, z); player.yaw = -.5; player.pitch = -.14; player.face = player.yaw + Math.PI; player.reach = 1.5;
    for (const id of ['corner', 'compose', 'tray']) $(id).hidden = false;
    showPlace();
  }
  function act() {
    if (target === 'door') { if (!door.toggle(player.pos)) note('扉から少し離れると閉められます'); }
    else if (target === 'gate') travel('hall');
    else if (target === 'tree') travel('den');
    else if (target === 'out') travel('meadow');
    else if (target === 'piano') sit();
    else if (target === 'drums') sitDrums();
    else if (target === 'lake') angle();
  }

  // ---- 草原と音楽ホールの行き来 ----
  // ---------- 妄想の湖での釣り ----------
  const bag = new Bag(store, OPEN);
  const fishing = new Fishing({ meadow, avatar, walker, sound, bag, phone, closed: () => {
    for (const id of ['corner', 'compose', 'tray']) $(id).hidden = false;
    showPlace();
    if (!phone) input.lock();
  } });
  const drums = new Drums({ sound, avatar, button: $('drum'), kit: $('kit') }), seated = () => piano.active || drums.on;
  const boast = new Boast({ avatar, noise: fishing.noise, warm: meadow.warm });
  boast.failed = () => note('魚を取り出せませんでした。通信を確かめて、もう一度押してください');
  function angle() {
    if (fishing.on || busy || contest) return;
    boast.stop();
    input.unlock(); input.reset(); $('note').classList.remove('on');
    for (const id of ['corner', 'compose', 'tray', 'jump', 'act']) $(id).hidden = true;
    $('area').classList.remove('on');
    fishing.enter();
  }
  // 湖や川に近づいたら、場所の名前を出す
  let nearLake = null, areaTimer;
  function areas() {
    const to = (f) => (place === 'meadow' && !piano.active ? f(player.pos.x - C.x, player.pos.z - C.z) : 99), all = [[LAKE, to(lakeAway), 2], [RIVER, to(riverAway), 1.6]], near = all.find(([, d, r]) => d < r)?.[0];
    if (near && near !== nearLake) {
      nearLake = near; fishing.noise.prepare();
      const [name, about] = $('area').children; name.textContent = near.name; about.textContent = near.about;
      $('area').classList.add('on'); clearTimeout(areaTimer); areaTimer = setTimeout(() => $('area').classList.remove('on'), 3600);
    } else if (nearLake && all.find(([a]) => a === nearLake)[1] > 5) nearLake = null;
  }

  // ---------- スマホ ----------
  // 行き先。[名前の id, 名前, 説明]。草原の中は、立つ場所と向き(舞台の中心から 右・手前)で決める
  const SPOTS = { piano: () => [1.6, 8.4, .20] };
  // 図鑑の魚を3Dで見せる。その間は景色を描かず、最後の1枚を止め絵にしてうしろに敷く
  const showcase = new Showcase(renderer, point), still = document.createElement('canvas');
  still.className = 'still';
  function scenery() {
    if (place === 'meadow') renderer.render(meadow.scene, camera);
    else if (place === 'den') renderer.render(den.scene, camera);
    else if (room) renderer.render(room.scene, camera);
    else { world.cull(camera.position, door.t === 0); renderer.render(scene, camera); }
  }
  function look(id, stage) {
    if (!id) { if (showcase.on) { showcase.close(); still.remove(); still.width = still.height = 1; } return; }
    const v = renderer.domElement; scenery(); still.width = v.width; still.height = v.height; still.getContext('2d').drawImage(v, 0, 0);
    $('mobile').prepend(still); const crown = bag.get(id)?.crown > 0; showcase.open(id, stage, crown).then(() => { if (showcase.on && showcase.stage === stage) boast.prepare(id, crown); });
  }
  const mobile = new Phone({ button: $('phone'), pack: $('bag'), root: $('mobile'), bag, phone, on: {
    spots: () => [['hall', 'ホール', '客席と舞台のある音楽ホール'], ['piano', '森', '切り株の舞台と湖のある森'], ['gym', '体育館', VENUES.gym.about], ['music', '音楽室', VENUES.music.about], ['wedding', '結婚式場', VENUES.wedding.about]],
    here: () => (place === 'meadow' ? null : place),
    go: async (to) => {
      if (to === 'hall' || VENUES[to]) { travel(to); return; }
      if (busy) return;
      if (place !== 'meadow') { await travel('meadow', () => jumpTo(to)); return; }
      busy = true; $('veil').textContent = '';
      await veil(true); jumpTo(to); busy = false; await veil(false);
    },
    hours: () => Object.entries(HOURS).map(([id, h]) => [id, h.name]), hour: () => meadow.hour, setHour, who: () => avatar.who, be,
    compose: () => compose(), look,
    take: (id) => {
      if (busy || seated() || fishing.on) return;
      if (place === 'hall') { note('ホールでは取り出せません。森や体育館などで取り出してください'); return; }
      fishing.noise.prepare(); boast.start(player, id, bag.get(id).best, bag.get(id).crown > 0);
    },
    opened: () => { input.unlock(); input.reset(); input.enabled = false; $('note').classList.remove('on'); },
    closed: () => { input.enabled = true; if (!phone) input.lock(); },
  } });
  fishing.caught = (first) => { if (first) mobile.news(); };
  function jumpTo(id) {
    const [u, w, yaw] = SPOTS[id](), x = C.x + u, z = C.z + w;
    walker.teleport(x, height(x, z), z); walker.yaw = yaw; walker.face = yaw + Math.PI; walker.pitch = -.10; walker.reach = 3;
  }

  const veil = (on) => new Promise((ok) => { $('veil').classList.toggle('on', on); setTimeout(ok, 420); });
  function showPlace() {
    const out = place === 'meadow';
    $('contest').hidden = place !== 'hall';
    $('travel').hidden = out;                      // 草原からの移動は、スマホで選ぶ
    $('travel').textContent = place === 'den' ? '外へ出る' : '森へもどる';
    $('jump').hidden = place === 'hall' || !phone;
  }
  let busy = false, den = null, nook = null, room = null;      // room は、いまいる体育館か音楽室
  let school = null, pupil = null;                               // 最後に読み込んだ体育館か音楽室と、そこを歩く人
  /** arrive は、着いて画面が明ける前にすること */
  async function travel(to, arrive) {
    if (busy || seated() || fishing.on || to === place) return;
    busy = true;
    if (contest) toggleContest();
    input.reset();
    input.enabled = false;
    $('veil').textContent = VENUES[to]?.to ?? { hall: '音楽ホールへ', den: '木の中へ', meadow: '森へ' }[to];
    const from = place;
    await veil(true);
    try {
      if (to === 'hall' && !world) {
        const w = await loadWorld(renderer, scene, { quality, onProgress: (f) => { $('veil').textContent = `音楽ホールへ　${Math.min(99, Math.round(f * 100))}%`; } });
        w.keys.forEach((row, i) => { row.mesh.instanceMatrix = piano.keys[i].mesh.instanceMatrix; });      // 鍵盤の動きは草原のピアノと共通
        boxes = w.layout.colliders;
        world = w;
        door = new Door(world, boxes);
        world.walker = new Player(boxes, layout.spawn, layout.spawnYaw);
        await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 5000))]);
      }
      if (to === 'den' && !den) {
        const d = new Den(meadow); await d.load(); d.enter(); d.scene.add(avatar.root);
        nook = new Walker({ solids: FURNITURE, room: ROOM }, [0, 1.2]); nook.want = nook.zoom = 3.4;
        await Promise.race([renderer.compileAsync(d.scene, camera), new Promise((r) => setTimeout(r, 5000))]);
        den = d;
      }
      if (VENUES[to] && school?.id !== to) {
        const v = new Venue(to, renderer, quality); await v.load((f) => { $('veil').textContent = `${v.to}　${Math.min(99, Math.round(f * 100))}%`; });
        v.keys.forEach((row, i) => { row.mesh.instanceMatrix = piano.keys[i].mesh.instanceMatrix; });      // 鍵盤の動きは、どのピアノも共通
        const { info } = v; pupil = new Walker({ solids: v.solids, room: { half: info.half[0], z: info.z, top: info.top, cam: info.cam } }, [info.spawn[0], info.spawn[2]]);
        await Promise.race([renderer.compileAsync(v.scene, camera), new Promise((r) => setTimeout(r, 5000))]);
        const old = school; school = v; if (from === old?.id) { avatar.root.removeFromParent(); notes.mesh.removeFromParent(); } old?.dispose();      // 覚えておくのは1つだけ
      }
      place = to; room = VENUES[to] ? school : null; drums.attach(room); if (room?.shore || to === 'meadow') fishing.move(room, room ? pupil : walker);
      if (to === 'den') den.enter(); else den?.leave();
      const out = to === 'meadow';
      player = out ? walker : to === 'den' ? nook : room ? pupil : world.walker;
      if (out) {
        outdoors(); avatar.follow(walker, meadow.scene);
        if (from === 'den') {                      // 扉の前へ、木を背にして出る
          const s = Math.sin(TREE.turn), c = Math.cos(TREE.turn), x = C.x + TREE.u + s * 4.4, z = C.z + TREE.w + c * 4.4;
          walker.teleport(x, height(x, z), z); walker.face = TREE.turn; walker.yaw = TREE.turn + Math.PI; walker.pitch = -.12; walker.reach = 2;
        }
        arrive?.();
      } else if (to === 'den') {
        avatar.settleIn(den.scene, den.scene.environment, true, .8); avatar.follow(nook, den.scene);
        nook.teleport(0, 0, 1.7); nook.yaw = 0; nook.face = Math.PI; nook.pitch = -.16;
      } else if (room) {
        const [x, y, z] = room.info.spawn; avatar.settleIn(room.scene, room.env, !!room.open, room.shine); avatar.follow(pupil, room.scene);
        pupil.teleport(x, y, z); pupil.yaw = room.info.yaw ?? 0; pupil.face = pupil.yaw + Math.PI; pupil.pitch = room.pitch; pupil.reach = 1.5; pupil.want = pupil.zoom = 4.4;
      } else { avatar.settleIn(scene, world.env.hall, false); player.teleport(...layout.spawn); player.yaw = layout.spawnYaw; player.pitch = 0; }
      avatar.show(to !== 'hall');
      (to === 'hall' ? scene : room ? room.stand : meadow.stand).add(notes.mesh);
      renderer.toneMappingExposure = out ? meadow.exposure : to === 'den' ? den.exposure : room ? room.exposure : EXPOSURE;
      before = slow = 0; avg = 16; adapt = true;
      resize();
      showPlace();
    } catch (e) {
      console.error(e);
      if (place === from) { den?.leave(); if (from !== 'hall') avatar.follow(player, from === 'den' ? den.scene : room ? room.scene : meadow.scene); if (from === 'den') den.enter(); }
      note((VENUES[to]?.name ?? (to === 'den' ? '木の中' : '音楽ホール')) + 'を読み込めませんでした。通信を確かめて、もう一度押してください');
    }
    input.enabled = true;
    busy = false;
    await veil(false);
  }
  $('travel').addEventListener('click', () => { $('travel').blur(); travel('meadow'); });
  meadow.onHour = () => { if (place === 'meadow') { outdoors(); renderer.toneMappingExposure = meadow.exposure; } };
  /** どうぶつを変える。読み込めたときだけ、次に開いたときのために覚えておく */
  async function be(id) {
    const a = find(id);
    if (a.id === avatar.who) return;
    boast.stop();
    try { if (!await avatar.load(BASE, a.id)) return; } catch (e) { console.warn(e); note('読み込めませんでした。通信を確かめて、もう一度選んでください'); return; }
    store.setItem('animal', a.id);
    note(`${a.name}${a.coat ? `(${a.coat})` : ''}になりました`);
  }
  async function setHour(name) {
    if (busy || name === meadow.hour) return;
    busy = true;
    $('veil').textContent = '';
    await veil(true);
    if (place === 'den') den.leave();              // 部屋の灯りをいったん戻してから、草原の時間を変える
    meadow.setHour(name);
    if (place === 'den') den.enter();
    busy = false;
    await veil(false);
  }
  $('jump').addEventListener('pointerdown', (e) => { e.preventDefault(); hop(); });
  function hop() { if (place !== 'hall' && !seated() && !fishing.on && !busy) player.jump(); }
  /** 草原の足もと。足音の種類に使う */
  function under() {
    if (place === 'den') return Math.hypot(nook.pos.x / 1.12, nook.pos.z + .35) < 1.46 && nook.pos.y < .1 ? 'carpet' : 'stage';
    if (room) return room.under(pupil.pos);
    const { x, y, z } = walker.pos, r = Math.hypot(x - C.x, z - C.z);
    if (y < WATER - .02) return 'water';
    if (y > height(x, z) + .06 && Math.hypot(x - C.x - DOCK.u, z - C.z - DOCK.w) < 1.4) return 'stage';      // 桟橋の板
    if (y > .1 && r < STUMP + 1.5) return 'stump';
    return pathAway(x - C.x, z - C.z) < .8 ? 'path' : 'grass';
  }

  const struck = new Set();                         // ドラムに触れている指。なぞっても、続けて鳴らない
  const input = new Input($('view'), $('stick'), {
    point,
    look: (x, y) => { if (fishing.on) fishing.drag(x, y); else if (!seated()) player.look(x, y); },
    act,
    leave: () => { if (fishing.on) fishing.leave(); else if (drums.on) standDrums(); else stand(); },
    blur: () => {
      // お手本はやめる。自分で弾いている曲は、戻ってから続きを弾ける
      if ((guide.song && guide.listen) || gap || (dream.song && dreamListen)) halt(); else if (dream.song) { dream.rest(); judge?.rest(); }
      piano.releaseAll(); for (const who of [...tapped.keys()]) untap(who);
    },
    playing: () => seated() || fishing.on,
    jump: () => hop(),
    zoom: (k) => { if (place !== 'hall' && !seated() && !fishing.on) player.dolly(k); },
    key: (code, down) => {
      if (fishing.on) {
        if (!/^(Space|KeyE|Enter)$/.test(code)) return false;
        fishing.key(down); return true;
      }
      if (drums.on) return down ? drums.key(code) : false;
      if (code === 'KeyQ' && !piano.active) { if (down && !busy && !$('tray').hidden) mobile.show(); return true; }
      if (code === 'KeyB' && !piano.active) { if (down && !busy && !$('tray').hidden) mobile.show('bag'); return true; }
      if (!piano.active) {
        if (code !== 'KeyC' || place !== 'hall') return false;
        if (down) toggleContest();
        return true;
      }
      if (down && (code === 'ArrowLeft' || code === 'ArrowRight')) { shift(code === 'ArrowLeft' ? -1 : 1); return true; }
      if (dream.song && (/^(Key|Digit|Semicolon|Comma|Period)/.test(code) || code === 'Space')) {
        if (down) tapDream(code, null); else untap(code);
        return true;
      }
      return piano.keyboard(code, down, midiOf);
    },
    touchKey: (id, x, y) => {
      if (drums.on) { if (x !== null && !struck.has(id)) { struck.add(id); drums.touch((x / view.w) * 2 - 1, 1 - (y / view.h) * 2, camera); } else if (x === null) struck.delete(id); return true; }
      if (!piano.active) return false;
      if (dream.song) return false;
      const midi = x === null ? null : piano.pick((x / view.w) * 2 - 1, 1 - (y / view.h) * 2, camera);
      if (midi === null) piano.release(id); else piano.press(id, midi);
      return midi !== null;
    },
  });
  // ほかのアプリやタブから戻ると、音が止められたままになることがある。触れるたびに確かめて動かし直す
  for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, () => { if (started) sound.wake(t !== 'pointerdown'); }, true);
  const away = () => {
    if (document.hidden) { sound.sleep(phone); return; }
    if (started) sound.wake();
    if (dream.song) keepAwake(true);
  };
  document.addEventListener('visibilitychange', away);
  addEventListener('pageshow', away);
  for (const [o, t] of [[window, 'pagehide'], [document, 'freeze']]) o.addEventListener(t, () => sound.sleep(phone));      // 隠れた知らせが来ないまま閉じられることもある
  $('revive').addEventListener('click', () => { sound.renew(); note('音を出し直しました。「ぽんっ」と聞こえなければ、端末の音量を確かめてください'); });
  sound.onReopen = () => { dream.rest(); judge?.rest(); piano.releaseAll(); steps.prepare(); breeze.prepare(); audience?.prepare(sound); };
  // ジャンプの「ぽんっ」は跳んだ瞬間に鳴らす。スマホでは、走っている指があると2本目の指のクリックが届かないため。
  // ボタンを押したら「ぽんっ」と鳴らす。音を弾くボタンでは鳴らさない。録音が始まるときも、マイクに入るので鳴らさない
  addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b && !b.closest('#pads, .keys, #jump, #cast, #kit') && b.dataset.hear !== 'start' && !composer.mic.on) sound.pop(); });
  $('act').addEventListener('click', act);
  $('leave').addEventListener('click', stand);
  $('undrum').addEventListener('click', standDrums);
  $('lower').addEventListener('click', () => shift(-1));
  $('higher').addEventListener('click', () => shift(1));

  // スマホを開いている間は input を止めているので、閉じるキーは別に受け取る
  addEventListener('keydown', (e) => { if (mobile.open && (e.code === 'Escape' || e.code === 'KeyQ' || e.code === 'KeyB')) { e.preventDefault(); e.stopImmediatePropagation(); mobile.close(); } }, true);

  function updateTarget() {
    if (fishing.on || drums.on) { target = null; $('act').hidden = true; return; }
    const p = player.pos;
    const facing = (x, z) => -Math.sin(player.yaw) * (x - p.x) - Math.cos(player.yaw) * (z - p.z) > 0;
    target = null;
    if (place === 'den') { if (Math.hypot(p.x - ROOM.door[0], p.z - ROOM.door[1]) < 1.25) target = 'out'; } else if (room) { if (!piano.active) target = drums.near(p) ? 'drums' : piano.near(room.stand.worldToLocal(new THREE.Vector3(p.x, p.y, p.z))) ? 'piano' : room.atDoor(p) ? 'out' : room.shore && fishing.near(p) ? 'lake' : null; } else if (!piano.active) {
      if (piano.near(place === 'meadow' ? meadow.stand.worldToLocal(new THREE.Vector3(p.x, p.y, p.z)) : p) && (place === 'meadow' || facing(layout.piano.x + 0.4, layout.piano.z))) target = 'piano';
      else if (place === 'meadow') { if (Math.hypot(p.x - C.x - GATE.u, p.z - C.z - GATE.w) < 1.9) target = 'gate'; else if (Math.hypot(p.x - C.x - TREE.u - 2.3 * Math.sin(TREE.turn), p.z - C.z - TREE.w - 2.3 * Math.cos(TREE.turn)) < 1.4) target = 'tree'; else if (fishing.near(p)) target = 'lake'; } else if (door.near(p) && facing(0, layout.door.z)) target = 'door';
    }
    const label = target === 'piano' ? 'ピアノを弾く' : target === 'drums' ? 'ドラムをたたく' : target === 'gate' ? '音楽ホールへ入る' : target === 'tree' ? '木の中へ入る' : target === 'out' ? '外へ出る' : target === 'lake' ? '釣りをする' : target === 'door' ? (door.open ? '扉を閉める' : '扉を開ける') : '';
    const text = label && (phone ? label : `E　${label}`);
    if ($('act').textContent !== text) $('act').textContent = text;
    $('act').hidden = !label;
  }

  if (query.has('debug')) {     // 当たり判定の箱を表示
    const mat = new THREE.MeshBasicMaterial({ color: 0x44ddff, wireframe: true });
    for (const b of boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), mat);
      m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      scene.add(m);
    }
    window.hall = { get audience() { return audience; }, get judge() { return judge; }, best, box, composer, get player() { return player; }, get door() { return door; }, get place() { return place; }, get den() { return den; }, get room() { return room; }, drums, sitDrums, standDrums, boast, meadow, walker, fishing, mobile, showcase, bag, travel, sit, stand, piano, avatar, avatarReady, stage, notes, sound, steps, guide, dream, renderer, camera, cull: () => world?.cull(camera.position, door.t === 0), scene, layout, stats: () => ({ scale, fps: Math.round(1000 / avg), ...renderer.info.render, tex: renderer.info.memory.textures }) };
    mat.visible = query.get('debug') === 'box';
  }

  let last = performance.now(), avg = 16, slow = 0, before = 0, started = false;
  let adapt = true;
  // 遅い状態が続いたら細かさを下げる。下げても速くならなければ、画面側の上限(省電力の30fpsなど)なので元に戻す
  function tune(dt) {
    slow = avg > (playing ? 60 : 21) ? slow + dt : 0;
    if (slow < 2) return;
    slow = 0;
    if (before && avg > before * 0.9) { scale = Math.min(full, scale / 0.8); adapt = false; }
    else if (scale > minScale) { before = avg; scale = Math.max(minScale, scale * 0.8); }
    else adapt = false;
    resize();
  }
  function step(now) {
    if (composer.open || busy) { last = now; return; }
    const out = place === 'meadow', inside = place === 'den' || !!room;
    const ms = now - last;
    // スマホで弾いている間は、描く回数を1秒30回までにして、タップをすぐ受け取れるようにする
    if (playing && (ms < [28, 36, 48][relief] || (now < quietUntil && ms < 60))) return;
    last = now;
    const dt = Math.min(ms / 1000, 0.05);
    if (showcase.on) { showcase.update(dt); return; }
    if (started) {
      const a = seated() ? { x: 0, z: 0 } : input.axes();
      if (!seated() && !fishing.on) {
        const { x, z } = player.pos;
        player.update(dt, a.x, a.z, a.run);
        const moved = Math.hypot(player.pos.x - x, player.pos.z - z);
        if (!out && !inside) steps.update(dt, player.pos, moved);
        else if (player.hopped) { player.hopped = false; sound.pop(); steps.spring(under(), true); }
        else if (player.landed) { if (player.landed > 2) steps.spring(under(), false, Math.min(1.15, .4 + player.landed * .15)); else steps.play(under(), .8); }
        else if (!player.air) steps.update(dt, player.pos, moved, under());
      }
      if (contest) {
        const { x, y, z } = player.pos;
        if (!contest.greeted && y > .4 && x > -3.9 && z > -8.4) {
          contest.greeted = true;
          audience.applaud(6);
        }
        audience.update(dt);
      }
      updateTarget();
      areas();
      if (ms < 200) avg += (ms - avg) * 0.05;
      if (adapt) tune(dt);
    }
    door?.update(dt);
    piano.update(dt);
    if (started) breeze.update(dt, walker.pos, meadow.hour, (out || place === 'den') && !document.hidden, piano.active || inside);
    if (piano.active) {
      avatar.update(dt);
      notes.update(dt);
      stage.update(dt, camera, avatar.quiet < 4, calm);
      if (out) { meadow.stand.localToWorld(camera.position); camera.quaternion.premultiply(meadow.stand.quaternion); } else if (room) { room.stand.localToWorld(camera.position); room.hold(camera, room.stand.localToWorld(stage.aim)); }
      sparkle.update(dt);
    } else if (fishing.on) fishing.update(dt, camera);
    else if (drums.on) { drums.update(dt); avatar.update(dt); drums.place(); drums.view(camera); }
    else {
      boast.update(dt); if (out || inside) { avatar.update(dt); boast.place(dt); }
      if (!started) walker.yaw = .16 * Math.sin(now / 9000);      // 始まる前は、ゆっくり見わたす
      player.apply(camera, dt);
    }
    if (out) { fishing.water(dt); meadow.update(dt, camera, piano.active ? null : walker.pos, walker.air); scenery(); return; }
    if (room?.shore) fishing.water(dt);
    if (room) { if (!drums.on) drums.update(dt); room.update(dt, pupil, camera); scenery(); return; }
    if (inside) { den.update(dt, nook, camera); scenery(); return; }
    scenery();
  }
  // 準備完了の知らせが届かない環境があるので、待つのは最長5秒。間に合わなくても最初の描画で用意される
  await Promise.race([renderer.compileAsync(meadow.scene, camera), new Promise((r) => setTimeout(r, 5000))]);
  renderer.toneMappingExposure = meadow.exposure;
  renderer.setAnimationLoop(step);

  if (broken) return;
  $('go').textContent = '森に入る';
  $('go').disabled = false;
  Wheel.rehearse().catch(() => {});                // 釣りの引き合いの絵を、始まりの画面のうちに準備する
  $('go').addEventListener('click', () => {
    if (broken) return;
    started = input.enabled = true;
    sound.start();
    steps.prepare();
    breeze.prepare();
    walker.yaw = 0;
    showPlace();
    $('start').hidden = true;
    $('hud').hidden = false;
    tour.start();
    if (phone) landscape(); else input.lock();
  });
}

boot().catch((e) => {
  console.error(e);
  giveUp('読み込めませんでした。押すと読み込み直します');
});
