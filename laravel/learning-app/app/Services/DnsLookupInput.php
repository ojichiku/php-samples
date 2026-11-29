<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

/** 公開DNS用の1件の入力を照会名とレコード種別へ変換する。 */
final readonly class DnsLookupInput
{
    public const RECORD_TYPES = ['CNAME', 'MX', 'TXT', 'NS', 'SOA'];

    public const OPERATIONS = ['forward', 'reverse', 'records', 'record'];

    /**
     * @param  string  $target  画面に返す正規化済みの名前またはIP
     * @param  string  $name  上流へ送るDNS名
     * @param  list<string>  $types  実行するレコード種別の順序
     */
    private function __construct(public string $target, public string $name, public array $types) {}

    /**
     * @param  string  $operation  検証済みの操作名
     * @param  string  $target  利用者が入力したDNS名またはIP
     * @param  string|null  $type  個別照会の場合に選択した検証済みの種別
     *
     * @throws ValidationException 公開DNS名または公開ユニキャストIPの条件を満たさない場合
     */
    public static function from(string $operation, string $target, ?string $type): self
    {
        if ($operation === 'reverse') {
            return self::reverse($target);
        }

        $name = strtolower(str_ends_with($target, '.') ? substr($target, 0, -1) : $target);
        $labels = explode('.', $name);
        $suffix = end($labels);
        $acceptUnderscore = $operation === 'records'
            || ($operation === 'record' && in_array($type, ['CNAME', 'TXT'], true));

        if (strlen($name) > 253 || count($labels) < 2
            || preg_match('/[a-z]/', $suffix) !== 1
            || in_array($suffix, ['localhost', 'local', 'internal', 'invalid', 'test', 'example', 'onion'], true)
            || $name === 'home.arpa' || str_ends_with($name, '.home.arpa')) {
            throw self::invalidName();
        }

        foreach ($labels as $label) {
            $pattern = $acceptUnderscore && str_starts_with($label, '_')
                ? '/^_[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?$/D'
                : '/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/D';

            if (preg_match($pattern, $label) !== 1) {
                throw self::invalidName();
            }
        }

        return new self($name, $name, match ($operation) {
            'forward' => ['A', 'AAAA'],
            'records' => self::RECORD_TYPES,
            'record' => [$type],
        });
    }

    /**
     * @param  string  $target  単独のIPv4またはIPv6アドレス
     *
     * @throws ValidationException 非公開、マルチキャストなどのアドレスの場合
     */
    private static function reverse(string $target): self
    {
        $address = filter_var($target, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE);
        if ($address === false) {
            throw self::invalidAddress();
        }

        $packed = inet_pton($address);
        $firstByte = ord($packed[0]);
        if (strlen($packed) === 4) {
            // FILTER_FLAG_GLOBAL_RANGE の対象に含まれるマルチキャストを除く。
            if ($firstByte >= 224) {
                throw self::invalidAddress();
            }
            $name = implode('.', array_reverse(explode('.', $address))).'.in-addr.arpa';
        } else {
            if (($firstByte & 0xE0) !== 0x20) {
                throw self::invalidAddress();
            }
            $name = implode('.', array_reverse(str_split(bin2hex($packed)))).'.ip6.arpa';
        }

        return new self(inet_ntop($packed), $name, ['PTR']);
    }

    /** 公開DNS名の入力エラーを返す。 */
    private static function invalidName(): ValidationException
    {
        return ValidationException::withMessages([
            'target' => '公開ドメイン名を1件入力してください。日本語ドメイン名はPunycode形式で入力してください。',
        ]);
    }

    /** 公開IPアドレスの入力エラーを返す。 */
    private static function invalidAddress(): ValidationException
    {
        return ValidationException::withMessages([
            'target' => '公開されているIPv4またはIPv6のアドレスを1件入力してください。',
        ]);
    }
}
