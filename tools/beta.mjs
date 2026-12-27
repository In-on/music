// お試し版だけを更新する: npm run beta      みんな用に公開する: npm run release
// 作業はいつも beta ブランチでする。main の一番上がみんな用、main の beta/ がお試し版。
// npm run beta は main の beta/ だけを書きかえ、みんな用のファイルには触らない。--dry を付けると送らずに試せる
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), release = process.argv.includes('release'), dry = process.argv.includes('--dry');
const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
const run = (dir, ...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: dir, env, encoding: 'utf8' }).trim();
const stop = (text) => { console.error('NG  ', text); process.exit(1); };
const SIGN = 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>';

if (run(root, 'branch', '--show-current') !== 'beta') stop('beta ブランチで実行してください');
if (run(root, 'status', '--porcelain')) stop('コミットしていない変更があります');
execFileSync(process.execPath, [join(root, 'tools/stamp.mjs'), '--check'], { stdio: 'inherit' });
run(root, 'fetch', '-q', 'origin', 'main');
const about = run(root, 'log', '-1', '--format=%s'), dir = join(mkdtempSync(join(tmpdir(), 'hall-')), 'main');

/** お試し版の index.html。題名・アイコン・保存場所を分け、検索に出ないようにする */
function page(html) {
  const swap = (from, to) => { if (!html.includes(from)) stop('index.html に見つかりません: ' + from); html = html.replaceAll(from, to); };
  html = html.replace(/<meta (property="og:|name="twitter:|name="claude:)[^>]*>\r?\n/g, '');
  swap('<html lang="ja">', '<html lang="ja" data-beta>');
  swap('<title>妄想ピアノ</title>', '<title>お試し版 妄想ピアノ</title>\n<meta name="robots" content="noindex">');
  swap('content="妄想ピアノ"', 'content="お試しピアノ"');
  swap('<h1>妄想ピアノ</h1>', '<h1>妄想ピアノ<small>お試し版</small></h1>');
  html = html.replace(/\.\/public\/assets\/icon-(\d+)\.png[^"]*/g, '../public/assets/icon-beta-$1.png');
  return html.replaceAll('./public/', '../public/').replaceAll('.../public/', '../public/');
}

try {
  run(root, 'worktree', 'add', '-q', '--detach', dir, 'origin/main');
  if (release) {
    // 一部だけ先に公開した所とぶつかったら、いつも新しい beta の方を使う
    run(dir, '-c', 'user.name=in-on', '-c', 'user.email=in-on@users.noreply.github.com', 'merge', '-q', '--no-ff', '-X', 'theirs', '-m', `みんな用に公開: ${about}\n\n${SIGN}`, 'beta');
    execFileSync(process.execPath, [join(dir, 'tools/stamp.mjs'), '--check'], { stdio: 'inherit' });
    if (run(dir, 'diff', '--name-only', 'HEAD', 'beta', '--', '.', ':!beta')) stop('beta と同じ中身になりません');
  } else {
    // 画像や音はみんな用と共通。足すのはよいが、書きかえるとみんな用も変わるので、別の名前にする
    const files = run(root, 'diff', '--name-status', '--no-renames', 'origin/main...beta', '--', 'public').split('\n').filter(Boolean).map((l) => l.split('\t'));
    for (const [kind, f] of files) {
      if (kind !== 'A') stop(`${f} はみんな用でも使っています。新しい名前のファイルにしてください`);
      cpSync(join(root, f), join(dir, f));
    }
    rmSync(join(dir, 'beta'), { recursive: true, force: true });
    cpSync(join(root, 'src'), join(dir, 'beta/src'), { recursive: true });
    writeFileSync(join(dir, 'beta/index.html'), page(readFileSync(join(root, 'index.html'), 'utf8')));
    const m = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
    Object.assign(m, { name: 'お試し版 妄想ピアノ', short_name: 'お試しピアノ', icons: m.icons.map((i) => ({ ...i, src: i.src.replace(/^public\/assets\/icon-(\d+).*/, '../public/assets/icon-beta-$1.png') })) });
    writeFileSync(join(dir, 'beta/manifest.webmanifest'), JSON.stringify(m, null, 2) + '\n');
    run(dir, 'add', '-A');
    const changed = run(dir, 'diff', '--cached', '--name-only', 'origin/main').split('\n').filter(Boolean), other = changed.filter((f) => !f.startsWith('beta/') && !files.some(([, x]) => x === f));
    if (other.length) stop('みんな用のファイルが変わってしまいます: ' + other.join(', '));
    if (!changed.length) stop('お試し版に変わった所がありません');
    run(dir, '-c', 'user.name=in-on', '-c', 'user.email=in-on@users.noreply.github.com', 'commit', '-q', '-m', `お試し版: ${about}\n\n${SIGN}`);
  }
  console.log(run(dir, 'diff', '--stat', 'origin/main', 'HEAD').split('\n').slice(-6).join('\n'));
  if (dry) console.log('試しただけで、送っていません');
  else {
    run(dir, 'push', '-q', 'origin', 'HEAD:main');
    run(root, 'push', '-q', 'origin', 'beta');
    console.log(release ? 'みんな用に送りました' : 'お試し版だけを送りました');
  }
} finally {
  if (existsSync(dir)) run(root, 'worktree', 'remove', '--force', dir);
}
