<?php

namespace Tests\Feature;

use Tests\TestCase;

/** 日付ツールのGET入口、送信不可、広告と解析除外をLaravel内のリクエストで確認する。 */
class DateToolsTest extends TestCase
{
    /**
     * 独立ページとメニュー導線、JS不在時の無効化、POST拒否を確認する。
     *
     * @return void HTTP応答とHTMLの期待値をアサートする。
     */
    public function test_independent_tool_is_available_from_navigation_and_index(): void
    {
        $this->get('/date-tools')->assertOk()->assertSee('日付・元号ツール')
            ->assertSee('西暦から元号')->assertSee('元号から西暦')->assertSee('元号対応表')
            ->assertSee('日付計算')->assertSee('年齢')->assertSee('1873年1月1日')
            ->assertSee('data-date-inputs disabled', false)->assertSee('JavaScriptが必要');
        $this->get('/')->assertOk()->assertSee(route('date.tools'))->assertSee('18個のツール');
        $this->get('/calendar')->assertOk()->assertSee(route('tools.index'));
        $this->post('/date-tools', ['birthday' => '2000-02-29'])->assertStatus(405);
    }

    /**
     * 本番設定で広告2枠/スクリプト1回と解析除外、ローカル仮枠の切替を確認する。
     *
     * @return void HTTP応答とHTMLの期待値をアサートする。
     */
    public function test_two_advertisements_do_not_enable_analytics(): void
    {
        config(['advertising.enabled' => true, 'advertising.client' => 'ca-pub-0000000000000000',
            'advertising.slot' => '1234567890', 'analytics.enabled' => true, 'analytics.measurement_id' => 'G-TEST123456']);
        $this->app->instance('env', 'production');
        $html = $this->get('/date-tools')->assertOk()
            ->assertDontSee('data-text-analytics')->assertDontSee('googletagmanager.com')->getContent();
        $this->assertSame(2, substr_count($html, 'data-ad-slot='));
        $this->assertSame(1, substr_count($html, 'pagead2.googlesyndication.com'));
        $this->app->instance('env', 'local');
        config(['advertising.preview' => true]);
        $this->get('/date-tools')->assertSee('ad-preview')->assertDontSee('adsbygoogle');
    }
}
