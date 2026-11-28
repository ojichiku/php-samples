# Laravel Learning App

Laravelで小さな画面と入力処理を学ぶサンプルアプリです。
Hello World、名前を入力するフォーム、共通メニュー、サーバー版・ブラウザー版のパスワード生成、年間カレンダー、テキスト便利ツール集、日付・元号ツール、単位換算ツールを含みます。

## 必要なもの

- PHP 8.3以上と、`composer.lock`の依存要件を満たすPHP拡張
- Composer
- Node.js（使用する版は`.nvmrc`を参照）とnpm
- SQLiteを利用できるPHP環境

PHP拡張などの不足は、依存導入後に`composer check-platform-reqs`で確認できます。
DBや接続先を独自に用意せずに動かせるよう、`.env.example`はローカルのSQLiteを既定にしています。

## 初回セットアップ

このREADMEと同じ、`laravel/learning-app`フォルダーで実行します。
PHP・Composer・Node.js・npmを用意してから進めてください。
以下はPOSIX互換シェルでの例です。

```bash
composer install
cp .env.example .env
php artisan key:generate
php -r "file_exists('database/database.sqlite') || touch('database/database.sqlite');"
php artisan migrate --no-interaction
npm ci
npm run build
```

`.env`のコピーと鍵生成は初回だけです。
既存の設定や鍵を上書きしないでください。
各コマンドがエラーなく終了し、マイグレーションとビルドが完了したら起動へ進みます。

`composer install`と`npm ci`は、lockファイルに記録された依存ライブラリを取得します。
ネットワークへのアクセスが必要です。
npmのインストール時スクリプトは`.npmrc`で無効にしており、ビルドは`npm run build`で明示的に実行します。

## 起動して画面を開く

```bash
php artisan serve --host=127.0.0.1 --port=8000
```

| サンプル | URLパス | 確認すること |
| --- | --- | --- |
| ツール一覧・共通メニュー | `/` | 各ツールへ移動できる |
| パスワードの使い方 | `/password-generator` | 生成画面への案内がある |
| パスワード生成・コピー | `/password-generator/generate` | 文字数と文字種を指定して生成し、コピーできる |
| ブラウザー版パスワードの使い方 | `/password-generator-browser/guide` | 生成条件と使い方を確認できる |
| ブラウザー版パスワード生成・コピー | `/password-generator-browser` | ブラウザー内で複数件を生成し、コピーできる |
| テキスト便利ツール集 | `/text-tools` | 整形・置換・行整理・正規表現を使い、結果をコピー・保存できる |
| 日付・元号ツール | `/date-tools` | 西暦と元号の変換・対応表、日数・年齢計算ができる |
| 単位換算ツール | `/unit-converter` | 8分類の単位換算と、単位名・記号・関係の早見表を確認できる |
| 一般電卓 | `/general-calculator` | 式の計算、関数、値のメモリと過去の式の呼び戻しを試せる |
| URLエンコード・デコード | `/url-encoding` | URL部品とフォーム値をUTF-8でエンコード・デコードする |
| 年間カレンダー | `/calendar?year=2026` | 12か月・祝日・六曜と年・月切替・今日への移動 |
| ルートの直接応答 | `/hello` | Hello World!と表示される |
| Bladeの画面表示 | `/hello/view` | BladeでHello World!を表示する |
| 名前入力フォーム | `/learning/greeting` | 入力名を含む挨拶と、入力エラーを表示する |

例えば名前入力フォームは`http://127.0.0.1:8000/learning/greeting`で開きます。
終了は起動したターミナルで`Ctrl + C`です。

パスワードは8〜64文字で、選んだ文字種をそれぞれ最低1文字含めます。
生成結果のDB・ログ・Web Storageへの保存機能はなく、コピーは利用者の操作で行います。
連続した生成要求には毎分30回/IPの制限があります。

挨拶フォームの名前は必須・文字列・40文字以内です。
名前をDBへ保存する処理はありませんが、エラー時の再表示にセッションを使います。
ブラウザーの入力制限とLaravel側の入力検証を確認できます。

## テスト

アプリ内で次を実行します。

```bash
composer validate --strict
composer check-platform-reqs
php artisan test --compact
```

PHPUnitのテストではメモリ内SQLiteを使います。
ローカルのアプリ用DBとは別に実行します。
PHPやOSのバージョンによる結果は、各自の環境で確認してください。

