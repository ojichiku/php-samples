/** @file 照会の種類を切り替え、同一サイトのDNS照会結果をテキストで表示する。 */

import '../css/dns-lookup.css';

const form = document.querySelector('#dns-form');
const operation = document.querySelector('#dns-operation');
const typeGroup = document.querySelector('#dns-type-group');
const type = document.querySelector('#dns-type');
const target = document.querySelector('#dns-target');
const targetLabel = document.querySelector('#dns-target-label');
const hint = document.querySelector('#dns-hint');
const submit = document.querySelector('#dns-submit');
const status = document.querySelector('#dns-status');
const result = document.querySelector('#dns-result');
const resultTarget = document.querySelector('#dns-result-target');
const resultRecords = document.querySelector('#dns-result-records');
const copy = document.querySelector('#dns-copy');
const copyStatus = document.querySelector('#dns-copy-status');

const recordMessages = {
    empty: '該当するレコードはありません。',
    nxdomain: 'この名前は存在しません。',
    timeout: '照会が時間内に完了しませんでした。',
    busy: '照会が混み合っています。しばらく待ってからやり直してください。',
    failed: 'DNSリゾルバーから結果を取得できませんでした。',
};

let pending = false;
let revision = 0;
let copyText = '';

/** @returns {void} 入力欄と送信ボタンを操作に合わせる。 */
function updateControls() {
    const reverse = operation.value === 'reverse';
    typeGroup.hidden = operation.value !== 'record';
    type.disabled = typeGroup.hidden;
    targetLabel.textContent = reverse ? 'IPアドレス' : 'ドメイン名';
    target.placeholder = reverse ? '例 8.8.8.8' : '例 example.com';
    hint.textContent = reverse ? '公開されているIPv4またはIPv6を1件入力してください。'
        : '日本語ドメイン名はPunycode形式で入力してください。';
    submit.disabled = pending || target.value.trim() === '';
    submit.textContent = operation.value === 'records' ? 'まとめて照会' : '照会する';
}

/** @returns {void} 古い結果を消し、応答待ちの結果も表示対象から外す。 */
function clearResult() {
    revision++;
    result.hidden = true;
    resultRecords.replaceChildren();
    copyText = '';
    copy.disabled = true;
    status.textContent = '';
    copyStatus.textContent = '';
    target.removeAttribute('aria-invalid');
    updateControls();
}

/**
 * @param {{target: string, results: Array<{type: string, status: string, values: string[]}>}} payload 正規化済みの照会対象と種別ごとの結果
 * @returns {void} 結果欄と、成功した値だけのコピー内容を更新する。
 */
function displayResult(payload) {
    resultTarget.textContent = payload.target;
    const copiedGroups = [];

    for (const record of payload.results) {
        const group = document.createElement('div');
        group.className = 'dns-record-group';
        const heading = document.createElement('h3');
        heading.textContent = record.type;
        group.append(heading);

        const success = record.status === 'ok';
        const values = success ? record.values : [
            record.type === 'PTR' && record.status === 'empty' ? 'PTRレコードなし' : recordMessages[record.status] ?? recordMessages.failed,
        ];
        for (const value of values) {
            const field = document.createElement('p');
            field.textContent = value;
            group.append(field);
        }
        if (success) {
            copiedGroups.push(record.type + '\n' + values.join('\n'));
        }
        resultRecords.append(group);
    }

    copyText = copiedGroups.join('\n\n');
    copy.disabled = copiedGroups.length === 0;
    result.hidden = false;
    status.textContent = '照会が完了しました。';
}

/**
 * @param {SubmitEvent} event フォームからの照会操作
 * @returns {Promise<void>} 最新の入力に対応する結果またはエラーを表示する。
 */
async function query(event) {
    event.preventDefault();
    if (pending || target.value.trim() === '') {
        return;
    }

    clearResult();
    const requestRevision = revision;
    const input = new FormData(form);
    pending = true;
    updateControls();
    status.textContent = '照会しています。';

    try {
        const response = await fetch(form.action, {
            method: 'POST',
            headers: { Accept: 'application/json' },
            body: input,
            signal: AbortSignal.timeout(7000),
        });
        const payload = await response.json();
        if (requestRevision !== revision) {
            return;
        }

        if (response.ok) {
            displayResult(payload);
        } else if (response.status === 422) {
            status.textContent = Object.values(payload.errors).flat()[0];
            if (payload.errors.target) {
                target.setAttribute('aria-invalid', 'true');
            }
        } else if (response.status === 429) {
            const wait = Number(response.headers.get('Retry-After'));
            status.textContent = wait > 0 ? `照会回数の上限に達しました。${wait}秒後にやり直してください。` : payload.message;
        } else {
            status.textContent = '照会を完了できませんでした。ページを再読み込みしてやり直してください。';
        }
    } catch {
        if (requestRevision === revision) {
            status.textContent = '照会結果を受け取れませんでした。しばらく待ってからやり直してください。';
        }
    } finally {
        pending = false;
        updateControls();
    }
}

operation.addEventListener('change', clearResult);
type.addEventListener('change', clearResult);
target.addEventListener('input', clearResult);
form.addEventListener('submit', query);
copy.addEventListener('click', async () => {
    const copyRevision = revision;
    let message;
    try {
        await navigator.clipboard.writeText(copyText);
        message = '結果をコピーしました。';
    } catch {
        message = '自動でコピーできませんでした。結果から必要な値を選んでコピーしてください。';
    }
    if (copyRevision === revision) {
        copyStatus.textContent = message;
    }
});

updateControls();
