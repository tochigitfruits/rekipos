# レキポス

タイムライン型の架空SNSを眺める感覚で、日本史の出来事と出来事どうしのつながりを覚える学習アプリです。
高校「日本史探究」の範囲（旧石器時代から現代まで）、共通テストから難関大レベル。

- ビルド不要の静的サイト（HTML / CSS / JavaScript、データは JSON）
- GitHub Pages で公開、PWA（ホーム画面に追加してオフラインでも開ける）
- いいね・フォロー・回答の記録は端末内（localStorage）に保存

## アプリ名の変え方

`js/config.js` の `APP_NAME` と `APP_SHORT` を書き換えるだけで、タイトル、ホーム画面の名前、アプリ内の表記が変わります。

## フォルダ

| 場所 | 中身 |
|---|---|
| `data/eras.json` | 時代の一覧 |
| `data/eras/<時代ID>.json` | その時代のスレッドとアカウント |
| `data/accounts/common.json` | 解説者・クイズなど共通のアカウント |
| `data/images.json` | 取得した実物の画像（出典とライセンス） |
| `img/commons/` | 取得した実物の画像（Public domain / CC0 のみ） |
| `img/gen/` | 画像生成で作った絵（アプリでは「イメージ」と表示） |
| `prompts/` | 画像生成用のプロンプト（20枚ずつ） |
| `plan/outline/` | 時代ごとの出来事の概要表 |
| `docs/WRITING_GUIDE.md` | データの書き方と内容の決まり |
| `docs/DECISIONS.md` | 判断の記録 |
| `docs/CHECK_TABLE.md` | 点検表（スレッド数、アカウントの偏り、確認中の件数） |
| `tools/` | 点検・画像取得・プロンプト作成のスクリプト |

## 画像

実物の画像は GitHub Actions（`.github/workflows/fetch-images.yml`）が Wikimedia Commons から取得し、ライセンスが Public domain か CC0 のものだけを保存します。
見つからなかった投稿は、`prompts/batch-NN.txt` のプロンプトで作った絵を `img/gen/<ファイル名>` に置くと、自動で登録されます。

## 点検

```
python3 tools/check_data.py            # 全時代を点検
python3 tools/check_data.py --report   # 点検表を書き出す
```

投稿はすべて史実をもとにした創作です。各投稿の「史実メモ」に史実の要点、創作の部分、出典があります。
