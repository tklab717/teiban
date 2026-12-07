// 定番帳 — ③ 調理モード（docs/02_要件定義_MVP.md）
// 1 画面 1 ステップ。画面の左半分タップ／右へスワイプで前、右半分タップ／左へスワイプで次（キーボードは ← →）。
// 本文の下にその手順で使う材料と分量。「材料」で全材料を下から出るシートで確認。最終ステップの次は「できあがり」。
// ステップの移動は replaceState（履歴を増やさない。戻ると詳細へ）。手順本文が収まらないときは文字を 1 段下げる。
// 調理中（できあがり画面を除く）は画面スリープを防ぐ（wakelock.js）。非対応・失敗時は一度だけ案内する。
// 調理中の位置と人数は state.js に保存する（できあがり・終了で消す。再起動したら一覧の「つづきから」で戻れる）。
import { escapeHtml } from '../util.js';
import { formatAmount, scaleFactor, clampServings, stepSegments, stepUses, groupIngredients, isScalable } from '../scale.js';
import {
  DONE, parseStep, nextPosition, prevPosition, tapDirection, swipeDirection, cookHref, recipeHref,
} from '../cook-logic.js';
import { createWakeLock, createNoticeGate, NOTICE_TEXT } from '../wakelock.js';
import { appStore } from '../state.js';

// 案内を一度だけにする判定はアプリの起動中ずっと共有する
const noticeGate = createNoticeGate(localStorageOrNull());

const ICON = {
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17.5" r="1"/></svg>',
  timer: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2 1.5M10 3h4"/></svg>',
  awake: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  done: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><path d="M14.5 24.5l6.5 6.5 12.5-13"/></svg>',
};

/**
 * 調理モードを描画する（recipe.steps は 1 つ以上ある前提）。
 * 画面を離れるときに呼ぶ後片付け関数を返す。
 *   step: URL のステップ（'1'〜 または 'done'）
 *   canGoBack: 直前の画面が同じレシピの詳細なら true（終了は history.back で戻り、履歴を増やさない）
 */
