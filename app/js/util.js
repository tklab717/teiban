// 定番帳 — 小さな共通関数

/** HTML に埋め込む文字列をエスケープする（属性値にも使える） */
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// レシピの画像。写真があれば写真、なければイラスト、どちらもなければ null（カテゴリ色＋頭文字）
export function recipeImage(r) {
  if (r?.photo) return { src: r.photo, kind: 'photo' };
  if (r?.illust) return { src: r.illust, kind: 'illust' };
  return null;
}
