// 定番帳 — 状態の保存（localStorage。キーは teiban: で始める。docs/05_技術方針.md）
//   teiban:cook      調理中のレシピ・ステップ・人数（できあがり／終了で消す。再起動したら一覧の「つづきから」で復帰）
//   teiban:servings  レシピごとに最後に選んだ人数（基準人数と同じなら持たない）
// localStorage が使えない環境（プライベートブラウズなど）でも壊れないよう、読み書きの失敗は無視する。
import { clampServings } from './scale.js';
import { DONE } from './cook-logic.js';

export const COOK_KEY = 'teiban:cook';
export const SERVINGS_KEY = 'teiban:servings';
/** 調理中の状態を「つづきから」に出す期間（これより古いものは捨てる） */
export const RESUME_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * 状態の読み書きをまとめたもの。storage は localStorage 互換（getItem / setItem / removeItem）か null。
 * now はテスト用に差し替えられる時計。
 */
export function createStore(storage, { now = () => Date.now(), ttl = RESUME_TTL_MS } = {}) {
  function read(key) {
    let raw;
    try { raw = storage?.getItem(key); } catch { return null; }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { remove(key); return null; } // 壊れた記録は消す
  }
  function write(key, value) {
    try { storage?.setItem(key, JSON.stringify(value)); } catch { /* 容量不足・保存不可は無視 */ }
  }
  function remove(key) {
    try { storage?.removeItem(key); } catch { /* 無視 */ }
  }

  return {
    /** 調理中の位置を保存する。できあがり（DONE）は「調理が終わった」とみなして消す */
    saveCook({ id, pos, servings }) {
      if (pos === DONE) { remove(COOK_KEY); return; }
      const step = Math.round(Number(pos));
      if (!id || !Number.isFinite(step) || step < 1) return;
      write(COOK_KEY, { id: String(id), step, servings: clampServings(servings, 1), savedAt: now() });
    },

    /**
     * 保存された調理中の状態。なければ・壊れていれば・古ければ null（古いもの・壊れたものは消す）。
     * 戻り値: { id, step, servings, savedAt }
     */
    loadCook() {
      const s = read(COOK_KEY);
      if (!s) return null;
      const valid = typeof s.id === 'string' && s.id !== ''
        && Number.isInteger(s.step) && s.step >= 1
        && Number.isFinite(s.savedAt);
      const age = now() - s.savedAt;
      if (!valid || age > ttl || age < -ttl) { remove(COOK_KEY); return null; }
      return { id: s.id, step: s.step, servings: clampServings(s.servings, 1), savedAt: s.savedAt };
    },

    clearCook() { remove(COOK_KEY); },

    /** そのレシピで最後に選んだ人数（なければ null） */
    getServings(id) {
      const map = read(SERVINGS_KEY);
      const n = map && typeof map === 'object' ? map[id] : undefined;
      return Number.isInteger(n) ? clampServings(n, null) : null;
    },

    /** 人数を覚える。基準人数と同じなら記録を消す */
    setServings(id, servings, base) {
      const raw = read(SERVINGS_KEY);
      const map = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const n = clampServings(servings, base);
      if (n === base) delete map[id]; else map[id] = n;
      if (Object.keys(map).length === 0) remove(SERVINGS_KEY); else write(SERVINGS_KEY, map);
    },
  };
}

function safeLocalStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** アプリ全体で使う保存先 */
export const appStore = createStore(safeLocalStorage());