### ブラウザーテスト（任意）

表データコンバーターのテストは `npm run test:browser:tabular-data-converter` で個別に実行できます。
[固定のCSV・TSV](tests/fixtures/tabular-data-converter/)で文字コード、入力エラー、Excel・ODSのダウンロードを確認します。


初回はPlaywright用Chromiumと、必要に応じてOSの共有ライブラリを用意します。
ダウンロードやOSへの変更を伴うため、実行内容を確認してから行ってください。

```bash
npm run browser:install
# OSライブラリ不足が報告された場合のみ実行
npm run browser:install-deps
npm run test:browser:check
```

アプリを起動したまま、別ターミナルの同じアプリフォルダーで実行します。

```bash
npm run test:browser
```

確認結果と画像は`test-results/browser/`へ出力され、Git管理から除外されます。
`test:browser:learning`で基礎サンプル、`test:browser:tools`でツール画面だけを確認することもできます。
違うポートで起動する場合は、`TEST_BASE_URL`へそのURLを指定します。

Chromiumが起動しない場合は、エラーに示された不足ライブラリと`npm run test:browser:check`の結果を確認してください。

## 主なファイル

| ファイル・フォルダー | 役割 |
| --- | --- |
| `routes/web.php` | 画面表示とPOSTのルート |
| `app/Http/Controllers/` | 入力の受け取り・画面への受け渡し |
| `app/Http/Requests/` | パスワード生成の入力検証 |
| `app/Services/` | パスワードの生成処理 |
| `resources/views/` | Bladeテンプレートと共通レイアウト |
| `tests/Feature/`・`tests/Unit/` | HTTP応答と生成処理のテスト |
| `tests/Browser/` | ブラウザーでの操作テスト |

ソース・テスト・lockファイルと、値を空にした`.env.example`を含みます。
実際の`.env`、DB、ログ、依存ライブラリ、ビルド済みファイルは含めません。

## ライセンス

サンプルはリポジトリルートの[MIT License](../../LICENSE)に従います。
依存ライブラリは各ライブラリのライセンスに従います。

## 年間カレンダー

1900〜2100年を表示します。日曜始まり、PCは横3か月・縦4段、1000px以下では1か月を表示します。当年は当月、他の年は1月から開き、前後の矢印や月選択で移動できます。西暦・元号の横には十二支を表示します。今日の日付は日本時間で表示し、今年の該当日には「今日」と枠を付けます。「今日」ボタンで今年に戻り当日まで移動します。カレンダーの最大横幅は1600px、日付は1.35rem、六曜・祝日は0.875remです。

祝日CSVは1955〜2027年。六曜の元データは1931-02-17〜2100-02-08。収録範囲外は未収録と明示します。改元年は2つの元号、未来年は現行元号での換算と表示。

[データの出典・ライセンスと更新方法](resources/calendar/README.md)を確認してください。祝日テキストの更新コマンドは取得済みCSVをローカル変換するもので、自動通信しません。六曜は参考表示で、全日を独立した暦と照合したものではありません。

```bash
php artisan test --compact --filter=Calendar
npm run test:browser:calendar
```

カレンダーの年・月切替はJavaScriptなしで動作します。予定の登録・保存機能はありません。

## ブラウザーでパスワード生成（既存を残して追加）

`/password-generator-browser`。8〜128文字・1〜100件、初期値16文字・1件。英小/大/数字/記号を選択し、選んだ文字種を最低1文字含めます。記号は半角ASCII記号32種すべて、基本10種、ハイフン/アンダースコア、直接入力から選択。直接入力はASCII記号だけを許可し重複を除きます。

外部ライブラリを追加せず、自作JS＋crypto.getRandomValuesでブラウザー内生成。uint32範囲の不完全な末尾を棄却して文字を抽選し、必須文字種を含まない候補を再生成します。生成・コピー時にリクエストを送りません。DB/ログ/Web Storageへ保存するコードなし。結果は改行区切りで1つのテキストエリアに全件表示し、折り返しと高さ自動調整で全文を表示します。全件コピーまたは必要な行の手動選択でコピーします。条件変更とpagehide/pageshowで結果を消しますが、メモリーからの完全消去を保証するものではありません。クリップボードは利用者のコピー操作で変更し、消去しません。

