/** @file Unix時刻変換の入力状態と結果のコピーをブラウザーで管理する。 */
import '../css/unix-time-converter.css';
import { dateTimeToUnix, unixToDateTimes } from './unix-time-converter-engine.js';

const direction = document.getElementById('unix-direction');
const status = document.getElementById('unix-status');
const modes = Array.from(document.querySelectorAll('[data-unix-mode]'));
let revision = 0;

/** @returns {void} 表示中の方向を再計算し、エラー時は以前の結果を無効にする。 */
function updateResult() {
    revision++;
    status.textContent = '';
    for (const mode of modes) {
        mode.hidden = mode.dataset.unixMode !== direction.value;
    }

    const current = modes.find(mode => !mode.hidden);
    const input = current.querySelector('input');
    const option = current.querySelector('select').value;
    const error = current.querySelector('[role="alert"]');
    const results = current.querySelectorAll('[data-unix-result]');
    error.hidden = true;
    error.textContent = '';
    input.removeAttribute('aria-invalid');
    for (const result of results) {
        result.textContent = '';
        current.querySelector(`[aria-controls="${result.id}"]`).disabled = true;
    }

    try {
        const converted = direction.value === 'timestamp'
            ? unixToDateTimes(input.value, option)
            : dateTimeToUnix(input.value, option);
        if (converted === null) return;

        for (const result of results) {
            result.textContent = converted[result.dataset.unixResult];
            current.querySelector(`[aria-controls="${result.id}"]`).disabled = false;
        }
    } catch (failure) {
        error.textContent = failure.message;
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
    }
}

direction.addEventListener('change', updateResult);
for (const mode of modes) {
    mode.querySelector('select').addEventListener('change', updateResult);
    mode.querySelector('input').addEventListener('input', updateResult);
}

for (const button of document.querySelectorAll('[data-unix-copy]')) {
    button.addEventListener('click', async () => {
        const result = document.getElementById(button.getAttribute('aria-controls'));
        const copiedRevision = revision;
        try {
            await navigator.clipboard.writeText(result.textContent);
            // 入力や設定が変わった後に古いコピーの結果を表示しない。
            if (revision === copiedRevision) status.textContent = 'コピーしました。';
        } catch {
            if (revision !== copiedRevision) return;
            result.focus();
            window.getSelection()?.selectAllChildren(result);
            status.textContent = '結果を選択しました。手動でコピーしてください。';
        }
    });
}

updateResult();
