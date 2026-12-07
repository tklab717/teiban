// 定番帳 — 画面スリープ防止（Screen Wake Lock。docs/05_技術方針.md）
// 調理モードの開始で start()、終了・できあがりで stop()。
// - タブが裏に回る・画面を消すと OS が解除するので、visibilitychange で見えたときに取り直す
// - iOS は画面のタップ直後でないと取得を断ることがある（ホーム画面から戻った後など）。
//   そのため調理中は、ロックが外れている間のタップ（click / touchend）のたびに取り直す。
//   ※ pointerdown / touchstart はユーザー操作として扱われないので使わない
// - 状態が変わったら onChange(active) で知らせる（調理画面の「画面ON」表示に使う）
// - 非対応・失敗は onFail で知らせる（案内を出すかは createNoticeGate で決める）
// navigator / document は差し替えられるようにして、tests/wakelock.test.js で確認する。

/** 非対応の案内を出したかどうかを覚える localStorage のキー */
export const NOTICE_KEY = 'teiban.wakelock-notice';

export function isWakeLockSupported(nav = globalThis.navigator) {
  return Boolean(nav && nav.wakeLock && typeof nav.wakeLock.request === 'function');
}

export function createWakeLock({
  nav = globalThis.navigator, doc = globalThis.document, onFail = () => {}, onChange = () => {},
} = {}) {
  const supported = isWakeLockSupported(nav);
  let wanted = false;   // 調理モード中か
  let sentinel = null;  // 取得中のロック
  let pending = null;   // request の途中
  let lastActive = false;

  const isHeld = () => Boolean(sentinel && !sentinel.released);
  function notify() {
    const a = isHeld();
    if (a !== lastActive) { lastActive = a; onChange(a); }
  }

  function acquire() {
    if (!supported || !wanted || doc.visibilityState !== 'visible') return Promise.resolve(false);
    if (isHeld()) return Promise.resolve(true);
    if (pending) return pending;
    pending = (async () => {
      try {
        const s = await nav.wakeLock.request('screen');
        if (!wanted) { // 取得中に stop された
          await Promise.resolve(s.release()).catch(() => {});
          return false;
        }
        sentinel = s;
        s.addEventListener?.('release', () => { if (sentinel === s) { sentinel = null; notify(); } });
        notify();
        return true;
      } catch (error) {
        if (wanted) onFail({ reason: 'denied', error });
        return false;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  const onVisibility = () => { if (doc.visibilityState === 'visible') acquire(); };
  const onInteract = () => { if (!isHeld()) acquire(); };
  const TAP_EVENTS = ['click', 'touchend'];
  const CAPTURE = { capture: true, passive: true };

  return {
    supported,
    get active() { return isHeld(); },
    start() {
      if (wanted) return acquire();
      wanted = true;
      if (!supported) {
        onFail({ reason: 'unsupported' });
        return Promise.resolve(false);
      }
      doc.addEventListener('visibilitychange', onVisibility);
      TAP_EVENTS.forEach((t) => doc.addEventListener(t, onInteract, CAPTURE));
      return acquire();
    },
    stop() {
      if (!wanted) return;
      wanted = false;
      doc.removeEventListener('visibilitychange', onVisibility);
      TAP_EVENTS.forEach((t) => doc.removeEventListener(t, onInteract, CAPTURE));
      const s = sentinel;
      sentinel = null;
      if (s && !s.released) Promise.resolve(s.release()).catch(() => {});
      notify();
    },
  };
}

/**
 * 案内を「一度だけ」出すための判定。呼ぶと、案内を出すべきなら true を返して以後は false。
 *   unsupported: 端末ごとに一度だけ（storage に記録。storage が使えなければ起動中に一度）
 *   denied:      起動中に一度だけ（低電力モードなど一時的な理由が多いため）
 */
export function createNoticeGate(storage = null) {
  const shown = new Set();
  return (reason) => {
    if (shown.has(reason)) return false;
    shown.add(reason);
    if (reason !== 'unsupported') return true;
    try {
      if (storage?.getItem(NOTICE_KEY) === '1') return false;
      storage?.setItem(NOTICE_KEY, '1');
    } catch { /* プライベートブラウズなどで保存できなくても案内は出す */ }
    return true;
  };
}

export const NOTICE_TEXT = {
  unsupported: 'この端末は画面の常時点灯に非対応です。設定 → 画面表示と明るさ → 自動ロックを長めにしてください。',
  denied: '画面を点けたままにできませんでした。低電力モードを解除してください（画面に触れると再試行します）。',
};