乱数APIなしでは生成ボタンを無効化。コピー不可時は手動選択を案内。専用ルートはno-store/no-referrer/noindex。広告が無効な場合はCSPでscript-src self/connect-src noneを指定します。広告有効の本番では外部の広告スクリプト・通信を許可し、form-action none等を維持します。既存の`/password-generator`とサーバー生成機能・テストは維持します。

```bash
npm run test:js
npm run test:browser:password-browser
```

ソースは`resources/js/browser-password-engine.js`（生成）、`browser-password.js`（画面操作）、`resources/views/tools/password-browser.blade.php`。ブラウザーテストは生成100件・記号制限・コピーと失敗時・非通信・Web Storageなし・乱数/JSなし・横幅4種を確認します。


## 任意の広告設定

初期状態では広告は無効です。実際の広告IDは含めていません。ツール一覧は説明後とカード一覧後の2枠、カレンダーと新旧パスワード説明は各1枠が対象です。表データコンバーターの広告枠はチェック結果の後に置きます。サーバー版の生成画面では広告などの第三者スクリプトを読み込みません。ブラウザー版の生成画面には見出し・注意書きの後と、生成ツール全体の後へ各1枠を置きます。ブラウザー版は`/password-generator-browser/guide`から使い方を確認でき、従来の生成URLも利用できます。

手動広告を使用する場合は、自分の管理画面の広告コードから`ADSENSE_CLIENT`と`ADSENSE_SLOT`を設定し、本番環境で`ADSENSE_ENABLED=true`にします。実広告は`APP_ENV=production`のときだけ読み込みます。自動広告の有効/無効と掲載ルールは自分のサイトに合わせて管理画面で確認してください。設定キャッシュを使用している環境では設定変更後に更新してください。

ローカルは`ADSENSE_PREVIEW=true php artisan serve --host=127.0.0.1 --port=8000`で通信しない仮枠を表示できます。このサーバーに対して`node tests/Browser/advertising-flow.cjs`を実行すると320/375/768/1280px幅で配置順、横はみ出し、印刷時の非表示、生成画面の除外を確認します。ローカルの仮枠は実広告の高さ・配信を再現するものではありません。

コードの設置は広告の配信や収益を保証しません。公開時には掲載内容、操作との干渉、ads.txt、プライバシー表示などを確認してください。


## テキスト便利ツール集

`/text-tools`で、文章の整形・置換・行整理・正規表現の確認ができます。

| 用途 | 主な操作 |
| --- | --- |
| テキスト整形 | 文章の空白や改行を整える |
| 置換・文字変換 | 語句の置換や文字の変換 |
| 行の整理 | 重複行の削除など、一覧の整理 |
| 正規表現 | 候補作成・一致確認・サンプル生成 |

結果はコピーするか、UTF-8のテキストファイルとして端末へ保存できます。
入力は10万文字、結果は100万文字まで（改行を含むコードポイント数）。上限を超えた場合は切り捨てずに中止し、入力を残します。

処理はブラウザー内で行い、アプリは入力・結果をサーバーやWeb Storageへ保存・送信しません。
ただし、広告・解析を有効にすると外部通信が発生するため、ページ全体の非通信や機密入力の安全性は保証しません。

```bash
npm run test:js
php artisan test --compact --filter=TextTools
# アプリ起動後、別ターミナルで実行
npm run test:browser:text-tools
```

[操作・保存の詳細、正規表現の制限、広告・解析設定](TEXT_TOOLS.md)を参照してください。

## ブラウザー版生成画面の広告

説明・注意書き後と生成ツール全体の後に各1枠。生成・コピー処理自身に送信処理は追加せず、解析も追加しません。ただし第三者スクリプトを同じページで実行するため、ページ全体の非通信や生成値の隔離を保証しません。広告有効時に厳しいscript/connect制限を解除する条件をテストし、無効/不正設定時は元のCSPを維持します。

## 日付・元号ツール

`/date-tools`で西暦⇔元号、元号対応表、日数差・何日後/前、年齢を調べられます。1873〜2100年に対応し、表は一度に50年分まで表示します。年だけの改元年は両方の元号と期間を表示し、未来年は現在の令和が続く場合の換算と明示します。

計算はブラウザー内で行い、アプリは入力・結果をサーバーやWeb Storageへ送信・保存しません。広告を有効にすると第三者コードの通信が発生するため、ページ全体の非通信とは区別してください。初期設定の広告は無効、解析の追加はありません。

