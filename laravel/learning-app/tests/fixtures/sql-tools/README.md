# SQL整形・チェックの手動テスト

Laravelを起動し、ローカル画面 `/sql-tools` で使う確認データです。「確認する内容」欄は仕様014に基づく期待結果です。SQLはツールの入力欄に貼り付けるか、画面のファイル選択から開きます。DBへの接続やテーブルの準備は不要です。

最初は **1 → 2 → 3** の順に試すと、整形・チェック・整形時の値の置き換えの違いを確認できます。

## 1. 整形、設定、コピーと保存

1. DBが未選択の状態で [format.sql](format.sql) を読み込みます。SQLが表示され、「整形」と「チェック」は無効です。
2. SQLiteを選び、「標準」「2スペース」「大文字」で「整形」を押します。[標準の期待結果](expected-standard.sql) と比較します。「コピー」の内容と `format-formatted.sql` の内容も確認します。
3. 「縦に展開」に変えます。入力は残り、旧整形結果が消えます。再度「整形」を押し、[縦に展開の期待結果](expected-vertical.sql) と比較します。「4スペース」「タブ」も試し、1段分の字下げだけが設定に応じて変わることを確認します。タブで保存したファイルをエディターで開き、空白文字の可視化を有効にして実際のタブを確認します。
4. キーワードを「小文字」「原文保持」に切り替えます。原文保持では `SeLeCt`、`FrOm`、`WhErE`、`AnD` の綴りが残ります。同じ設定で整形結果を入力へ貼り直すと同じ結果になります。保存名は `query-formatted.sql` です。
5. [nested.sql](nested.sql) をPostgreSQLで「縦に展開」します。`FROM`、`IN`、`EXISTS` の副問い合わせや括弧付きの `AND`・`OR` が階層ごとに1段深くなり、閉じ括弧が開いた句や条件の段に戻ります。`$1` と条件の順序は維持されます。コピー、保存、同じ設定での再整形も確認します。
6. SQLiteで [operator-spacing.sql](operator-spacing.sql) を整形します。2つの `-` が維持され、`--` に結合しません。

## 2. チェックと参照一覧

指定のDBを選び、入力を読み込んで「チェック」を押します。「対象範囲のチェック完了」と次の一覧が表示され、SQLの出力、コピー、ダウンロードは無効です。続けて「整形」を押し、一覧の表記・順序と、下表に挙げた引用・コメントの内容が維持されることを確認します。

| DBと入力 | 参照の期待結果（行:列、出現順） | 整形時に確認する内容 |
| --- | --- | --- |
| SQLite [sqlite.sql](sqlite.sql) | `?2` (1:8)、`?` (1:12)、`:name` (1:15、1:22)、`@n` (1:29)、`$x` (1:33)、`?` (1:37)。計7件。`:name` は同名の再登場。裸の `?` は別々の出現 | 二重引用の識別子、日本語の文字列、セミコロン、行・ブロックコメントを維持。行コメントの後ろにあるWHERE句は次の行に残る |
| Oracle Database [oracle.sql](oracle.sql) | `:id` (3:7) の1件 | `/*+ FIRST_ROWS(1) */` の表記とSELECT直後の位置、代替引用を維持 |
| SQL Server [sql-server.sql](sql-server.sql) | 「変数参照」に `@id` (3:12) の1件 | 角括弧付き識別子、`N'@skip'`、`@@ROWCOUNT` を維持 |
| PostgreSQL [postgresql.sql](postgresql.sql) | `$1` (3:12、3:30) の2件。同じ番号の再登場 | JSONの `?` 演算子、ドル引用、`::text` を維持 |
| MySQL [mysql.sql](mysql.sql) | `?` (3:12、3:27) の2件 | バッククォート、文字列、`#` コメントの改行を維持 |
| MariaDB [mariadb.sql](mariadb.sql) | `?` (3:12) の1件 | 文字列の二重化した引用符、バッククォート、ブロックコメントを維持 |

SQLiteで [insert.sql](insert.sql)、[update.sql](update.sql)、[delete.sql](delete.sql) も個別に試します。いずれもチェック完了で `:id` の1件が表示され、整形後も列、値、条件の順序が保たれます。`update.sql` を縦に展開すると、SETの代入が1行ずつになります。

## 3. 整形しながら値をパラメーター化

1. [parameterize.sql](parameterize.sql) を読み込み、「標準」「大文字」を選びます。「整形の設定」の「値をパラメーター化」にチェックを入れて「整形」を押します。6種類のDBで試せます。
2. 出力SQLは `SELECT id`、`FROM products`、下表の `WHERE` の3行になります。「渡す値」には4件が順番に表示されます。入力欄には元のSQLが残ります。

