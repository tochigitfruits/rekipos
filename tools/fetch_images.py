#!/usr/bin/env python3
"""Wikimedia Commons から、ライセンスが Public domain か CC0 の実物の画像だけを取ってきて保存する。
GitHub Actions（.github/workflows/fetch-images.yml）で動かす。

- 投稿の画像：data/eras/*.json の post.image（commonsSearch と mustAny）
- 人物のアイコン：アカウントの portrait（commonsSearch と mustAny）
保存先：img/commons/<key>.<拡張子>、記録：data/images.json、判断の記録：data/images_log.json
"""
import json, os, re, sys, time, glob, urllib.parse, urllib.request, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://commons.wikimedia.org/w/api.php'
UA = 'RekiposImageFetcher/1.0 (static educational site; https://github.com/tochigitfruits/rekipos)'
OUT_DIR = os.path.join(ROOT, 'img', 'commons')
IMAGES = os.path.join(ROOT, 'data', 'images.json')
LOG = os.path.join(ROOT, 'data', 'images_log.json')


def api(params):
    params = dict(params, format='json', formatversion='2')
    url = API + '?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def strip_html(s):
    s = re.sub(r'<[^>]+>', '', s or '')
    return html.unescape(s).strip()


def license_ok(meta):
    """Public domain か CC0 だけを認める。"""
    lic = (meta.get('License', {}).get('value') or '').lower()
    short = (meta.get('LicenseShortName', {}).get('value') or '').lower()
    if lic == 'cc0' or lic.startswith('pd') or lic == 'public domain':
        return True
    if 'cc0' in short or short.startswith('public domain') or short == 'pd':
        return True
    return False


def requests_from_data():
    reqs = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'data', 'eras', '*.json'))):
        with open(p, encoding='utf-8') as f:
            d = json.load(f)
        for a in d.get('accounts', []):
            pt = a.get('portrait') or {}
            if pt.get('commonsSearch'):
                reqs.append({'key': 'portrait-' + a['id'], 'query': pt['commonsSearch'], 'must': pt.get('mustAny') or [], 'files': pt.get('commonsFiles') or []})
        for t in d.get('threads', []):
            im = (t.get('post') or {}).get('image') or {}
            if im.get('commonsSearch') or im.get('commonsFiles'):
                reqs.append({'key': im.get('key') or t['id'], 'query': im.get('commonsSearch'), 'must': im.get('mustAny') or [], 'files': im.get('commonsFiles') or []})
    return reqs


def candidates(req):
    titles = []
    for f in req['files']:
        titles.append(f if f.startswith('File:') else 'File:' + f)
    if req['query']:
        res = api({'action': 'query', 'list': 'search', 'srnamespace': 6, 'srsearch': req['query'], 'srlimit': 12})
        titles += [x['title'] for x in res.get('query', {}).get('search', [])]
    return titles


def info(title):
    res = api({'action': 'query', 'titles': title, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|mime', 'iiurlwidth': 960})
    pages = res.get('query', {}).get('pages', [])
    if not pages or 'imageinfo' not in pages[0]:
        return None
    return pages[0]['imageinfo'][0]


def main():
    max_n = 80
    retry = '--retry' in sys.argv
    for a in sys.argv[1:]:
        if a.startswith('--max='):
            max_n = int(a.split('=')[1])
    os.makedirs(OUT_DIR, exist_ok=True)
    images = json.load(open(IMAGES, encoding='utf-8')) if os.path.exists(IMAGES) else {}
    log = json.load(open(LOG, encoding='utf-8')) if os.path.exists(LOG) else {}
    done = 0
    for req in requests_from_data():
        key = req['key']
        if key in images:
            continue
        if key in log and log[key].get('result') == 'none' and not retry:
            continue
        if done >= max_n:
            break
        done += 1
        tried = []
        chosen = None
        try:
            for title in candidates(req):
                name = title.lower()
                if req['must'] and not any(m.lower() in name for m in req['must']):
                    tried.append({'title': title, 'skip': '名前が確認語に合わない'})
                    continue
                ii = info(title)
                time.sleep(0.5)
                if not ii:
                    tried.append({'title': title, 'skip': '情報なし'})
                    continue
                if not (ii.get('mime') or '').startswith('image/') or ii.get('mime') == 'image/svg+xml':
                    tried.append({'title': title, 'skip': '画像ではない'})
                    continue
                meta = ii.get('extmetadata', {})
                if not license_ok(meta):
                    tried.append({'title': title, 'skip': 'ライセンスがPD/CC0ではない: ' + strip_html(meta.get('LicenseShortName', {}).get('value'))})
                    continue
                chosen = (title, ii, meta)
                break
        except Exception as ex:
            log[key] = {'result': 'error', 'error': str(ex), 'query': req['query'], 'at': time.strftime('%Y-%m-%d')}
            continue
        if not chosen:
            log[key] = {'result': 'none', 'query': req['query'], 'tried': tried[:12], 'at': time.strftime('%Y-%m-%d')}
            continue
        title, ii, meta = chosen
        url = ii.get('thumburl') or ii['url']
        ext = os.path.splitext(urllib.parse.urlparse(url).path)[1].lower() or '.jpg'
        if ext not in ('.jpg', '.jpeg', '.png', '.gif', '.webp'):
            ext = '.jpg'
        dest = os.path.join(OUT_DIR, key + ext)
        req2 = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req2, timeout=60) as r, open(dest, 'wb') as f:
            f.write(r.read())
        images[key] = {
            'file': 'img/commons/' + key + ext,
            'title': strip_html(meta.get('ObjectName', {}).get('value')) or title.replace('File:', ''),
            'commonsTitle': title,
            'author': strip_html(meta.get('Artist', {}).get('value'))[:120],
            'license': strip_html(meta.get('LicenseShortName', {}).get('value')),
            'source': ii.get('descriptionurl'),
            'fetchedAt': time.strftime('%Y-%m-%d')
        }
        log[key] = {'result': 'saved', 'title': title, 'query': req['query'], 'at': time.strftime('%Y-%m-%d')}
        time.sleep(1)
    with open(IMAGES, 'w', encoding='utf-8') as f:
        json.dump(images, f, ensure_ascii=False, indent=1, sort_keys=True)
    with open(LOG, 'w', encoding='utf-8') as f:
        json.dump(log, f, ensure_ascii=False, indent=1, sort_keys=True)
    print(f'調べた件数 {done} / 保存済み合計 {len(images)}')


if __name__ == '__main__':
    main()
