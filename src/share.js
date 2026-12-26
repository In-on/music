// 採点結果を X に投稿する画面のアドレス
const SITE = 'https://in-on.github.io/music/';

/** 曲名と点数とタグの文に、ゲームのリンクを付ける。投稿するかどうかは、本人が X の画面で決める */
export const postUrl = (title, total) => `https://x.com/intent/post?text=${encodeURIComponent(`「${title}」を弾いて${total}点でした！🎹✨\n#妄想ピアノ\n`)}&url=${encodeURIComponent(SITE)}`;
