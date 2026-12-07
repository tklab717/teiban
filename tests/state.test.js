// 状態の保存（state.js）を確認する: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, COOK_KEY, SERVINGS_KEY, RESUME_TTL_MS } from '../app/js/state.js';
import { DONE } from '../app/js/cook-logic.js';

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}
function clock(t = 1_000_000) {
  const c = { t, now: () => c.t };
  return c;
}

test('調理中の位置を保存して読み戻せる', () => {
  const st = fakeStorage();
  const c = clock();
  const store = createStore(st, { now: c.now });
  store.saveCook({ id: 'nikujaga', pos: 3, servings: 4 });
  assert.deepEqual(store.loadCook(), { id: 'nikujaga', step: 3, servings: 4, savedAt: c.t });
  assert.ok(st.m.get(COOK_KEY).startsWith('{'));
});

test('できあがりを保存すると記録が消える', () => {
  const store = createStore(fakeStorage(), { now: clock().now });
  store.saveCook({ id: 'a', pos: 2, servings: 2 });
  store.saveCook({ id: 'a', pos: DONE, servings: 2 });
  assert.equal(store.loadCook(), null);
});

test('clearCook で消える', () => {
  const store = createStore(fakeStorage(), { now: clock().now });
  store.saveCook({ id: 'a', pos: 2, servings: 2 });
  store.clearCook();
  assert.equal(store.loadCook(), null);
});

test('期限を過ぎた記録は捨てる', () => {
  const st = fakeStorage();
  const c = clock();
  const store = createStore(st, { now: c.now });
  store.saveCook({ id: 'a', pos: 2, servings: 2 });
  c.t += RESUME_TTL_MS - 1;
  assert.notEqual(store.loadCook(), null);
  c.t += 2;
  assert.equal(store.loadCook(), null);
  assert.equal(st.m.has(COOK_KEY), false);
});

test('壊れた記録は null にして消す', () => {
  for (const raw of ['{', '"x"', '{"id":"a","step":0,"savedAt":1}', '{"id":"","step":1,"savedAt":1}', '{"id":"a","step":1}']) {
    const st = fakeStorage({ [COOK_KEY]: raw });
    const store = createStore(st, { now: () => 1 });
    assert.equal(store.loadCook(), null, raw);
    assert.equal(st.m.has(COOK_KEY), false, raw);
  }
});

test('おかしな位置は保存しない', () => {
  const store = createStore(fakeStorage(), { now: clock().now });
  store.saveCook({ id: 'a', pos: 0, servings: 2 });
  store.saveCook({ id: '', pos: 1, servings: 2 });
  assert.equal(store.loadCook(), null);
});

test('人数は 1〜20 に収めて読む', () => {
  const store = createStore(fakeStorage(), { now: clock().now });
  store.saveCook({ id: 'a', pos: 1, servings: 99 });
  assert.equal(store.loadCook().servings, 20);
});

test('レシピごとの人数を覚え、基準と同じなら消す', () => {
  const st = fakeStorage();
  const store = createStore(st);
  assert.equal(store.getServings('a'), null);
  store.setServings('a', 4, 2);
  store.setServings('b', 3, 2);
  assert.equal(store.getServings('a'), 4);
  assert.equal(store.getServings('b'), 3);
  store.setServings('a', 2, 2);
  assert.equal(store.getServings('a'), null);
  store.setServings('b', 2, 2);
  assert.equal(st.m.has(SERVINGS_KEY), false);
});

test('保存先がない・例外を投げても壊れない', () => {
  const broken = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  for (const st of [null, broken]) {
    const store = createStore(st);
    store.saveCook({ id: 'a', pos: 1, servings: 2 });
    assert.equal(store.loadCook(), null);
    store.clearCook();
    store.setServings('a', 3, 2);
    assert.equal(store.getServings('a'), null);
  }
});
