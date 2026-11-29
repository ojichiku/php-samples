/** @file SQLのチェック、原文を保護した整形、比較値のパラメーター化を行う。 */
import { dialectHelp, SqlDiagnostic, tokenizeSql } from './sql-tools-lexer.js';
import { SqlParser } from './sql-tools-parser.js';

/** @typedef {import('./sql-tools-lexer.js').SqlToken} SqlToken */
/** @typedef {{dialect: string, operation: 'check'|'format', parameterize?: boolean, input: string, style?: 'standard'|'vertical', indent?: '2'|'4'|'tab', keywords?: 'upper'|'lower'|'original'}} SqlRequest */
/** @typedef {{order: number, raw: string, value: string, kind: '数値'|'文字列'}} SqlBinding */

export const INPUT_LIMIT = 512 * 1024;
const OUTPUT_LIMIT = 2 * 1024 * 1024;
const encoder = new TextEncoder();
const indentOptions = { '2': '  ', '4': '    ', tab: '\t' };

/**
 * @param {SqlToken} token SQLトークン。
 * @returns {boolean} コメントの場合はtrue。
 */
const isComment = token => token.kind === 'line-comment' || token.kind === 'block-comment';

/**
 * @param {SqlToken[]} tokens コメントを含むトークン。
 * @returns {{raw: string, order: number, line: number, column: number, repeated: boolean}[]} 各参照の原文位置と再登場の有無。
 */
function findReferences(tokens) {
    const seen = new Set();
    const references = [];
    for (const token of tokens) {
        if (token.kind !== 'parameter') continue;
        references.push({
            raw: token.raw,
            order: references.length + 1,
            line: token.line,
            column: token.column,
            repeated: token.raw !== '?' && seen.has(token.raw),
        });
        seen.add(token.raw);
    }
    return references;
}

/**
 * @param {SqlToken[]} tokens コメントを除くトークン。
 * @returns {void} 括弧と文境界を確認。
 * @throws {SqlDiagnostic} 閉じ忘れ、不正な括弧、複数文。
 */
function checkBoundaries(tokens) {
    const opens = [];
    for (const [index, token] of tokens.entries()) {
        if (token.kind !== 'punctuation') continue;
        if (token.raw === '(') {
            opens.push(token);
        } else if (token.raw === ')') {
            if (!opens.pop()) throw new SqlDiagnostic('error', '対応する開き括弧がありません。', token);
        } else if (token.raw === ';') {
            if (opens.length > 0) throw new SqlDiagnostic('error', '括弧が閉じていません。', opens.at(-1));
            if (index < tokens.length - 1) throw new SqlDiagnostic('unsupported', '複数文は対象外です。', tokens[index + 1]);
        }
    }
    if (opens.length > 0) throw new SqlDiagnostic('error', '括弧が閉じていません。', opens.at(-1));
}

/**
 * @param {SqlToken} token 原文のトークン。
 * @param {SqlParser} parser 構文解析の結果。
 * @param {SqlRequest['keywords']} preference キーワードの表記設定。
 * @returns {string} キーワードの場合だけ設定を反映した原表記。
 */
function spelling(token, parser, preference) {
    if (!parser.keywords.has(token)) return token.raw;
    if (preference === 'lower') return token.raw.toLowerCase();
    if (preference === 'original') return token.raw;
    return token.raw.toUpperCase();
}

/**
 * @param {string} sql 原文。
 * @param {SqlToken[]} tokens コメントを含む解析済みトークン。
 * @param {SqlParser} parser キーワード・句・入れ子を判定した構文解析の結果。
 * @param {SqlRequest} options 方言と整形設定。
 * @returns {string} 字下げ・節区切りを適用したSQL。
 * @throws {SqlDiagnostic} 出力後の字句照合で変更不能の内容が変わった。
 */
