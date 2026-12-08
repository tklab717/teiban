// 定番帳 — 入口。ハッシュでのルーティングと画面の切り替え（docs/05_技術方針.md）
//   #/                一覧
//   #/recipe/<id>?s=N 詳細（N は人数。省略時は基準人数）
//   #/cook/<id>/<n>?s=N 調理モード（n は 1 始まり、done はできあがり）
import { loadRecipes, findRecipe } from './data.js';
import { renderList } from './views/list.js';
import { renderDetail } from './views/detail.js';
import { renderCook } from './views/cook.js';
import { escapeHtml } from './util.js';

const view = document.getElementById('view');
let lastRoute = null;
let lastRecipeId = null; // 直前に開いていた詳細（調理モードの「終了」で履歴を戻るか決める）
let listScrollY = 0; // 一覧に戻ったときに元の位置へ戻す
let cleanup = null; // 調理モードなど、画面を離れるときの後片付け

// 調理モード中は常にダーク（ヘッダーを隠し、ステータスバーの色も合わせる）
const themeMeta = document.querySelector('meta[name="theme-color"]');
const themeDefault = themeMeta?.content;
function setCookMode(on) {
  document.body.classList.toggle('is-cook', on);
  if (!themeMeta) return;
  const cookBg = getComputedStyle(document.documentElement).getPropertyValue('--color-cook-bg').trim();
  themeMeta.content = on && cookBg ? cookBg : themeDefault;
}

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = hash.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query) };
}

async function render() {
  const { parts, params } = parseRoute();
  const name = parts[0] ?? 'list';

  if (lastRoute === 'list' && name !== 'list') listScrollY = window.scrollY;
  cleanup?.();
  cleanup = null;
  setCookMode(false);

  let data;
  try {
    data = await loadRecipes();
  } catch (err) {
    // 一度も開いていない状態でオフラインのときなど。電波が戻ったら自動で読み直す
    const offline = navigator.onLine === false || err instanceof TypeError;
    renderNotice(
      offline ? 'オフラインです' : '読み込みエラー',
      offline ? 'レシピを読み込めませんでした。電波のある場所で一度開くと、次からはオフラインでも使えます。' : err.message,
      false
    );
    if (offline) window.addEventListener('online', render, { once: true });
    return;
  }

  if (name === 'recipe' || name === 'cook') {
    const recipe = findRecipe(data, parts[1]);
    if (!recipe) {
      renderNotice('レシピが見つかりません', 'URL が古いか、レシピが削除された可能性があります。');
    } else if (name === 'recipe') {
      renderDetail(view, recipe, params);
    } else if ((recipe.steps ?? []).length === 0) {
      document.title = `${recipe.title} — 定番帳`;
      renderNotice(recipe.title, '手順が登録されていないため、調理モードを使えません。', true, `#/recipe/${encodeURIComponent(recipe.id)}`);
    } else {
      setCookMode(true);
      cleanup = renderCook(view, recipe, {
        step: parts[2],
        params,
        canGoBack: lastRoute === 'recipe' && lastRecipeId === recipe.id,
      });
    }
    window.scrollTo(0, 0);
  } else {
    renderList(view, data);
    window.scrollTo(0, lastRoute === null ? 0 : listScrollY);
  }
  lastRoute = name === 'recipe' || name === 'cook' ? name : 'list';
  lastRecipeId = name === 'recipe' ? parts[1] : null;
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
    if (location.hash.startsWith('#/cook/')) {
      // 調理中は読み直さず、調理モードを出たところで読み直す
      const onLeave = () => {
        if (location.hash.startsWith('#/cook/') || reloading) return;
        reloading = true;
        location.reload();
      };
      window.addEventListener('hashchange', onLeave);
      return;
    }
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js')
    .then((reg) => {
      reg.update(); // 起動のたびに新しい版を確認する
      // iOS のホーム画面アプリは裏から戻るだけで起動し直さないことが多いので、戻ったときにも確認する。
      // ただし調理中は画面が勝手に読み直されないよう確認しない（次に一覧・詳細へ戻ったとき反映）
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && !location.hash.startsWith('#/cook/')) {
          reg.update().catch(() => {});
        }
      });
    })
    .catch(() => {});
}

render();
