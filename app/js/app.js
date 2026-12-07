// 定番帳 — 入口
// 雛形の段階では、データが読めることだけを確認する画面を出す。
// 画面の実装は docs/06_バックログ.md の T1〜T7 を参照（ファイル分割は docs/05_技術方針.md）。

const view = document.getElementById('view');

async function loadRecipes() {
  const res = await fetch('data/recipes.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`recipes.json を読み込めませんでした（${res.status}）`);
  return res.json();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function main() {
  try {
    const data = await loadRecipes();
    const items = data.recipes.map((r) => `<li>${escapeHtml(r.title)}（${r.time_min}分・${escapeHtml(r.category)}）</li>`).join('');
    view.innerHTML = `
      <section class="placeholder">
        <h1>準備ができました</h1>
        <p>${data.recipes.length} 品のレシピを読み込みました。一覧画面はバックログ T1 で実装します。</p>
        <ul>${items}</ul>
      </section>`;
  } catch (err) {
    view.innerHTML = `<section class="placeholder"><h1>読み込みエラー</h1><p>${escapeHtml(err.message)}</p></section>`;
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

main();
