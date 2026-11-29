{{-- SQLの入力・解析・出力はブラウザー内で扱う。 --}}
<x-layout title="SQL整形・チェック" active="sql-tools">
    <x-slot:head>
        @vite('resources/js/sql-tools.js')
    </x-slot:head>

    <header class="page-heading compact">
        <h1 class="tool-title">SQL整形・チェック</h1>
        <p class="lead">使うデータベースを選び、SQLを整形・チェックします。入力はこのブラウザー内で処理します。</p>
    </header>
    <x-ad-slot />
    <div class="json-tools sql-tools">
        <section class="panel" aria-labelledby="sql-input-title">
            <h2 id="sql-input-title">入力・操作</h2>
            <label for="sql-database">データベース</label>
            <select id="sql-database" aria-describedby="sql-database-help">
                <option value="">選択してください</option>
                <option value="mariadb" data-reference="https://mariadb.com/docs/server/reference/sql-statements">MariaDB</option>
                <option value="mysql" data-reference="https://dev.mysql.com/doc/refman/8.4/en/sql-statements.html" data-edition="8.4">MySQL</option>
                <option value="oracle" data-reference="https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/toc.htm" data-edition="19c">Oracle Database</option>
                <option value="postgresql" data-reference="https://www.postgresql.org/docs/current/sql-commands.html">PostgreSQL</option>
                <option value="sql-server" data-reference="https://learn.microsoft.com/en-us/sql/t-sql/language-reference">SQL Server</option>
                <option value="sqlite" data-reference="https://sqlite.org/lang.html">SQLite</option>
            </select>
            <p id="sql-database-help" class="field-help">使うデータベースを選んでください。</p>
            <a id="sql-database-reference" class="sql-database-reference field-help" target="_blank" rel="noopener noreferrer" hidden></a>
            <section class="sql-scope" aria-labelledby="sql-scope-title">
                <h3 id="sql-scope-title">対応するSQL</h3>
                <p>SQLは1文ずつ入力してください。SELECT・INSERT・UPDATE・DELETEの基本構文に対応します。</p>
                <details>
                    <summary>対応範囲の詳細</summary>
                    <p>INNER／LEFT／CROSS JOIN、UNION／UNION ALL、EXISTS・IN・FROM内の副問い合わせ、INSERT INTO … SELECTに対応します。</p>
                    <p>WITH句は、非再帰CTEを使うSELECTに対応します。再帰・入れ子・更新系のWITH文と、WITH文の値のパラメーター化は対象外です。</p>
                    <p>SELECT項目内の副問い合わせ、RIGHT／FULL JOIN、ウィンドウ関数、テーブル作成、複数文は対象外です。</p>
                    <p>構文チェックは対応範囲内で行い、データベースでの実行可否は確認しません。</p>
                </details>
            </section>
            <label class="button secondary json-file-picker">
                ファイルを選ぶ
                <input id="sql-file" type="file" accept=".sql" aria-label="SQLファイルを選ぶ" aria-describedby="sql-file-status" disabled>
            </label>
            <p id="sql-file-status" class="field-help" role="status">.sql、UTF-8、512 KiBまで。</p>
            <label for="sql-text">SQL</label>
            <textarea id="sql-text" spellcheck="false" wrap="off" aria-describedby="sql-input-status"></textarea>
            <p id="sql-input-status" class="field-help json-error" role="status" hidden></p>
            <fieldset class="sql-settings">
                <legend>整形の設定</legend>
                <div class="sql-settings-grid">
                    <div>
                        <label for="sql-style">整形スタイル</label>
                        <select id="sql-style"><option value="standard">標準</option><option value="vertical">縦に展開</option></select>
                    </div>
                    <div>
                        <label for="sql-indent">字下げ</label>
                        <select id="sql-indent"><option value="2">2スペース</option><option value="4">4スペース</option><option value="tab">タブ</option></select>
                    </div>
                    <div>
                        <label for="sql-keywords">キーワード</label>
                        <select id="sql-keywords"><option value="upper">大文字</option><option value="lower">小文字</option><option value="original">原文保持</option></select>
                    </div>
                </div>
                <label class="sql-parameterize-option">
                    <input id="sql-parameterize" type="checkbox">
                    値をパラメーター化
                </label>
            </fieldset>
            <div class="json-actions">
                <button type="button" class="button" id="sql-format" disabled>整形</button>
                <button type="button" class="button secondary" id="sql-check" disabled>チェック</button>
                <button type="button" class="button secondary" id="sql-clear" disabled>入力と結果をクリア</button>
            </div>
            <noscript><p>処理するにはJavaScriptを有効にしてください。</p></noscript>
        </section>
        <section class="panel" aria-labelledby="sql-result-title">
            <h2 id="sql-result-title">結果</h2>
            <p id="sql-status" role="status">処理を実行すると結果が表示されます。</p>
            <div id="sql-references" hidden>
                <h3 id="sql-reference-title">プレースホルダー</h3>
                <p id="sql-reference-summary"></p>
                <div class="json-table" tabindex="0" role="region" aria-labelledby="sql-reference-title">
                    <table><thead><tr><th scope="col">出現順</th><th scope="col">表記</th><th scope="col">行・列</th></tr></thead><tbody id="sql-reference-rows"></tbody></table>
                </div>
            </div>
            <div id="sql-bindings" hidden>
                <h3 id="sql-bindings-title">渡す値</h3>
                <div class="json-table" tabindex="0" role="region" aria-labelledby="sql-bindings-title">
                    <table><thead><tr><th scope="col">順番</th><th scope="col">表記</th><th scope="col">値</th><th scope="col">種類</th></tr></thead><tbody id="sql-binding-rows"></tbody></table>
                </div>
            </div>
            <div id="sql-output-panel" hidden>
                <h3 id="sql-output-title">整形結果</h3>
                <pre id="sql-output" tabindex="0" role="region" aria-labelledby="sql-output-title"></pre>
            </div>
            <div class="json-actions">
                <button type="button" class="button secondary" id="sql-copy" disabled>コピー</button>
                <button type="button" class="button secondary" id="sql-download" disabled>ダウンロード</button>
            </div>
            <p id="sql-action-status" class="field-help" role="status"></p>
        </section>
    </div>
    <x-ad-slot />
</x-layout>
