// 白鍵だけの配置(15個と21個)の調。ボタンはいつも「ド」から始まるハ長調の番号 n で扱い、鳴らすときだけ選んだ調の音に移す
const C = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], KANA = ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ'], IROHA = ['ハ', 'ニ', 'ホ', 'ヘ', 'ト', 'イ', 'ロ'], ABC = 'CDEFGAB', MARK = { '-1': '♭', 0: '', 1: '♯' };
const mod = (n, m) => ((n % m) + m) % m;
// 主音の [何番目の音名か, ♯か♭]。臨時記号がなるべく少ない呼び方にする
const MAJORS = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
const MINORS = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];

export class Key {
  /** tonic は主音(ド=0 〜 シ=11)、minor は短調(自然短音階)か */
  constructor(tonic = 0, minor = false) {
    this.tonic = mod(tonic, 12);
    this.minor = minor;
    this.shift = this.tonic > 6 ? this.tonic - 12 : this.tonic;      // 高くなりすぎないよう、ソから上の調は下へ移す
    [this.letter, this.mark] = (minor ? MINORS : MAJORS)[this.tonic];
    this.plain = !this.tonic && !minor;
  }

  /** 保存した文字(例 7、9m)から。読めなければハ長調 */
  static from(text) { const m = /^(\d|1[01])(m?)$/.exec(text ?? ''); return m ? new Key(+m[1], !!m[2]) : new Key(); }
  toString() { return this.tonic + (this.minor ? 'm' : ''); }

  get name() { return ({ '-1': '変', 0: '', 1: '嬰' })[this.mark] + IROHA[this.letter] + (this.minor ? '短調' : '長調'); }
  /** 英語の呼び名。例: D♭、C♯m */
  get english() { return ABC[this.letter] + MARK[this.mark] + (this.minor ? 'm' : ''); }
  /** 主音の呼び名。例: ファ♯ */
  get root() { return KANA[this.letter] + MARK[this.mark]; }

  /** ハ長調の n を、この調の音(真ん中のドからの半音)へ。黒鍵にあたる n は主音の高さだけ移す */
  move(n) {
    const d = C.indexOf(mod(n, 12));
    return this.shift + (d < 0 || !this.minor ? n : 12 * Math.floor(n / 12) + MINOR[d]);
  }

  /** 音階の d 番目(0〜6)の呼び名。[音名, ♯か♭] */
  label(d) {
    const i = (this.letter + d) % 7, sound = this.tonic + (this.minor ? MINOR : C)[d];
    return [KANA[i], MARK[mod(sound - C[i] + 6, 12) - 6]];
  }

  /** 曲を弾くときの調。曲はどれも長調の音の並びなので、短調では同じ音を使う長調(平行調)にする */
  get forSongs() { return this.minor ? new Key(this.tonic + 3) : this; }
}