export function renderCook(view, recipe, { step, params, canGoBack = false }) {
  const steps = recipe.steps ?? [];
  const total = steps.length;
  const base = clampServings(recipe.servings, 1);
  const servings = clampServings(params.get('s'), base);
  const factor = scaleFactor(recipe, servings);
  const ingredients = recipe.ingredients ?? [];
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const backHref = recipeHref(recipe.id, servings, base);
  const hasScalable = ingredients.some(isScalable);
  let pos = parseStep(step, total);
  if (hasScalable) appStore.setServings(recipe.id, servings, base);

  document.title = `${recipe.title}（調理中）— 定番帳`;

  view.innerHTML = `
    <div class="cook">
      <header class="cook-bar">
        <a class="cook-exit" href="${escapeHtml(backHref)}" data-exit>${ICON.close}終了</a>
        <div class="cook-heading">
          <p class="cook-title">${escapeHtml(recipe.title)}</p>
          <p class="cook-count"></p>
        </div>
        <p class="cook-servings"><span class="cook-awake" role="img" aria-label="画面スリープ防止: オフ" title="画面スリープ防止: オフ">${ICON.awake}</span>${hasScalable ? `${servings}人分` : ''}</p>
      </header>
      <div class="cook-progress" aria-hidden="true"><span></span></div>

      <div class="cook-notice" role="status" hidden>
        <p class="cook-notice-text"></p>
        <button class="cook-notice-close" type="button">OK</button>
      </div>

      <div class="cook-stage">
        <span class="cook-hint cook-hint-prev" aria-hidden="true">${ICON.prev}</span>
        <div class="cook-step" aria-live="polite"></div>
        <span class="cook-hint cook-hint-next" aria-hidden="true">${ICON.next}</span>
      </div>

      <nav class="cook-nav" aria-label="ステップの移動">
        <button class="cook-nav-btn" type="button" data-dir="-1">${ICON.prev}前へ</button>
        <button class="cook-nav-btn cook-sheet-open" type="button" aria-haspopup="dialog" aria-controls="cook-sheet">${ICON.list}材料</button>
        <button class="cook-nav-btn is-primary" type="button" data-dir="1"><span class="cook-next-label">次へ</span>${ICON.next}</button>
      </nav>

      <div class="cook-sheet" id="cook-sheet" hidden>
        <div class="cook-sheet-backdrop" data-close></div>
        <section class="cook-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="cook-sheet-title">
          <div class="cook-sheet-head">
            <h2 class="cook-sheet-title" id="cook-sheet-title">材料${hasScalable ? `<small>${servings}人分</small>` : ''}</h2>
            <button class="cook-sheet-close" type="button" data-close>閉じる</button>
          </div>
          <div class="cook-sheet-body"></div>
        </section>
      </div>
    </div>`;

  const root = view.querySelector('.cook');
  const stage = root.querySelector('.cook-stage');
  const stepEl = root.querySelector('.cook-step');
  const countEl = root.querySelector('.cook-count');
  const barEl = root.querySelector('.cook-progress span');
  const prevBtn = root.querySelector('[data-dir="-1"]');
  const nextBtn = root.querySelector('[data-dir="1"]');
  const nextLabel = root.querySelector('.cook-next-label');
  const sheet = root.querySelector('.cook-sheet');
  const sheetBody = root.querySelector('.cook-sheet-body');
  const sheetOpenBtn = root.querySelector('.cook-sheet-open');
  const noticeEl = root.querySelector('.cook-notice');

  // ── 画面スリープ防止と、できなかったときの案内 ──
  let noticeTimer = 0;
  function showNotice(reason) {
    noticeEl.querySelector('.cook-notice-text').textContent = NOTICE_TEXT[reason] ?? NOTICE_TEXT.denied;
    noticeEl.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(hideNotice, 12000);
  }
  function hideNotice() {
    clearTimeout(noticeTimer);
    noticeEl.hidden = true;
  }
  noticeEl.querySelector('.cook-notice-close').addEventListener('click', hideNotice);
  const awakeEl = root.querySelector('.cook-awake');
  const wakeLock = createWakeLock({
    onChange: (on) => {
      const label = `画面スリープ防止: ${on ? 'オン' : 'オフ'}`;
      awakeEl.classList.toggle('is-on', on);
      awakeEl.setAttribute('aria-label', label);
      awakeEl.title = label;
    },
    onFail: ({ reason }) => { if (root.isConnected && noticeGate(reason)) showNotice(reason); },
  });

  // ── 表示 ──
  function stepHtml(idx) {
    const s = steps[idx];
    const uses = stepUses(s, ingredients).map((id) => byId.get(id)).filter(Boolean);
    const text = stepSegments(s.text, ingredients, factor).map((seg) => (seg.type === 'text'
      ? escapeHtml(seg.value)
      : `<span class="ing-ref">${escapeHtml(seg.name)}<span class="ing-ref-amount">${escapeHtml(seg.amount)}</span></span>`)).join('');
    return `
      <div class="cook-step-inner">
        <p class="visually-hidden">ステップ${idx + 1}／${total}</p>
        <p class="cook-text">${text}</p>
        ${uses.length ? `
          <div class="cook-uses">
            <h2 class="cook-uses-title">この手順で使う材料</h2>
            <ul class="cook-use-list">
              ${uses.map((i) => `<li class="cook-use"><span>${escapeHtml(i.name)}</span><b class="${isScalable(i) ? '' : 'is-fixed'}">${escapeHtml(formatAmount(i, factor))}</b></li>`).join('')}
            </ul>
          </div>` : ''}
        ${s.timer_sec || s.tip ? `
          <div class="cook-extras">
            ${s.timer_sec ? `<p class="cook-timer">${ICON.timer}${formatDuration(s.timer_sec)}</p>` : ''}
            ${s.tip ? `<p class="cook-tip">${escapeHtml(s.tip)}</p>` : ''}
          </div>` : ''}
      </div>`;
  }

  function doneHtml() {
    return `
      <div class="cook-step-inner cook-done">
        ${ICON.done}
        <p class="cook-done-title">できあがり</p>
        <p class="cook-done-sub">${escapeHtml(recipe.title)}${hasScalable ? `（${servings}人分）` : ''}<br>おつかれさまでした。</p>
        <div class="cook-done-actions">
          <a class="cook-done-back" href="${escapeHtml(backHref)}" data-exit>レシピに戻る</a>
          <a class="cook-done-home" href="#/">一覧へ</a>
        </div>
      </div>`;
  }

  function show(next, dir = 0) {
    pos = next;
    history.replaceState(null, '', cookHref(recipe.id, pos, servings, base));
    appStore.saveCook({ id: recipe.id, pos, servings }); // できあがりなら消える
    const done = pos === DONE;
    stepEl.innerHTML = done ? doneHtml() : stepHtml(pos - 1);
    stepEl.scrollTop = 0;
    countEl.textContent = done ? 'できあがり' : `STEP ${pos} / ${total}`;
    barEl.style.width = `${done ? 100 : (pos / total) * 100}%`;
    root.classList.toggle('is-done', done);
    if (done) wakeLock.stop(); else wakeLock.start();
    prevBtn.disabled = prevPosition(pos, total) === null;
    nextBtn.disabled = done;
    nextLabel.textContent = pos === total ? 'できあがり' : '次へ';
    root.querySelector('.cook-hint-prev').hidden = prevBtn.disabled;
    root.querySelector('.cook-hint-next').hidden = done;

    stepEl.classList.remove('enter-next', 'enter-prev');
    if (dir) {
      void stepEl.offsetWidth; // アニメーションをやり直す
      stepEl.classList.add(dir > 0 ? 'enter-next' : 'enter-prev');
    }
    fit();
  }

  function go(dir) {
    const p = dir > 0 ? nextPosition(pos, total) : prevPosition(pos, total);
    if (p !== null) show(p, dir);
  }

  /** 手順本文が 1 画面に収まらなければ文字を 1 段下げる（それでも溢れたらスクロール） */
  function fit() {
    root.classList.remove('is-fit');
    if (pos !== DONE && stepEl.scrollHeight > stepEl.clientHeight + 1) root.classList.add('is-fit');
  }

  // ── 終了（直前が詳細なら戻る。そうでなければ詳細に置き換える） ──
  root.addEventListener('click', (e) => {
    const link = e.target.closest('[data-exit]');
    if (!link) return;
    e.preventDefault();
    appStore.clearCook(); // 自分で終えたので「つづきから」は出さない
    if (canGoBack) history.back();
    else location.replace(link.getAttribute('href'));
  });

  // ── 前へ／次へ（ボタン・画面の左右タップ・スワイプ） ──
  root.querySelector('.cook-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dir]');
    if (btn && !btn.disabled) go(Number(btn.dataset.dir));
  });

  let swipeStart = null;
  let swiped = false;
  stage.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) swipeStart = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointerup', (e) => {
    if (!swipeStart) return;
    const dir = swipeDirection(e.clientX - swipeStart.x, e.clientY - swipeStart.y);
    swipeStart = null;
    if (!dir) return;
    swiped = true; // 続いて来る click を無視する
    setTimeout(() => { swiped = false; }, 400);
    go(dir);
  });
  stage.addEventListener('pointercancel', () => { swipeStart = null; });
  stage.addEventListener('click', (e) => {
    if (swiped) { swiped = false; return; }
    if (e.target.closest('a, button')) return;
    const r = stage.getBoundingClientRect();
    go(tapDirection(e.clientX - r.left, r.width));
  });

  // ── 材料シート ──
  let sheetTimer = 0;
  function openSheet() {
    const usedNow = pos === DONE ? new Set() : new Set(stepUses(steps[pos - 1], ingredients));
    sheetBody.innerHTML = sheetHtml(ingredients, factor, usedNow);
    clearTimeout(sheetTimer);
    sheet.hidden = false;
    void sheet.offsetWidth;
    sheet.classList.add('is-open');
    sheetOpenBtn.setAttribute('aria-expanded', 'true');
    sheet.querySelector('.cook-sheet-close').focus();
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.classList.remove('is-open');
    sheetOpenBtn.setAttribute('aria-expanded', 'false');
    sheetTimer = setTimeout(() => { sheet.hidden = true; }, 250);
    sheetOpenBtn.focus({ preventScroll: true });
  }
  sheetOpenBtn.addEventListener('click', openSheet);
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

  // ── キーボード（iPad のキーボード・Mac での確認用） ──
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!sheet.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
      return;
    }
    if (e.target.closest?.('a, button') && (e.key === ' ' || e.key === 'Enter')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); }
  };
  const onResize = () => fit();
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  document.fonts?.ready.then(() => { if (root.isConnected) fit(); });

  show(pos);

  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    clearTimeout(sheetTimer);
    clearTimeout(noticeTimer);
    wakeLock.stop();
  };
}

function localStorageOrNull() {
  try { return window.localStorage; } catch { return null; }
}

function sheetHtml(ingredients, factor, usedNow) {
  const groups = groupIngredients(ingredients);
  if (groups.length === 0) return '<p class="cook-sheet-empty">材料が登録されていません。</p>';
  return groups.map((g) => `
    ${g.name ? `<h3 class="cook-sheet-group">${escapeHtml(g.name)}</h3>` : ''}
    <ul class="cook-sheet-list">
      ${g.items.map((i) => `
        <li class="cook-sheet-item${usedNow.has(i.id) ? ' is-used' : ''}">
          <span class="cook-sheet-name">${usedNow.has(i.id) ? '<span class="cook-now">いま使う</span>' : ''}${escapeHtml(i.name)}${i.note ? `<small>${escapeHtml(i.note)}</small>` : ''}</span>
          <span class="cook-sheet-amount${isScalable(i) ? '' : ' is-fixed'}">${escapeHtml(formatAmount(i, factor))}</span>
        </li>`).join('')}
    </ul>`).join('');
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}秒`;
  return r === 0 ? `${m}分` : `${m}分${r}秒`;
}
