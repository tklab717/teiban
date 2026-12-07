// 定番帳 — 検索とカテゴリ絞り込み（純粋関数。tests/search.test.js で確認）
//
// 表記ゆれの吸収:
//   - 全角・半角（英数字・記号・半角カナ）→ NFKC で統一
//   - カタカナ → ひらがな（「チキン」「ちきん」「ﾁｷﾝ」が一致）
//   - 英字の大文字・小文字、空白の有無
// 検索対象: 料理名・読み（kana）・材料名・タグ
// 空白で区切った複数語は AND（すべて含むものだけ）。

/** 検索用に文字列を正規化する */
export function normalize(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    // カタカナ（ァ〜ヶ）→ ひらがな。ヴは「ゔ」、ヵヶは対応するひらがなへ
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '');
}

/** 検索語を空白で区切り、正規化した語の配列にする（空の語は除く） */
export function parseQuery(query) {
  return String(query ?? '')
    .normalize('NFKC')
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);
}

/** レシピの検索対象テキスト（正規化済み）。材料名は改行で区切り、語をまたいで一致しないようにする */
export function searchText(recipe) {
  const parts = [
    recipe.title,
    recipe.kana,
    ...(recipe.ingredients ?? []).map((i) => i?.name),
    ...(recipe.tags ?? []),
  ];
  return parts.map(normalize).filter(Boolean).join('\n');
}

/**
 * レシピを絞り込む。
 * @param {object[]} recipes
 * @param {{ query?: string, category?: string|null }} opts category が null/'' なら「すべて」
 * @returns {object[]} 元の並び順のまま
 */
export function filterRecipes(recipes, { query = '', category = null } = {}) {
  const words = parseQuery(query);
  return recipes.filter((r) => {
    if (category && r.category !== category) return false;
    if (words.length === 0) return true;
    const text = searchText(r);
    return words.every((w) => text.includes(w));
  });
}

/** データに存在するカテゴリだけを、決められた順（order）で返す。順にないものは末尾 */
export function availableCategories(recipes, order) {
  const present = new Set(recipes.map((r) => r.category).filter(Boolean));
  const known = order.filter((c) => present.has(c));
  const extra = [...present].filter((c) => !order.includes(c));
  return [...known, ...extra];
}
