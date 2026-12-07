// 定番帳 — レシピデータの読み込み（docs/04_データ仕様.md）

/** 一覧のカテゴリ順 */
export const CATEGORIES = ['主菜', '副菜', '汁物', 'ご飯・麺', 'その他'];

// カテゴリ → CSS クラス名（写真なしのときのプレースホルダー色に使う）
const CATEGORY_SLUG = {
  '主菜': 'main',
  '副菜': 'side',
  '汁物': 'soup',
  'ご飯・麺': 'staple',
  'その他': 'other',
};

export function categorySlug(category) {
  return CATEGORY_SLUG[category] ?? 'other';
}

let cached = null;

/** recipes.json を読み込む（1 回読んだらメモリに保持） */
export async function loadRecipes() {
  if (cached) return cached;
  const res = await fetch('data/recipes.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`recipes.json を読み込めませんでした（${res.status}）`);
  const data = await res.json();
  if (!data || !Array.isArray(data.recipes)) throw new Error('recipes.json の形式が正しくありません（recipes 配列がありません）');
  cached = data;
  return data;
}

export function findRecipe(data, id) {
  return data.recipes.find((r) => r.id === id) ?? null;
}
