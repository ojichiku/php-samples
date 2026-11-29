<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;

/** 固定した公開リゾルバーにDNS over HTTPSで照会する。 */
final class DnsLookup
{
    private const ENDPOINT = 'https://dns.google/resolve';

    private const TYPES = ['A' => 1, 'NS' => 2, 'CNAME' => 5, 'SOA' => 6, 'PTR' => 12, 'MX' => 15, 'TXT' => 16, 'AAAA' => 28];

    /**
     * @param  DnsLookupInput  $lookup  検証済みの名前と種別
     * @return list<array{type: string, status: string, values: list<string>}> 種別ごとの結果
     */
    public function lookup(DnsLookupInput $lookup): array
    {
        // 1回の操作に共通の期限を設定し、残り時間を各照会に渡す。
        $deadline = hrtime(true) + 3_000_000_000;
        $results = [];
        foreach ($lookup->types as $type) {
            $results[] = ['type' => $type, ...$this->record($lookup->name, $type, $deadline)];
        }

        return $results;
    }

    /**
     * @param  string  $name  上流へ送る正規化済みDNS名
     * @param  string  $type  DNSレコードの種別
     * @param  int  $deadline  hrtimeのナノ秒による操作期限
     * @return array{status: string, values: list<string>} 種別の状態と表示値
     */
    private function record(string $name, string $type, int $deadline): array
    {
        $cacheKey = 'dns-lookup:answer:'.hash('sha256', $name.'|'.$type);
        $cached = Cache::get($cacheKey);
        if (is_array($cached)) {
            return $cached;
        }

        if (hrtime(true) >= $deadline) {
            return ['status' => 'timeout', 'values' => []];
        }

        // 固定4枠を共有し、空きがなければ上流へ送信しない。
        for ($slot = 0; $slot < 4; $slot++) {
            $lock = Cache::lock('dns-lookup:slot:'.$slot, 5);
            if (! $lock->get()) {
                continue;
            }

            try {
                $remaining = ($deadline - hrtime(true)) / 1_000_000_000;
                if ($remaining < 0.01) {
                    return ['status' => 'timeout', 'values' => []];
                }
                // キャッシュに当たらない実際の上流照会だけを数える。
                if (RateLimiter::tooManyAttempts('dns-lookup:upstream', 300)
                    || RateLimiter::hit('dns-lookup:upstream', 60) > 300) {
                    return ['status' => 'busy', 'values' => []];
                }

                [$status, $values, $ttl] = $this->request($name, $type, $remaining);
                $result = ['status' => $status, 'values' => $values];
                if ($status === 'ok' && $ttl > 0) {
                    Cache::put($cacheKey, $result, min(60, $ttl));
                }

                return $result;
            } finally {
                $lock->release();
            }
        }

        return ['status' => 'busy', 'values' => []];
    }

    /**
     * @param  string  $name  上流へ送るDNS名
     * @param  string  $type  DNSレコードの種別
     * @param  float  $remaining  このリクエストに使える残り秒数
     * @return array{string, list<string>, int} 状態、値、有効期限（秒）
     */
    private function request(string $name, string $type, float $remaining): array
    {
        try {
            $response = Http::acceptJson()
                ->withoutRedirecting()
                ->connectTimeout(min(1.0, $remaining))
                ->timeout($remaining)
                ->get(self::ENDPOINT, ['name' => $name, 'type' => $type, 'edns_client_subnet' => '0.0.0.0/0']);
        } catch (ConnectionException $error) {
            // GuzzleのcURLハンドラはバージョン間で共通のエラー番号を返す。
            $timedOut = str_starts_with($error->getMessage(), 'cURL error 28:');

            return [$timedOut ? 'timeout' : 'failed', [], 0];
        }

        if (! $response->ok() || strlen($response->body()) > 262_144) {
            return ['failed', [], 0];
        }

        $payload = $response->json();
        if (! is_array($payload) || ($payload['TC'] ?? false) !== false) {
            return ['failed', [], 0];
        }

        return match ($payload['Status'] ?? null) {
            0 => $this->answers($payload['Answer'] ?? [], $name, $type),
            3 => ['nxdomain', [], 0],
            default => ['failed', [], 0],
        };
    }

