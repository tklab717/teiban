import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipeImage } from '../app/js/util.js';

test('写真があれば写真を優先する', () => {
  assert.deepEqual(recipeImage({ photo: 'images/a.jpg', illust: 'illust/a.svg' }), { src: 'images/a.jpg', kind: 'photo' });
});
test('写真がなければイラスト', () => {
  assert.deepEqual(recipeImage({ photo: null, illust: 'illust/a.svg' }), { src: 'illust/a.svg', kind: 'illust' });
});
test('どちらもなければ null', () => {
  assert.equal(recipeImage({ photo: null }), null);
  assert.equal(recipeImage(undefined), null);
});
