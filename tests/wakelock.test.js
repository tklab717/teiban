// 画面スリープ防止の制御を確認する: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWakeLock, createNoticeGate, isWakeLockSupported, NOTICE_KEY } from '../app/js/wakelock.js';

// ── テスト用の navigator / document ──
function fakeDoc() {
  const listeners = new Map();
  return {
    visibilityState: 'visible',
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    count(type) { return listeners.get(type)?.size ?? 0; },
    fire(type) { [...(listeners.get(type) ?? [])].forEach((fn) => fn()); },
  };
}
function fakeSentinel() {
  const fns = [];
  return {
    released: false,
    addEventListener(type, fn) { if (type === 'release') fns.push(fn); },
    async release() { if (!this.released) { this.released = true; fns.forEach((f) => f()); } },
  };
}
function fakeNav({ fail = 0 } = {}) {
  const nav = {
    calls: 0,
    sentinels: [],
    wakeLock: {
      async request(type) {
        assert.equal(type, 'screen');
        nav.calls += 1;
        if (fail > 0) { fail -= 1; throw new Error('NotAllowedError'); }
        const s = fakeSentinel();
        nav.sentinels.push(s);
        return s;
      },
    },
  };
  return nav;
}

test('機能検出: wakeLock.request がなければ非対応', () => {
  assert.equal(isWakeLockSupported({}), false);
  assert.equal(isWakeLockSupported(undefined), false);
  assert.equal(isWakeLockSupported(fakeNav()), true);
});

test('start で取得し、stop で解除してリスナーも外す', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  const wl = createWakeLock({ nav, doc });
  assert.equal(await wl.start(), true);
  assert.equal(wl.active, true);
  assert.equal(doc.count('visibilitychange'), 1);
  wl.stop();
  assert.equal(wl.active, false);
  assert.equal(nav.sentinels[0].released, true);
  assert.equal(doc.count('visibilitychange'), 0);
});

test('start を何度呼んでも二重に取得しない', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  const wl = createWakeLock({ nav, doc });
  await Promise.all([wl.start(), wl.start()]);
  await wl.start();
  assert.equal(nav.calls, 1);
  assert.equal(doc.count('visibilitychange'), 1);
});

test('裏に回って OS が解除したら、見えたときに取り直す', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  const wl = createWakeLock({ nav, doc });
  await wl.start();
  doc.visibilityState = 'hidden';
  await nav.sentinels[0].release(); // OS による解除
  assert.equal(wl.active, false);
  doc.fire('visibilitychange'); // 見えていないので取らない
  assert.equal(nav.calls, 1);
  doc.visibilityState = 'visible';
  doc.fire('visibilitychange');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(nav.calls, 2);
  assert.equal(wl.active, true);
});

test('画面が見えていないときの start は取得しない（見えたら取る）', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  doc.visibilityState = 'hidden';
  const wl = createWakeLock({ nav, doc });
  assert.equal(await wl.start(), false);
  assert.equal(nav.calls, 0);
  doc.visibilityState = 'visible';
  doc.fire('visibilitychange');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wl.active, true);
});

test('取得中に stop されたら、取れたロックをすぐ手放す', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  const wl = createWakeLock({ nav, doc });
  const p = wl.start();
  wl.stop();
  assert.equal(await p, false);
  assert.equal(nav.sentinels[0].released, true);
  assert.equal(wl.active, false);
});

test('非対応なら onFail(unsupported) を知らせ、何も登録しない', async () => {
  const doc = fakeDoc(); const fails = [];
  const wl = createWakeLock({ nav: {}, doc, onFail: (f) => fails.push(f.reason) });
  assert.equal(wl.supported, false);
  assert.equal(await wl.start(), false);
  assert.deepEqual(fails, ['unsupported']);
  assert.equal(doc.count('visibilitychange'), 0);
  wl.stop(); // 壊れない
});

test('取得に失敗したら onFail(denied)、次のタップ（click / touchend）で取り直す', async () => {
  const nav = fakeNav({ fail: 1 }); const doc = fakeDoc(); const fails = [];
  const wl = createWakeLock({ nav, doc, onFail: (f) => fails.push(f.reason) });
  assert.equal(await wl.start(), false);
  assert.deepEqual(fails, ['denied']);
  assert.equal(doc.count('pointerdown'), 0); // iOS ではユーザー操作扱いにならない
  doc.fire('touchend');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wl.active, true);
  doc.fire('click'); // 取得済みなら何もしない
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(nav.calls, 2);
});

test('OS に解除されたあとも、タップで取り直す（ホーム画面から戻ったときなど）', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  const wl = createWakeLock({ nav, doc });
  await wl.start();
  await nav.sentinels[0].release();
  doc.fire('click');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wl.active, true);
  assert.equal(nav.calls, 2);
});

test('stop するとタップの待ち受けも外す', async () => {
  const nav = fakeNav(); const doc = fakeDoc();
  const wl = createWakeLock({ nav, doc });
  await wl.start();
  assert.equal(doc.count('click'), 1);
  assert.equal(doc.count('touchend'), 1);
  wl.stop();
  assert.equal(doc.count('click'), 0);
  assert.equal(doc.count('touchend'), 0);
});

test('onChange: 取得・OS による解除・stop で状態を知らせる', async () => {
  const nav = fakeNav(); const doc = fakeDoc(); const log = [];
  const wl = createWakeLock({ nav, doc, onChange: (a) => log.push(a) });
  await wl.start();
  await nav.sentinels[0].release();
  doc.fire('click');
  await new Promise((r) => setTimeout(r, 0));
  wl.stop();
  assert.deepEqual(log, [true, false, true, false]);
});

test('案内: 非対応は端末ごとに一度だけ、失敗は起動ごとに一度だけ', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const gate = createNoticeGate(storage);
  assert.equal(gate('unsupported'), true);
  assert.equal(gate('unsupported'), false);
  assert.equal(store.get(NOTICE_KEY), '1');
  assert.equal(gate('denied'), true);
  assert.equal(gate('denied'), false);

  const nextLaunch = createNoticeGate(storage);
  assert.equal(nextLaunch('unsupported'), false); // 記録が残っている
  assert.equal(nextLaunch('denied'), true);
});

test('案内: storage が使えなくても案内は出す（例外で止まらない）', () => {
  const broken = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('x'); } };
  assert.equal(createNoticeGate(broken)('unsupported'), true);
  assert.equal(createNoticeGate(null)('unsupported'), true);
});