function formatSql(sql, tokens, parser, options) {
    const vertical = options.style === 'vertical';
    const unit = Object.hasOwn(indentOptions, options.indent) ? indentOptions[options.indent] : indentOptions['2'];
    const output = [];
    const levels = [];
    let base = 0;
    let continuation = 0;
    let previous = null;
    let size = 0;
    /**
     * @param {string} part 出力の一部。
     * @throws {SqlDiagnostic} 出力が上限を超える。
     * @returns {void} 出力に追加。
     */
    const append = part => {
        size += part.length;
        if (size > OUTPUT_LIMIT) throw new SqlDiagnostic('unsupported', '出力が2 MiBを超えたため、結果を表示できません。');
        output.push(part);
    };

    for (const token of tokens) {
        const before = parser.verticalBefore.get(token);
        const after = parser.verticalAfter.get(previous);
        const clause = parser.clauses.has(token);
        const cteOpen = parser.cteBodyOpens.has(previous);
        const cteClose = parser.cteBodyCloses.has(token);
        if (cteClose || (vertical && before === -1)) {
            ({ base, continuation } = levels.pop());
        } else if (vertical && clause) {
            continuation = 0;
        }

        if (previous) {
            const original = sql.slice(previous.end, token.start);
            const startGroup = cteOpen || (vertical && after === 1 && previous.raw === '(');
            if (startGroup) {
                levels.push({ base, continuation });
                base += continuation + 1;
                continuation = 0;
            } else if (vertical && (before === 1 || (!clause && !cteClose && before !== -1 && after === 1))) {
                continuation = 1;
            }

            // 連結リテラルの間の改行と、行コメントが終わる位置を変えない。
            if (previous.kind === 'string' && token.kind === 'string') {
                append(original);
            } else if (previous.kind === 'line-comment' || clause || cteOpen || cteClose || (vertical && (before !== undefined || after !== undefined))) {
                append('\n' + unit.repeat(base + continuation));
            } else if (isComment(previous) || isComment(token)) {
                append(/\r|\n/.test(original) ? '\n' + unit.repeat(base + continuation) : ' ');
            } else if (token.kind === 'punctuation' && [',', ';', ')'].includes(token.raw)) {
                // 区切りの手前にレイアウト用の空白を足さない。
            } else if (parser.cteSpacesBefore.has(token) || parser.spacedOperators.has(token) || parser.spacedOperators.has(previous)
                || (previous.kind === 'punctuation' && previous.raw === ',')) {
                append(' ');
            } else if (original) {
                // 特にMySQLでは関数名と開き括弧の間の空白の有無が重要。
                append(' ');
            }
        }

        append(spelling(token, parser, options.keywords));
        previous = token;
    }

    append('\n');
    const formatted = output.join('');
    let formattedTokens;
    try {
        formattedTokens = tokenizeSql(formatted, options.dialect);
    } catch (error) {
        if (!(error instanceof SqlDiagnostic)) throw error;
        formattedTokens = [];
    }
    if (tokens.length !== formattedTokens.length || tokens.some((token, index) => {
        const candidate = formattedTokens[index];
        return token.kind !== candidate.kind || spelling(token, parser, options.keywords) !== candidate.raw;
    })) {
        throw new SqlDiagnostic('unsupported', '原文の区切りやトークンを保持できなかったため、整形結果を表示できません。');
    }
    return formatted;
}

/**
 * @param {string} dialect 方言識別子。
 * @param {number} order バインド順（1始まり）。
 * @returns {string} 指定方言のプレースホルダー。
 */
function parameterName(dialect, order) {
    if (dialect === 'postgresql') return '$' + order;
    if (dialect === 'oracle') return ':p' + order;
    if (dialect === 'sql-server') return '@p' + order;
    return '?';
}

/**
 * @param {string} sql 原文。
 * @param {SqlParser} parser WHERE条件の解析結果。
 * @param {SqlToken[]} originalTokens コメントを含む原文のトークン。
 * @returns {{sql: string, tokens: SqlToken[], parser: SqlParser, bindings: SqlBinding[]}} 値を置き換えて再解析したSQLと値一覧。
 * @throws {SqlDiagnostic} 単純な「列 = 値」以外の条件からは置換結果を生成しない。
 */
