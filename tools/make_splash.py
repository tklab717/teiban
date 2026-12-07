"""iOS の起動画面（apple-touch-startup-image）を作る。

使い方（リポジトリ直下で）:
    python3 tools/make_splash.py

必要なもの: Python の playwright（Chromium）、Pillow、Noto Serif CJK JP フォント。
出力: app/icons/splash/*.png と、index.html に貼る <link> を tools/splash-links.html に書き出す。
端末を足すときは DEVICES に（論理幅, 論理高さ, 倍率, 名前）を追加して実行し直す。
"""
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'app' / 'icons' / 'splash'

# (論理幅, 論理高さ, devicePixelRatio, メモ)  縦向きの値。横向きは入れ替えて作る
DEVICES = [
    # iPhone
    (375, 667, 2, 'iPhone SE 2/3, 8'),
    (414, 896, 2, 'iPhone XR, 11'),
    (375, 812, 3, 'iPhone X/XS/11 Pro, 12/13 mini'),
    (414, 896, 3, 'iPhone XS Max, 11 Pro Max'),
    (390, 844, 3, 'iPhone 12/13/14, 16e'),
    (428, 926, 3, 'iPhone 12/13 Pro Max, 14 Plus'),
    (393, 852, 3, 'iPhone 14 Pro, 15, 15 Pro, 16'),
    (430, 932, 3, 'iPhone 14 Pro Max, 15 Plus/Pro Max, 16 Plus'),
    (402, 874, 3, 'iPhone 16 Pro, 17, 17 Pro'),
    (420, 912, 3, 'iPhone Air'),
    (440, 956, 3, 'iPhone 16 Pro Max, 17 Pro Max'),
    # iPad
    (744, 1133, 2, 'iPad mini 6/7'),
    (768, 1024, 2, 'iPad 9.7", mini 5'),
    (810, 1080, 2, 'iPad 7-9'),
    (820, 1180, 2, 'iPad 10/11, Air 11"'),
    (834, 1112, 2, 'iPad Air 3, Pro 10.5"'),
    (834, 1194, 2, 'iPad Pro 11" (1-4)'),
    (834, 1210, 2, 'iPad Pro 11" (M4/M5)'),
    (1024, 1366, 2, 'iPad Pro 12.9"'),
    (1032, 1376, 2, 'iPad Pro 13", Air 13"'),
]

# 色は app/css/tokens.css と同じ
HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
html, body { margin: 0; height: 100%; }
body { background: #FAF6EF; display: grid; place-items: center;
       font-family: 'Noto Serif CJK JP', serif; color: #2B2420; }
.box { display: flex; flex-direction: column; align-items: center; transform: translateY(-4%); }
.mark { width: var(--m); height: var(--m); border-radius: calc(var(--m) * 0.27); background: #B4472F;
        color: #FAF6EF; display: grid; place-items: center; font-weight: 700;
        font-size: calc(var(--m) * 0.58); line-height: 1; }
.name { margin-top: calc(var(--m) * 0.28); font-weight: 700; font-size: calc(var(--m) * 0.27);
        letter-spacing: 0.12em; padding-left: 0.12em; }
.word { margin-top: calc(var(--m) * 0.06); font-weight: 700; font-size: calc(var(--m) * 0.15);
        letter-spacing: 0.3em; padding-left: 0.3em; color: #5A4E45; }
</style></head><body><div class="box" style="--m: {m}px">
<div class="mark">定</div><div class="name">定番帳</div><div class="word">Teiban</div>
</div></body></html>"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    links = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w, h, dpr, note in DEVICES:
            for orient, (vw, vh) in (('portrait', (w, h)), ('landscape', (h, w))):
                name = f'splash-{vw * dpr}x{vh * dpr}.png'
                page = browser.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=dpr)
                mark = round(min(vw, vh) * (0.24 if min(vw, vh) < 600 else 0.16))
                page.set_content(HTML.replace('{m}', str(mark)))
                page.wait_for_timeout(100)
                path = OUT / name
                page.screenshot(path=str(path))
                page.close()
                # 色数を減らして軽くする（単色背景なので見た目は変わらない）
                Image.open(path).convert('RGB').quantize(colors=64).save(path, optimize=True)
                links.append(
                    f'  <link rel="apple-touch-startup-image" href="icons/splash/{name}" '
                    f'media="(device-width: {w}px) and (device-height: {h}px) and '
                    f'(-webkit-device-pixel-ratio: {dpr}) and (orientation: {orient})">'
                    + (f'  <!-- {note} -->' if orient == 'portrait' else '')
                )
        browser.close()
    (ROOT / 'tools' / 'splash-links.html').write_text('\n'.join(links) + '\n', encoding='utf-8')
    print(f'{len(links)} 枚を {OUT} に書き出しました')


if __name__ == '__main__':
    main()
