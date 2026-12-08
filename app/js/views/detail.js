// 定番帳 — ② 詳細
// 写真・料理名・所要時間・料理のはなし（intro）、人数の増減（材料と手順の分量を同時に換算）、材料（グループ見出し）、栄養（1人分の目安）、手順、メモ（memo）。
// 「調理をはじめる」は画面下に固定。iPad 横向きは左に材料、右に手順の 2 カラム。
// 人数は URL の ?s=N に持つ（履歴を増やさないよう replaceState で書き換え、画面は部分的に描き直す）。
// ?s がなければ、そのレシピで最後に選んだ人数（state.js）を使う。
import { escapeHtml, recipeImage } from '../util.js';
import { categorySlug } from '../data.js';
import {
  formatAmount, scaleFactor, clampServings, stepSegments, groupIngredients, isScalable,
  SERVINGS_MIN, SERVINGS_MAX,
} from '../scale.js';
import { appStore } from '../state.js';
import { readNutrition, pfcRatio, formatGram, formatKcal } from '../nutrition.js';

export function renderDetail(view, recipe, params) {
  const base = clampServings(recipe.servings, 1);
  let servings = clampServings(params.get('s'), appStore.getServings(recipe.id) ?? base);
  if (!params.has('s') && servings !== base) {
    history.replaceState(null, '', `#/recipe/${encodeURIComponent(recipe.id)}?s=${servings}`);
  }
  document.title = `${recipe.title} — 定番帳`;

  const initial = [...String(recipe.title ?? '')][0] ?? '';
  const image = recipeImage(recipe);
  const hasScalable = (recipe.ingredients ?? []).some(isScalable);
  const tags = Array.isArray(recipe.tags) ? recipe.tags : [];

  view.innerHTML = `
    <article class="detail" aria-labelledby="detail-title">
      <a class="back-link detail-back" href="#/">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>一覧
      </a>

      <header class="detail-head">
        <div class="detail-photo cat-${categorySlug(recipe.category)}" data-initial="${escapeHtml(initial)}">
          ${image
            ? `<img src="${escapeHtml(image.src)}" alt="${escapeHtml(recipe.title)}の${image.kind === 'photo' ? '写真' : 'イラスト'}" decoding="async">`
            : placeholder(initial)}
        </div>
        <div class="detail-intro">
          <h1 class="detail-title" id="detail-title">${escapeHtml(recipe.title)}</h1>
          <p class="detail-meta">
            <span class="detail-time"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>${Number(recipe.time_min) || '—'}分</span>
            <span class="recipe-cat">${escapeHtml(recipe.category)}</span>
            ${tags.map((t) => `<span class="detail-tag">#${escapeHtml(t)}</span>`).join('')}
          </p>
          ${recipe.intro ? `<p class="detail-lead">${escapeHtml(recipe.intro)}</p>` : ''}
        </div>
      </header>

      <div class="detail-body">
        <section class="detail-ingredients" aria-labelledby="ing-heading">
          <div class="section-head">
            <h2 class="section-title" id="ing-heading">材料</h2>
          </div>
          ${servingsControl(base)}
          <div class="ingredient-groups"></div>
          ${nutritionHtml(recipe)}
        </section>

        <section class="detail-steps" aria-labelledby="steps-heading">
          <div class="section-head">
            <h2 class="section-title" id="steps-heading">作り方</h2>
            <span class="section-count">${(recipe.steps ?? []).length}ステップ</span>
          </div>
          <ol class="step-list"></ol>
          ${recipe.memo ? `<p class="detail-memo"><span class="detail-memo-label">メモ</span>${escapeHtml(recipe.memo)}</p>` : ''}
        </section>
      </div>

      <div class="start-bar">
        <a class="start-button" href="#/cook/${encodeURIComponent(recipe.id)}/1">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>調理をはじめる
        </a>
      </div>
    </article>`;

  const groupsEl = view.querySelector('.ingredient-groups');
  const stepsEl = view.querySelector('.step-list');
  const startBtn = view.querySelector('.start-button');
  const servingsWrap = view.querySelector('.servings');

  // 写真が読めなかったらプレースホルダーへ
  view.querySelector('.detail-photo img')?.addEventListener('error', (e) => {
    const box = e.target.parentElement;
    box.innerHTML = placeholder(box.dataset.initial);
  }, { once: true });

  const update = () => {
    const factor = scaleFactor(recipe, servings);
    groupsEl.innerHTML = ingredientsHtml(recipe, factor);
    stepsEl.innerHTML = stepsHtml(recipe, factor);
    startBtn.href = `#/cook/${encodeURIComponent(recipe.id)}/1${servings !== base ? `?s=${servings}` : ''}`;

    if (servingsWrap) {
      servingsWrap.querySelector('.servings-value').textContent = `${servings}人分`;
      servingsWrap.querySelector('[data-delta="-1"]').disabled = servings <= SERVINGS_MIN;
      servingsWrap.querySelector('[data-delta="1"]').disabled = servings >= SERVINGS_MAX;
      const reset = servingsWrap.querySelector('.servings-reset');
      reset.hidden = servings === base;
      servingsWrap.classList.toggle('is-changed', servings !== base);
    }
  };

  servingsWrap?.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    const next = btn.classList.contains('servings-reset')
      ? base
      : clampServings(servings + Number(btn.dataset.delta), servings);
    if (next === servings) return;
    servings = next;
    appStore.setServings(recipe.id, servings, base);
    const q = servings !== base ? `?s=${servings}` : '';
    history.replaceState(null, '', `#/recipe/${encodeURIComponent(recipe.id)}${q}`);
    update();
  });

  if (!hasScalable) servingsWrap?.remove();
  update();
}

