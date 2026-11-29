/** @file SQLの入力、Workerの起動・中断、結果表示と保存を管理する。 */
import '../css/json-tools.css';
import '../css/sql-tools.css';
import { dialectHelp } from './sql-tools-lexer.js';
import { downloadText } from './text-tools-download.js';

const inputLimit = 512 * 1024;
const fileHelp = '.sql、UTF-8、512 KiBまで。';
const hasWorker = typeof Worker === 'function';
const encoder = new TextEncoder();
const element = name => document.getElementById('sql-' + name);
const database = element('database');
const databaseReference = element('database-reference');
const file = element('file');
const fileStatus = element('file-status');
const input = element('text');
const inputStatus = element('input-status');
const style = element('style');
const indent = element('indent');
const keywords = element('keywords');
const parameterize = element('parameterize');
const status = element('status');
const output = element('output');
const actionStatus = element('action-status');
const clear = element('clear');
const copy = element('copy');
const download = element('download');
const operations = ['format', 'check'];

/**
 * @typedef {{status: 'ok'|'error'|'unsupported', message: string, line?: number, column?: number,
 * references?: {raw: string, line: number, column: number, order: number, repeated: boolean}[],
 * bindings?: {order: number, raw: string, value: string, kind: string}[], output?: string, suffix?: string}} WorkerResult
 */

let fileName = '';
let fileText = null;
let fileRevision = 0;
let inputTooLarge = false;
let reading = false;
let worker = null;
let workerOperation = null;
let timeout;
let result = null;
let resultOperation = null;

/** @returns {void} 現在の入力と処理の状態に合わせて操作の可否を更新する。 */
function updateControls() {
    const disabled = !hasWorker || !database.value || !input.value.trim() || inputTooLarge || reading || Boolean(worker);
    for (const operation of operations) element(operation).disabled = disabled;
    clear.disabled = !reading && !worker && !input.value && !result;
    copy.disabled = download.disabled = reading || !result?.output;
}

/** @returns {void} 古い条件で始めた処理を中断する。 */
function stopWorker() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = workerOperation = null;
}

/** @returns {void} 画面の診断・出力・一覧を初期状態へ戻す。 */
function resetResult() {
    stopWorker();
    result = resultOperation = null;
    status.textContent = hasWorker ? '処理を実行すると結果が表示されます。' : 'このブラウザーはWeb Workerに対応していません。';
    status.classList.remove('json-error');
    actionStatus.textContent = '';
    output.textContent = '';
    for (const name of ['output-panel', 'bindings', 'references']) element(name).hidden = true;
    element('binding-rows').replaceChildren();
    element('reference-rows').replaceChildren();
    updateControls();
}

/** @returns {void} 入力の実バイト数を検査し、超過時に処理を無効化する。 */
function updateInputLimit() {
    const text = fileText ?? input.value;
    // UTF-8はUTF-16コード単位数より短くならない。巨大な貼り付けでは不要な変換を避ける。
    inputTooLarge = text.length > inputLimit || encoder.encode(text).length > inputLimit;
    inputStatus.textContent = inputTooLarge ? '入力は512 KiBまでです。' : '';
    inputStatus.hidden = !inputTooLarge;
    input.setAttribute('aria-invalid', String(inputTooLarge));
}

/** @returns {void} 編集後に届く旧ファイルの応答を無効にする。 */
function forgetFile() {
    fileRevision++;
    reading = false;
    fileName = '';
    fileText = null;
    file.value = '';
    fileStatus.textContent = fileHelp;
}

/** @returns {Promise<void>} UTF-8の.sqlファイルを読み、成功時のみ入力と結果を置き換える。 */
async function loadFile() {
    const selected = file.files[0];
    if (!selected) return;

    const revision = ++fileRevision;
    file.value = '';
    reading = true;
    fileStatus.textContent = '読み込んでいます。';
    updateControls();
    try {
        if (!/\.sql$/i.test(selected.name)) throw new Error('拡張子が.sqlのファイルを選んでください。');
        if (selected.size > inputLimit) throw new Error('入力は512 KiBまでです。');
        const bytes = await selected.arrayBuffer();
        if (revision !== fileRevision) return;

        let text;
        try {
            text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).replace(/^\uFEFF/, '');
        } catch {
            throw new Error('UTF-8のファイルとして読み込めませんでした。');
        }
        if (text.startsWith('\uFEFF')) throw new Error('BOMは先頭に1個までです。');
        if (!text.trim()) throw new Error('SQLファイルが空です。');

        // textareaが改行を正規化するため、読込直後の処理は元の改行を持つ文字列を使う。
        fileText = input.value = text;
        fileName = selected.name;
        fileStatus.textContent = fileName;
        updateInputLimit();
        resetResult();
    } catch (error) {
        if (revision === fileRevision) fileStatus.textContent = error.message;
    } finally {
        if (revision === fileRevision) {
            reading = false;
            updateControls();
        }
    }
}

/**
 * @param {HTMLElement} body 表のtbody。
 * @param {Array<Array<number|string>>} values 表のセルの値。
 * @returns {void} SQLに由来する内容も文字列として描画する。
 */
