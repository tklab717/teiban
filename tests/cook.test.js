// 調理モードの判定ロジックを確認する: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DONE, parseStep, nextPosition, prevPosition, tapDirection, swipeDirection, cookHref, recipeHref,
} from '../app/js/cook-logic.js';

test('URL のステップ指定: 1〜total に収め、おかしな値は 1', () => {
  assert.equal(parseStep('3', 6), 3);
  assert.equal(parseStep('0', 6), 1);
  assert.equal(parseStep('-2', 6), 1);
  assert.equal(parseStep('abc', 6), 1);
  assert.equal(parseStep(undefined, 6), 1);
  assert.equal(parseStep('99', 6), 6);
  assert.equal(parseStep(DONE, 6), DONE);
});

test('次へ: 最終ステップの次はできあがり、その先はない', () => {
  assert.equal(nextPosition(1, 6), 2);
  assert.equal(nextPosition(6, 6), DONE);
  assert.equal(nextPosition(DONE, 6), null);
  assert.equal(nextPosition(1, 1), DONE);
});

test('前へ: 1 の前はない、できあがりの前は最終ステップ', () => {
  assert.equal(prevPosition(1, 6), null);
  assert.equal(prevPosition(4, 6), 3);
  assert.equal(prevPosition(DONE, 6), 6);
});

test('タップ: 左半分は前、右半分は次', () => {
  assert.equal(tapDirection(10, 400), -1);
  assert.equal(tapDirection(199, 400), -1);
  assert.equal(tapDirection(200, 400), 1);
  assert.equal(tapDirection(390, 400), 1);
});

test('スワイプ: 左へ払うと次、右へ払うと前。短い・縦向きは無視', () => {
  assert.equal(swipeDirection(-80, 5), 1);
  assert.equal(swipeDirection(80, -10), -1);
  assert.equal(swipeDirection(-30, 0), 0);  // 短い
  assert.equal(swipeDirection(-80, 70), 0); // 斜め（縦が強い）
  assert.equal(swipeDirection(5, 200), 0);  // スクロール
});

test('URL: 基準人数なら ?s を付けない', () => {
  assert.equal(cookHref('tonjiru', 2, 4, 4), '#/cook/tonjiru/2');
  assert.equal(cookHref('tonjiru', DONE, 6, 4), '#/cook/tonjiru/done?s=6');
  assert.equal(recipeHref('tonjiru', 4, 4), '#/recipe/tonjiru');
  assert.equal(recipeHref('tonjiru', 2, 4), '#/recipe/tonjiru?s=2');
});
