#!/usr/bin/env python3
"""データの点検。使い方:
  python3 tools/check_data.py            全時代を点検
  python3 tools/check_data.py asuka      1つの時代だけ点検
  python3 tools/check_data.py --report   点検表 docs/CHECK_TABLE.md を書き出す
"""
import json, re, sys, os, glob, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIELDS = {'政治', '外交', '経済', '社会', '文化', '宗教'}
TONES = {'感想', '茶化し', '補足', '当事者', '後世'}
TONES2 = {'要は', '当事者', '野次馬', '受験生', 'テスト', '感想', '茶化し'}
BUNGO = re.compile('(である|と聞く|された|とされる|を行った|であった)')
HASHTAG = re.compile(r'#[^\s#、。，．！？!?「」『』（）()【】・…]+')
TYPES = {'person', 'official', 'commoner', 'commentator', 'quiz'}
EMOJI = re.compile('[\U0001F300-\U0001FAFF\u2600-\u27BF\u2B50\u2B55\u2705\u274C\u2728\U0001F000-\U0001F2FF]')
DECOR = re.compile('[◆◇★☆♪♡❤]')
TYPE_JA = {'person': '人物', 'official': '公式', 'commoner': '一般人', 'commentator': '解説者', 'quiz': 'クイズ'}


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def DB_type(accounts, aid):
    return (accounts.get(aid) or {}).get('type')


def outline_ids():
    ids = set()
    for p in glob.glob(os.path.join(ROOT, 'plan', 'outline', '*.tsv')):
        with open(p, encoding='utf-8') as f:
            for line in f:
                if line.strip() and not line.startswith('id\t'):
                    ids.add(line.split('\t')[0].strip())
    return ids