| DB | 出力のWHERE句 |
| --- | --- |
| SQLite、MySQL、MariaDB | `WHERE (name = ? OR alias = ?) AND code = ? AND score = ?;` |
| PostgreSQL | `WHERE (name = $1 OR alias = $2) AND code = $3 AND score = $4;` |
| Oracle Database | `WHERE (name = :p1 OR alias = :p2) AND code = :p3 AND score = :p4;` |
| SQL Server | `WHERE (name = @p1 OR alias = @p2) AND code = @p3 AND score = @p4;` |

| 順番 | 値 | 種類 |
| --- | --- | --- |
| 1 | `東京'店` | 文字列 |
| 2 | `東京'店` | 文字列 |
| 3 | `00123` | 文字列 |
| 4 | `9007199254740993` | 数値 |

3. コピーと `parameterize-parameterized.sql` の内容を画面の出力と照合します。貼り付けてから処理した場合の保存名は `query-parameterized.sql` です。
4. 整形設定を変更すると、旧出力と値一覧が消えます。チェック欄をオフにして再度「整形」を押すと、元の値を含む整形結果になります。元のSQLを「チェック」した結果は設定を変更しても残ります。
5. PostgreSQLで [existing-parameter.sql](existing-parameter.sql) を置換オンで整形すると、既存の `$1` があるため処理を停止します。理由が表示され、出力・コピー・ダウンロードは無効です。オフで整形すると `$1` は保持されます。

## 4. JOIN・UNION・INSERT INTO … SELECT

1. PostgreSQLで [insert-select-join-union.sql](insert-select-join-union.sql) を選びます。「チェック」は「対象範囲のチェック完了」を表示します。
2. 「標準」「大文字」で置換をオンにし、「整形」を押します。[期待結果](expected-insert-select-parameterized.sql) と比較します。`ON` の `c.enabled = 1` が残り、各 `WHERE` の値だけが `$1` と `$2` に置き換わります。「渡す値」の順は `東京`、`10` です。
3. 「縦に展開」に変えて再度「整形」を押します。`LEFT JOIN` の次に字下げした `ON` が表示され、`UNION ALL` は前後の `SELECT` と同じ階層になります。
4. 置換をオフにし、[union-order.sql](union-order.sql) を整形します。元のコメントが残り、3件の `SELECT` が順に表示されます。`UNION ALL` と `UNION` の表記は保持され、結合結果全体の `ORDER BY id DESC` が最終行になります。

## 5. エラーとファイル読み込み

| 入力・操作 | 確認する内容 |
| --- | --- |
| SQLiteで [syntax-error.sql](syntax-error.sql) をチェック、置換オフ・オンで整形 | SELECT項目を欠くエラーを表示。出力と保存は無効 |
| SQLiteで [incomplete-paren.sql](incomplete-paren.sql)、[incomplete-string.sql](incomplete-string.sql)、[incomplete-comment.sql](incomplete-comment.sql) を1件ずつチェック | 括弧、引用符、ブロックコメントの閉じ忘れをそれぞれ表示。位置を特定できる場合は行・列を表示 |
| SQLiteで [multiple-statements.sql](multiple-statements.sql) をチェック | 複数文として対象外を表示。文字列内のセミコロンは文の区切りに含めない |
| SQLiteで [utf8-bom-crlf.sql](utf8-bom-crlf.sql) を読み込んでチェック | BOM付きUTF-8の日本語が読める。CRLFを1改行とし、行頭タブを含めて `:id` を3行13列と表示。整形・保存するとUTF-8 BOMなし |
| 整形成功後に [blank.sql](blank.sql)、[invalid-utf8.sql](invalid-utf8.sql) を個別に選択し、ファイル選択のキャンセルも試す | 空ファイル・無効UTF-8はそれぞれ理由を表示。失敗・キャンセル前の入力と結果を保持 |
| エラー後に [format.sql](format.sql) を選び直して整形し、その後「クリア」 | 正常に再試行できる。クリアで入力・ファイル名・結果・診断・一覧が消え、DBと整形設定は残る |

## 6. 境界と画面

- 512 KiB制限を確認するときは、次のコマンドで2ファイルを作れます。上限ちょうどは読み込め、1バイト超過は理由を表示して直前の入力を残します。

  ```bash
  python3 - <<'PY'
  from pathlib import Path

  for size, name in [(512 * 1024, "limit.sql"), (512 * 1024 + 1, "over-limit.sql")]:
      start, end = b"SELECT 1; /*", b"*/"
      Path(name).write_bytes(start + b"x" * (size - len(start) - len(end)) + end)
  PY
  ```

