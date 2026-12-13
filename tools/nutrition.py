#!/usr/bin/env python3
"""定番帳 — 栄養素（1人分の目安）を計算して app/data/recipes.json に書き込む。

使い方:
  python3 tools/nutrition.py          # 計算して recipes.json の "nutrition" を更新
  python3 tools/nutrition.py --check  # 書き込まずに結果だけ表示

値は日本食品標準成分表（八訂）の可食部 100g あたりをもとにした目安。
レシピを追加して材料名が FOODS / ALIASES にないとエラーになるので、ここに足してから再実行する。
"""
import json
import re
import sys
from pathlib import Path

RECIPES = Path(__file__).resolve().parent.parent / 'app' / 'data' / 'recipes.json'

# 100g あたり: kcal, たんぱく質, 脂質, 炭水化物, 食物繊維, 食塩相当量（g）
# unit: 単位 → g（大さじ・小さじ・個・本・切れ など）。null の分量（少々・適量）は default_g（レシピ全体）
FOODS = {
    '鶏もも肉（皮つき）': dict(n=(190, 16.6, 14.2, 0.0, 0.0, 0.2)),
    '豚肩ロース（脂身つき）': dict(n=(237, 17.1, 19.2, 0.1, 0.0, 0.1)),
    'しろさけ': dict(n=(124, 22.3, 4.1, 0.1, 0.0, 0.2), unit={'切れ': 80}),
    '鶏卵': dict(n=(142, 12.2, 10.2, 0.4, 0.0, 0.4), unit={'個': 50}),
    'だいこん': dict(n=(15, 0.3, 0.1, 4.1, 1.3, 0.0), unit={'本': 1000}),
    'にんじん': dict(n=(30, 0.6, 0.1, 8.7, 2.4, 0.1), unit={'本': 150}),
    'ごぼう': dict(n=(58, 1.8, 0.1, 15.4, 5.7, 0.0), unit={'本': 180}),
    '根深ねぎ': dict(n=(35, 1.4, 0.1, 8.3, 2.5, 0.0), unit={'本': 100}),
    '食塩': dict(n=(0, 0, 0, 0, 0, 99.5), unit={'小さじ': 6, '大さじ': 18}, default_g=0.3),
    '上白糖': dict(n=(391, 0, 0, 99.3, 0, 0), unit={'小さじ': 3, '大さじ': 9}),
    'こいくちしょうゆ': dict(n=(76, 7.7, 0, 7.9, 0, 14.5), unit={'小さじ': 6, '大さじ': 18}),
    'うすくちしょうゆ': dict(n=(60, 5.7, 0, 5.8, 0, 16.0), unit={'小さじ': 6, '大さじ': 18}),
    'だししょうゆ（市販品の目安）': dict(n=(47, 4.0, 0, 6.6, 0, 8.6), unit={'小さじ': 6, '大さじ': 18}),
    '本みりん': dict(n=(241, 0.3, 0, 43.2, 0, 0), unit={'小さじ': 6, '大さじ': 18}),
    '清酒': dict(n=(107, 0.4, 0, 4.9, 0, 0), unit={'小さじ': 5, '大さじ': 15}),
    '米みそ（淡色辛みそ）': dict(n=(182, 12.5, 6.0, 21.9, 4.9, 12.4), unit={'小さじ': 6, '大さじ': 18}),
    'かつお・昆布だし': dict(n=(2, 0.3, 0, 0.3, 0, 0.1), unit={'ml': 1, '小さじ': 5, '大さじ': 15, 'カップ': 200}),
    '調合油': dict(n=(886, 0, 100, 0, 0, 0), unit={'小さじ': 4, '大さじ': 12}, default_g=2),
    'ごま油': dict(n=(890, 0, 100, 0, 0, 0), unit={'小さじ': 4, '大さじ': 12}),
    'オリーブ油': dict(n=(894, 0, 100, 0, 0, 0), unit={'小さじ': 4, '大さじ': 12}),
    '有塩バター': dict(n=(700, 0.6, 81.0, 0.2, 0, 1.9), unit={'小さじ': 4, '大さじ': 12}),
    'ぶた ばら（脂身つき）': dict(n=(366, 14.4, 35.4, 0.1, 0.0, 0.1)),
    'キャベツ': dict(n=(21, 1.3, 0.2, 5.2, 1.8, 0.0), unit={'個': 1000, '枚': 50}),
    'しょうが': dict(n=(28, 0.9, 0.3, 6.6, 2.1, 0.0), unit={'小さじ': 5, '大さじ': 15, '片': 10}),
    'ぶた ひき肉': dict(n=(209, 17.7, 17.2, 0.1, 0.0, 0.1)),
    '普通はるさめ（乾）': dict(n=(346, 0.0, 0.2, 86.6, 1.2, 0.0)),
    'こねぎ': dict(n=(26, 2.0, 0.3, 5.4, 2.5, 0.0)),
    'ごま（いり）': dict(n=(605, 20.3, 54.2, 18.5, 12.6, 0.0), unit={'小さじ': 3, '大さじ': 9}),
    'じゃがいもでん粉（片栗粉）': dict(n=(338, 0.1, 0.1, 81.6, 0.0, 0.0), unit={'小さじ': 3, '大さじ': 9}),
    '顆粒中華だし': dict(n=(210, 12.3, 1.6, 36.6, 0.0, 47.5), unit={'小さじ': 2.5, '大さじ': 7.5}),
    '（栄養に数えない）': dict(n=(0, 0, 0, 0, 0, 0), unit={'ml': 0, 'g': 0}, default_g=0),
}

