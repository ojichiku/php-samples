<x-layout title="DNS名前解決" active="dns-lookup">
    <x-slot:head>
        @vite('resources/js/dns-lookup.js')
    </x-slot:head>

    <div class="dns-lookup">
        <header class="page-heading compact">
            <h1 class="tool-title">DNS名前解決</h1>
            <p class="lead">ドメイン名のIPアドレスやDNSレコード、IPアドレスに登録された名前を調べます。</p>
        </header>
        <x-ad-slot />

        <form id="dns-form" method="post" action="{{ route('dns.query') }}" aria-describedby="dns-privacy">
            @csrf
            <label for="dns-operation">照会の種類</label>
            <select id="dns-operation" name="operation">
                <option value="forward">ドメインから調べる（正引き）</option>
                <option value="reverse">IPアドレスから調べる（逆引き）</option>
                <option value="records">DNSレコードをまとめて調べる</option>
                <option value="record">DNSレコードを1種類だけ調べる</option>
            </select>
            <div id="dns-type-group" hidden>
                <label for="dns-type">レコードの種類</label>
                <select id="dns-type" name="type" disabled>
                    <option value="CNAME">CNAME（別名の参照先）</option>
                    <option value="MX">MX（メールの配送先）</option>
                    <option value="TXT">TXT（設定の文字列）</option>
                    <option value="NS">NS（ネームサーバー）</option>
                    <option value="SOA">SOA（ゾーンの管理情報）</option>
                </select>
            </div>

            <label for="dns-target" id="dns-target-label">ドメイン名</label>
            <input id="dns-target" name="target" type="text" maxlength="254" autocapitalize="none" spellcheck="false"
                autocomplete="off" placeholder="例 example.com" aria-describedby="dns-hint dns-status" required>
            <p class="field-help" id="dns-hint">日本語ドメイン名はPunycode形式で入力してください。</p>
            <p class="field-help" id="dns-privacy">照会する名前と種別は、サーバーからGoogle Public DNSに送信します。</p>
            <button class="button" id="dns-submit" type="submit" disabled>照会する</button>
        </form>
        <noscript><p>照会するにはJavaScriptを有効にしてください。</p></noscript>
        <p id="dns-status" class="copy-status" role="status"></p>

        <section class="dns-result" id="dns-result" hidden aria-labelledby="dns-result-heading">
            <h2 id="dns-result-heading">照会結果</h2>
            <p id="dns-result-target"></p>
            <div id="dns-result-records"></div>
            <button class="button secondary" id="dns-copy" type="button" disabled>結果をコピー</button>
            <p id="dns-copy-status" class="copy-status" role="status"></p>
        </section>

        <x-ad-slot />
    </div>
</x-layout>
