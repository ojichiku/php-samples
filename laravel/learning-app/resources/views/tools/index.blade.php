{{-- 公開ツールへのリンクを並べる共通入口。Route名を使ってURLを作る。 --}}
<x-layout title="ツール一覧">
    <div class="catalog-title">
        <h1>サンプルツール集</h1>
    </div>
    <section class="catalog-search" aria-labelledby="catalog-search-heading" data-catalog-controls hidden>
        <h2 id="catalog-search-heading">用途からツールを探す</h2>
        <div class="catalog-fields">
            <label for="catalog-purpose">用途
                <select id="catalog-purpose">
                    <option value="">すべての用途</option>
                    <option value="text-files">文字・ファイル</option>
                    <option value="data-web">データ・Web</option>
                    <option value="calculation">計算・換算</option>
                    <option value="date-time">日付・時間</option>
                    <option value="passwords">パスワード</option>
                </select>
            </label>
            <label for="catalog-name">名前・やりたいことで探す
                <input id="catalog-name" type="search" placeholder="例：改行、タイマー" autocomplete="off">
            </label>
        </div>
    </section>
    <x-ad-slot />
    <section aria-labelledby="tools-heading">
        <div class="section-heading">
            <h2 id="tools-heading">ツールを選ぶ</h2>
            <div class="catalog-results">
                <span class="muted" id="catalog-count" role="status" aria-atomic="true">20個のツールが利用できます</span>
                <button class="button secondary" id="catalog-reset" type="button" hidden>絞り込みを解除</button>
            </div>
        </div>
        <p id="catalog-empty" hidden>用途を変えるか、検索する文字を短くしてください。</p>
        <div class="tool-grid">
            <article class="tool-card available" data-purpose="passwords" data-menu="パスワード生成">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">Aa</span><span class="badge">利用できます</span></div>
                <h3>パスワード生成</h3>
                <p>文字数と使う文字を選んで、パスワードを生成します。生成した値をコピーできます。</p>
                <a class="button" href="{{ route('password.form') }}">開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="date-time" data-menu="年間カレンダー" data-keywords="祝日|六曜">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">31</span><span class="badge">利用できます</span></div>
                <h3>年間カレンダー</h3>
                <p>一年分の日付・祝日・六曜を確認できます。過去や未来の年へ切り替えられます。</p>
                <a class="button" href="{{ route('calendar') }}">カレンダーを開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="passwords" data-menu="パスワード生成（JS版）">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">Aa+</span><span class="badge">利用できます</span></div>
                <h3>パスワード生成（JavaScript版）</h3>
                <p>この端末で複数のパスワードを生成します。利用できる記号の直接入力やプリセットを選べます。</p>
                <a class="button" href="{{ route('password.browser') }}">開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="text-files" data-menu="テキストツール">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">T</span><span class="badge">利用できます</span></div>
                <h3>テキスト便利ツール集</h3>
                <p>文字数・整形・置換・行整理・文字変換と、正規表現の一致確認・サンプル生成ができます。</p>
                <a class="button" href="{{ route('text.tools') }}">テキストツールを開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="date-time" data-menu="日付・元号" data-keywords="年齢|日数">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">元</span><span class="badge">利用できます</span></div>
                <h3>日付・元号ツール</h3>
                <p>西暦と元号の変換・対応表、日数や年齢の計算ができます。</p>
                <a class="button" href="{{ route('date.tools') }}">日付・元号を調べる <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="calculation" data-menu="単位換算">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">↔</span><span class="badge">利用できます</span></div>
                <h3>単位換算ツール</h3>
                <p>長さ・重さ・容量・面積・温度・速さ・時間・エネルギーを換算し、単位の早見表を確認できます。</p>
                <a class="button" href="{{ route('unit.converter') }}">単位を換算する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="date-time" data-menu="時間ツール" data-keywords="世界時計|タイマー|ストップウォッチ">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">時</span><span class="badge">利用できます</span></div>
                <h3>時間ツール</h3>
                <p>世界時計・ストップウォッチ・タイマー・日時の差の計算を使えます。</p>
                <a class="button" href="{{ route('time.tools') }}">時間ツールを開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="calculation" data-menu="日常計算" data-keywords="割り勘|割引|単価比較">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">%</span><span class="badge">利用できます</span></div>
                <h3>日常計算ツール</h3>
                <p>割合・割引・増減率・割り勘・単価比較ができます。</p>
                <a class="button" href="{{ route('calculation.tools') }}">日常計算ツールを開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="text-files" data-menu="表データ変換" data-keywords="TSV|CSVからExcel">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">表</span><span class="badge">利用できます</span></div>
                <h3>表データコンバーター</h3>
                <p>CSV・TSVの列や文字を点検して、Excel・OpenOffice Calc用のファイルに変換できます。</p>
                <a class="button" href="{{ route('tabular.converter') }}">表データを変換する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="text-files" data-menu="表をCSVに変換" data-keywords="ExcelからCSV|ODSからCSV">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">CSV</span><span class="badge">利用できます</span></div>
                <h3>Excel・ODSからCSVへ</h3>
                <p>シートごとにCSVへ変換し、ZIPでまとめて保存できます。</p>
                <a class="button" href="{{ route('excel.csv') }}">表をCSVに変換 <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="data-web" data-menu="JSONチェック">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">{ }</span><span class="badge">利用できます</span></div>
                <h3>JSONチェック・ファイル変換</h3>
                <p>JSONの点検、整形、スキーマ検証やCSV変換ができます。</p>
                <a class="button" href="{{ route('json.tools') }}">JSONをチェックする <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="data-web" data-menu="YAMLチェック">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">Y</span><span class="badge">公開中</span></div>
                <h3>YAMLチェック・JSON変換</h3>
                <p>コメントを保ってYAMLを整形し、JSONと相互に変換します。</p>
                <a class="button" href="{{ route('yaml.tools') }}">YAMLをチェックする <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="calculation" data-menu="一般電卓">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">＝</span><span class="badge">利用できます</span></div>
                <h3>一般電卓</h3>
                <p>式を入力して四則演算や関数を計算し、過去の式を呼び戻して編集できます。</p>
                <a class="button" href="{{ route('general.calculator') }}">一般電卓を開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="data-web" data-menu="SQLチェック" data-keywords="SQL整形|WHERE">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">SQL</span><span class="badge">利用できます</span></div>
                <h3>SQL整形・チェック</h3>
                <p>使うデータベースを選んで、SQLを整形・チェックし、WHERE句の比較値を取り出します。</p>
                <a class="button" href="{{ route('sql.tools') }}">SQLをチェックする <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="data-web" data-menu="URL変換">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">%</span><span class="badge">利用できます</span></div>
                <h3>URLエンコード・デコード</h3>
                <p>URLのパスやクエリ、フォーム用の値をUTF-8で変換できます。</p>
                <a class="button" href="{{ route('url.encoding') }}">URLを変換する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="calculation" data-menu="基数変換" data-keywords="2進数|16進数">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">16</span><span class="badge">利用できます</span></div>
                <h3>基数変換</h3>
                <p>整数を2進・8進・10進・16進などの間で変換します。</p>
                <a class="button" href="{{ route('radix.converter') }}">基数を変換する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="text-files" data-menu="文字コード・改行" data-keywords="UTF-8|CP932|CRLF">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">文</span><span class="badge">利用できます</span></div>
                <h3>文字コード・改行変換</h3>
                <p>テキストファイルの文字コードと改行を変えて保存します。</p>
                <a class="button" href="{{ route('character.encoding') }}">文字コード・改行を変換する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="data-web" data-menu="色コード変換" data-keywords="HEX|RGB">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">#</span><span class="badge">利用できます</span></div>
                <h3>色コード変換</h3>
                <p>色見本を確認しながらHEXとRGBを相互に変換します。</p>
                <a class="button" href="{{ route('color.code') }}">色コードを変換する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="date-time" data-menu="Unix時刻変換" data-keywords="タイムスタンプ|UTC|ミリ秒">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">UTC</span><span class="badge">利用できます</span></div>
                <h3>Unix時刻変換</h3>
                <p>Unix時刻の秒・ミリ秒と、UTC・日本時間の日時を相互に変換します。</p>
                <a class="button" href="{{ route('unix.time.converter') }}">Unix時刻を変換する <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card available" data-purpose="data-web" data-menu="DNS名前解決" data-keywords="DNS|正引き|逆引き|DNSレコード|A|AAAA|PTR|CNAME|MX|TXT|NS|SOA">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">DNS</span><span class="badge">利用できます</span></div>
                <h3>DNS名前解決</h3>
                <p>ドメイン名のIPアドレスやDNSレコード、IPアドレスの名前を確認します。</p>
                <a class="button" href="{{ route('dns.lookup') }}">DNS名前解決を開く <span aria-hidden="true">→</span></a>
            </article>
            <article class="tool-card upcoming">
                <div class="card-top"><span class="tool-icon" aria-hidden="true">◎</span><span class="badge neutral">準備中</span></div>
                <h3>所有者用メニュー</h3>
                <p>所有者だけがログインして使う管理機能を準備しています。一般向けの登録はありません。</p>
                <p class="card-note">まだ利用できません</p>
            </article>
        </div>
    </section>
    <x-ad-slot />
</x-layout>
