// ドラムの自動テスト。音の形と、たたく場所・ボタンが正しいか
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { VOICES, makeDrum } from '../src/drum-sound.js';

const ok = (name, cond, more = '') => { console.log(cond ? 'OK  ' : 'NG  ', name, more); assert(cond, name); };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sr = 48000, made = {};
for (const name of Object.keys(VOICES)) {
  const t = performance.now(), d = made[name] = makeDrum(name, sr, rnd), ms = performance.now() - t, peak = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0), rms = (a, b) => Math.sqrt(d.subarray(a, b).reduce((s, x) => s + x * x, 0) / (b - a));
  ok(`${name}: 割れず、すぐ鳴り、静かに終わる`, d.every(Number.isFinite) && peak > .6 && peak <= .91 && Math.max(...d.subarray(0, sr * .012).map(Math.abs)) > .3 && rms(d.length - 480, d.length) < .004 && rms(0, Math.floor(d.length * .2)) > rms(Math.floor(d.length * .85), d.length) * 6, `${peak.toFixed(2)} ${ms.toFixed(0)}ms`);
}
const pitch = (d) => { let n = 0; const m = Math.min(d.length, 4800); for (let i = 1; i < m; i++) if (d[i - 1] < 0 !== d[i] < 0) n++; return n / 2 / (m / sr); };
const p = Object.fromEntries(Object.entries(made).map(([k, d]) => [k, Math.round(pitch(d))]));
ok('バス、フロア、タム低、タム高、スネア、ハイハットの順に高くなる', p.kick < p.tom1 && p.floor < p.tom2 && p.tom2 < p.tom1 && p.tom1 < p.snare && p.snare < p.hat && p.hat > 4000, JSON.stringify(p));
ok('ハイハットは短く、開くと長い', VOICES.hat.long < .2 && VOICES.open.long > .6);

const src = readFileSync(new URL('../src/drums.js', import.meta.url), 'utf8'), PADS = new Function('return ' + src.match(/PADS = (\[[\s\S]*?\n\]);/)[1])();
const { drums, boxes } = JSON.parse(readFileSync(new URL('../public/assets/classroom.json', import.meta.url))).classroom, keys = PADS.flatMap((q) => q.keys);
ok('ボタンは9個。全部に音と、たたく場所がある', PADS.length === 9 && PADS.every((q) => VOICES[q.id] && drums.parts[q.part]));
ok('ひとつのキーが、ふたつの音に重ならない', new Set(keys).size === keys.length && !keys.includes('Escape'));
for (const [w, h] of [[667, 375], [844, 390], [932, 430], [1180, 820]]) {      // 横向きのスマホとタブレットの大きさ
  const D = Math.min(h * .27, w * .135, 170), c = PADS.map((q) => ({ id: q.id, x: q.x / 100 * (w - 16) + 8, y: q.y / 100 * (h - 12) + 6, r: D * q.size / 2 })); let gap = 99, hit = '';
  c.forEach((a, i) => c.slice(i + 1).forEach((b) => { const g = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r; if (g < gap) { gap = g; hit = a.id + '-' + b.id; } }));
  ok(`${w}×${h}: ボタンが重ならず、画面からはみ出さない`, gap > 0 && c.every((a) => a.x - a.r > -1 && a.x + a.r < w + 1 && a.y - a.r > -1 && a.y + a.r < h + 1), `${hit} ${gap.toFixed(1)}`);
}
ok('打つ面は、どれも座った人の手が届く所で、こちらを向いている', Object.values(drums.parts).every((q) => { const d = [drums.seat[0] - q.at[0], drums.seat[1] + .6 - q.at[1], drums.seat[2] - q.at[2]]; return Math.hypot(...d) - q.r < 1.35 && d.reduce((s, v, i) => s + v * q.up[i], 0) > -.6; }));
ok('席を立った所に、じゃまな物がない', !boxes.some((b) => drums.leave[0] > b.x0 - .3 && drums.leave[0] < b.x1 + .3 && drums.leave[2] > b.z0 - .3 && drums.leave[2] < b.z1 + .3));
