// 公開の前に実行する: npm run stamp
// 更新した直後に、ブラウザに残っている古いファイルと新しいファイルが混ざると読み込めなくなる。
// index.html から呼ぶファイル全部に中身の印(?v=)を付け、変わったファイルは必ず新しく読み込ませる
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root), 'utf8');
const mark = (p) => `./${p}?v=${createHash('sha1').update(read(p).replaceAll('\r', '')).digest('hex').slice(0, 8)}`;
const files = readdirSync(new URL('src/', root), { recursive: true }).map((f) => 'src/' + f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js') && f !== 'src/main.js').sort();
const old = read('index.html');
const html = old
  .replace(/(three@[\d.]+\/examples\/jsm\/")[^}]*\}/, (_, a) => `${a}${files.map((f) => `,\n  "./${f}": "${mark(f)}"`).join('')}\n}`)
  .replace(/\.\/src\/main\.js[^"]*(?="><\/script>)/, mark('src/main.js'))
  .replace(/\.\/src\/style\.css[^"]*(?=">)/, mark('src/style.css'));
if (process.argv.includes('--check')) {
  if (html !== old) { console.log('NG   印が古い: npm run stamp を実行してください'); process.exit(1); }
  console.log('OK   印: 全部のファイルが最新');
} else writeFileSync(new URL('index.html', root), html);
