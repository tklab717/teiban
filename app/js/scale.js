// 定番帳 — 分量の換算と表示整形（docs/04_データ仕様.md「単位と換算後の表示ルール」）
// DOM に触らない純粋関数だけを置く（tests/scale.test.js で確認）。

/** 数の前に置く単位（大さじ2）。それ以外は数の後（300g） */
const PREFIX_UNITS = new Set(['大さじ', '小さじ', 'カップ']);
/** 数えるもの（1/2 刻み・分数表示） */
const COUNT_UNITS = new Set(['個', '本', '枚', '片', 'かけ', '株', 'パック', '袋', '切れ']);
/** 換算しない単位 */
export const UNSCALED_UNITS = new Set(['少々', '適量', 'お好みで']);

export const SERVINGS_MIN = 1;
export const SERVINGS_MAX = 20;

/** 人数を 1〜20 の整数に収める。数でなければ fallback */
export function clampServings(n, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v <= 0) return fallback;
  return Math.min(SERVINGS_MAX, Math.max(SERVINGS_MIN, v));
}

/** 換算倍率（選んだ人数 ÷ 基準人数） */
export function scaleFactor(recipe, servings) {
  const base = Number(recipe?.servings) || 1;
  return (Number(servings) || base) / base;
}

/** 単位ごとの丸め刻みと表示方法 */
function ruleFor(unit, value) {
  if (unit === 'g' || unit === 'ml') {
    if (value < 10) return { step: 0.5, style: 'decimal' };
    if (value < 100) return { step: 1, style: 'decimal' };
    return { step: 5, style: 'decimal' };
  }
  if (unit === '大さじ' || unit === 'カップ') return { step: 0.5, style: 'fraction' };
  if (unit === '小さじ') return { step: 0.25, style: 'fraction' };
  if (COUNT_UNITS.has(unit)) return { step: 0.5, style: 'fraction' };
  if (unit === '合') return { step: 0.5, style: 'decimal' };
  // 表にない単位: 0.1 刻みの小数
  return { step: 0.1, style: 'decimal' };
}

/** 刻みに丸める。0 になる場合は最小単位（刻み 1 つ分）にする */
export function roundAmount(value, unit) {
  const { step } = ruleFor(unit, value);
  const r = Math.round(value / step) * step;
  const fixed = Number(r.toFixed(4));
  return fixed <= 0 ? step : fixed;
}

const FRACTIONS = [[0.25, '1/4'], [0.5, '1/2'], [0.75, '3/4']];

/** 1.5 → "1と1/2"、0.75 → "3/4"、2 → "2" */
export function toFraction(v) {
  const whole = Math.floor(v + 1e-9);
  const rest = v - whole;
  const frac = FRACTIONS.find(([f]) => Math.abs(f - rest) < 1e-6)?.[1];
  if (!frac) return String(Number(v.toFixed(2)));
  return whole === 0 ? frac : `${whole}と${frac}`;
}

/** 材料の分量を表示用の文字列にする（例: "300g" "大さじ1と1/2" "少々"） */
export function formatAmount(ingredient, factor = 1) {
  const unit = String(ingredient?.unit ?? '');
  const amount = ingredient?.amount;
  if (amount === null || amount === undefined || amount === '' || UNSCALED_UNITS.has(unit)) return unit;
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${amount}${unit}`;

  const raw = n * factor;
  const value = roundAmount(raw, unit);
  const { style } = ruleFor(unit, raw);
  const num = style === 'fraction' ? toFraction(value) : String(value);
  return PREFIX_UNITS.has(unit) ? `${unit}${num}` : `${num}${unit}`;
}

/** 材料に数値があり、人数で分量が変わるか */
export function isScalable(ingredient) {
  return ingredient?.amount !== null && ingredient?.amount !== undefined && !UNSCALED_UNITS.has(ingredient?.unit);
}

/**
 * 手順の本文を部品に分ける。{i1} は材料の参照として返す。
 *   → [{ type: 'text', value }, { type: 'ingredient', id, name, amount }]
 * 存在しない id はそのまま文字として残す。
 */
export function stepSegments(text, ingredients, factor = 1) {
  const byId = new Map((ingredients ?? []).map((i) => [i.id, i]));
  const out = [];
  let last = 0;
  const src = String(text ?? '');
  for (const m of src.matchAll(/\{([\w-]+)\}/g)) {
    const ing = byId.get(m[1]);
    if (!ing) continue;
    if (m.index > last) out.push({ type: 'text', value: src.slice(last, m.index) });
    out.push({ type: 'ingredient', id: ing.id, name: ing.name, amount: formatAmount(ing, factor) });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ type: 'text', value: src.slice(last) });
  return out;
}

/** 手順で使う材料 id（uses がなければ本文の {…} から集める。重複なし・出てきた順） */
export function stepUses(step, ingredients) {
  if (Array.isArray(step?.uses)) return step.uses;
  const known = new Set((ingredients ?? []).map((i) => i.id));
  const ids = [...String(step?.text ?? '').matchAll(/\{([\w-]+)\}/g)].map((m) => m[1]).filter((id) => known.has(id));
  return [...new Set(ids)];
}

/** 材料を group ごとにまとめる（連続する同じ group を 1 つの見出しに） */
export function groupIngredients(ingredients) {
  const groups = [];
  for (const ing of ingredients ?? []) {
    const name = ing.group ?? null;
    const cur = groups[groups.length - 1];
    if (cur && cur.name === name) cur.items.push(ing);
    else groups.push({ name, items: [ing] });
  }
  return groups;
}
