// みんな用と、自分で試すための「お試し版」(beta/)の違い。お試し版は tools/beta.mjs が作る
const beta = globalThis.document?.documentElement.hasAttribute('data-beta') ?? false;

/** 画像や音の置き場所。Viteを通さずに配信されたときは import.meta.env が無く、public フォルダーがそのまま見える。お試し版は、みんな用のものを使う */
export const ASSETS = import.meta.env ? import.meta.env.BASE_URL + 'assets/' : beta ? '../public/assets/' : 'public/assets/';

/** 魚図鑑と王冠を、はじめから全部ひらいておくか。お試し版だけ。手もとで試すときは ?open を付ける */
export const OPEN = beta || new URLSearchParams(globalThis.location?.search ?? '').has('open');

/** 端末への保存。お試し版は名前を変え、みんな用の記録に触らない。保存できない環境では何もしない */
const name = (key) => (beta ? 'beta-' : '') + key;
export const store = {
  getItem(key) { try { return localStorage.getItem(name(key)); } catch { return null; } },
  /** 保存できなければ false */
  setItem(key, value) { try { localStorage.setItem(name(key), value); return true; } catch { return false; } },
};
