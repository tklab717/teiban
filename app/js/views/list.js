// 定番帳 — ① 一覧（ホーム）
// iPhone 縦は 1 列リスト、iPad（幅 700px 以上）は 2〜3 列のカード。
// 上部に検索欄とカテゴリのチップ。入力中は結果の部分だけを描き直す（入力欄のフォーカスを保つ）。
// 調理の途中でアプリを閉じていたら、いちばん上に「つづきから」を出す（state.js）。
import { escapeHtml, recipeImage } from '../util.js';
import { categorySlug, CATEGORIES } from '../data.js';
import { filterRecipes, availableCategories } from '../search.js';
import { appStore } from '../state.js';
import { clampServings, isScalable } from '../scale.js';
import { parseStep, cookHref } from '../cook-logic.js';

// 検索条件は詳細画面から戻っても残す（アプリを開き直したら空に戻る）
const state = { query: '', category: null };

export function renderList(view, data) {
  const recipes = data.recipes;
  document.title = '定番帳';

  if (recipes.length === 0) {
    view.innerHTML = `
      <section class="notice">
        <h1>まだレシピがありません</h1>
        <p>app/data/recipes.json にレシピを追加すると、ここに並びます。</p>
      </section>`;
    return;
  }

  const categories = availableCategories(recipes, CATEGORIES);
  if (state.category && !categories.includes(state.category)) state.category = null;

  view.innerHTML = `
    <section class="list-screen" aria-labelledby="list-heading">
      ${resumeCard(recipes)}
      <h1 class="list-heading" id="list-heading">いつもの料理 <span class="list-count" aria-live="polite"></span></h1>

      <form class="list-tools" role="search" action="#">
        <div class="search-field">
          <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>
          <label class="visually-hidden" for="recipe-search">料理名・材料で探す</label>
          <input id="recipe-search" class="search-input" type="search" placeholder="料理名・材料で探す"
            autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"
            value="${escapeHtml(state.query)}">
          <button class="search-clear" type="button" aria-label="検索語を消す"${state.query ? '' : ' hidden'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>
          </button>
        </div>
        ${categories.length > 1 ? `
        <div class="chip-row" role="group" aria-label="カテゴリ">
          ${chip('すべて', null)}
          ${categories.map((c) => chip(c, c)).join('')}
        </div>` : ''}
      </form>

      <div class="list-results"></div>
    </section>`;

  // 「つづきから」を消す
  view.querySelector('.resume-dismiss')?.addEventListener('click', () => {
    appStore.clearCook();
    view.querySelector('.resume')?.remove();
  });

  const form = view.querySelector('.list-tools');
  const input = view.querySelector('.search-input');
  const clearBtn = view.querySelector('.search-clear');
  const results = view.querySelector('.list-results');
  const count = view.querySelector('.list-count');

  const update = () => {
    const hits = filterRecipes(recipes, state);
    const filtered = state.query.trim() !== '' || state.category !== null;
    count.textContent = filtered ? `${hits.length}品 / ${recipes.length}品` : `${recipes.length}品`;
    clearBtn.hidden = state.query === '';
    view.querySelectorAll('.chip').forEach((b) => {
      const on = (b.dataset.category || null) === state.category;
      b.setAttribute('aria-pressed', String(on));
    });
    results.innerHTML = hits.length > 0
      ? `<ul class="recipe-list">${hits.map(recipeItem).join('')}</ul>`
      : emptyResult();
    bindThumbFallback(results);
  };

  input.addEventListener('input', () => { state.query = input.value; update(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) { e.preventDefault(); setQuery(''); }
  });
  // 「検索」キーでキーボードを閉じる（ページ遷移はしない）
  form.addEventListener('submit', (e) => { e.preventDefault(); input.blur(); });
  clearBtn.addEventListener('click', () => { setQuery(''); input.focus(); });

  view.querySelectorAll('.chip').forEach((b) => {
    b.addEventListener('click', () => {
      state.category = b.dataset.category || null;
      update();
    });
  });

  // 0 件のときの「条件をクリア」
  results.addEventListener('click', (e) => {
    if (!e.target.closest('.reset-filters')) return;
    state.category = null;
    setQuery('');
  });

  function setQuery(q) {
    state.query = q;
    input.value = q;
    update();
  }

  update();
}

/** 調理の途中で閉じたレシピがあれば「つづきから」のカード。レシピが消えていたら記録も消す */
function resumeCard(recipes) {
  const saved = appStore.loadCook();
  if (!saved) return '';
  const recipe = recipes.find((r) => r.id === saved.id);
  const total = (recipe?.steps ?? []).length;
  if (!recipe || total === 0) { appStore.clearCook(); return ''; }
  const base = clampServings(recipe.servings, 1);
  const step = parseStep(saved.step, total);
  const hasAmount = (recipe.ingredients ?? []).some(isScalable);
  return `
    <div class="resume">
      <a class="resume-card" href="${escapeHtml(cookHref(recipe.id, step, saved.servings, base))}">
        <span class="resume-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></span>
        <span class="resume-body">
          <span class="resume-label">調理のつづきから</span>
          <span class="resume-title">${escapeHtml(recipe.title)}</span>
          <span class="resume-meta">STEP ${step} / ${total}${hasAmount ? `・${saved.servings}人分` : ''}</span>
        </span>
      </a>
      <button class="resume-dismiss" type="button" aria-label="つづきからを消す">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>
      </button>
    </div>`;
}

function chip(label, category) {
  return `<button class="chip" type="button" data-category="${escapeHtml(category ?? '')}" aria-pressed="false">${escapeHtml(label)}</button>`;
}

function emptyResult() {
  const q = state.query.trim();
  const what = [state.category && `「${state.category}」`, q && `「${q}」`].filter(Boolean).join('・');
  return `
    <div class="empty-result">
      <p>${escapeHtml(what)}に合うレシピはありません。</p>
      <button class="reset-filters" type="button">条件をクリア</button>
    </div>`;
}

// 写真が読めなかったらカテゴリ色のプレースホルダーに差し替える
function bindThumbFallback(root) {
  root.querySelectorAll('.recipe-thumb img').forEach((img) => {
    img.addEventListener('error', () => {
      const thumb = img.parentElement;
      thumb.innerHTML = placeholder(thumb.dataset.initial);
    }, { once: true });
  });
}

function recipeItem(r) {
  const initial = [...String(r.title ?? '')][0] ?? '';
  const img = recipeImage(r);
  const thumb = img
    ? `<img src="${escapeHtml(img.src)}" alt="" loading="lazy" decoding="async">`
    : placeholder(initial);
  return `
    <li>
      <a class="recipe-card" href="#/recipe/${encodeURIComponent(r.id)}">
        <div class="recipe-thumb cat-${categorySlug(r.category)}" data-initial="${escapeHtml(initial)}">${thumb}</div>
        <div class="recipe-body">
          <h2 class="recipe-title">${escapeHtml(r.title)}</h2>
          <p class="recipe-meta">
            <span class="recipe-time"><span class="visually-hidden">所要時間 </span>${Number(r.time_min) || '—'}分</span>
            <span class="recipe-cat"><span class="visually-hidden">カテゴリ </span>${escapeHtml(r.category)}</span>
          </p>
        </div>
      </a>
    </li>`;
}

function placeholder(initial) {
  return `<span class="thumb-placeholder" aria-hidden="true">${escapeHtml(initial)}</span>`;
}
