# Laravel Learning App

Laravelで画面表示と入力処理を学ぶサンプルです。Hello Worldや名前入力フォームのほか、パスワード生成、日付・時間、計算、データ変換などのツールを使えます。

## 画面とコードの見比べ方

入力欄や操作ボタン、結果の表示場所を見つけやすいように、白い背景に青いリンクを使ったシンプルなデザインにしています。
ツール一覧で用途を「日付・時間」にし、検索欄に「UTC」と入力すると、「Unix時刻変換」の1件に絞り込めます。
画面に表示する項目は[一覧のBladeテンプレート](resources/views/tools/index.blade.php)、検索条件に合う項目を選ぶ処理は[一覧のJavaScript](resources/js/tool-catalog.js)で確認できます。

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
if [ ! -f .env ]; then
    cp .env.example .env
    php artisan key:generate
fi
php -r "file_exists('database/database.sqlite') || touch('database/database.sqlite');"
php artisan migrate --no-interaction
npm ci
npm run build
```

`.env`のコピーと鍵生成は初回だけです。
既存の `.env` がある場合はコピーと鍵生成を省略します。マイグレーション前に、その設定が意図したデータベースを指していることを確認してください。
各コマンドがエラーなく終了し、マイグレーションとビルドが完了したら起動へ進みます。

`composer install`と`npm ci`は、lockファイルに記録された依存ライブラリを取得します。
ネットワークへのアクセスが必要です。
npmのインストール時スクリプトは`.npmrc`で無効にしており、ビルドは`npm run build`で明示的に実行します。

## 起動して画面を開く

```bash
php artisan serve --host=127.0.0.1 --port=8000
```

| 画面 | URL |
| --- | --- |
| ツール一覧 | [http://127.0.0.1:8000/](http://127.0.0.1:8000/) |
| Hello World（直接応答） | [http://127.0.0.1:8000/hello](http://127.0.0.1:8000/hello) |
| Hello World（Blade） | [http://127.0.0.1:8000/hello/view](http://127.0.0.1:8000/hello/view) |
| 名前入力フォーム | [http://127.0.0.1:8000/learning/greeting](http://127.0.0.1:8000/learning/greeting) |

終了はサーバーを起動したターミナルで `Ctrl + C` です。

## 詳細資料

- [ツール一覧と使い方](docs/tools.md)
- [ソースとテスト](docs/development.md)
- [広告・アクセス解析](docs/configuration.md)

## ライセンス

サンプルはリポジトリルートの[MIT License](../../LICENSE)に従います。
依存ライブラリは各ライブラリのライセンスに従います。
