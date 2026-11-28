<?php

// 公開を確認した記事だけを、ツール画面のルート名で登録する。
return [
    'base_url' => 'https://www.wanchiku.com/',
    'index' => 'laravel-tool-index/',
    'articles' => [
        'password.form' => 'laravel-password-generator/',
        'password.generate' => 'laravel-password-generator/',
        'password.browser' => 'laravel-browser-password-generator/',
        'calendar' => 'laravel-year-calendar/',
        'date.tools' => 'laravel-date-era-tools/',
        'time.tools' => 'laravel-time-tools/',
        'unit.converter' => 'laravel-unit-converter/',
        'calculation.tools' => 'laravel-calculation-tools/',
        'general.calculator' => 'laravel-general-calculator/',
        'text.tools' => 'laravel-text-tools-regex/',
        'tabular.converter' => 'laravel-tabular-data-converter/',
        'excel.csv' => 'laravel-excel-ods-to-csv/',
        'json.tools' => 'laravel-json-tools/',
        'yaml.tools' => 'laravel-yaml-tools/',
        'radix.converter' => 'laravel-radix-converter/',
        'color.code' => 'laravel-radix-converter/',
        'character.encoding' => 'laravel-character-encoding/',
    ],
];
