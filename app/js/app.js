// 定番帳 — 入口。ハッシュでのルーティングと画面の切り替え（docs/05_技術方針.md）
//   #/                一覧
//   #/recipe/<id>     詳細（T3 で実装）
//   #/cook/<id>/<n>   調理モード（T5 で実装）
import { loadRecipes, findRecipe } from './data.js';
import { renderList } from './views/list.js';
import { escapeHtml } from './util.js';

const view = document.getElementById('view');
let lastRoute = null;
let listScrollY = 0; // 一覧に戻ったときに元の位置へ戻す

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path] = hash.split('?');
  return path.split('/').filter(Boolean).map(decodeURIComponent);
}

async function render() {
  const parts = parseRoute();
  const name = parts[0] ?? 'list';

  if (lastRoute === 'list' && name !== 'list') listScrollY = window.scrollY;

  let data;
  try {
    data = await loadRecipes();
  } catch (err) {
    renderNotice('読み込みエラー', err.message, false);
    return;
  }

  if (name === 'recipe' || name === 'cook') {
    const recipe = findRecipe(data, parts[1]);
    if (!recipe) {
      renderNotice('レシピが見つかりません', 'URL が古いか、レシピが削除された可能性があります。');
    } else {
      // 仮の画面。詳細は T3、調理モードは T5 で置き換える
      document.title = `${recipe.title} — 定番帳`;
      renderNotice(recipe.title, '詳細画面はバックログ T3 で実装します。');
    }
    window.scrollTo(0, 0);
  } else {
    renderList(view, data);
    window.scrollTo(0, lastRoute === null ? 0 : listScrollY);
  }
  lastRoute = name === 'recipe' || name === 'cook' ? name : 'list';
}

function renderNotice(title, message, withBack = true) {
  view.innerHTML = `
    <section class="notice">
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      ${withBack ? '<a class="back-link" href="#/">一覧に戻る</a>' : ''}
    </section>`;
}

window.addEventListener('hashchange', render);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

render();
