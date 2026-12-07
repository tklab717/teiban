// 定番帳 — 小さな共通関数

/** HTML に埋め込む文字列をエスケープする（属性値にも使える） */
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
