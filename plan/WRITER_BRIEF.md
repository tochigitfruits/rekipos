# 執筆担当への依頼（共通）

日本史学習アプリ「レキポス」の時代データを書く。アプリは架空SNSのタイムライン形式で、高校生（日本史探究、共通テスト〜難関大）向け。

1. まず次を読む：
   - /home/claude/rekipos/docs/WRITING_GUIDE.md（形と決まり。必ず全部守る）
   - /home/claude/rekipos/plan/outline/<担当の時代ID>.tsv（担当の出来事。1行＝1スレッド。IDはこの表のとおり）
   - /home/claude/rekipos/plan/outline/*.tsv（他の時代の出来事。引用投稿の ref に使う。ref は表にあるIDだけ）
   - /home/claude/rekipos/data/accounts/common.json（共通アカウント。時代ファイルに書かない）
   - /home/claude/rekipos/data/eras/ に他の時代のファイルがあれば、同じ人物のアカウントIDをそろえる（例：grep で "p_" を探す）
2. /home/claude/rekipos/data/eras/<時代ID>.json を書く。10スレッド書くごとに保存し、保存のたびに正しいJSONにしておく（途中でも公開されるため）。
3. 書き終えたら `cd /home/claude/rekipos && python3 tools/check_data.py <時代ID>` を実行し、[ERROR] がなくなるまで直す。[WARN] もできるだけ直す。
4. git の操作（commit、push）はしない。mcp__hearthbot__ で始まるツールは使わない。
5. 最後の返答で、スレッド数、sensitive にしたスレッド、disputed を書いたスレッド、自信のない年号・人名を短く報告する。

内容の注意（ガイドの要点の再掲）：
- 史実の正確さが最優先。人物の投稿は史料に残る行動や言葉を今の言葉に直した創作で、事実と違うことを言わせない。
- 茶化しは事実を曲げない範囲。戦争の被害・災害・疫病・差別・身分の話題は sensitive: true にして茶化さない。特定の人々をおとしめない。
- 教科書の文章を写さない。絵文字を使わない。AIっぽい飾りを避ける。
- 返信4〜8、解説者の補足を必ず1つ。引用投稿は時代の4割以上のスレッドに。アンケートは5スレッドに1つ程度。クイズは全スレッドに1つ、正解の位置を散らす。
- 画像は全スレッドに。commonsSearch は実物の資料（絵巻、浮世絵、古写真、出土品、建物、文書など）がありそうなら具体的に（英語のファイル名に出やすい語。例："Kaen-doki Jomon flame pottery"）。mustAny はファイル名に入りやすい語を2〜4個。prompt は実在の人物の顔を描かせない。
- 人物の portrait は、著作権の切れた古い肖像画・写真がありそうなときだけ検索語を書く。
