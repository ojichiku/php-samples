/** @file SQLの解析と整形を画面と分離したWorkerで実行する。 */
import { processSql } from './sql-tools-engine.js';

self.addEventListener('message', ({ data }) => {
    try {
        self.postMessage(processSql(data));
    } catch {
        self.postMessage({ status: 'error', message: '内部エラーでSQLの処理を終了しました。' });
    }
});
