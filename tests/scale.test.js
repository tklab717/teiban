// 分量換算のルール（docs/04_データ仕様.md）を確認する: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAmount, roundAmount, toFraction, clampServings, scaleFactor,
  stepSegments, stepUses, groupIngredients, isScalable,
} from '../app/js/scale.js';

const ing = (amount, unit, extra = {}) => ({ id: 'x', name: 'x', amount, unit, ...extra });

test('g・ml: 10 未満は 0.5、10〜100 は 1、100 以上は 5 刻み', () => {
  assert.equal(formatAmount(ing(5, 'g'), 1.5), '7.5g');
  assert.equal(formatAmount(ing(30, 'g'), 1.5), '45g');
  assert.equal(formatAmount(ing(300, 'g'), 1.52), '455g');
  assert.equal(formatAmount(ing(800, 'ml'), 0.25), '200ml');
  assert.equal(formatAmount(ing(7, 'ml'), 0.5), '3.5ml');
});

test('大さじ・カップは 1/2 刻みの分数、単位は数の前', () => {
  assert.equal(formatAmount(ing(1, '大さじ'), 1.5), '大さじ1と1/2');
  assert.equal(formatAmount(ing(2, '大さじ'), 1), '大さじ2');
  assert.equal(formatAmount(ing(1, 'カップ'), 0.5), 'カップ1/2');
});

test('小さじは 1/4 刻み', () => {
  assert.equal(formatAmount(ing(1, '小さじ'), 0.75), '小さじ3/4');
  assert.equal(formatAmount(ing(0.5, '小さじ'), 1), '小さじ1/2');
  assert.equal(formatAmount(ing(2, '小さじ'), 1.5), '小さじ3');
});

test('数えるものは 1/2 刻み、単位は数の後', () => {
  assert.equal(formatAmount(ing(3, '個'), 0.5), '1と1/2個');
  assert.equal(formatAmount(ing(0.5, '本'), 1), '1/2本');
  assert.equal(formatAmount(ing(1, 'かけ'), 2), '2かけ');
});

test('合は 0.5 刻みの小数', () => {
  assert.equal(formatAmount(ing(2, '合'), 1.25), '2.5合');
});

test('受け入れ条件: 少々・適量・お好みでは変わらない', () => {
  assert.equal(formatAmount(ing(null, '少々'), 3), '少々');
  assert.equal(formatAmount(ing(null, '適量'), 0.5), '適量');
  assert.equal(formatAmount(ing(null, 'お好みで'), 2), 'お好みで');
  assert.equal(isScalable(ing(null, '少々')), false);
  assert.equal(isScalable(ing(2, '大さじ')), true);
});

test('丸めて 0 になるときは最小単位', () => {
  assert.equal(formatAmount(ing(0.25, '小さじ'), 0.25), '小さじ1/4');
  assert.equal(formatAmount(ing(0.2, 'g'), 1), '0.5g');
  assert.equal(roundAmount(0.1, '大さじ'), 0.5);
});

test('toFraction', () => {
  assert.equal(toFraction(0.25), '1/4');
  assert.equal(toFraction(2.75), '2と3/4');
  assert.equal(toFraction(3), '3');
});

test('人数と倍率', () => {
  assert.equal(scaleFactor({ servings: 2 }, 3), 1.5);
  assert.equal(clampServings('4', 2), 4);
  assert.equal(clampServings('abc', 2), 2);
  assert.equal(clampServings(0, 2), 2);
  assert.equal(clampServings(99, 2), 20);
});

test('受け入れ条件: 手順の {id} も換算後の分量になる', () => {
  const ings = [ing(300, 'g', { id: 'i1', name: '鶏もも肉' }), ing(null, '少々', { id: 'i2', name: '塩' })];
  const segs = stepSegments('{i1}に{i2}をふる。{i9}', ings, 2);
  assert.deepEqual(segs, [
    { type: 'ingredient', id: 'i1', name: '鶏もも肉', amount: '600g' },
    { type: 'text', value: 'に' },
    { type: 'ingredient', id: 'i2', name: '塩', amount: '少々' },
    { type: 'text', value: 'をふる。{i9}' },
  ]);
});

test('stepUses: uses がなければ本文から集める', () => {
  const ings = [{ id: 'i1' }, { id: 'i2' }];
  assert.deepEqual(stepUses({ text: '{i2}と{i1}と{i2}', }, ings), ['i2', 'i1']);
  assert.deepEqual(stepUses({ text: '{i1}', uses: ['i2'] }, ings), ['i2']);
  assert.deepEqual(stepUses({ text: '{zz}' }, ings), []);
});

test('groupIngredients: 連続する同じ group をまとめる', () => {
  const gs = groupIngredients([{ id: 'a' }, { id: 'b', group: 'たれ' }, { id: 'c', group: 'たれ' }]);
  assert.deepEqual(gs.map((g) => [g.name, g.items.length]), [[null, 1], ['たれ', 2]]);
});
