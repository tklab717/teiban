// 定番帳 — ① 一覧（ホーム）
// iPhone 縦は 1 列リスト、iPad（幅 700px 以上）は 2〜3 列のカード。
// 検索・カテゴリ絞り込みは T2 で追加する。
import { escapeHtml } from '../util.js';
import { categorySlug } from '../data.js';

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

  view.innerHTML = `
    <section class="list-screen" aria-labelledby="list-heading">
      <h1 class="list-heading" id="list-heading">いつもの料理 <span class="list-count">${recipes.length}品</span></h1>
      <ul class="recipe-list">
        ${recipes.map(recipeItem).join('')}
      </ul>
    </section>`;

  // 写真が読めなかったらカテゴリ色のプレースホルダーに差し替える
  view.querySelectorAll('.recipe-thumb img').forEach((img) => {
    img.addEventListener('error', () => {
      const thumb = img.parentElement;
      thumb.innerHTML = placeholder(thumb.dataset.initial);
    }, { once: true });
  });
}

function recipeItem(r) {
  const initial = [...String(r.title ?? '')][0] ?? '';
  const thumb = r.photo
    ? `<img src="${escapeHtml(r.photo)}" alt="" loading="lazy" decoding="async">`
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