    /**
     * @param  mixed  $answers  上流のAnswer配列
     * @param  string  $name  元の照会名
     * @param  string  $type  DNSレコードの種別
     * @return array{string, list<string>, int} 状態、値、有効期限（秒）
     */
    private function answers(mixed $answers, string $name, string $type): array
    {
        if (! is_array($answers) || ! array_is_list($answers)) {
            return ['failed', [], 0];
        }

        $byName = [];
        foreach ($answers as $answer) {
            if (! is_array($answer) || ! is_string($answer['name'] ?? null)
                || ! is_int($answer['type'] ?? null) || ! is_string($answer['data'] ?? null)) {
                return ['failed', [], 0];
            }
            $byName[strtolower(rtrim($answer['name'], '.'))][$answer['type']][] = $answer;
        }

        // A等の応答に含まれるCNAMEだけをたどる。別名への追加リクエストは送らない。
        $seen = [];
        $ttl = 60;
        while ($type !== 'CNAME' && ! isset($byName[$name][self::TYPES[$type]])
            && isset($byName[$name][self::TYPES['CNAME']])) {
            $alias = $byName[$name][self::TYPES['CNAME']][0];
            if (isset($seen[$name])) {
                return ['failed', [], 0];
            }
            $seen[$name] = true;
            $ttl = min($ttl, $this->ttl($alias));
            $name = strtolower(rtrim($alias['data'], '.'));
        }

        $records = $byName[$name][self::TYPES[$type]] ?? [];
        $values = [];
        foreach ($records as $record) {
            $value = $this->formatValue($type, $record['data']);
            if ($value === null) {
                return ['failed', [], 0];
            }
            $values[] = $value;
            $ttl = min($ttl, $this->ttl($record));
        }

        if ($type === 'MX') {
            usort($values, static fn (string $first, string $second): int => (int) $first <=> (int) $second);
        }

        return $values === [] ? ['empty', [], 0] : ['ok', $values, $ttl];
    }

    /**
     * @param  array<string, mixed>  $record  上流のDNSレコード
     * @return int 有効期限（秒）。省略、負数の場合は0
     */
    private function ttl(array $record): int
    {
        return is_int($record['TTL'] ?? null) ? max(0, $record['TTL']) : 0;
    }

    /**
     * @param  string  $type  DNSレコードの種別
     * @param  string  $data  上流のプレゼンテーション形式
     * @return string|null 表示する値。解釈できない形式はnull
     */
    private function formatValue(string $type, string $data): ?string
    {
        return match ($type) {
            'A' => filter_var($data, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) ?: null,
            'AAAA' => filter_var($data, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ?: null,
            'MX' => preg_match('/^(\d{1,5})\s+(\S+)$/D', $data, $fields) === 1 && (int) $fields[1] <= 65535
                ? $fields[1].' '.$fields[2] : null,
            'TXT' => $this->textValue($data),
            'SOA' => $this->authorityValue($data),
            default => $data !== '' ? $data : null,
        };
    }

    /**
     * @param  string  $data  個々のDNS TXTレコードの値
     * @return string 分割形式は連結し、それ以外は受け取った値を保持する。
     */
    private function textValue(string $data): string
    {
        // 実際のJSON応答では、単一の値が引用符なしで返る場合もある。
        if (! str_starts_with(ltrim($data), '"')) {
            return $data;
        }

        $part = <<<'REGEX'
        /\G\s*"((?:[^"\\]|\\.)*)"\s*/s
        REGEX;
        $escape = <<<'REGEX'
        /\\([0-9]{3}|.)/s
        REGEX;
        $offset = 0;
        $value = '';
        while ($offset < strlen($data)) {
            if (preg_match($part, $data, $matches, 0, $offset) !== 1) {
                // 先頭に引用符があっても、全体が分割形式でなければ生のTXT値。
                return $data;
            }
            $value .= preg_replace_callback($escape, static function (array $encoded): string {
                $token = $encoded[1];

                return strlen($token) === 3 && (int) $token <= 255 ? chr((int) $token) : $token;
            }, $matches[1]);
            $offset += strlen($matches[0]);
        }

        // TXTは任意のバイトを持てる。UTF-8にできない値は可逆なDNSの表記で返す。
        return mb_check_encoding($value, 'UTF-8') ? $value : $data;
    }

    /**
     * @param  string  $data  空白で区切られたSOAの7項目
     * @return string|null 説明と単位を付けた複数行の表示値。形式違反はnull
     */
    private function authorityValue(string $data): ?string
    {
        $fields = preg_split('/\s+/', trim($data));
        if (count($fields) !== 7 || ! ctype_digit(implode('', array_slice($fields, 2)))) {
            return null;
        }

        return implode("\n", [
            '主ネームサーバー '.$fields[0],
            '管理連絡先（DNS表記） '.$fields[1],
            'シリアル番号 '.$fields[2],
            '更新間隔 '.$fields[3].' 秒',
            '再試行間隔 '.$fields[4].' 秒',
            '有効期間 '.$fields[5].' 秒',
            '最小値 '.$fields[6].' 秒',
        ]);
    }
}
