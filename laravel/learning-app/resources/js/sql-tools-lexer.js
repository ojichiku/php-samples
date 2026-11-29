/** @file SQLの引用・コメント・位置情報を保持したままトークンへ分ける。 */

/**
 * @typedef {{kind: string, raw: string, start: number, end: number, line: number, column: number}} SqlToken
 * 原表記、UTF-16の開始・終了オフセット、1始まりの行・列を持つトークン。
 */

/** @type {Readonly<Record<string, string>>} 選択できる方言と画面の案内。 */
export const dialectHelp = Object.freeze({
    sqlite: '単体のSELECT・INSERT・UPDATE・DELETEの対応構文と、?・?NNN・:name・@name・$nameを確認します。',
    oracle: '単体のCRUDの対応構文と :name を確認します。代替引用とヒントを保持します。',
    'sql-server': '単体のCRUDの対応構文と @name の変数参照を確認します。GOやDECLAREは対象外です。',
    postgresql: '単体のCRUDの対応構文と $1 などを確認します。ドル引用とJSONの ? 演算子を区別します。',
    mysql: '既定の引用・エスケープ規則で単体のCRUDと ? を確認します。SQLモードや実行形式コメントは対象外です。',
    mariadb: '既定の引用・エスケープ規則で単体のCRUDと ? を確認します。SQLモードや実行形式コメントは対象外です。',
});

export class SqlDiagnostic extends Error {
    /**
     * @param {'error'|'unsupported'} status 診断種別。
     * @param {string} message 診断内容。
     * @param {SqlToken|null} [token] 位置を確定できる原文トークン。
     */
    constructor(status, message, token = null) {
        super(message);
        this.status = status;
        this.line = token?.line;
        this.column = token?.column;
    }
}

/**
 * @param {string} sql 原文。
 * @param {number} start 開き引用符のオフセット。
 * @param {string} close 閉じ引用符。
 * @param {boolean} backslash バックスラッシュが次の文字を保護する方言・引用か。
 * @param {boolean} doubleClose 引用符の二重化を許可するか。
 * @returns {number} 閉じ引用符直後のオフセット。閉じていなければ -1。
 */
function quotedEnd(sql, start, close, backslash, doubleClose) {
    for (let at = start + 1; at < sql.length; at++) {
        if (backslash && sql[at] === '\\') {
            at++;
        } else if (sql[at] === close) {
            if (!doubleClose || sql[at + 1] !== close) return at + 1;
            at++;
        }
    }
    return -1;
}

/**
 * @param {string} sql 原文。
 * @param {number} start 開きコメントのオフセット。
 * @param {boolean} nested ブロックコメントが入れ子になる方言か。
 * @returns {number} 閉じコメント直後のオフセット。閉じていなければ -1。
 */
function blockEnd(sql, start, nested) {
    let depth = 1;
    for (let at = start + 2; at < sql.length - 1; at++) {
        if (nested && sql.startsWith('/*', at)) {
            depth++;
            at++;
        } else if (sql.startsWith('*/', at)) {
            if (--depth === 0) return at + 2;
            at++;
        }
    }
    return -1;
}

/**
 * @param {string} sql SQL原文。
 * @param {string} dialect 選択済みの方言識別子。
 * @returns {SqlToken[]} コメントを含み、空白を除くトークン列。
 * @throws {SqlDiagnostic} 引用・コメントの閉じ忘れ、または対象外の記法。
 */
