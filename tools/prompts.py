#!/usr/bin/env python3
"""画像生成用プロンプトのまとめと、届いた絵の登録。

1. img/gen/ に置かれた絵（<key>.png / .jpg / .webp）を data/genimages.json に登録する。
2. 実物の画像が見つからなかった投稿のプロンプトを、20枚ずつ prompts/batch-NN.txt にまとめる。
   一度まとめた投稿は prompts/issued.json に記録し、次のまとまりには入れない。
   --flush を付けると、20枚に満たない残りも1つのまとまりにする。
"""
import json, os, glob, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BATCH = 20


def main():
    flush = '--flush' in sys.argv
    gen = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'img', 'gen', '*'))):
        name = os.path.basename(p)
        key, ext = os.path.splitext(name)
        if ext.lower() in ('.png', '.jpg', '.jpeg', '.webp'):
            gen[key] = {'file': 'img/gen/' + name}
    with open(os.path.join(ROOT, 'data', 'genimages.json'), 'w', encoding='utf-8') as f:
        json.dump(gen, f, ensure_ascii=False, indent=1, sort_keys=True)

    images = {}
    ip = os.path.join(ROOT, 'data', 'images.json')
    if os.path.exists(ip):
        images = json.load(open(ip, encoding='utf-8'))
    log = {}
    lp = os.path.join(ROOT, 'data', 'images_log.json')
    if os.path.exists(lp):
        log = json.load(open(lp, encoding='utf-8'))
    issued_p = os.path.join(ROOT, 'prompts', 'issued.json')
    issued = json.load(open(issued_p, encoding='utf-8')) if os.path.exists(issued_p) else {}

    eras = json.load(open(os.path.join(ROOT, 'data', 'eras.json'), encoding='utf-8'))['eras']
    waiting = []
    for e in eras:
        p = os.path.join(ROOT, 'data', 'eras', e['id'] + '.json')
        if not os.path.exists(p):
            continue
        for t in json.load(open(p, encoding='utf-8')).get('threads', []):
            im = (t.get('post') or {}).get('image') or {}
            key = im.get('key') or t['id']
            if key in images or key in gen or key in issued:
                continue
            searched = bool(im.get('commonsSearch') or im.get('commonsFiles'))
            if searched and log.get(key, {}).get('result') != 'none':
                continue  # まだ実物の画像を探している途中
            waiting.append((key, e['name'], t.get('title', ''), im.get('caption', ''), im.get('prompt', '')))

    if '--refresh' in sys.argv:
        # 渡したまとまりの中身を、今のデータ（説明とプロンプト）に合わせて書き直す
        cur = {}
        for e in eras:
            pth = os.path.join(ROOT, 'data', 'eras', e['id'] + '.json')
            if os.path.exists(pth):
                for t in json.load(open(pth, encoding='utf-8')).get('threads', []):
                    im = (t.get('post') or {}).get('image') or {}
                    cur[im.get('key') or t['id']] = (e['name'], t.get('title', ''), im.get('caption', ''), im.get('prompt', ''))
        for name in sorted(set(issued.values())):
            keys = sorted([k for k, v in issued.items() if v == name and k in cur])
            write_batch(name, [(k,) + cur[k] for k in keys])
        print('まとまりを書き直しました', len(set(issued.values())))
        return
    n_batch = len(set(issued.values()))
    made = []
    while len(waiting) >= BATCH or (flush and waiting):
        chunk, waiting = waiting[:BATCH], waiting[BATCH:]
        n_batch += 1
        name = f'batch-{n_batch:02d}.txt'
        for x in chunk:
            issued[x[0]] = name
        write_batch(name, chunk)
        made.append(name)
    with open(issued_p, 'w', encoding='utf-8') as f:
        json.dump(issued, f, ensure_ascii=False, indent=1, sort_keys=True)
    print('登録した絵', len(gen), '件 / 新しいまとまり', made, '/ 待ち', len(waiting))


def write_batch(name, chunk):
    if True:
        lines = [f'レキポス 画像プロンプト {name}（{len(chunk)}枚）', '',
                 '・できた絵は、各項目の「ファイル名」で img/gen/ に置いてください（拡張子は png / jpg / webp のどれでも可）。',
                 '・絵はアプリ内で「イメージ」と表示します。実在の人物の顔は描かないでください。文字も入れないでください。',
                 '・縦横比は 4:3 か 16:9 の横長をおすすめします。', '']
        for i, (key, era, title, cap, prompt) in enumerate(chunk, 1):
            lines += [f'【{i}】{era}｜{title}', f'ファイル名：{key}', f'内容：{cap}',
                      f'プロンプト：{prompt}　実在の人物の顔は描かない。文字を入れない。落ち着いた色調の絵。', '']
        with open(os.path.join(ROOT, 'prompts', name), 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))


if __name__ == '__main__':
    main()
