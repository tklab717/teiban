// 栄養素の表示用の計算を確認する: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readNutrition, pfcRatio, formatGram, formatKcal } from '../app/js/nutrition.js';

test('nutrition がない・エネルギーがないレシピは表示しない', () => {
  assert.equal(readNutrition({}), null);
  assert.equal(readNutrition({ nutrition: { protein: 10 } }), null);
  assert.equal(readNutrition({ nutrition: { kcal: -1 } }), null);
});

test('糖質＝炭水化物−食物繊維（負にしない）', () => {
  const n = readNutrition({ nutrition: { kcal: 172, protein: 10.1, fat: 10.4, carbs: 12.3, fiber: 3.4, salt: 2.5 } });
  assert.equal(Math.round(n.sugar * 10) / 10, 8.9);
  assert.equal(readNutrition({ nutrition: { kcal: 1, carbs: 1, fiber: 2 } }).sugar, 0);
  assert.equal(readNutrition({ nutrition: { kcal: 1 } }).sugar, null);
});

test('PFC 比は合計 100', () => {
  const r = pfcRatio({ protein: 26.4, fat: 23.3, carbs: 12.9 });
  assert.equal(r.protein + r.fat + r.carbs, 100);
  assert.deepEqual(pfcRatio({ protein: 10, fat: 0, carbs: 0 }), { protein: 100, fat: 0, carbs: 0 });
  assert.equal(pfcRatio({ protein: 0, fat: 0, carbs: 0 }), null);
  assert.equal(pfcRatio({ protein: 1, fat: null, carbs: 1 }), null);
});

test('表示の書式', () => {
  assert.equal(formatGram(0), '0.0g');
  assert.equal(formatGram(3.14), '3.1g');
  assert.equal(formatGram(null), '—');
  assert.equal(formatKcal(1234.4), '1,234');
});
