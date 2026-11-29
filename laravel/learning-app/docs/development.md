# ソースとテスト

[READMEへ戻る](../README.md)

## 主なファイル

| ファイル・フォルダー | 役割 |
| --- | --- |
| [routes/web.php](../routes/web.php) | 画面表示とPOSTのルート |
| [app/Http/Controllers/](../app/Http/Controllers/) | リクエストの入力と画面への受け渡し |
| [app/Http/Requests/](../app/Http/Requests/) | パスワード生成の入力検証 |
| [app/Services/](../app/Services/) | サーバー版パスワードの生成処理 |
| [resources/views/](../resources/views/) | Bladeテンプレートと共通レイアウト |
| [resources/js/](../resources/js/) | ブラウザーでの入力検証、計算・変換、画面操作 |
| [tests/Feature/](../tests/Feature/)・[tests/Unit/](../tests/Unit/) | HTTP応答、PHPとJavaScriptのテスト |
| [tests/Browser/](../tests/Browser/) | ブラウザーでの操作テスト |

挨拶フォームの名前は必須の文字列で、40文字以内です。名前はDBへ保存せず、エラー時の再表示にセッションを使います。画面の入力制限とLaravel側の入力検証を比較できます。

ブラウザー版のパスワード生成は [browser-password-engine.js](../resources/js/browser-password-engine.js)、画面操作は [browser-password.js](../resources/js/browser-password.js) にあります。`crypto.getRandomValues` で乱数を得て、偏りが出る範囲の末尾を棄却し、必須文字種がそろうまで候補を再生成します。表示結果の消去で、メモリーからの完全消去を保証するものではありません。

単位換算と一般電卓は、途中の計算を分数で行い、結果を表示するときに丸めます。表データコンバーターは [tabular-data-parser.js](../resources/js/tabular-data-parser.js) が解析・点検を、[tabular-data-spreadsheet.js](../resources/js/tabular-data-spreadsheet.js) が出力を担当します。Unix時刻変換は [unix-time-converter-engine.js](../resources/js/unix-time-converter-engine.js) が変換、[unix-time-converter.js](../resources/js/unix-time-converter.js) が画面操作を担当します。

ソース・テスト・lockファイルと汎用の `.env.example` を含みます。実際の `.env`、DB、ログ、依存ライブラリ、ビルド済みファイルは含めません。PHPDoc・JSDocは [コメント記述規約](../CODING_RULES.md) を参照してください。

ツール一覧の用途検索と検索語の復元は [tool-catalog.js](../resources/js/tool-catalog.js) が担当します。共通レイアウトはブランドとフッターから一覧へ案内し、[tool-guides.php](../config/tool-guides.php) に登録された公開記事を操作結果の後に表示します。従来の共通メニューは [変更前のBlade](https://github.com/ojichiku/php-samples/blob/a13c9ddc4b6124524bb5033247b5eead7873c276/laravel/learning-app/resources/views/components/layout.blade.php) で確認できます。

## PHPとJavaScriptのテスト

[初回セットアップ](../README.md#初回セットアップ)後、`laravel/learning-app` で実行します。

```bash
composer validate --strict
composer check-platform-reqs
php artisan test --compact
npm run test:js
```

PHPUnitはアプリ用DBと別のメモリ内SQLiteを使います。絞り込むには `php artisan test --compact --filter=Calendar` のように `--filter` を指定します。`DateTools`、`TimeTools`、`TextTools`、`UnitConverter`、`CalculationTools`、`AdvertisingTest` なども指定できます。

## ブラウザーテスト（任意）

初回はPlaywright用Chromiumと、必要に応じてOSの共有ライブラリを用意します。ダウンロードやOSへの変更を伴います。

```bash
npm run browser:install
# OSライブラリ不足が報告された場合のみ実行
npm run browser:install-deps
npm run test:browser:check
```

デフォルトと異なるポートが前提のテストもあるため、起動中のアプリのURLを `TEST_BASE_URL` でそろえます。最初のターミナルで広告仮枠付きのアプリを起動します。

```bash
ADSENSE_PREVIEW=true php artisan serve --host=127.0.0.1 --port=8000
```

別のターミナルの同じアプリフォルダーで実行します。

```bash
TEST_BASE_URL=http://127.0.0.1:8000 npm run test:browser
```

確認結果は `test-results/browser/` に出力され、Git管理から除外されます。画像の有無はテストによって異なります。Chromiumが起動しない場合は、エラーに示された不足ライブラリと `npm run test:browser:check` の結果を確認してください。

### 機能別のスクリプト

`npm run` の後に下表のスクリプト名を続けます。広告仮枠を確認するスクリプトもあるため、上と同じ起動方法を使います。

| 確認対象 | スクリプト |
| --- | --- |
| 基礎サンプル、一覧と共通メニュー | `test:browser:learning`、`test:browser:tools` |
| ブラウザー版パスワード生成 | `test:browser:password-browser` |
| テキスト便利ツール集 | `test:browser:text-tools` |
| 年間カレンダー、日付・元号、時間 | `test:browser:calendar`、`test:browser:date-tools`、`test:browser:time-tools` |
| 単位換算、日常計算、一般電卓 | `test:browser:unit-converter`、`test:browser:calculation-tools`、`test:browser:general-calculator` |
| 表データ、Excel・ODSからCSV | `test:browser:tabular-data-converter`、`test:browser:excel-to-csv` |
| JSON、YAML | `test:browser:json-tools`、`test:browser:yaml-tools` |
| SQL整形・チェック、DNS名前解決 | `test:browser:sql-tools`、`test:browser:dns-lookup` |
| URLエンコード・デコード | `test:browser:url-encoding` |
| 基数、文字コード・改行、色コード、Unix時刻 | `test:browser:conversion-tools` |

単位換算や変換4ツールなど、ローカル以外への検証を制限するスクリプトでは、公開先を対象にする場合に `ALLOW_REMOTE_TESTS=1` と `TEST_BASE_URL` を明示します。

## テストデータと確認手順

| 対象 | データ・手順 |
| --- | --- |
| 表データコンバーター | [文字コードや列数エラーを含むCSV・TSV](../tests/fixtures/tabular-data-converter/) |
| Excel・ODSからCSV | [正常・未計算数式・破損ファイルと比較用CSV](../tests/fixtures/excel-to-csv/確認手順.txt) |
| JSON | [日本語・JSONL・スキーマなどの確認手順](../tests/fixtures/json-tools/確認手順.txt) |
| YAML | [整形、相互変換、構文・文字コード・精度エラーの確認手順](../tests/fixtures/yaml-tools/確認手順.txt) |
| SQL整形・チェック | [手動テストと期待出力](../tests/fixtures/sql-tools/README.md) |
| URLエンコード・デコード | [手動テスト](../tests/fixtures/url-encoding/README.md) |
| 基数変換 | [手動テスト](../tests/fixtures/radix-converter/README.md) |
| 文字コード・改行変換 | [データと確認手順](../tests/fixtures/character-encoding/README.md) |
| 年間カレンダー | [祝日・六曜データの出典と更新方法](../resources/calendar/README.md) |
