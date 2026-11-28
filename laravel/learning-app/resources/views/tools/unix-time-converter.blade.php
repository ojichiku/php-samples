{{-- UTC・日本時間への変換とコピーはブラウザーで行う。 --}}
<x-layout title="Unix時刻変換" active="unix-time-converter">
    <x-slot:head>
        @vite('resources/js/unix-time-converter.js')
    </x-slot:head>

    <div class="unix-time-converter">
        <header class="page-heading compact">
            <x-tool-back-link />
            <h1 class="tool-title">Unix時刻変換</h1>
            <p class="lead">Unix時刻と、UTC・日本時間の日時を相互に変換します。</p>
        </header>
        <x-ad-slot />

        <section class="unix-fields" aria-label="Unix時刻変換の入力と結果">
            <label for="unix-direction">変換方向</label>
            <select id="unix-direction">
                <option value="timestamp">Unix時刻 → 日時</option>
                <option value="datetime">日時 → Unix時刻</option>
            </select>

            <div class="unix-direction-fields" data-unix-mode="timestamp">
                <label for="unix-unit">入力単位</label>
                <select id="unix-unit">
                    <option value="seconds">秒</option>
                    <option value="milliseconds">ミリ秒</option>
                </select>

                <label for="unix-timestamp">Unix時刻</label>
                <input id="unix-timestamp" type="text" spellcheck="false" autocomplete="off" aria-describedby="unix-timestamp-hint unix-timestamp-error">
                <p id="unix-timestamp-hint" class="field-help">秒は小数点以下3桁まで。ミリ秒は整数。負の値も入力できます。</p>
                <p id="unix-timestamp-error" class="unix-error" role="alert" hidden></p>

                @foreach (['utc' => 'UTC', 'jst' => '日本時間'] as $key => $label)
                    <h2 id="unix-{{ $key }}-label">{{ $label }}{{ $key === 'jst' ? '（UTC+09:00）' : '' }}</h2>
                    <pre id="unix-{{ $key }}-result" tabindex="-1" role="region" aria-labelledby="unix-{{ $key }}-label" data-unix-result="{{ $key }}"></pre>
                    <button class="button secondary" type="button" aria-controls="unix-{{ $key }}-result" data-unix-copy disabled>{{ $label }}をコピー</button>
                @endforeach
            </div>

            <div class="unix-direction-fields" data-unix-mode="datetime" hidden>
                <label for="unix-timezone">入力のタイムゾーン</label>
                <select id="unix-timezone">
                    <option value="jst">日本時間（UTC+09:00）</option>
                    <option value="utc">UTC</option>
                </select>

                <label for="unix-datetime">日時</label>
                <input id="unix-datetime" type="text" spellcheck="false" autocomplete="off" aria-describedby="unix-datetime-hint unix-datetime-error">
                <p id="unix-datetime-hint" class="field-help">書式 YYYY-MM-DD HH:mm:ss。ミリ秒を含む例 2024-02-29 00:00:00.010</p>
                <p id="unix-datetime-error" class="unix-error" role="alert" hidden></p>

                @foreach (['seconds' => '秒', 'milliseconds' => 'ミリ秒'] as $key => $label)
                    <h2 id="unix-{{ $key }}-label">{{ $label }}</h2>
                    <pre id="unix-{{ $key }}-result" tabindex="-1" role="region" aria-labelledby="unix-{{ $key }}-label" data-unix-result="{{ $key }}"></pre>
                    <button class="button secondary" type="button" aria-controls="unix-{{ $key }}-result" data-unix-copy disabled>{{ $label }}をコピー</button>
                @endforeach
            </div>

            <p id="unix-status" class="copy-status" role="status"></p>
            <noscript><p>変換するにはJavaScriptを有効にしてください。</p></noscript>
        </section>
        <x-ad-slot />
    </div>
</x-layout>
