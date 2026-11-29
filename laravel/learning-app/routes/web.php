<?php

use App\Http\Controllers\CalendarController;
use App\Http\Controllers\DnsLookupController;
use App\Http\Controllers\GreetingController;
use App\Http\Controllers\PasswordGeneratorController;
use App\Http\Middleware\BrowserPasswordPolicy;
use App\Http\Middleware\PreventSensitiveResponseCaching;
use Illuminate\Support\Facades\Route;

// URLと表示画面/Controllerを結び付ける。Route::viewのツールはGET表示のみで、計算はブラウザーが担当する。
Route::view('/', 'tools.index')->name('tools.index');
Route::view('/text-tools', 'tools.text-tools')->name('text.tools');
Route::view('/unit-converter', 'tools.unit-converter')->name('unit.converter');
Route::view('/calculation-tools', 'tools.calculation-tools')->name('calculation.tools');
Route::view('/general-calculator', 'tools.general-calculator')->name('general.calculator');
Route::view('/tabular-data-converter', 'tools.tabular-data-converter')->name('tabular.converter');
Route::view('/excel-to-csv', 'tools.excel-to-csv')->name('excel.csv');
Route::view('/json-tools', 'tools.json-tools')->name('json.tools');
Route::view('/yaml-tools', 'tools.yaml-tools')->name('yaml.tools');
Route::view('/sql-tools', 'tools.sql-tools')->name('sql.tools');
Route::view('/url-encoding', 'tools.url-encoding')->name('url.encoding');
Route::view('/radix-converter', 'tools.radix-converter')->name('radix.converter');
Route::view('/character-encoding', 'tools.character-encoding')->name('character.encoding');
Route::view('/color-code', 'tools.color-code')->name('color.code');
Route::view('/unix-time-converter', 'tools.unix-time-converter')->name('unix.time.converter');
Route::view('/dns-lookup', 'tools.dns-lookup')->name('dns.lookup');
Route::post('/dns-lookup/query', DnsLookupController::class)
    ->middleware('throttle:dns-lookup')->name('dns.query');
Route::view('/time-tools', 'tools.time-tools')->name('time.tools');
Route::view('/date-tools', 'tools.date-tools')->name('date.tools');
Route::get('/calendar', CalendarController::class)->name('calendar');
Route::get('/password-generator', [PasswordGeneratorController::class, 'guide'])->name('password.guide');

Route::get('/password-generator-browser/guide', [PasswordGeneratorController::class, 'browserGuide'])->name('password.browser.guide');

// 生成画面には機密応答ヘッダーを付ける。サーバー生成POSTだけに生成回数制限を適用する。
Route::middleware(PreventSensitiveResponseCaching::class)->group(function (): void {
    Route::view('/password-generator-browser', 'tools.password-browser')->name('password.browser')
        ->middleware(BrowserPasswordPolicy::class);
    Route::get('/password-generator/generate', [PasswordGeneratorController::class, 'form'])->name('password.form');
    Route::post('/password-generator/generate', [PasswordGeneratorController::class, 'generate'])
        ->middleware('throttle:password-generation')->name('password.generate');
});

// 学習用のGET/POST入口。挨拶POSTはControllerで名前を検証し、同じBladeへ渡す。
Route::get('/hello', function (): string {
    return 'Hello World!';
})->name('learning.hello');

Route::view('/hello/view', 'learning.hello', ['message' => 'Hello World!'])
    ->name('learning.hello.view');

Route::get('/learning/greeting', [GreetingController::class, 'form'])->name('learning.greeting');
Route::post('/learning/greeting', [GreetingController::class, 'submit'])->name('learning.greeting.submit');
