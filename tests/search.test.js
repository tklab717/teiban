// 検索の表記ゆれ吸収を確認する: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, parseQuery, filterRecipes, availableCategories } from '../app/js/search.js';

const recipes = [
  { id: 'a', title: '鶏の照り焼き', kana: 'とりのてりやき', category: '主菜', tags: ['お弁当'], ingredients: [{ name: '鶏もも肉' }, { name: '醤油' }] },
  { id: 'b', title: 'チキン南蛮', kana: 'ちきんなんばん', category: '主菜', tags: [], ingredients: [{ name: 'タルタルソース' }, { name: '卵' }] },
  { id: 'c', title: '豚汁', kana: 'とんじる', category: '汁物', tags: ['作り置き'], ingredients: [{ name: '大根' }, { name: '味噌' }] },
  { id: 'd', title: 'だし巻き卵', kana: 'だしまきたまご', category: '副菜', tags: ['お弁当'], ingredients: [{ name: '卵' }, { name: 'だし' }] },
  { id: 'e', title: 'BLTサンド', category: 'その他', ingredients: [{ name: 'ベーコン' }] },
];
const ids = (rs) => rs.map((r) => r.id);

test('normalize: カタカナ・半角カナ・全角英数・大文字を揃える', () => {
  assert.equal(normalize('チキン'), 'ちきん');
  assert.equal(normalize('ﾁｷﾝ'), 'ちきん');
  assert.equal(normalize('ＢＬＴ'), 'blt');
  assert.equal(normalize('ヴ'), 'ゔ');
  assert.equal(normalize(' と ん '), 'とん');
  assert.equal(normalize(null), '');
});

test('parseQuery: 全角スペースでも区切れる', () => {
  assert.deepEqual(parseQuery('卵　お弁当'), ['卵', 'お弁当']);
  assert.deepEqual(parseQuery('   '), []);
});

test('受け入れ条件: 「チキン」「ちきん」「ﾁｷﾝ」で同じ結果', () => {
  for (const q of ['チキン', 'ちきん', 'ﾁｷﾝ', 'ちキン']) {
    assert.deepEqual(ids(filterRecipes(recipes, { query: q })), ['b'], q);
  }
});

test('読み（kana）でもヒットする: 「テリヤキ」→照り焼き', () => {
  assert.deepEqual(ids(filterRecipes(recipes, { query: 'テリヤキ' })), ['a']);
});

test('材料名・タグでもヒットする', () => {
  assert.deepEqual(ids(filterRecipes(recipes, { query: '味噌' })), ['c']);
  assert.deepEqual(ids(filterRecipes(recipes, { query: 'お弁当' })), ['a', 'd']);
  assert.deepEqual(ids(filterRecipes(recipes, { query: 'たるたる' })), ['b']);
});

test('全角・半角英字の揺れを吸収: 「blt」「ＢＬＴ」', () => {
  assert.deepEqual(ids(filterRecipes(recipes, { query: 'blt' })), ['e']);
  assert.deepEqual(ids(filterRecipes(recipes, { query: 'ＢＬＴ' })), ['e']);
});

test('複数語は AND', () => {
  assert.deepEqual(ids(filterRecipes(recipes, { query: '卵 お弁当' })), ['d']);
  assert.deepEqual(ids(filterRecipes(recipes, { query: '卵 味噌' })), []);
});

test('カテゴリ絞り込みと検索の組み合わせ', () => {
  assert.deepEqual(ids(filterRecipes(recipes, { category: '主菜' })), ['a', 'b']);
  assert.deepEqual(ids(filterRecipes(recipes, { category: '主菜', query: '卵' })), ['b']);
  assert.deepEqual(ids(filterRecipes(recipes, { category: null })), ['a', 'b', 'c', 'd', 'e']);
});

test('「とりにく」で「鶏肉」はヒットしなくてよい（漢字の読みは kana のみ）', () => {
  assert.deepEqual(ids(filterRecipes(recipes, { query: 'とりにく' })), []);
});

test('availableCategories: 存在するものだけ決まった順に', () => {
  const order = ['主菜', '副菜', '汁物', 'ご飯・麺', 'その他'];
  assert.deepEqual(availableCategories(recipes, order), ['主菜', '副菜', '汁物', 'その他']);
  assert.deepEqual(availableCategories([{ category: '甘味' }, { category: '主菜' }], order), ['主菜', '甘味']);
});