- PC幅1280pxとスマートフォン幅390px・320pxで、ツール一覧の「SQLをチェックする」から開きます。入力、ボタン、一覧、保存操作へ移動でき、長いSQLや表の横スクロールが画面全体にはみ出さないことを確認します。
- DBの並びが MariaDB、MySQL、Oracle Database、PostgreSQL、SQL Server、SQLite の順か確認します。DBを切り替えると公式SQLリファレンスが切り替わります。リンクを押すと公式資料が別タブで開きます。
- ブラウザーの開発者ツールでネットワークを記録してチェックと置換オフ・オンの整形を試し、入力SQLと結果を送る通信が発生しないことを確認します。

## 7. 複数行・未完の条件・複数テーブル・副問い合わせ

DBを選び、「縦に展開」「2スペース」「大文字」に設定します。「値をパラメーター化」はオフにします。以下はMariaDB、MySQL、Oracle Database、PostgreSQL、SQL Server、SQLiteの6種類で同じ期待結果です。

1. 各入力ファイルを読み込み、「チェック」を押します。完結した対応文では「対象範囲のチェック完了」が表示されます。
2. 入力を変えず「整形」を押します。成功するものは出力全体を期待結果のファイルと照合します。整形結果を入力欄に貼り直して同じ設定で整形しても結果は同じです。
3. エラーや対象外の入力では、入力が残り、整形結果が表示されず、コピー・ダウンロードが無効になることを確認します。

| 入力 | チェック・整形で確認する内容 |
| --- | --- |
| [multiline-select.sql](multiline-select.sql) | 句の途中の改行が整理され、末尾のセミコロンがなくても成功します。大阪の文字列内の `;` と `--`、値の後ろにある行コメント、コメントの次の行の条件を保持します。[期待する出力](expected-multiline-select.sql) |
| [incomplete-where.sql](incomplete-where.sql) | `WHERE o.total >=` の右辺を欠くため、チェック・整形とも「エラー。式または値が必要です。」を表示します。 |
| [multi-table-join.sql](multi-table-join.sql) | 4テーブルを3回のJOINで結ぶ例です。JOINの順序、各ON条件、LEFT JOINの括弧付き条件とWHEREがそれぞれ元の位置に残ります。[期待する出力](expected-multi-table-join.sql) |
| [nested-select-in-exists.sql](nested-select-in-exists.sql) | 外側のSELECTのWHEREに `IN (SELECT …)`、その中に `EXISTS (SELECT …)` がある例です。SELECTは入れ子ごとに深くなり、閉じ括弧の字下げは対応する条件の段に戻ります。[期待する出力](expected-nested-select-in-exists.sql) |
| [select-list-subquery.sql](select-list-subquery.sql) | SELECTの項目に置くスカラー副問い合わせです。仕様014の対応範囲を外れるため、チェック・整形とも「この位置での副問い合わせは対象外です。」を1行14列に表示します。 |

[incomplete-before-order-by.sql](incomplete-before-order-by.sql) は式の右辺が欠けたまま次の行に `ORDER BY` がある例です。チェック・整形とも5行1列で「エラー。式または値が必要です。」と表示します。整形結果は表示されません。

アプリのディレクトリで `node --test tests/Unit/sql-tools.test.mjs` を実行すると、3つの成功例の期待出力、再整形、未完の条件と対象外の診断を6方言で確認できます。`ORDER BY` の前で式が欠ける例も構文エラーになることを確認できます。

## 8. 非再帰CTE付きのSELECT

「標準」「2スペース」「大文字」を選び、「値をパラメーター化」をオフにします。6方言で複数定義の入力を読み込んで「チェック」「整形」を押し、出力を比較します。

| 入力 | 期待する結果 |
| --- | --- |
| [with-multiple.sql](with-multiple.sql) | CTEが2つあり、先の定義を次の定義から参照します。各定義内が1段下がり、閉じ括弧とカンマの後で改行します。主SELECTのJOINとORDER BYを保持します。[期待する出力](expected-with-multiple.sql) |
| [with-references-postgresql.sql](with-references-postgresql.sql) | PostgreSQLを選びます。CTE内の `$1`・`$2`、主SELECTの `$3` を原文順に表示します。文字列とコメント内の `$8`・`$9` は一覧に載せません。値のパラメーター化をオンにして整形すると、オフにするよう表示します。 |
| [with-incomplete.sql](with-incomplete.sql) | 主SELECTの欠落を「エラー」と表示します。 |
| [with-recursive.sql](with-recursive.sql) | 再帰CTEを「対象外・判定不能」と表示します。 |

エラーや対象外の場合は入力が残り、コピー・保存が無効になります。「対応範囲の詳細」を開閉しても入力・設定・結果が変わらないことを確認します。