function parameterizeSql(sql, parser, originalTokens) {
    const pending = [...parser.whereConditions].reverse();
    if (pending.length === 0) {
        throw new SqlDiagnostic('unsupported', '列と値を = で比較するWHERE句が必要です。');
    }
    const values = [];
    while (pending.length) {
        const condition = pending.pop();
        if (condition.kind === 'group') {
            pending.push(condition.value);
        } else if (condition.kind === 'binary' && ['AND', 'OR'].includes(condition.operator)) {
            pending.push(condition.right, condition.left);
        } else if (condition.operator === '=' && condition.left.kind === 'column') {
            const value = condition.right;
            const raw = value.token?.raw ?? '';
            if (value.kind === 'number') {
                values.push(value.token);
            } else if (value.kind === 'string' && raw.startsWith("'") && !raw.includes('\\')) {
                values.push(value.token);
            } else {
                throw new SqlDiagnostic('unsupported', '比較値には通常の単一引用符付き文字列、または符号なしの数値を指定してください。', value.token);
            }
        } else {
            throw new SqlDiagnostic('unsupported', '最外側のWHERE句で、列と値を = で比較する条件を指定してください。', condition.token);
        }
    }

    let cursor = 0;
    const fragments = [];
    const replacements = new Map();
    const bindings = values.map((token, index) => {
        const order = index + 1;
        const raw = parameterName(parser.dialect, order);
        // 引用符が区切っていた後続のANDなどを名前付きパラメーターに結合させない。
        fragments.push(sql.slice(cursor, token.start), ' ' + raw + ' ');
        cursor = token.end;
        replacements.set(token, raw);
        return {
            order,
            raw,
            value: token.kind === 'string' ? token.raw.slice(1, -1).replaceAll("''", "'") : token.raw,
            kind: token.kind === 'string' ? '文字列' : '数値',
        };
    });
    fragments.push(sql.slice(cursor));
    const output = fragments.join('');

    // 置換位置のずれや隣接するトークンの結合を検出し、書き換え後の位置で整形する。
    try {
        const tokens = tokenizeSql(output, parser.dialect);
        const preserved = tokens.length === originalTokens.length && originalTokens.every((token, index) => {
            const replacement = replacements.get(token);
            return tokens[index].kind === (replacement ? 'parameter' : token.kind)
                && tokens[index].raw === (replacement ?? token.raw);
        });
        if (!preserved) throw new SqlDiagnostic('unsupported', '置換後のトークンを保持できませんでした。');
        const replacedParser = new SqlParser(tokens.filter(token => !isComment(token)), parser.dialect);
        replacedParser.parse();
        return { sql: output, tokens, parser: replacedParser, bindings };
    } catch (error) {
        if (!(error instanceof SqlDiagnostic)) throw error;
        // 置換後の行・列は原文の位置と一致するとは限らない。
        throw new SqlDiagnostic('unsupported', '置換後のSQLを確認できませんでした。');
    }
}

/**
 * @param {SqlRequest} request 選択済みの方言・処理・整形設定とSQL原文。
 * @returns {{status: 'ok'|'error'|'unsupported', message: string, line?: number, column?: number, references?: ReturnType<typeof findReferences>, bindings?: SqlBinding[], output?: string, suffix?: string}} 画面に表示する結果。
 */
export function processSql(request) {
    let references;
    try {
        if (!Object.hasOwn(dialectHelp, request.dialect)) throw new SqlDiagnostic('error', 'データベースを選んでください。');
        if (!['check', 'format'].includes(request.operation)) throw new SqlDiagnostic('error', '処理を選んでください。');
        const sql = request.input;
        if (encoder.encode(sql).length > INPUT_LIMIT) throw new SqlDiagnostic('error', '入力は512 KiBまでです。');
        const tokens = tokenizeSql(sql, request.dialect);
        references = findReferences(tokens);
        const syntax = tokens.filter(token => !isComment(token));
        if (syntax.length === 0) throw new SqlDiagnostic('error', 'SQL文を入力してください。');
        checkBoundaries(syntax);
        const parser = new SqlParser(syntax, request.dialect);
        parser.parse();
        const result = { status: 'ok', message: '対象範囲のチェック完了', references };
        if (request.operation === 'format') {
            if (request.parameterize) {
                if (parser.hasWith) throw new SqlDiagnostic('unsupported', 'WITH句を整形するには「値をパラメーター化」をオフにしてください。');
                if (references.length > 0) throw new SqlDiagnostic('unsupported', '既存のプレースホルダーや変数参照があるSQLは置換できません。');
                const replaced = parameterizeSql(sql, parser, tokens);
                result.output = formatSql(replaced.sql, replaced.tokens, replaced.parser, request);
                result.bindings = replaced.bindings;
                result.suffix = '-parameterized.sql';
                result.message += '。比較値をプレースホルダーに置き換え、整形しました。';
            } else {
                result.output = formatSql(sql, tokens, parser, request);
                result.suffix = '-formatted.sql';
                result.message += '。整形結果を表示しました。';
            }
        }
        if (result.output && encoder.encode(result.output).length > OUTPUT_LIMIT) {
            throw new SqlDiagnostic('unsupported', '出力が2 MiBを超えたため、結果を表示できません。');
        }
        return result;
    } catch (error) {
        if (!(error instanceof SqlDiagnostic)) throw error;
        return { status: error.status, message: error.message, line: error.line, column: error.column, references };
    }
}
