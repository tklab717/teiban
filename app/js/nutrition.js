// 定番帳 — 栄養素（1人分の目安）の解釈と表示用の計算（純粋関数）。
// データは recipes.json の "nutrition"（tools/nutrition.py で計算して書き込む。docs/04_データ仕様.md）。

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** recipe.nutrition を読み、表示に使える形にする。エネルギーがなければ null（表示しない） */
export function readNutrition(recipe) {
  const n = recipe?.nutrition;
  if (!n || typeof n !== 'object') return null;
  const kcal = num(n.kcal);
  if (kcal === null) return null;
  const protein = num(n.protein);
  const fat = num(n.fat);
  const carbs = num(n.carbs);
  const fiber = num(n.fiber);
  const salt = num(n.salt);
  const sugar = carbs === null ? null : Math.max(0, carbs - (fiber ?? 0));
  return { kcal, protein, fat, carbs, fiber, sugar, salt };
}

/**
 * たんぱく質・脂質・炭水化物のエネルギー比（%）。合計がちょうど 100 になるよう最大剰余で丸める。
 * 3 つのどれかが欠けている、または合計 0 なら null。
 */
export function pfcRatio({ protein, fat, carbs }) {
  if (protein === null || fat === null || carbs === null) return null;
  const e = [protein * 4, fat * 9, carbs * 4];
  const sum = e[0] + e[1] + e[2];
  if (sum <= 0) return null;
  const raw = e.map((x) => (x / sum) * 100);
  const floor = raw.map(Math.floor);
  let rest = 100 - floor.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - floor[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => {
    if (rest > 0) { floor[i] += 1; rest -= 1; }
  });
  return { protein: floor[0], fat: floor[1], carbs: floor[2] };
}

/** グラム表示（小数 1 桁。null は —） */
export function formatGram(v) {
  return v === null ? '—' : `${(Math.round(v * 10) / 10).toFixed(1)}g`;
}

/** エネルギー表示（整数・3 桁区切り） */
export function formatKcal(v) {
  return Math.round(v).toLocaleString('ja-JP');
}