def main():
    args = sys.argv[1:]
    report = '--report' in args
    only = [a for a in args if not a.startswith('--')]
    eras = load(os.path.join(ROOT, 'data', 'eras.json'))['eras']
    accounts = {a['id']: a for a in load(os.path.join(ROOT, 'data', 'accounts', 'common.json'))['accounts']}
    files = {}
    for e in eras:
        p = os.path.join(ROOT, 'data', 'eras', e['id'] + '.json')
        if os.path.exists(p):
            try:
                files[e['id']] = load(p)
            except Exception as ex:
                print(f'[ERROR] {e["id"]}: JSONとして読めない: {ex}')
                files[e['id']] = {'accounts': [], 'threads': []}
    for eid, f in files.items():
        for a in f.get('accounts', []):
            if a['id'] not in accounts:
                accounts[a['id']] = dict(a, _era=eid)
    all_ids = set()
    for f in files.values():
        for t in f.get('threads', []):
            all_ids.add(t['id'])
    known_refs = all_ids | outline_ids()

    errors, warns = [], []
    stats = {}
    seen_ids = set()
    for e in eras:
        eid = e['id']
        if only and eid not in only:
            continue
        f = files.get(eid)
        if not f:
            stats[eid] = None
            continue
        st = collections.Counter()
        acc_types = collections.Counter()
        fields = collections.Counter()
        answers = collections.Counter()
        for a in f.get('accounts', []):
            if a.get('type') not in TYPES:
                errors.append(f'{eid}: アカウント {a.get("id")} の type が不正')
            if not re.fullmatch(r'[a-z0-9_]+', a.get('handle', '')):
                errors.append(f'{eid}: アカウント {a.get("id")} の handle が不正')
            if a.get('type') == 'person':
                died = a.get('died')
                if died is None and (a.get('born') or 0) > 1900:
                    errors.append(f'{eid}: {a["id"]} は存命の可能性がある人物のアカウント')
        for dg in f.get('digest', []) or []:
            if dg.get('by') not in accounts:
                errors.append(f'{eid}: まとめの投稿者 {dg.get("by")} が未定義')
            if dg.get('ref') and dg['ref'] not in known_refs:
                errors.append(f'{eid}: まとめの ref {dg["ref"]} が見つからない')
        prev_year = -10**9
        for t in f.get('threads', []):
            tid = t.get('id', '?')
            def E(msg): errors.append(f'{tid}: {msg}')
            def W(msg): warns.append(f'{tid}: {msg}')
            if tid in seen_ids:
                E('IDが重複')
            seen_ids.add(tid)
            if not tid.startswith(eid + '-'):
                E('IDが時代と合わない')
            for k in ('year', 'yearLabel', 'title', 'field', 'tags', 'post', 'replies', 'quiz', 'memo', 'status'):
                if k not in t:
                    E(f'{k} がない')
            if t.get('year', 0) < prev_year:
                W('年代順になっていない')
            prev_year = t.get('year', prev_year)
            if t.get('field') not in FIELDS:
                E(f'field が不正: {t.get("field")}')
            fields[t.get('field')] += 1
            if t.get('status') not in ('確認中', '確認済'):
                E('status が不正')
            if t.get('importance') not in (1, 2, 3, 4):
                E('importance は1〜4（1小ネタ・2ふつう・3重要・4最重要）')
            if t.get('difficulty') not in (1, 2, 3, 4, 5):
                E('difficulty は1〜5（ややこしいほど大きい）')
            for r in t.get('replies', []):
                if 'meigen' in r and r['meigen'] is not True:
                    E('meigen は true だけを書く')
            st['threads'] += 1
            if t.get('status') != '確認済':
                st['pending'] += 1
            if t.get('disputed'):
                st['disputed'] += 1
            post = t.get('post', {})
            texts = [post.get('text', '')]
            by = post.get('by')
            if by not in accounts:
                E(f'投稿者 {by} が未定義')
            posters = [by]
            style2 = t.get('style') == 2
            n_rep = len(t.get('replies', []))
            if style2:
                if not 5 <= n_rep <= 7:
                    E(f'返信が{n_rep}個（第2版は5〜7個）')
                yowa = [r for r in t.get('replies', []) if r.get('tone') == '要は']
                if len(yowa) != 1 or yowa[0].get('by') != 'sensei' or not yowa[0].get('text', '').startswith('要は：'):
                    E('先生の「要は：」の返信がちょうど1件ない')
                if len(HASHTAG.findall(post.get('text', ''))) > 2:
                    E('本投稿のハッシュタグが3つ以上')
                if not isinstance(t.get('hosoku', []), list):
                    E('hosoku が配列でない')
                allposts = [post] + list(t.get('replies', [])) + list(t.get('quotes') or [])
                for x in allposts:
                    full = (x.get('text') or '') + (x.get('cont') or '')
                    if len(x.get('text') or '') > 100:
                        E(f'100字を超える投稿（cont で分ける）: {x.get("text","")[:15]}')
                    if x is not post and HASHTAG.search(x.get('text') or ''):
                        W(f'返信・引用にハッシュタグ: {x.get("text","")[:15]}')
                    if len(EMOJI.findall(full)) > 2:
                        E(f'絵文字が3つ以上: {full[:15]}')
                    if t.get('sensitive') and (EMOJI.search(full) or re.search('(?<![一-龥])草', full)):
                        E(f'sensitive なのに絵文字か「草」: {full[:15]}')
                    if BUNGO.search(x.get('text') or '') and x.get('tone') != '要は' and DB_type(accounts, x.get('by')) != 'official':
                        W(f'書き言葉の言い回し: {x.get("text","")[:20]}')
            elif not 4 <= n_rep <= 8:
                E(f'返信が{n_rep}個（4〜8個）')
            tones = set()
            has_sensei = False
            for r in t.get('replies', []):
                texts.append(r.get('text', ''))
                posters.append(r.get('by'))
                if r.get('by') not in accounts:
                    E(f'返信の {r.get("by")} が未定義')
                if r.get('tone') not in (TONES2 if style2 else TONES):
                    E(f'tone が不正: {r.get("tone")}')
                tones.add(r.get('tone'))
                if r.get('by') in ('sensei', 'sensei2'):
                    has_sensei = True
                if t.get('sensitive') and r.get('tone') in ('茶化し', '野次馬'):
                    E('sensitive なのに茶化しの返信がある')
                if r.get('poll'):
                    st['polls'] += 1
            if len(tones) < 3:
                W('返信の種類が3種類未満')
            if not has_sensei and not style2:
                E('解説者の返信がない')
            if post.get('poll'):
                st['polls'] += 1
                p = post['poll']
                if not (2 <= len(p.get('options', [])) <= 4) or not (0 <= p.get('answer', -1) < len(p.get('options', []))):
                    E('アンケートの形が不正')
            for q in t.get('quotes', []) or []:
                texts.append(q.get('text', ''))
                posters.append(q.get('by'))
                if q.get('ref') not in known_refs:
                    E(f'引用先 {q.get("ref")} が見つからない')
                if q.get('ref') == tid:
                    E('自分自身を引用している')
            if t.get('quotes'):
                st['with_quote'] += 1
            qz = t.get('quiz') or {}
            if len(qz.get('choices', [])) != 4 or not (0 <= qz.get('answer', -1) <= 3):
                E('クイズの形が不正')
            else:
                answers[qz['answer']] += 1
            img = post.get('image')
            if not img or img.get('key') != tid:
                E('画像の key がスレッドIDと違う、または画像がない')
            elif not img.get('prompt'):
                E('画像のプロンプトがない')
            memo = t.get('memo', {})
            if not memo.get('facts'):
                E('史実メモがない')
            if t.get('status') == '確認済' and len(memo.get('sources', [])) < 2:
                E('確認済なのに出典が2つ未満')
            for tx in texts:
                if not style2 and EMOJI.search(tx or ''):
                    E(f'絵文字がある: {tx[:20]}')
                if DECOR.search(tx or ''):
                    W(f'飾り記号がある: {tx[:20]}')
            if not style2 and not 30 <= len(post.get('text', '')) <= 200:
                W(f'出来事の投稿の長さ {len(post.get("text", ""))} 字')
            year = t.get('year', 0)
            for pid in set(posters):
                a = accounts.get(pid)
                if not a:
                    continue
                acc_types[a['type']] += 1
                if a['type'] == 'person':
                    if year >= 1945:
                        E(f'1945年以降のスレッドに人物アカウント {pid}')
                    b, d = a.get('born'), a.get('died')
                    is_later = any(r.get('by') == pid and r.get('tone') == '後世' for r in t.get('replies', [])) or \
                        any(q.get('by') == pid for q in (t.get('quotes') or []))
                    if b is not None and year < b - 1 and not is_later:
                        E(f'{pid} が生まれる前（{b}年）の出来事で発言')
                    if d is not None and year > d + 1 and not is_later:
                        E(f'{pid} が亡くなった後（{d}年）の出来事で発言')
        st['accounts'] = acc_types
        st['fields'] = fields
        st['answers'] = answers
        stats[eid] = st

    for m in errors:
        print('[ERROR]', m)
    for m in warns:
        print('[WARN] ', m)
    total = sum(s['threads'] for s in stats.values() if s)
    print(f'スレッド合計 {total} / エラー {len(errors)} / 注意 {len(warns)}')

    if report:
        lines = ['# 点検表', '', '`python3 tools/check_data.py --report` で自動生成。', '',
                 '## 時代ごとのスレッド数と「確認中」の件数', '',
                 '| 時代 | 目標 | スレッド | 確認中 | 諸説あり | 引用あり | アンケート |', '|---|---:|---:|---:|---:|---:|---:|']
        for e in eras:
            s = stats.get(e['id'])
            if not s:
                lines.append(f'| {e["name"]} | {e["target"]} | 0 | 0 | 0 | 0 | 0 |')
                continue
            lines.append(f'| {e["name"]} | {e["target"]} | {s["threads"]} | {s["pending"]} | {s["disputed"]} | {s["with_quote"]} | {s["polls"]} |')
        tt = sum(s['threads'] for s in stats.values() if s)
        tp = sum(s['pending'] for s in stats.values() if s)
        lines.append(f'| 合計 | {sum(e["target"] for e in eras)} | {tt} | {tp} | | | |')
        lines += ['', '## アカウントの種類の偏り（そのスレッドに登場するアカウントの延べ数）', '',
                  '| 時代 | 人物 | 公式 | 一般人 | 解説者 | クイズ |', '|---|---:|---:|---:|---:|---:|']
        for e in eras:
            s = stats.get(e['id'])
            if not s:
                continue
            a = s['accounts']
            lines.append(f'| {e["name"]} | {a["person"]} | {a["official"]} | {a["commoner"]} | {a["commentator"]} | {a["quiz"]} |')
        lines += ['', '## 分野の内訳', '', '| 時代 | 政治 | 外交 | 経済 | 社会 | 文化 | 宗教 |', '|---|---:|---:|---:|---:|---:|---:|']
        for e in eras:
            s = stats.get(e['id'])
            if not s:
                continue
            fd = s['fields']
            lines.append(f'| {e["name"]} | ' + ' | '.join(str(fd[k]) for k in ['政治', '外交', '経済', '社会', '文化', '宗教']) + ' |')
        lines += ['', '## クイズの正解位置（偏りの確認）', '', '| 時代 | A | B | C | D |', '|---|---:|---:|---:|---:|']
        for e in eras:
            s = stats.get(e['id'])
            if not s:
                continue
            an = s['answers']
            lines.append(f'| {e["name"]} | {an[0]} | {an[1]} | {an[2]} | {an[3]} |')
        lines += ['', f'エラー {len(errors)} 件、注意 {len(warns)} 件（点検時点）。', '']
        with open(os.path.join(ROOT, 'docs', 'CHECK_TABLE.md'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))
        print('docs/CHECK_TABLE.md を書き出しました')
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
