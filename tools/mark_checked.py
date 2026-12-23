#!/usr/bin/env python3
"""確認の結果をスレッドに記録する。
  python3 tools/mark_checked.py <スレッドID> --source "辞典名「項目」（コトバンク）|https://kotobank.jp/..." --source "..." [--pending] [--note "確認できなかった点"]
--pending を付けると「確認中」のまま出典だけ記録する。出典が2つ未満なら「確認済」にしない。
"""
import json, sys, os, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[1:]
tid = args[0]
era = tid.rsplit('-', 1)[0]
path = os.path.join(ROOT, 'data', 'eras', era + '.json')
d = json.load(open(path, encoding='utf-8'))
srcs, pending, note = [], '--pending' in args, None
i = 1
while i < len(args):
    if args[i] == '--source':
        name, _, url = args[i + 1].partition('|')
        srcs.append({'name': name.strip(), 'url': url.strip() or None}); i += 2
    elif args[i] == '--note':
        note = args[i + 1]; i += 2
    else:
        i += 1
for t in d['threads']:
    if t['id'] == tid:
        old = t['memo'].get('sources') or []
        seen = {(s['name'], s.get('url')) for s in old}
        t['memo']['sources'] = old + [s for s in srcs if (s['name'], s['url']) not in seen]
        t['memo']['checkedAt'] = time.strftime('%Y-%m-%d')
        if note:
            t['memo']['checkNote'] = note
        if not pending and len(t['memo']['sources']) >= 2:
            t['status'] = '確認済'
        else:
            t['status'] = '確認中'
        break
else:
    sys.exit('スレッドが見つからない: ' + tid)
json.dump(d, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(tid, t['status'], len(t['memo']['sources']), '件の出典')