export function tokenizeSql(sql, dialect) {
    const mysql = dialect === 'mysql' || dialect === 'mariadb';
    const postgres = dialect === 'postgresql';
    const oracle = dialect === 'oracle';
    const sqlServer = dialect === 'sql-server';
    const sqlite = dialect === 'sqlite';
    const patterns = {
        whitespace: /[ \t\r\n\f]+/y,
        word: /[\p{L}_][\p{L}\p{M}\p{N}_$]*/uy,
        number: /(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/y,
        dollarQuote: /\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/y,
        oracleQuote: /(?:n?q)'[^\s]/iy,
        prefix: /[nNeExXbB]'/y,
        mysqlPrefix: /[nNxXbB]'/y,
        oraclePrefix: /[nN]'/y,
        operators: /->>|->|<>|!=|<=|>=|::|\?\||\?&|\|\||[-+*/%=<>?&|~^]/y,
        parameter: sqlite ? /(?:\?[0-9]*|[:@$][A-Za-z_][\w]*)/y
            : postgres ? /\$[1-9][0-9]*/y
            : oracle ? /:[A-Za-z_][\w]*/y
            : sqlServer ? /@[A-Za-z_][\w]*/y
            : /\?/y,
        special: /@@?[A-Za-z_][A-Za-z_0-9$]*/y,
    };
    const tokens = [];
    let index = 0;
    let line = 1;
    let column = 1;
    /**
     * @param {RegExp} pattern sticky正規表現。
     * @returns {string} 現在位置からの一致。
     */
    const match = pattern => {
        pattern.lastIndex = index;
        return pattern.exec(sql)?.[0] ?? '';
    };
    /**
     * @param {number} end 終了オフセット。
     * @returns {void} 行・列を終了位置に進める。
     */
    const advance = end => {
        for (; index < end; index++) {
            if (sql[index] === '\r') {
                line++;
                column = 1;
            } else if (sql[index] === '\n') {
                if (sql[index - 1] !== '\r') line++;
                column = 1;
            } else if (!(sql.charCodeAt(index) >= 0xdc00 && sql.charCodeAt(index) <= 0xdfff
                && sql.charCodeAt(index - 1) >= 0xd800 && sql.charCodeAt(index - 1) <= 0xdbff)) {
                column++;
            }
        }
    };

    while (index < sql.length) {
        const whitespace = match(patterns.whitespace);
        if (whitespace) {
            advance(index + whitespace.length);
            continue;
        }

        const start = index;
        let end = start;
        let kind;
        const char = sql[start];
        const location = { line, column };
        const dollarQuote = postgres ? match(patterns.dollarQuote) : '';
        const oracleQuote = oracle ? match(patterns.oracleQuote) : '';
        const prefix = match(oracle ? patterns.oraclePrefix : mysql ? patterns.mysqlPrefix : patterns.prefix);
        const mysqlLineComment = sql.startsWith('--', start) && /[\x00-\x20\x7f]/.test(sql[start + 2] ?? '');
        const lineComment = mysql ? char === '#' || mysqlLineComment : sql.startsWith('--', start);

        if (lineComment) {
            kind = 'line-comment';
            end = start + 1;
            while (end < sql.length && sql[end] !== '\r' && sql[end] !== '\n') end++;
        } else if (sql.startsWith('/*', start)) {
            if (mysql && /^\/\*(?:!|M!)/i.test(sql.slice(start, start + 5))) {
                throw new SqlDiagnostic('unsupported', '実行形式コメントは対象外です。', location);
            }
            kind = 'block-comment';
            end = blockEnd(sql, start, postgres || sqlServer);
        } else if (dollarQuote || oracleQuote) {
            kind = 'string';
            const delimiter = oracleQuote.at(-1);
            const close = dollarQuote || (({ '[': ']', '(': ')', '{': '}', '<': '>' })[delimiter] ?? delimiter) + "'";
            const found = sql.indexOf(close, start + (dollarQuote || oracleQuote).length);
            end = found === -1 ? -1 : found + close.length;
        } else if (char === "'" || char === '"' || ((sqlite || mysql) && char === '`')
            || ((sqlite || sqlServer) && char === '[')
            || (prefix && (mysql || postgres || (sqlite && /^[xX]/.test(prefix))
                || ((oracle || sqlServer) && /^[nN]/.test(prefix))))) {
            const opening = prefix ? start + 1 : start;
            const close = char === '[' ? ']' : sql[opening];
            kind = close === "'" || (mysql && close === '"') ? 'string' : 'identifier';
            const escapes = (mysql && kind === 'string') || (postgres && /^[eE]/.test(prefix));
            end = quotedEnd(sql, opening, close, escapes, !sqlite || char !== '[');
        } else {
            // @@ は @name の一部として数えず、DB固有の参照を一つのトークンにする。
            const special = ((sqlServer && sql.startsWith('@@', start)) || mysql) ? match(patterns.special) : '';
            const parameter = special ? '' : match(patterns.parameter);
            const word = special || parameter ? '' : match(patterns.word);
            const number = special || parameter || word ? '' : match(patterns.number);
            const operator = special || parameter || word || number ? '' : match(patterns.operators);
            const raw = special || parameter || word || number || operator;
            if (raw) {
                kind = special ? 'special' : parameter ? 'parameter' : word ? 'word' : number ? 'number' : 'operator';
                end = start + raw.length;
            } else if ('(),.;'.includes(char)) {
                kind = 'punctuation';
                end = start + 1;
            } else {
                throw new SqlDiagnostic('unsupported', '対応していない記号または引用形式です。', location);
            }
        }
        if (end === -1) {
            const isComment = kind === 'block-comment';
            throw new SqlDiagnostic('error', isComment ? 'ブロックコメントが閉じていません。' : '引用符が閉じていません。', location);
        }
        tokens.push({ kind, raw: sql.slice(start, end), start, end, ...location });
        advance(end);
    }
    return tokens;
}