# レシピの材料名 → FOODS のキー
ALIASES = {
    '鶏もも肉': '鶏もも肉（皮つき）',
    '豚こま切れ肉': '豚肩ロース（脂身つき）',
    '生鮭': 'しろさけ',
    '卵': '鶏卵',
    '大根': 'だいこん',
    'にんじん': 'にんじん',
    'ごぼう': 'ごぼう',
    '長ねぎ': '根深ねぎ',
    '塩': '食塩',
    '砂糖': '上白糖',
    '醤油': 'こいくちしょうゆ',
    '薄口醤油': 'うすくちしょうゆ',
    'だし醤油': 'だししょうゆ（市販品の目安）',
    'みりん': '本みりん',
    '酒': '清酒',
    '味噌': '米みそ（淡色辛みそ）',
    'だし': 'かつお・昆布だし',
    'サラダ油': '調合油',
    'ごま油': 'ごま油',
    'オリーブオイル': 'オリーブ油',
    'バター': '有塩バター',
    'ブラックペッパー': '（栄養に数えない）',
    '豚バラ薄切り肉': 'ぶた ばら（脂身つき）',
    'キャベツ': 'キャベツ',
    'おろし生姜': 'しょうが',
    '片栗粉': 'じゃがいもでん粉（片栗粉）',
    '鶏がらスープの素': '顆粒中華だし',
    'ぬるま湯': '（栄養に数えない）',
    '水': '（栄養に数えない）',
    'しょうが': 'しょうが',
    '豚ひき肉': 'ぶた ひき肉',
    '春雨（乾燥）': '普通はるさめ（乾）',
    '万能ねぎ': 'こねぎ',
    '白いりごま': 'ごま（いり）',
    'こしょう': '（栄養に数えない）',
    '粗挽き黒こしょう': '（栄養に数えない）',
    '刻みねぎ': '（栄養に数えない）',
}

KEYS = ('kcal', 'protein', 'fat', 'carbs', 'fiber', 'salt')


def grams(ing, food):
    amount, unit = ing.get('amount'), ing.get('unit')
    if amount is None:
        return food.get('default_g', 0)
    if unit == 'g':
        return amount
    table = food.get('unit', {})
    if unit not in table:
        raise SystemExit(f'単位「{unit}」の重さが不明: {ing["name"]}（tools/nutrition.py の FOODS に unit を足す）')
    return amount * table[unit]


def per_serving(recipe):
    total = [0.0] * 6
    for ing in recipe['ingredients']:
        key = ALIASES.get(ing['name'])
        if key is None:
            raise SystemExit(f'材料「{ing["name"]}」（{recipe["id"]}）が未登録。tools/nutrition.py の ALIASES / FOODS に足す')
        food = FOODS[key]
        g = grams(ing, food)
        for k in range(6):
            total[k] += food['n'][k] * g / 100
    s = recipe['servings']
    v = [x / s for x in total]
    return {
        'kcal': round(v[0]),
        'protein': round(v[1], 1),
        'fat': round(v[2], 1),
        'carbs': round(v[3], 1),
        'fiber': round(v[4], 1),
        'salt': round(v[5], 1),
    }


def main():
    check = '--check' in sys.argv
    data = json.loads(RECIPES.read_text(encoding='utf-8'))
    text = RECIPES.read_text(encoding='utf-8')
    for r in data['recipes']:
        n = per_serving(r)
        print(f'{r["title"]}（1人分）: ' + ' / '.join(f'{k} {n[k]}' for k in KEYS))
        if check:
            continue
        line = '"nutrition": { ' + ', '.join(f'"{k}": {json.dumps(n[k])}' for k in KEYS) + ' },'
        # このレシピのブロック内で "ingredients" の直前に 1 行で置く（既存なら置き換え）
        start = text.index(f'"id": "{r["id"]}"')
        ing = text.index('"ingredients": [', start)
        line_start = text.rindex('\n', 0, ing) + 1
        indent = text[line_start:ing]
        prev_start = text.rindex('\n', 0, line_start - 1) + 1
        if re.match(r'\s*"nutrition":', text[prev_start:line_start]):
            text = text[:prev_start] + indent + line + '\n' + text[line_start:]
        else:
            text = text[:line_start] + indent + line + '\n' + text[line_start:]
    if not check:
        json.loads(text)  # 壊していないか確認
        RECIPES.write_text(text, encoding='utf-8')


if __name__ == '__main__':
    main()
