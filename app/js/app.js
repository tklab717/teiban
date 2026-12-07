// 定番帳 — 入口。ハッシュでのルーティングと画面の切り替え（docs/05_技術方針.md）
//   #/                一覧
//   #/recipe/<id>?s=N 詳細（N は人数。省略時は基準人数）
//   #/cook/<id>/<n>   調理モード（T5 で実装）
import { loadRecipes, findRecipe } from './data.js';
import { renderList } from './views/list.js';
import { renderDetail } from './views/detail.js';
import { escapeHtml } from './util.js';

const view = document.getElementById('view');
let lastRoute = null;
let listScrollY = 0; // 一覧に戻ったときに元の位置へ戻す

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = hash.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query) };
}

async function render() {
  const { parts, params } = parseRoute();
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
    } else if (name === 'recipe') {
      renderDetail(view, recipe, params);
    } else {
      // 仮の画面。調理モードは T5 で置き換える
      document.title = `${recipe.title} — 定番帳`;
      renderNotice(recipe.title, '調理モードはバックログ T5 で実装します。', true, `#/recipe/${encodeURIComponent(recipe.id)}`);
    }
    window.scrollTo(0, 0);
  } else {
    renderList(view, data);
    window.scrollTo(0, lastRoute === null ? 0 : listScrollY);
  }
  lastRoute = name === 'recipe' || name === 'cook' ? name : 'list';
}

function renderNotice(title, message, withBack = true, backHref = '#/') {
  view.innerHTML = `
    <section class="notice">
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      ${withBack ? `<a class="back-link" href="${escapeHtml(backHref)}">${backHref === '#/' ? '一覧に戻る' : 'レシピに戻る'}</a>` : ''}
    </section>`;
}

window.addEventListener('hashchange', render);

// Service Worker。アプリ本体はキャッシュ優先なので、新しい版が入ったら 1 回だけ自動で読み直す
// （これがないと、公開後の最初の起動では古い画面が出たままになる）
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return; // 初回インストール時は読み直さない
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js')
    .then((reg) => reg.update()) // 起動のたびに新しい版を確認する
    .catch(() => {});
}

render();