function servingsControl(base) {
  return `
    <div class="servings" role="group" aria-label="人数">
      <button class="servings-btn" type="button" data-delta="-1" aria-label="1人分へらす">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>
      </button>
      <output class="servings-value" aria-live="polite"></output>
      <button class="servings-btn" type="button" data-delta="1" aria-label="1人分ふやす">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg>
      </button>
      <button class="servings-reset" type="button" hidden>基準の${base}人分に戻す</button>
    </div>`;
}

function ingredientsHtml(recipe, factor) {
  const groups = groupIngredients(recipe.ingredients);
  if (groups.length === 0) return '<p class="detail-empty">材料が登録されていません。</p>';
  return groups.map((g) => `
    ${g.name ? `<h3 class="ingredient-group">${escapeHtml(g.name)}</h3>` : ''}
    <ul class="ingredient-list">
      ${g.items.map((i) => `
        <li class="ingredient">
          <span class="ingredient-name">${escapeHtml(i.name)}${i.note ? `<small class="ingredient-note">${escapeHtml(i.note)}</small>` : ''}</span>
          <span class="ingredient-amount${isScalable(i) ? '' : ' is-fixed'}">${escapeHtml(formatAmount(i, factor))}</span>
        </li>`).join('')}
    </ul>`).join('');
}

function stepsHtml(recipe, factor) {
  const steps = recipe.steps ?? [];
  if (steps.length === 0) return '<li class="detail-empty">手順が登録されていません。</li>';
  return steps.map((s, idx) => `
    <li class="step">
      <span class="step-num" aria-hidden="true">${idx + 1}</span>
      <div class="step-content">
        <p class="step-text">${stepSegments(s.text, recipe.ingredients, factor).map(segmentHtml).join('')}</p>
        ${s.timer_sec ? `<p class="step-timer"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2 1.5M10 3h4"/></svg>${formatDuration(s.timer_sec)}</p>` : ''}
        ${s.tip ? `<p class="step-tip">${escapeHtml(s.tip)}</p>` : ''}
      </div>
    </li>`).join('');
}

function segmentHtml(seg) {
  if (seg.type === 'text') return escapeHtml(seg.value);
  return `<span class="ing-ref">${escapeHtml(seg.name)}<span class="ing-ref-amount">${escapeHtml(seg.amount)}</span></span>`;
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}秒`;
  return r === 0 ? `${m}分` : `${m}分${r}秒`;
}

// 栄養（1人分の目安）。人数を変えても 1人分の値は同じなので描き直さない。データがなければ出さない。
function nutritionHtml(recipe) {
  const n = readNutrition(recipe);
  if (!n) return '';
  const r = pfcRatio(n);
  const row = (key, label, value, ratio, sub = '') => `
    <div class="nutrition-row${key ? ` is-${key}` : ''}">
      <dt>${key ? '<i class="nutrition-dot" aria-hidden="true"></i>' : ''}${label}${ratio !== undefined && ratio !== null ? `<span class="nutrition-ratio">${ratio}%</span>` : ''}</dt>
      <dd>${value}${sub ? `<small>${sub}</small>` : ''}</dd>
    </div>`;
  const carbsSub = n.carbs === null ? '' : `糖質 ${formatGram(n.sugar)}・食物繊維 ${formatGram(n.fiber)}`;
  return `
    <section class="nutrition" aria-labelledby="nutrition-heading">
      <div class="nutrition-head">
        <h3 class="nutrition-title" id="nutrition-heading">栄養<small>1人分の目安</small></h3>
        <p class="nutrition-kcal"><span>${formatKcal(n.kcal)}</span>kcal</p>
      </div>
      ${r ? `
      <div class="pfc-bar" role="img" aria-label="エネルギーの内訳 たんぱく質${r.protein}% 脂質${r.fat}% 炭水化物${r.carbs}%">
        <span class="is-protein" style="flex-grow:${r.protein}"></span><span class="is-fat" style="flex-grow:${r.fat}"></span><span class="is-carbs" style="flex-grow:${r.carbs}"></span>
      </div>` : ''}
      <dl class="nutrition-list">
        ${row('protein', 'たんぱく質', formatGram(n.protein), r?.protein)}
        ${row('fat', '脂質', formatGram(n.fat), r?.fat)}
        ${row('carbs', '炭水化物', formatGram(n.carbs), r?.carbs, carbsSub)}
        ${row('', '食塩相当量', formatGram(n.salt))}
      </dl>
      <p class="nutrition-note">日本食品標準成分表（八訂）をもとにした計算値。少々・適量は目安量で計算</p>
    </section>`;
}

function placeholder(initial) {
  return `<span class="thumb-placeholder" aria-hidden="true">${escapeHtml(initial)}</span>`;
}