```bash
npm run test:js
php artisan test --compact --filter=DateTools
# アプリ起動後、別ターミナルで実行
npm run test:browser:date-tools
```

計算は`resources/js/date-tools-engine.js`、画面操作は`resources/js/date-tools.js`、表示は`resources/views/tools/date-tools.blade.php`です。元号の改元日は[国立天文台の資料](https://eco.mtk.nao.ac.jp/koyomi/wiki/CEF2BBCB2FB8B5B9E6.html)、太陽暦の開始は[国立国会図書館の解説](https://www.ndl.go.jp/koyomi/chapter1/s2.html)を参照しています。

## パスワード生成の画面構成

通常版は `/password-generator/generate`、JavaScript版は `/password-generator-browser` で、説明・条件・結果をそれぞれ1ページにまとめています。メニューは「パスワード生成」と「パスワード生成（JS版）」です。旧説明URLは各入力URLへ302転送します。PC・スマートフォンとも最大760pxの縦1列で、両版の操作/使い方領域の前後に広告2枠を配置。通常版は生成POSTの応答にも広告コードを出せます。生成方式や保存機能は変更していません。同じページの第三者スクリプトから生成値を隔離する構成ではありません。ローカル確認は `ADSENSE_PREVIEW=true` を指定し、実広告を取得しない仮枠を使用できます。


## 単位換算ツール

`/unit-converter` で長さ・重さ・容量/体積・面積・温度・速さ・時間・エネルギーを換算できます。単位名と記号、基準単位との関係を同じページの早見表で確認できます。米国/英国ガロンは別の選択肢、カロリーは熱化学カロリーです。

半角の数値を入力し、元/先の単位を選んで「換算」を押します。小数9桁・有効数字15桁・絶対値1兆以下が対象で、温度以外は0以上、温度は絶対零度以上です。結果は最大12桁の有効数字で、丸めた値には≈を付けます。「単位の入れ替え」は入力数値を維持します。

計算とコピーはブラウザー内で行い、入力/結果をサーバーやWeb Storageへ送信・保存しません。第三者広告を有効にしたページ全体の非通信や機密入力の安全性を保証するものではありません。

```bash
npm run test:js
php artisan test --compact --filter=UnitConverter
# 広告仮枠付きでアプリを起動後
npm run test:browser:unit-converter
```

計算処理は `resources/js/unit-converter-engine.js`、操作は `resources/js/unit-converter.js`、画面は `resources/views/tools/unit-converter.blade.php` です。BigIntによる分数で途中計算し、表示時に丸めます。ブラウザーテストは4幅で換算・コピー/失敗時代替・入力エラー・離脱時消去・操作中要求なしを確認し、画像を生成しません。公開先への試験は `ALLOW_REMOTE_TESTS=1` と `TEST_BASE_URL` を明示した場合だけ実行します。

## 時間ツール

`/time-tools` は世界時計・ストップウォッチ・タイマー・日時の差を計算の4タブです。世界時計は50都市＋UTCの検索、アナログ表示切替、主要12都市の時差だけの早見表に対応します。区間名付き計測、1回タイマーと手動の集中/休憩切替、東京の日時差計算も利用できます。入力はブラウザー内で処理し、アプリは送信・保存しません。タブを閉じると状態は失われ、端末スリープ中の通知は保証しません。

`npm run build`、`php artisan test --compact --filter=TimeTools`、ローカルサーバー起動後の `npm run test:browser:time-tools` で確認できます。ブラウザー試験は外部要求を遮断しJSONだけを保存します。

## 日常計算ツール

`/calculation-tools` で割合、割引、増減率、均等割り・支払い単位つき割り勘、2商品の単価比較ができます。入力はブラウザー内で処理します。

`npm run build`、`php artisan test --compact --filter=CalculationTools`、8003番で広告仮枠を有効にしたローカルサーバーを起動して `npm run test:browser:calculation-tools` で確認できます。

## 表データコンバーター

共通メニューの「表データ変換」またはツール一覧から `/tabular-data-converter` を開きます。
CSV・TSVを選び、入力形式と文字コードを確認して「ファイルをチェック」を押します。
正常なら先頭100データ行をプレビューし、Excel（.xlsx）またはOpenOffice Calc（.ods）形式でダウンロードできます。
ファイルはブラウザー内で処理します。商品コードの先頭ゼロや日付に見える値も文字列として保存します。

入力は最大5,000データ行、100列、5 MiBです。
LaravelのルートとBladeが画面を表示し、`resources/js/tabular-data-parser.js` が解析・点検を、`resources/js/tabular-data-spreadsheet.js` が出力を担当します。
`npm run build`、`npm run test:js`、`php artisan test --compact` で確認できます。

## Excel・ODSからCSVへ

`/excel-to-csv` は、Excel（.xlsx）またはODS（.ods）1ファイルの各シートをCSVに変換し、ZIPで保存します。ファイル選択から保存までの処理はブラウザー内で行います。

読み取りは [SheetJS CE](https://docs.sheetjs.com/)、Shift_JIS出力は [encoding-japanese](https://github.com/polygonplanet/encoding.js) を使います。数式セルは保存済みの計算結果を使い、それがない場合はシート名とセル位置を示して出力を止めます。

[固定テストデータと確認手順](tests/fixtures/excel-to-csv/確認手順.txt)には正常な120件のExcel、ODS、未計算数式と破損ファイル、比較用CSVがあります。Laravelをローカルで起動してから `npm run test:browser:excel-to-csv` で確認できます。

## JSONチェック・ファイル変換

`/json-tools` はJSONの構文チェック・整形・圧縮、JSON Schema Draft 2020-12のひな形生成・定義チェック・データ照合、JSONL整形、平坦なJSON配列のCSV変換をブラウザー内で実行します。CSVはUTF-8（BOMなし）で、見出しと全項目を二重引用符で囲みます。

[日本語入りのテストファイルと確認手順](tests/fixtures/json-tools/確認手順.txt)を使えます。ローカルサーバー起動後は `npm run test:browser:json-tools` でも動作を確認できます。

## YAMLチェック・JSON変換

YAMLの構文チェック、コメントを保つ整形、YAMLとJSONの相互変換をブラウザー内で行います。YAML出力では半角スペース2個または4個を選べます。

[手順と確認用ファイル](tests/fixtures/yaml-tools/確認手順.txt)で、正常系と構文・文字コード・精度のエラーを試せます。ローカルサーバー起動後は `npm run test:browser:yaml-tools` でも確認できます。

## 一般電卓

`/general-calculator` で式を入力するか、画面のキーで計算します。`0.1+0.2-0.3` は `0`、`200*(1+10%)` は `220` と表示されます。関数欄では度・ラジアン、三角関数、常用対数、自然対数を使えます。

メモリは結果を1件保存し、計算履歴は成功した式を最大20件記録します。どちらもブラウザー内で保持し、再読み込みすると消えます。四則演算は `resources/js/general-calculator-engine.js` で分数のまま計算し、表示するときに有効12桁へ丸めます。実行例は `npm run test:js`、起動後の画面操作は `npm run test:browser:general-calculator` で確認できます。

## URLエンコード・デコード

`/url-encoding` で形式を選び、パス1区間やクエリのキー・値を1件入力します。URL部品では空白が `%20`、フォーム値では `+` になり、どちらも入力中のプラス記号は `%2B` になります。入力欄の下にあるエンコードかデコードを押し、結果をコピーできます。変換処理はブラウザーで実行し、入力値を送信・保存しません。

変換処理は `resources/js/url-encoding-engine.js` にあります。`npm run test:js`、広告仮枠付きで起動後の `npm run test:browser:url-encoding`、[手動テスト](tests/fixtures/url-encoding/README.md)で確認できます。

## 基数・文字コードと改行・色コードの変換

| 画面 | 確認例 |
| --- | --- |
| `/radix-converter` | 10進数の `255` を16進数の `FF` に変換。整数を2〜36進の間で変換できます。 |
| `/character-encoding` | UTF-8とCP932、LFとCRLFを指定して別ファイルへ保存。CP932で保持できない文字は位置を表示し、候補がそろう場合は置換内容を確認して保存できます。[確認手順](tests/fixtures/character-encoding/README.md) |
| `/color-code` | `#369` を `#336699` と `rgb(51, 102, 153)` に変換し、色見本を確認します。 |
| `/unix-time-converter` | ログなどのUnix時刻を秒・ミリ秒で入力し、UTCと日本時間を表示。日時からUnix時刻への変換もできます。 |

3画面の変換処理はブラウザー内で動きます。ローカルサーバーを広告仮枠付きで起動すると、`npm run test:browser:conversion-tools` で操作と結果を確認できます。
