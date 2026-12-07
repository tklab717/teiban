// 定番帳 — 調理モードの判定ロジック（DOM に触らない純粋関数。tests/cook.test.js で確認）

/** できあがり画面を表す位置（URL は #/cook/<id>/done） */
export const DONE = 'done';

/** URL のステップ指定を解釈する。1〜total の整数か DONE。おかしな値は 1、大きすぎる値は最後のステップ */
export function parseStep(value, total) {
  if (value === DONE) return DONE;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, Math.max(1, total));
}

/** 次の位置（最終ステップの次は DONE）。進めないときは null */
export function nextPosition(pos, total) {
  if (pos === DONE) return null;
  return pos >= total ? DONE : pos + 1;
}

/** 前の位置（DONE の前は最終ステップ）。戻れないときは null */
export function prevPosition(pos, total) {
  if (pos === DONE) return Math.max(1, total);
  return pos <= 1 ? null : pos - 1;
}

/** タップ位置の向き: 左半分は前（-1）、右半分は次（+1） */
export function tapDirection(x, width) {
  return x < width / 2 ? -1 : 1;
}

/**
 * スワイプの向き: 左へ払うと次（+1）、右へ払うと前（-1）。
 * 横の移動が短い、または縦の動き（スクロール）が主なら 0。
 */
export function swipeDirection(dx, dy, { min = 50, ratio = 1.5 } = {}) {
  if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * ratio) return 0;
  return dx < 0 ? 1 : -1;
}

/** 調理モードの URL（人数が基準と同じなら ?s を付けない） */
export function cookHref(id, pos, servings, base) {
  return `#/cook/${encodeURIComponent(id)}/${pos}${servings !== base ? `?s=${servings}` : ''}`;
}

/** 詳細画面の URL */
export function recipeHref(id, servings, base) {
  return `#/recipe/${encodeURIComponent(id)}${servings !== base ? `?s=${servings}` : ''}`;
}
