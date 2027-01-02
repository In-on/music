# 妄想ピアノ

森に囲まれた「音楽の草原」から始まる、ピアノのゲーム。切り株の舞台のグランドピアノを弾いたり、草原を歩いたり、門や左上のボタンから音楽ホールへ行ったりできる。モデルと光はBlender、表示と操作はThree.js。

## 起動(Windows)

1. [Node.js](https://nodejs.org/) のLTS版を入れる(初回だけ)
2. `start.bat` をダブルクリック。初回は部品のダウンロードに少しかかり、終わるとブラウザが開く

コマンドで起動する場合は、このフォルダーで `npm install` のあと `npm run dev`。

### スマートフォンで試す

PCと同じWi-Fiにつなぎ、`start.bat` の黒い画面に出る `Network: http://192.168.…:5180/` をスマホで開く。
Windowsのファイアウォールに聞かれたら「プライベート ネットワーク」だけ許可する。

### 公開する

GitHub Pages(Deploy from a branch / `main` / root)なら、`main` に送るだけで公開される。ビルドは不要。
ほかのサーバーに置くときは、`npm run build` でできる `dist` フォルダーを使う。

## 操作

| | PC | スマートフォン |
|---|---|---|
| 移動 | WASD / 矢印 | 左側をドラッグ |
| 走る | Shift | 大きく倒す |
| 視点 | マウス | 右側をスワイプ(なぞった方向を向く) |
| ジャンプ(草原) | スペース | 右下の「ジャンプ」 |
| カメラを近づける・離す(草原) | ホイール | 右側を2本指で広げる・つまむ |
| 昼・夕方・夜(草原)、音楽ホールとの行き来 | 左上のボタン | 左上のボタン |
| 扉・ピアノ | E | 右下のボタン |
| 演奏 | 音のボタンをクリック、A〜K(黒鍵は W E T Y U) | 音のボタンを押す(横持ち) |
| ボタンの配置(15個 / 3オクターブの21個 / 黒鍵つき37個) | 右上の歯車 | 右上の歯車 |
| 曲を聴く(自動演奏・全曲続けて)、曲の練習(光るボタンを順に押す) | 右上の「曲を選ぶ」 | 右上の「曲を選ぶ」 |
| 15個と21個の配置の調(長調12・短調12) | 右上の「調」 | 右上の「調」 |
| 妄想モード(37個の配置。どのボタンでも楽譜どおりに曲が進む) | 右上の「妄想モード」 | 右上の「妄想モード」 |
| 音域を変える | ← →、右上の歯車 | 右上の歯車 |
| 席を立つ | Esc | 「席を立つ」 |

スマートフォンはいつも横画面。対応機種では全画面にして横向きに固定し、できない機種(iPhoneなど)では縦に持っている間、中身を90度回して表示する。

## 構成

- `blender/layout.py` 寸法と配置。モデルと当たり判定の両方のもと
- `blender/textures.py` 木目や布のテクスチャを計算で作る
- `blender/kit.py` `blender/build.py` モデルを作り、用途別のGLBに書き出す
- `blender/materials.py` `scene.py` `bake.py` 材質、照明、光の焼き込み
- `blender/penguin.py` ピアノを弾くペンギンのモデル。`blender -b -P blender/penguin.py -- 出力フォルダー --game public/assets/models/penguin.glb --views hero` で作り直す(`build.ps1` には含まれない)
- `blender/meadow.py` `blender/meadow_tex.py` 草原の切り株、木、岩、橋、風車などのモデルとテクスチャ。`blender -b -P blender/meadow.py` で作り直す(`build.ps1` には含まれない)
- `tools/film/` 紹介動画を撮る道具。`npx vite --port 5180` のあと、`node tools/film/shoot.mjs 出力先 60 1920x1080 0 999 a`(同じく `b`、`music`)で3回撮り、`python tools/film/blend.py aの出力先 bの出力先 musicの出力先 合わせた出力先` で重ね、`blender -b -P tools/film/join.py -- 合わせた出力先 動画.mp4` で1本にする
- `blender/school.py` `blender/school_tex.py` 学校の体育館と音楽室(絵は `blender/class_tex.py`、窓の外のグラウンドは `blender/view_land.py`)。`blender -b -P blender/school.py -- gym bake`(音楽室は `classroom`)で、形・光(`light/*/gym*.webp` など)・広さと当たり判定(`public/assets/school.json` と `classroom.json`)を作り直す
- `blender/preview.py` Blender側での試し描き
- `public/assets/models` GLB。テクスチャは容量を抑えるため共通の `textures` に分けてあり、Three.jsが材質名で結び付ける
- `public/assets/light` 焼き込んだ光。`hi` はPC用、`lo` はスマホ用
- `public/assets/piano` グランドピアノの録音(短3度おき28個)
- `src/` の草原の部分: `land.js` 地形と、物の置き場所・当たり判定、`nature.js` 空・光・風・水、`meadow.js` 組み立て、`lanterns.js` 空に浮かぶ提灯、`walker.js` 三人称の歩行とカメラ(歩けるのは柵の少し外まで)、`breeze.js` 小川や滝や鳥の音。音楽ホールは初めて入るときに読み込む
- `src/shoal.js` 釣った魚の姿。43種類は、なちゃっと水族館の Fish Kit(https://cda-social.github.io/aquarium/models-gallery.html 、CC0 1.0)の模型 `public/assets/fish/kit` と動き `src/fish-kit.js` を使う。目とえらは動かさない。大きいので、魚が決まったときに1種類ずつ読み込む。種類と説明は `angling.js` の `FISH`。表面のツヤは `src/fish-gloss.js`(体とえらぶただけに付ける)。アロワナは、見本の絵の金色のうろこを `tools/gold-arowana.py` で模型に写し取った
- `src/guests.js` 魚ではない獲物(アオリイカと赤エビ)。同じ作者の Squid & Shrimp Kit(CC0 1.0)の `src/squid-kit.js` `src/shrimp-kit.js` と `public/assets/fish/kit/squid` `shrimp` を使う
- `src/crown.js` 王冠。大物が釣れたとき、5回に1回(`Angler.CROWN`)つく。お試し版では、図鑑と王冠を最初から全部ひらいておく(`site.js` の `OPEN`)
- `src/venue.js` 歩けて、ピアノを弾ける体育館と音楽室(`VENUES`)。スマホの行き先から移動する。覚えておくのは最後に入った1つだけ
- `src/drums.js` `src/drum-sound.js` 音楽室のドラム。丸いボタン、ドラムに直接さわる、キーボードのどれでもたたける。音はその場で計算して作る
- `src/sea.js` 海の結婚式場の空・海・花。釣り場としての海の形(`seaside`)もここ。建物は `blender/wedding.py`、花や布は `blender/soft.py`(頂点の色に光を焼く)、大理石は `blender/wed_tex.py`
- `src/` 表示と操作(`player.js` 歩行、`input.js` 入力、`world.js` 読み込み、`materials.js` 材質、`door.js` 扉、`piano.js` `sound.js` 演奏、`steps.js` 足音、`hat.js` 帽子、`guide.js` `songs.js` 曲の練習、`dream.js` 妄想モード、`express.js` 強弱や間の付け方、`sparkle.js` ボタンのキラキラ、`avatar.js` 弾くペンギンの動きとカメラ、`notes.js` ピアノから流れ出る音符、`score.js` 採点、`web.js` 採点結果のグラフ、`share.js` Xへの投稿、`audience.js` 採点モードの観客と拍手)

公開は2段階。作業は `beta` ブランチでし、`npm run beta` で自分用のお試し版(https://in-on.github.io/music/beta/ 、`main` の `beta/`)だけを更新する。みんな用(https://in-on.github.io/music/)は、`npm run release` をするまで変わらない。お試し版は端末への保存も別にしてある(`src/site.js`)。画像や音は共通なので、変えるときは新しい名前のファイルにする。

公開する前に `npm run stamp` を実行する。`index.html` の中のファイル名に中身の印が付き、更新した直後に古いファイルと混ざって読み込めなくなるのを防ぐ。

右上の「譜面を作る」で、自分の曲を作れる(`compose.js` 画面、`tour.js` 初めて開いたときの案内、`staff.js` 五線譜の絵、`mysongs.js` 譜面のデータと保存)。「聞き取る」は、マイクで録ったピアノの音を譜面にする(`mic.js` 録音、`hear.js` 音の高さの読み取り、`hear-table.js` 倍音の表、`hear-judge.js` 本当に弾かれた音かを見分ける決定木。答えの分かる録音を合成して覚えさせたもの、`scribe.js` 速さと長さ、`harmony.js` 濁った和音を自然な和音に直す)。1ページは2小節。15音では、弾くときと同じボタンの並びで、同時に押す音を1つずつ選んで作ることもできる(画面では、この1つを1ページと呼ぶ)。直すたびに localStorage に保存し、ピアノの「曲を選ぶ」に並ぶ。

採点モードは、左上のボタン(パソコンでは C キー)で始まる。「聴く」のお手本に間の取り方・速さ・速さのゆれが近いほど高く、リズム感30点・表現力25点・速度感20点・安定感15点・なめらかさ10点で採点し、五角形のグラフと短い講評を出す。曲ごとの最高点はブラウザの localStorage に残す

## 変更するとき

モデルや照明を変えたら、Blender 5.3で作り直す。

    powershell -ExecutionPolicy Bypass -File blender\build.ps1

配置を変えずに一部だけ焼き直すなら `-Only stage,piano`。物を動かすと周りの影も変わるので、そのときは全部焼き直す。
光は焼き込みなので、照明の切り替えを足すときは、消灯時などの光をもう1組焼いて切り替える。

- `npm test` 歩行と当たり判定、曲と妄想モードのテスト
- `http://localhost:5180/?debug=box` 当たり判定の箱を表示
- `?q=lo` / `?q=hi` 画質を固定

## 使用した素材

15個のボタンの「主よ、人の望みの喜びよ」(バッハ、BWV 147)は、有名な3連の旋律をハ長調に移して編曲したもの。「結婚行進曲」(メンデルスゾーン)と「威風堂々」第1番の中間部(エルガー)も、著作権の切れた原曲の旋律に和音を付けて編曲したもの。黒鍵がないので、ファ♯は近くの白鍵にしている。

ピアノの音は Alexander Holm さんの [Salamander Grand Piano](https://github.com/Tonejs/audio/tree/master/salamander)(ヤマハC5の録音、[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/))。MP3は Tone.js が配布しているものをそのまま置き、鳴らすときに頭の無音と長い余韻を切り、間の音は速さを変えて作り、残響を足している。

湖の水とリールの音は、OpenGameArt にある CC0 の録音([Fisheefects](https://opengameart.org/node/87279) の splash と reel、[Object Dropping into Water](https://opengameart.org/node/44399)、[6 Short water splashes](https://opengameart.org/content/6-short-water-splashes))を、`tools/water-sounds.py` で切り出し、高い所をやわらげて `public/assets/sound/lake.mp3` にまとめたもの。リールを巻く音は `tools/reel-sounds.py` で、同じ reel の録音から歯車の音を1粒ずつ取り出して並べ直し、作った糸の音を重ねた(`public/assets/sound/reel-9.mp3`)。引き合いの間に流れる曲(`public/assets/sound/chase.mp3`)は、このゲームのために書いたもので、`tools/fishing-song.py` で作る。

釣りの引き合い(`src/angling.js` の決まり、`src/wheel.js` の画面)は、リールの針が印に来たら押す。丸の並びは毎回でたらめで、親指にかくれる右斜め下(`SIDE`)だけは、いつも同じ長押し。難しさは魚のレア度(`rare`)ごとに `LEVELS` で決める(いまは簡単な1つだけ)。持ち物から魚を取り出して自慢する動きは `src/boast.js`。

木の中の部屋の、ぼかした木目の画像は `python tools/soft-wood.py` で作り直す。

妄想モードのクラシックの楽譜は [Mutopia Project](https://www.mutopiaproject.org/) のパブリックドメインのもの(エリーゼのために: Stelios Samelis さん入力、幻想即興曲: Guy D. Lederfein さん入力、トルコ行進曲: KV331 第3楽章)。`tools/score.py` でMIDIから `src/scores` に変換した。繰り返しは省き、3曲とも `songs.js` の `parts` で選んだ所だけをつないで1〜2分あまりに縮めている。強弱は、カノンを除いて楽譜の記号(p、f、cresc. など)の位置を `songs.js` に書き写し、間やペダルと合わせて `express.js` で付けている。カノンの楽譜には強弱の記号がない。

愛の挨拶と、幻想即興曲の出だし4小節の速さのゆれと強弱は、ピアニストの演奏動画を測って写したもの(`src/scores/*-touch.js` に、拍ごとの時刻と強さだけを入れてある。録音や編曲は含まない)。音は上と下に書いたパブリックドメインの楽譜のまま。

ほかの6曲と、幻想即興曲の出だしのあとは、`src/songs.js` の `phrases` に、フレーズごとの始まり・山・ふくらみ・ゆれの深さを書いてあり、`src/express.js` の `sway` がそれを速さと強弱にする。

愛の挨拶(エルガー、作品12)は、[IMSLP](https://imslp.org/wiki/Special:ImagefromIndex/167967) にあるパブリックドメインのピアノ独奏版(1901年、Schott / Allan)の画像を見て書き写したもの。`tools/salut.txt` が書き写した楽譜で、`tools/notes.py` で `src/scores/salut.js` にする。

月光 第3楽章(ベートーヴェン)は、Mutopia Project の [#276](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=276)(Stewart Holmes さん入力、[CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/))を短く編集したもの。`tools/moonlight.py` で1〜14、117〜128、144〜151、158〜167、189〜190、196〜201小節をつないだ。できた `src/scores/moonlight.js` も同じ CC BY-SA 2.5 で配布する。

ラ・カンパネラ(リスト)は、[IMSLP](https://imslp.org/wiki/Special:ImagefromIndex/36690) にあるパブリックドメインの楽譜(Augener 社、E. Pauer 版)の画像を見て、冒頭と終わりの部分を書き写した短い版。`tools/campanella.txt` を `tools/notes.py` で `src/scores/campanella.js` にする。

ハンガリー舞曲 第5番(ブラームス)は、[IMSLP](https://imslp.org/wiki/Special:ImagefromIndex/103981) にあるパブリックドメインの楽譜(作曲者自身のピアノ独奏版、Breitkopf & Härtel 社の全集 第15巻)の画像を見て書き写したもの。`tools/hungarian.txt` を `tools/notes.py` で `src/scores/hungarian.js` にする。くり返しは少し省き、`songs.js` の `parts` で並べている。

英雄ポロネーズ(ショパン、作品53)は、First Editions of Fryderyk Chopin's Music, Copyright 2017-2021 The Fryderyk Chopin Institute (https://nifc.pl)、https://chopinscores.org の [053-1-BH.krn](https://github.com/pl-wnifc/humdrum-chopin-first-editions)(Breitkopf & Härtel 社の初版、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))を短く編集したもの。`tools/polonaise.py` が、曲の形に直す。

妄想モードのカノン(パッヘルベル)は、Mutopia Project の [#2047](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2047)(バイオリン3つと低音の原曲、Michael Fischer v. Mollard さん入力、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))をピアノ独奏に編曲したもの。`tools/canon.py` で3〜8、11〜12、15〜22小節を選んで並べ、右手に1つ目と2つ目のバイオリン、左手に低音の和音の分散和音を置いた。速さと強弱の流れは、演奏動画を測って近づけた。できた `src/scores/canon.js` も同じ CC BY 4.0 で配布する。
