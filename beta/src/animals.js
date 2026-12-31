// 選べるどうぶつ。模型と模様は blender/animals.py が public/assets/animals へ書き出す
const cat = (id, name) => ({ id: 'cat-' + id, name: 'ねこ', coat: name });
export const ANIMALS = [
  { id: 'penguin', name: 'ペンギン' }, cat('chatora', '茶トラ'), cat('kiji', 'キジトラ'), cat('saba', 'サバトラ'), cat('hachi', 'ハチワレ'), cat('mike', '三毛'), cat('kuro', '黒猫'), cat('siam', 'シャム'), cat('gray', 'グレー'),
  { id: 'rabbit', name: 'うさぎ' }, { id: 'panda', name: 'パンダ' },
];
export const find = (id) => ANIMALS.find((a) => a.id === id) ?? ANIMALS[0];
export const face = (id) => `animals/${id}-face.webp`;

const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PAW = { wide: [[0, .086], [.25, .098], [.6, .094], [.82, .104], [.92, .092], [.97, .062], [.995, .024], [1, .004]], thick: [[0, .086], [.25, .092], [.6, .084], [.82, .090], [.92, .078], [.97, .052], [.995, .020], [1, .004]], up: .055 };
// ear: 耳の [付け根, 先, 曲がり始め, 曲がりきる所]、soft: 耳のやわらかさ、fold: 頭の上に物をかかげるとき後ろへ倒す角度、tail: しっぽの付け根、tip: その途中の節
export const KINDS = {
  cat: { paw: PAW, ear: [[.262, 1.335, -.01], [.392, 1.665, .01], .35, .75], soft: .35, fold: 1.0, tail: [0, .20, -.36], tip: [.12, .36, -.76] },
  rabbit: { paw: PAW, ear: [[.135, 1.42, -.05], [.265, 2.03, -.13], .20, .75], soft: 1, fold: 1.5, tail: [0, .27, -.40] },
  panda: { paw: { ...PAW, wide: PAW.wide.map(([t, w]) => [t, w * 1.09]), thick: PAW.thick.map(([t, w]) => [t, w * 1.09]) }, ear: [[.24, 1.33, -.02], [.42, 1.54, -.02], .40, .75], soft: .2, fold: .3, tail: [0, .24, -.40] },
};
export const COLORS = { 'cat-hachi': { nose: 0xd67a80 }, 'cat-kuro': { nose: 0xd67a80, line: 0xbaa0a8 }, 'cat-siam': { nose: 0xd67a80 } };

/** どの骨にどれだけついて動くか。part は材質の名前(body footL footR tail eyeL eyeR nose line) */
export function hang(kind, part, x, y, z) {
  if (part === 'nose' || part === 'line') return [['head', 1]];
  if (part !== 'body' && part !== 'tail') return [[part, 1]];
  if (part === 'tail') {
    if (!kind.tip) return [['tail', 1]];
    const k = ramp(-.34, -.52, z), t = ramp(.24, .50, y) * k;
    return [['tip', t], ['tail', k - t], ['hip', 1 - k]];
  }
  const [a, b, from, to] = kind.ear, d = b.map((v, i) => v - a[i]), p = [Math.abs(x) - a[0], y - a[1], z - a[2]], w = ramp(from, to, d.reduce((s, v, i) => s + v * p[i], 0) / d.reduce((s, v) => s + v * v, 0));
  if (w > 0) return [[x > 0 ? 'earL' : 'earR', w], ['head', 1 - w]];
  const up = ramp(.22, .62, y), h = ramp(.74, 1, y);
  return [['head', h], ['chest', up * (1 - h)], ['hip', (1 - up) * (1 - h)]];
}
