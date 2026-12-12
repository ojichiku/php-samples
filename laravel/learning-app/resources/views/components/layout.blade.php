{{-- title/activeとslotを受け取る共通レイアウト。共通導線とViteのCSS/JS読込みをまとめる。 --}}
@props(['title', 'active' => 'tools'])
@php
    $isToolIndex = request()->routeIs('tools.index');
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
            <a href="{{ route('tools.index') }}" @if($isToolIndex) aria-current="page" @endif>サンプルツール集</a>
        </div>
    </header>
    <main @class(['shell', 'general-calculator-shell' => $active === 'general-calculator', 'calendar-shell' => $active === 'calendar', 'text-tools-shell' => $active === 'text-tools', 'date-tools-shell' => $active === 'date-tools', 'unit-converter-shell' => $active === 'unit-converter', 'password-shell' => in_array($active, ['password', 'password-browser'], true)]) id="main">
        {{ $slot }}
    </main>
    <footer class="site-footer">
        <div class="shell footer-inner">
            <span>MIT License</span>
            @unless($isToolIndex)
                <nav class="footer-links" aria-label="フッター">
                    <a href="{{ route('tools.index') }}">ツール一覧に戻る</a>
                </nav>
            @endunless
        </div>
    </footer>
</body>
</html>
