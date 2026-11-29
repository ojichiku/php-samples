<?php

namespace App\Http\Controllers;

use App\Services\DnsLookup;
use App\Services\DnsLookupInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** 画面で明示的に送信された1件の公開DNS照会を処理する。 */
final class DnsLookupController extends Controller
{
    /**
     * @param  Request  $request  操作、入力1件、必要な場合は種別を送信するJSONリクエスト
     * @param  DnsLookup  $resolver  固定した公開DNSリゾルバー
     * @return JsonResponse 正規化済みの対象と種別ごとの照会結果
     */
    public function __invoke(Request $request, DnsLookup $resolver): JsonResponse
    {
        $fields = $request->validate([
            'operation' => ['required', 'string', Rule::in(DnsLookupInput::OPERATIONS)],
            'target' => ['required', 'string', 'max:254'],
            'type' => ['exclude_unless:operation,record', 'required', 'string', Rule::in(DnsLookupInput::RECORD_TYPES)],
        ], [
            'operation.*' => '照会の種類を選択してください。',
            'target.*' => '照会するドメイン名またはIPアドレスを1件入力してください。',
            'type.*' => 'レコードの種類を選択してください。',
        ]);

        $lookup = DnsLookupInput::from($fields['operation'], $fields['target'], $fields['type'] ?? null);

        return response()->json(
            ['target' => $lookup->target, 'results' => $resolver->lookup($lookup)],
            options: JSON_INVALID_UTF8_SUBSTITUTE,
        )->header('Cache-Control', 'no-store');
    }
}