function showRows(body, values) {
    const rows = document.createDocumentFragment();
    for (const cells of values) {
        const row = document.createElement('tr');
        for (const cell of cells) row.insertCell().textContent = cell;
        rows.append(row);
    }
    body.replaceChildren(rows);
}

/**
 * @param {WorkerResult} data Workerの診断または出力。
 * @param {string} operation 実行した操作。
 * @returns {void} 選んだ操作の結果を表示する。
 */
function showResult(data, operation) {
    stopWorker();
    result = data;
    resultOperation = operation;
    const location = data.line && data.column ? `（${data.line}行${data.column}列）` : '';
    const prefix = { error: 'エラー。', unsupported: '対象外・判定不能。' }[data.status] ?? '';
    status.textContent = prefix + data.message + location;
    status.classList.toggle('json-error', data.status === 'error');

    if (data.references && !data.bindings?.length) {
        element('reference-title').textContent = database.value === 'sql-server' ? '変数参照' : 'プレースホルダー';
        const repeated = data.references.filter(reference => reference.repeated).length;
        element('reference-summary').textContent = `出現 ${data.references.length}件${repeated ? `、再登場 ${repeated}件` : ''}`;
        showRows(element('reference-rows'), data.references.map(reference => [
            reference.order,
            reference.raw + (reference.repeated ? '（再登場）' : ''),
            `${reference.line}行${reference.column}列`,
        ]));
        element('references').hidden = false;
    }
    if (data.bindings?.length) {
        showRows(element('binding-rows'), data.bindings.map(binding => [binding.order, binding.raw, binding.value, binding.kind]));
        element('bindings').hidden = false;
    }
    if (data.output) {
        element('output-title').textContent = data.bindings?.length ? 'パラメーター化した整形結果' : '整形結果';
        output.textContent = data.output;
        element('output-panel').hidden = false;
    }
    updateControls();
}

/**
 * @param {string} operation 実行する操作。
 * @returns {void} 実行条件を固定してWorkerを開始し、5秒で打ち切る。
 */
function run(operation) {
    resetResult();
    try {
        const active = new Worker(new URL('./sql-tools-worker.js', import.meta.url), { type: 'module' });
        worker = active;
        workerOperation = operation;
        status.textContent = '処理中…';
        updateControls();
        timeout = setTimeout(() => showResult({ status: 'error', message: '処理時間の上限に達しました。' }, operation), 5000);
        active.onmessage = ({ data }) => {
            if (worker === active) showResult(data, operation);
        };
        active.onerror = event => {
            event.preventDefault();
            if (worker === active) showResult({ status: 'error', message: 'ブラウザー内の処理を開始できませんでした。' }, operation);
        };
        active.postMessage({
            operation, dialect: database.value, input: fileText ?? input.value,
            style: style.value, indent: indent.value, keywords: keywords.value, parameterize: parameterize.checked,
        });
    } catch {
        showResult({ status: 'error', message: 'ブラウザー内の処理を開始できませんでした。' }, operation);
    }
}

// リンク先は画面に定義した公式URLから取得し、SQLの入力や処理結果を使わない。
database.addEventListener('change', () => {
    const option = database.selectedOptions[0];
    const { reference, edition } = option.dataset;
    element('database-help').textContent = dialectHelp[database.value] ?? '使うデータベースを選んでください。';
    databaseReference.hidden = !reference;
    if (reference) {
        databaseReference.href = reference;
        databaseReference.textContent = option.textContent + (edition ? ' ' + edition : '') + 'のSQLリファレンス（別タブ）';
    } else {
        databaseReference.removeAttribute('href');
        databaseReference.textContent = '';
    }
    resetResult();
});
file.addEventListener('change', loadFile);
input.addEventListener('input', () => {
    forgetFile();
    updateInputLimit();
    resetResult();
});
for (const setting of [style, indent, keywords, parameterize]) {
    setting.addEventListener('change', () => {
        if (workerOperation === 'format' || resultOperation === 'format') resetResult();
    });
}
for (const operation of operations) element(operation).addEventListener('click', () => run(operation));
clear.addEventListener('click', () => {
    forgetFile();
    input.value = '';
    updateInputLimit();
    resetResult();
    input.focus();
});
copy.addEventListener('click', async () => {
    const current = result;
    try {
        await navigator.clipboard.writeText(current.output);
        if (result === current) actionStatus.textContent = 'コピーしました。';
    } catch {
        if (result !== current) return;
        output.focus();
        window.getSelection()?.selectAllChildren(output);
        actionStatus.textContent = '結果を選択しました。手動でコピーしてください。';
    }
});
download.addEventListener('click', () => {
    const base = fileName.replace(/\.sql$/i, '') || 'query';
    try {
        downloadText(result.output, base + result.suffix);
        actionStatus.textContent = 'ダウンロードを開始しました。';
    } catch {
        actionStatus.textContent = 'ダウンロードを開始できませんでした。';
    }
});
window.addEventListener('pagehide', () => {
    if (worker) resetResult();
});

file.disabled = false;
resetResult();
