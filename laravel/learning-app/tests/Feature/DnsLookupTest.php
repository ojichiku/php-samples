<?php

namespace Tests\Feature;

use App\Services\DnsLookup;
use App\Services\DnsLookupInput;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** DNSツールの入口から入力、上流応答、キャッシュ、利用制限を確認する。 */
class DnsLookupTest extends TestCase
{
    /** 実ネットワークへ送る設定漏れをテスト中に検知する。 */
    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
    }

    /** 一覧とフッターを経由でき、GETでは照会を起動しない。 */
    public function test_navigation_and_get_do_not_query_upstream(): void
    {
        Http::fake();
        $this->get(route('tools.index'))->assertOk()
            ->assertSee('20個のツールが利用できます')
            ->assertSee(route('dns.lookup'));
        $this->get(route('dns.lookup'))->assertOk()
            ->assertSee('DNS名前解決')
            ->assertSee(route('dns.query'))
            ->assertSee('ツール一覧に戻る');
        $this->get(route('dns.query'))->assertMethodNotAllowed();
        Http::assertNothingSent();
    }

    /** Aの成功、AAAAの未登録、別名と無関係なレコードの違いを確認する。 */
    public function test_forward_queries_two_types_and_resolves_aliases_within_answer(): void
    {
        $this->fakeAnswers([
            'A' => ['Status' => 0, 'Answer' => [
                $this->record('example.com.', 5, 'target.example.com.'),
                $this->record('unrelated.example.com.', 1, '198.51.100.76'),
                $this->record('target.example.com.', 1, '192.0.2.123'),
            ]],
            'AAAA' => ['Status' => 0],
        ]);

        $this->postJson(route('dns.query'), ['operation' => 'forward', 'target' => ' Example.COM. '])
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertExactJson(['target' => 'example.com', 'results' => [
                ['type' => 'A', 'status' => 'ok', 'values' => ['192.0.2.123']],
                ['type' => 'AAAA', 'status' => 'empty', 'values' => []],
            ]]);
        Http::assertSentCount(2);
        Http::assertSent(fn (HttpRequest $request): bool => $request->method() === 'GET'
            && $request['name'] === 'example.com' && $request['type'] === 'A'
            && $request['edns_client_subnet'] === '0.0.0.0/0');
    }

    /** 一括照会を5種類に固定し、未登録と失敗の両方で他の成功結果を保持する。 */
    public function test_batch_displays_statuses_and_formats_mx_txt_and_soa(): void
    {
        $this->fakeAnswers([
            'CNAME' => ['Status' => 0],
            'MX' => ['Status' => 0, 'Answer' => [
                $this->record('example.com.', 15, '20 mx2.example.com.'),
                $this->record('example.com.', 15, '5 mx1.example.com.'),
            ]],
            'TXT' => ['Status' => 0, 'Answer' => [
                $this->record('example.com.', 16, 'v=spf1 -all'),
                $this->record('example.com.', 16, '"quote without a closing quote'),
                $this->record('example.com.', 16, '"v=example" " fragments"" joined"'),
                $this->record('example.com.', 16, '"a\\034b"'),
                $this->record('example.com.', 16, '"\\227\\129\\130"'),
                $this->record('example.com.', 16, '"bin\\255"'),
            ]],
            'NS' => ['Status' => 2],
            'SOA' => ['Status' => 0, 'Answer' => [
                $this->record('example.com.', 6, 'ns.example.com. hostmaster.example.com. 123 60 30 86400 300'),
            ]],
        ]);

        $this->postJson(route('dns.query'), ['operation' => 'records', 'target' => 'example.com'])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'empty')
            ->assertJsonPath('results.1.values', ['5 mx1.example.com.', '20 mx2.example.com.'])
            ->assertJsonPath('results.2.values', ['v=spf1 -all', '"quote without a closing quote', 'v=example fragments joined', 'a"b', 'あ', '"bin\\255"'])
            ->assertJsonPath('results.3.status', 'failed')
            ->assertJsonPath('results.4.values', ["主ネームサーバー ns.example.com.\n管理連絡先（DNS表記） hostmaster.example.com.\nシリアル番号 123\n更新間隔 60 秒\n再試行間隔 30 秒\n有効期間 86400 秒\n最小値 300 秒"]);
        Http::assertSentCount(5);
    }

    /** TXTの先頭アンダースコアを受付け、個別照会は1種の要求に限定する。 */
    public function test_single_txt_allows_underscores_and_distinguishes_nxdomain(): void
    {
        $this->fakeAnswers(['TXT' => ['Status' => 3]]);
        $this->postJson(route('dns.query'), ['operation' => 'record', 'target' => '_dmarc.example.com', 'type' => 'TXT'])
            ->assertOk()->assertJsonPath('results.0.status', 'nxdomain');
        Http::assertSentCount(1);
        Http::assertSent(fn (HttpRequest $request): bool => $request['type'] === 'TXT' && $request['name'] === '_dmarc.example.com');
    }

    /**
     * @return array<string, array{string, string}> IPと対応するPTR照会名
     */
    public static function reverseInputs(): array
    {
        return [
            'IPv4' => ['8.8.4.4', '4.4.8.8.in-addr.arpa'],
            '短縮IPv6' => ['2001:4860:4860::8888', '8.8.8.8.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.6.8.4.0.6.8.4.1.0.0.2.ip6.arpa'],
        ];
    }

    /**
     * @param  string  $address  公開IPv4またはIPv6
     * @param  string  $name  対応するDNS逆引き名
     */
    #[DataProvider('reverseInputs')]
    public function test_reverse_builds_ptr_queries(string $address, string $name): void
    {
        $this->fakeAnswers(['PTR' => ['Status' => 0, 'Answer' => [$this->record($name.'.', 12, 'dns.example.com.')]]]);
        $this->postJson(route('dns.query'), ['operation' => 'reverse', 'target' => $address])
            ->assertOk()->assertExactJson(['target' => $address, 'results' => [
                ['type' => 'PTR', 'status' => 'ok', 'values' => ['dns.example.com.']],
            ]]);
        Http::assertSentCount(1);
    }

    /**
     * @return array<string, array{string, string, ?string}> 操作、拒否対象、選択種別
     */
    public static function invalidInputs(): array
    {
        return [
            'URL' => ['forward', 'https://example.com', null],
            'port' => ['forward', 'example.com:443', null],
            'wildcard' => ['forward', '*.example.com', null],
            'multiple' => ['forward', 'example.com example.net', null],
            'local label' => ['forward', 'localhost', null],
            'internal suffix' => ['forward', 'service.home.arpa', null],
            'reserved suffix' => ['forward', 'server.internal', null],
            'trailing two dots' => ['forward', 'example.com..', null],
            'Unicode' => ['forward', '例え.com', null],
            'IPv4 as hostname' => ['forward', '8.8.8.8', null],
            'underscore MX' => ['record', '_dmarc.example.com', 'MX'],
            'oversized label' => ['forward', str_repeat('a', 64).'.com', null],
            'private IPv4' => ['reverse', '10.0.0.1', null],
            'multicast IPv4' => ['reverse', '224.0.0.1', null],
            'IPv4 range' => ['reverse', '8.8.8.8/24', null],
            'IPv6 zone' => ['reverse', 'fe80::1%eth0', null],
            'IPv6 multicast' => ['reverse', 'ff02::1', null],
            'IPv4-mapped private IP' => ['reverse', '::ffff:10.0.0.1', null],
        ];
    }

    /**
     * @param  string  $operation  照会操作
     * @param  string  $target  エラーになる対象
     * @param  string|null  $type  個別照会の種別
     */
    #[DataProvider('invalidInputs')]
    public function test_rejects_nonpublic_or_malformed_targets(string $operation, string $target, ?string $type): void
    {
        Http::fake();
        $this->postJson(route('dns.query'), ['operation' => $operation, 'target' => $target, 'type' => $type])
            ->assertUnprocessable()->assertJsonValidationErrors('target');
        Http::assertNothingSent();
    }

    /** 許可リスト外の操作や種類、1件の文字列でない対象は検証で停止する。 */
    public function test_checks_allowed_operations_and_record_types(): void
    {
        Http::fake();
        $this->postJson(route('dns.query'), ['operation' => 'rdap', 'target' => ['example.com']])
            ->assertUnprocessable()->assertJsonValidationErrors(['operation', 'target']);
        $this->postJson(route('dns.query'), ['operation' => 'record', 'target' => 'example.com', 'type' => 'ANY'])
            ->assertUnprocessable()->assertJsonValidationErrors('type');
        Http::assertNothingSent();
    }

    /** cURLの時間切れを取得済みのAや、通信失敗と区別し、再照会で失敗をキャッシュしない。 */
    public function test_distinguishes_connection_timeout_and_keeps_successful_record(): void
    {
        $aaaaQueries = 0;
        Http::fake(['https://dns.google/resolve*' => function (HttpRequest $request) use (&$aaaaQueries) {
            if ($request['type'] === 'A') {
                return Http::response(['Status' => 0, 'Answer' => [$this->record('example.com.', 1, '192.0.2.1')]]);
            }
            if ($aaaaQueries++ === 0) {
                throw new ConnectionException('cURL error 28: Operation timed out');
            }

            return Http::response(['Status' => 0]);
        }]);
        $this->postJson(route('dns.query'), ['operation' => 'forward', 'target' => 'example.com'])
            ->assertOk()->assertJsonPath('results.0.status', 'ok')->assertJsonPath('results.1.status', 'timeout');

        $this->postJson(route('dns.query'), ['operation' => 'forward', 'target' => 'example.com'])
            ->assertOk()->assertJsonPath('results.0.status', 'ok')->assertJsonPath('results.1.status', 'empty');
    }

    /**
     * @return array<string, array{int, mixed}> HTTPステータスと異常な応答本文
     */
    public static function invalidAnswers(): array
    {
        return [
            'upstream HTTP failure' => [503, 'Service unavailable'],
            'malformed JSON' => [200, '<html>not JSON</html>'],
            'truncated answers' => [200, ['Status' => 0, 'TC' => true]],
            'dictionary rather than list' => [200, ['Status' => 0, 'Answer' => ['one' => []]]],
            'malformed row' => [200, ['Status' => 0, 'Answer' => [['name' => 'example.com.', 'type' => 15]]]],
            'malformed MX' => [200, ['Status' => 0, 'Answer' => [['name' => 'example.com.', 'type' => 15, 'data' => '70000 mx.example.com.']]]],
            'unknown status' => [200, ['Status' => 5]],
            'alias cycle' => [200, ['Status' => 0, 'Answer' => [
                ['name' => 'example.com.', 'type' => 5, 'data' => 'alias.example.com.'],
                ['name' => 'alias.example.com.', 'type' => 5, 'data' => 'example.com.'],
            ]]],
        ];
    }

    /**
     * @param  int  $httpStatus  テスト用のHTTPステータス
     * @param  mixed  $payload  上流の応答本文
     */
    #[DataProvider('invalidAnswers')]
    public function test_handles_invalid_upstream_responses_without_caching(int $httpStatus, mixed $payload): void
    {
        Http::fake(['https://dns.google/resolve*' => Http::response($payload, $httpStatus)]);
        $body = ['operation' => 'record', 'target' => 'example.com', 'type' => 'MX'];
        foreach ([1, 2] as $attempt) {
            $this->postJson(route('dns.query'), $body)->assertOk()->assertJsonPath('results.0.status', 'failed');
            Http::assertSentCount($attempt);
        }
    }

    /** 正常値のTTLを超えると再取得し、TTLが未指定または0なら保存しない。 */
    public function test_caches_successful_values_for_the_shortest_ttl_only(): void
    {
        $this->fakeAnswers([
            'A' => ['Status' => 0, 'Answer' => [
                $this->record('example.com.', 5, 'alias.example.com.', 2),
                $this->record('alias.example.com.', 1, '192.0.2.1', 300),
            ]],
            'AAAA' => ['Status' => 0, 'Answer' => [$this->record('example.com.', 28, '2001:db8::1', 0)]],
        ]);

        $body = ['operation' => 'forward', 'target' => 'example.com'];
        $first = $this->postJson(route('dns.query'), $body)->assertOk()->json();
        $second = $this->postJson(route('dns.query'), $body)->assertOk()->json();
        self::assertSame($first, $second);
        Http::assertSentCount(3);
        $this->travel(3)->seconds();
        $this->postJson(route('dns.query'), $body)->assertOk();
        Http::assertSentCount(5);
    }

    /** リゾルバーの同時照会枠がすべて使用中なら上流へ照会しない。 */
    public function test_stops_when_upstream_slots_are_occupied(): void
    {
        Http::fake();
        $locks = [];
        for ($index = 0; $index < 4; $index++) {
            $locks[$index] = Cache::lock('dns-lookup:slot:'.$index, 5);
            self::assertTrue($locks[$index]->get());
        }
        $body = ['operation' => 'record', 'target' => 'example.com', 'type' => 'SOA'];
        $this->postJson(route('dns.query'), $body)->assertOk()->assertJsonPath('results.0.status', 'busy');
        Http::assertNothingSent();
        foreach ($locks as $lock) {
            $lock->release();
        }
    }

    /** 上流の予算に達したあとも、キャッシュ済みの値は返せる。 */
    public function test_limits_uncached_queries_independently(): void
    {
        $this->fakeAnswers(['NS' => ['Status' => 0, 'Answer' => [$this->record('example.com.', 2, 'ns.example.com.')]]]);
        $body = ['operation' => 'record', 'target' => 'example.com', 'type' => 'NS'];
        $this->postJson(route('dns.query'), $body)->assertOk()->assertJsonPath('results.0.status', 'ok');
        RateLimiter::increment('dns-lookup:upstream', 60, 299);
        $this->postJson(route('dns.query'), $body)->assertOk()->assertJsonPath('results.0.status', 'ok');
        $this->postJson(route('dns.query'), [...$body, 'target' => 'example.net'])
            ->assertOk()->assertJsonPath('results.0.status', 'busy');
        Http::assertSentCount(1);
    }

    /** 並行処理が早期チェックを通過した場合でも、加算後の上限を守る。 */
    public function test_stops_upstream_attempt_when_concurrent_requests_cross_limit(): void
    {
        Http::fake();
        RateLimiter::shouldReceive('tooManyAttempts')->once()->with('dns-lookup:upstream', 300)->andReturnFalse();
        RateLimiter::shouldReceive('hit')->once()->with('dns-lookup:upstream', 60)->andReturn(301);

        $lookup = DnsLookupInput::from('record', 'example.com', 'NS');
        self::assertSame([['type' => 'NS', 'status' => 'busy', 'values' => []]], app(DnsLookup::class)->lookup($lookup));
        Http::assertNothingSent();
    }

    /** 同一IPが1分間の上限に達したら待ち時間を返す。 */
    public function test_throttles_per_client(): void
    {
        $this->fakeAnswers(['NS' => ['Status' => 0, 'Answer' => [$this->record('example.com.', 2, 'ns.example.com.')]]]);
        $body = ['operation' => 'record', 'target' => 'example.com', 'type' => 'NS'];
        for ($index = 0; $index < 10; $index++) {
            $this->postJson(route('dns.query'), $body)->assertOk();
        }
        $this->postJson(route('dns.query'), $body)->assertTooManyRequests()->assertHeader('Retry-After');
        Http::assertSentCount(1);
    }

    /** 利用元が分かれても合計が上限に達したら上流へ送らない。 */
    public function test_throttles_all_clients(): void
    {
        $this->fakeAnswers(['NS' => ['Status' => 0, 'Answer' => [$this->record('example.com.', 2, 'ns.example.com.')]]]);
        $body = ['operation' => 'record', 'target' => 'example.com', 'type' => 'NS'];
        for ($index = 1; $index <= 60; $index++) {
            $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.'.$index])->postJson(route('dns.query'), $body)->assertOk();
        }
        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.61'])->postJson(route('dns.query'), $body)
            ->assertTooManyRequests()->assertHeader('Retry-After');
        Http::assertSentCount(1);
    }

    /**
     * @param  array<string, array<string, mixed>>  $responses  種別に対応する固定DNS応答
     */
    private function fakeAnswers(array $responses): void
    {
        Http::fake(['https://dns.google/resolve*' => fn (HttpRequest $request) => Http::response($responses[$request['type']])]);
    }

    /**
     * @param  string  $name  応答の所有者名
     * @param  int  $type  DNS種別番号
     * @param  string  $data  プレゼンテーション形式の値
     * @param  int  $ttl  有効期限（秒）
     * @return array{name: string, type: int, data: string, TTL: int} 上流のAnswer要素
     */
    private function record(string $name, int $type, string $data, int $ttl = 60): array
    {
        return ['name' => $name, 'type' => $type, 'data' => $data, 'TTL' => $ttl];
    }
}
