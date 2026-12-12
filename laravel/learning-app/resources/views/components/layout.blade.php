{{-- title/activeとslotを受け取る共通レイアウト。共通導線とViteのCSS/JS読込みをまとめる。 --}}
@props(['title', 'active' => 'tools'])
@php
    $isToolIndex = request()->routeIs('tools.index');
    $guideBase = config('tool-guides.base_url');
    $guideArticle = config('tool-guides.articles')[request()->route()?->getName()] ?? null;
@endphp
<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="パスワード生成など、日々の作業に役立つ小さなツールを集めています。">
    <title>{{ $title }} | サンプルツール集</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
    {{ $head ?? '' }}
</head>
<body class="tool-site">
    <a class="skip-link" href="#main">本文へ移動</a>
    <header class="site-header">
        <div class="shell header-inner">
            <a class="brand" href="{{ route('tools.index') }}" @if($isToolIndex) aria-current="page" @endif>
                <span class="brand-mark" aria-hidden="true">道具</span>
                <span>サンプルツール集</span>
            </a>
            <p class="site-purpose">文字・データの変換や日常の計算に</p>
        </div>
    </header>
    <main @class(['shell', 'general-calculator-shell' => $active === 'general-calculator', 'calendar-shell' => $active === 'calendar', 'text-tools-shell' => $active === 'text-tools', 'date-tools-shell' => $active === 'date-tools', 'unit-converter-shell' => $active === 'unit-converter', 'password-shell' => in_array($active, ['password', 'password-browser'], true)]) id="main">
        {{ $slot }}
        @if($guideArticle)
            <p class="tool-guide">
                <a href="{{ $guideBase.$guideArticle }}">{{ $title }}の使い方と仕組み（ブログ）</a>
            </p>
        @endif
    </main>
    <footer class="site-footer">
        <div class="shell footer-inner">
            <span>サンプルツール集</span>
            <nav class="footer-links" aria-label="フッター">
                @unless($isToolIndex)
                    <a href="{{ route('tools.index') }}">ツール一覧に戻る</a>
                @endunless
                <a href="{{ $guideBase.config('tool-guides.index') }}">ツールの解説記事一覧（ブログ）</a>
            </nav>
        </div>
    </footer>
</body>
</html>
