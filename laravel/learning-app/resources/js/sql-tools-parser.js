/** @file 単体CRUD文の限定文法と、整形で変更してよいキーワード・境界を確定する。 */
import { SqlDiagnostic } from './sql-tools-lexer.js';

/** @typedef {import('./sql-tools-lexer.js').SqlToken} SqlToken */
/**
 * @typedef {{kind: string, token?: SqlToken, value?: Expression, operator?: string, left?: Expression, right?: Expression}} Expression
 * 対応する式の構造。字下げと比較値の抽出に利用する。
 */

const operators = new Map([
    ['OR', 1], ['AND', 2], ['=', 3], ['!=', 3], ['<>', 3], ['<', 3], ['>', 3],
    ['<=', 3], ['>=', 3], ['IS', 3], ['IN', 3], ['LIKE', 3], ['?', 4], ['?|', 4],
    ['?&', 4], ['||', 5], ['+', 6], ['-', 6], ['*', 7], ['/', 7], ['%', 7],
    ['->', 8], ['->>', 8],
]);
const expressionBoundaries = new Set(['FROM', 'WHERE', 'GROUP', 'HAVING', 'ORDER', 'UNION']);
const structural = new Set([
    'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
    'DELETE', 'GROUP', 'HAVING', 'ORDER', 'BY', 'ASC', 'DESC', 'AS', 'IS', 'IN', 'LIKE',
    'AND', 'OR', 'NOT', 'NULL', 'TRUE', 'FALSE', 'EXISTS', 'LIMIT', 'OFFSET',
    'UNION', 'ALL', 'INTERSECT', 'EXCEPT', 'RETURNING', 'WITH', 'JOIN', 'LEFT', 'RIGHT', 'INNER',
    'OUTER', 'FULL', 'CROSS', 'NATURAL', 'APPLY', 'ON', 'USING', 'FOR', 'TOP', 'FETCH', 'CASE', 'WHEN',
    'THEN', 'ELSE', 'END', 'WINDOW', 'OVER', 'BETWEEN', 'COLLATE', 'DEFAULT', 'GO',
]);

/**
 * @param {SqlToken|undefined} token SQLトークン。
 * @returns {string} ASCIIキーワード候補。Unicode識別子はキーワードとみなさない。
 */
function keywordText(token) {
    return token?.kind === 'word' && /^[A-Za-z]+$/.test(token.raw) ? token.raw.toUpperCase() : '';
}

export class SqlParser {
    /**
     * @param {SqlToken[]} tokens コメントを除いたトークン。
     * @param {string} dialect 方言識別子。
     */
    constructor(tokens, dialect) {
        this.tokens = tokens;
        this.dialect = dialect;
        this.index = 0;
        this.keywords = new Set();
        this.clauses = new Set();
        this.verticalBefore = new Map();
        this.verticalAfter = new Map();
        this.spacedOperators = new Set();
        this.cteBodyOpens = new Set();
        this.cteBodyCloses = new Set();
        this.cteSpacesBefore = new Set();
        /** @type {SqlToken[]|null} 読み取り中のCTEが参照する非修飾の表名。 */
        this.cteReferences = null;
        this.hasWith = false;
        this.depth = 0;
        /** @type {Expression[]} 置換対象のWHERE条件を原文順に保持する。 */
        this.whereConditions = [];
    }

    /**
     * @param {number} [offset] 現在位置から先読みする件数。
     * @returns {SqlToken|undefined} 先読みトークン。
     */
    peek(offset = 0) {
        return this.tokens[this.index + offset];
    }

    /**
     * @returns {SqlToken} 現在のトークン。
     * @throws {SqlDiagnostic} 入力が終わっている。
     */
    take() {
        const token = this.peek();
        if (!token) this.error('SQL文が途中で終わっています。');
        this.index++;
        return token;
    }

    /**
     * @param {string} raw 比較する句読点や演算子。
     * @returns {boolean} 現在位置が一致するか。
     */
    at(raw) {
        const token = this.peek();
        return Boolean(token && ['punctuation', 'operator'].includes(token.kind) && token.raw === raw);
    }

    /**
     * @param {string} word 大文字のキーワード。
     * @returns {boolean} 現在位置が一致するか。
     */
    atWord(word) {
        return keywordText(this.peek()) === word;
    }

    /**
     * @param {string} raw 必須記号。
     * @returns {SqlToken} 一致した記号。
     * @throws {SqlDiagnostic} 記号がない。
     */
    punctuation(raw) {
        if (!this.at(raw)) this.error('記号「' + raw + '」が必要です。');
        return this.take();
    }

    /**
     * @param {string} word 必須キーワード。
     * @returns {SqlToken} 一致したキーワード。
     * @throws {SqlDiagnostic} 一致しない。
     */
    keyword(word) {
        if (!this.atWord(word)) {
            if (this.peek() && !this.at(';') && !this.at(')')) this.unsupported(word + ' を使う対応構文を入力してください。');
            this.error(word + ' が必要です。');
        }
        const token = this.take();
        this.keywords.add(token);
        return token;
    }

    /**
     * @param {string} message 診断の内容。
     * @returns {never} 確定した構文エラー。
     */
    error(message) {
        throw new SqlDiagnostic('error', message, this.peek());
    }

    /**
     * @param {string} [message] 診断の内容。
     * @returns {never} 対応できない文法。
     */
    unsupported(message = 'この書き方はチェックの対象範囲外です。') {
        throw new SqlDiagnostic('unsupported', message, this.peek());
    }

    /**
     * @returns {SqlToken} 識別子。
     * @throws {SqlDiagnostic} 名前がなく、または確定できない。
     */
    name() {
        const token = this.peek();
        if (token?.kind === 'identifier') return this.take();
        if (token?.kind === 'word' && !structural.has(keywordText(token))) return this.take();
        if (!token || this.at(')') || this.at(',') || this.at(';')) this.error('名前が必要です。');
        this.unsupported();
    }

    /** @returns {void} ドットで区切った名前を読む。 */
    qualifiedName() {
        this.name();
        while (this.at('.')) {
            this.take();
            this.name();
        }
    }

    /**
     * @param {Function} item 1項目のパーサー。
     * @param {boolean} [vertical] 項目間を縦に展開するか。
     * @returns {void} 1件以上の項目を消費。
     */
    list(item, vertical = false) {
        item();
        while (this.at(',')) {
            const comma = this.take();
            if (vertical) this.verticalAfter.set(comma, 0);
            item();
        }
    }

    /** @returns {void} 最外側の単体SQL文を解析。 */
    parse() {
        if (this.atWord('WITH')) {
            this.withSelect();
        } else if (this.atWord('SELECT')) {
            this.select(true);
        } else if (this.atWord('INSERT')) {
            this.keyword('INSERT');
            this.keyword('INTO');
            this.qualifiedName();
            if (this.at('(')) this.parenthesized(() => this.list(() => this.name()));
            if (this.atWord('SELECT')) {
                this.clauses.add(this.peek());
                this.select(true, 'INSERTに渡すSELECTの最上位のORDER BYは対象外です。');
            } else {
                if (!this.peek() || this.at(';')) this.error('INSERTにはVALUESまたはSELECTが必要です。');
                this.clauses.add(this.keyword('VALUES'));
                this.list(() => this.parenthesized(() => this.list(() => this.expression())));
            }
        } else if (this.atWord('UPDATE')) {
            this.keyword('UPDATE');
            this.qualifiedName();
            const set = this.keyword('SET');
            this.verticalAfter.set(set, 1);
            this.clauses.add(set);
            this.list(() => {
                this.qualifiedName();
                this.spacedOperators.add(this.punctuation('='));
                this.expression();
            }, true);
            this.whereClause(true);
        } else if (this.atWord('DELETE')) {
            this.keyword('DELETE');
            this.keyword('FROM');
            this.qualifiedName();
            this.whereClause(true);
        } else {
            this.unsupported('対応する単体のSELECT・INSERT・UPDATE・DELETEまたはWITH付きSELECTを入力してください。');
        }
        if (this.at(';')) this.take();
        if (this.peek()) this.unsupported();
    }

    /**
     * @param {SqlToken} token CTEまたは非修飾の表名のトークン。
     * @returns {string} 定義内で参照を照合するときの名前。
     */
    cteNameKey(token) {
        const quoted = token.kind === 'identifier';
        const close = token.raw.at(-1);
        const name = quoted ? token.raw.slice(1, -1).replaceAll(close + close, close) : token.raw;
        if (this.dialect === 'postgresql') return quoted ? name : name.toLowerCase();
        if (this.dialect === 'oracle') return quoted ? name : name.toUpperCase();
        return name.toLowerCase();
    }

    /**
     * @returns {void} 非再帰CTEの定義と主SELECTを消費する。
     * @throws {SqlDiagnostic} 定義の欠落、重複、再帰参照、または未対応のWITH構文。
     */
    withSelect() {
        this.keyword('WITH');
        this.hasWith = true;
        if (['RECURSIVE', 'FUNCTION', 'PROCEDURE'].includes(keywordText(this.peek()))) {
            this.unsupported('再帰CTEやWITH句内の関数・手続きの定義は対象外です。');
        }

        const definitions = new Map();
        const references = [];
        this.list(() => {
            const name = this.name();
            if (definitions.size > 0) this.clauses.add(name);
            const normalized = this.cteNameKey(name);
            if (definitions.has(normalized)) {
                throw new SqlDiagnostic('error', 'WITH句に同じCTE名が複数あります。', name);
            }

            definitions.set(normalized, references.length);
            this.cteReferences = [];
            references.push(this.cteReferences);
            if (this.at('(')) {
                this.cteSpacesBefore.add(this.peek());
                this.parenthesized(() => this.list(() => this.name()));
            }

            if (!this.atWord('AS')) this.error('CTEの定義にはASが必要です。');
            this.cteSpacesBefore.add(this.keyword('AS'));
            if (this.atWord('NOT') || this.atWord('MATERIALIZED')) this.unsupported('CTEのマテリアライズ指定は対象外です。');
            const open = this.punctuation('(');
            this.cteSpacesBefore.add(open);
            if (this.atWord('WITH')) this.unsupported('入れ子のWITH句は対象外です。');
            if (this.atWord('VALUES') || ['INSERT', 'UPDATE', 'DELETE', 'MERGE'].includes(keywordText(this.peek()))) {
                this.unsupported('CTEの定義内はSELECTだけに対応します。');
            }
            if (!this.atWord('SELECT')) this.error('CTEの定義内にSELECTが必要です。');
            this.select(false, 'CTEの定義内の最上位ORDER BYは対象外です。');
            if (!this.at(')') && this.peek()) this.unsupported();
            this.cteBodyOpens.add(open);
            this.cteBodyCloses.add(this.punctuation(')'));
        });
        this.cteReferences = null;

        for (const [index, tokens] of references.entries()) {
            for (const token of tokens) {
                const target = definitions.get(this.cteNameKey(token));
                if (target !== undefined && target >= index) {
                    throw new SqlDiagnostic('unsupported', 'CTE自身や後で定義するCTEへの参照は対象外です。', token);
                }
            }
        }
        if (['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'SEARCH', 'CYCLE', 'WITH'].includes(keywordText(this.peek()))) {
            this.unsupported('このWITH構文は対象外です。非再帰CTEと主文のSELECTを指定してください。');
        }
        if (!this.atWord('SELECT')) this.error('CTE定義の区切りにカンマ、または主文のSELECTが必要です。');
        this.clauses.add(this.peek());
        this.select(false);
    }

    /**
     * @param {boolean} collectConditions 各枝の最外側WHEREを値の置換に使うか。
     * @param {string} [unsupportedOrder] クエリー全体のORDER BYを対象外にする場合の診断。
     * @returns {void} SELECTの各枝と全体のORDER BYを消費する。
     */
    select(collectConditions, unsupportedOrder = '') {
        if (this.atWord('WITH')) this.unsupported('入れ子のWITH句は対象外です。');
        if (++this.depth > 96) this.unsupported('SELECTの入れ子が検査上限を超えました。');
        this.selectBranch(collectConditions);
        while (this.atWord('UNION')) {
            this.clauses.add(this.keyword('UNION'));
            if (this.atWord('ALL')) this.keyword('ALL');
            if (!this.atWord('SELECT')) {
                if (this.at('(') || this.atWord('DISTINCT')) this.unsupported('UNIONの直後はSELECTを指定してください。');
                this.error('UNIONの後にSELECTが必要です。');
            }
            this.clauses.add(this.peek());
            this.selectBranch(collectConditions);
        }
        if (this.atWord('ORDER')) {
            if (unsupportedOrder) this.unsupported(unsupportedOrder);
            this.clauses.add(this.keyword('ORDER'));
            this.keyword('BY');
            this.list(() => {
                this.expression();
                if (this.atWord('ASC')) this.keyword('ASC');
                else if (this.atWord('DESC')) this.keyword('DESC');
            });
        }
        this.depth--;
    }

    /**
     * @param {boolean} collectConditions このSELECTの最外側WHEREを値の置換に使うか。
     * @returns {void} SELECTの1枝をGROUP BY・HAVINGまで消費する。
     */
    selectBranch(collectConditions) {
        const select = this.keyword('SELECT');
        const listStart = this.atWord('DISTINCT') ? this.keyword('DISTINCT') : select;
        this.verticalAfter.set(listStart, 1);
        this.list(() => {
            if (this.atWord('FROM') || this.atWord('WHERE')) this.error('SELECTに項目がありません。');
            if (this.at('*')) {
                this.take();
            } else {
                this.expression();
                if (this.atWord('AS')) {
                    this.keyword('AS');
                    this.name();
                }
            }
        }, true);
        if (this.atWord('FROM')) {
            this.clauses.add(this.keyword('FROM'));
            this.list(() => {
                this.tableReference();
                this.joins();
            });
        }
        this.whereClause(collectConditions);
        if (this.atWord('GROUP')) {
            this.clauses.add(this.keyword('GROUP'));
            this.keyword('BY');
            this.list(() => this.expression());
        }
        if (this.atWord('HAVING')) {
            this.clauses.add(this.keyword('HAVING'));
            this.list(() => this.expression());
        }
    }

    /** @returns {void} 表・派生表と別名を消費する。 */
    tableReference() {
        const derived = this.at('(');
        if (derived) this.parenthesized(() => this.select(false), true);
        else {
            const name = this.peek();
            const start = this.index;
            this.qualifiedName();
            if (this.cteReferences && this.index === start + 1) this.cteReferences.push(name);
        }
        if (this.atWord('AS')) {
            if (this.dialect === 'oracle') this.unsupported('Oracle Databaseの表の別名はASなしで入力してください。');
            this.keyword('AS');
            this.name();
        } else if (derived || this.peek()?.kind === 'identifier'
            || (this.peek()?.kind === 'word' && !structural.has(keywordText(this.peek())))) {
            this.name();
        }
    }

    /** @returns {void} 対応するJOINとONの条件を順に消費する。 */
    joins() {
        let type = keywordText(this.peek());
        while (['JOIN', 'INNER', 'LEFT', 'CROSS'].includes(type)) {
            this.clauses.add(this.keyword(type));
            if (type !== 'JOIN') {
                if (type === 'LEFT' && this.atWord('OUTER')) this.keyword('OUTER');
                this.keyword('JOIN');
            }
            this.tableReference();
            if (type !== 'CROSS') {
                if (this.atWord('USING')) this.unsupported('JOINのUSINGは対象外です。');
                if (!this.atWord('ON')) this.error('JOINの結合条件にONが必要です。');
                this.verticalBefore.set(this.keyword('ON'), 1);
                this.expression(0, true);
            }
            type = keywordText(this.peek());
        }
    }

    /**
     * @param {boolean} topLevel 最外側のWHEREならパラメーター化用に式を保存する。
     * @returns {void} 任意のWHERE句を消費。
     */
    whereClause(topLevel) {
        if (!this.atWord('WHERE')) return;
        const where = this.keyword('WHERE');
        this.clauses.add(where);
        this.verticalAfter.set(where, 1);
        const condition = this.expression(0, true);
        if (topLevel) this.whereConditions.push(condition);
    }

    /**
     * @param {Function} content 括弧内のパーサー。
     * @param {boolean} [vertical] 縦に展開する構造か。
     * @returns {Expression|void} 括弧の内容。
     */
    parenthesized(content, vertical = false) {
        const open = this.punctuation('(');
        const result = content();
        if (!this.at(')') && this.peek() && !this.at(';')) this.unsupported();
        const close = this.punctuation(')');
        if (vertical) {
            this.verticalAfter.set(open, 1);
            this.verticalBefore.set(close, -1);
        }
        return result;
    }

    /**
     * @param {number} [minimum] この式に取り込む二項演算子の最小優先順位。
     * @param {boolean} [where] WHEREまたはONの条件内か。
     * @returns {Expression} 解析した式。
     * @throws {SqlDiagnostic} 未対応の演算子・式、または対応する式の書き誤り。
     */
    expression(minimum = 0, where = false) {
        if (++this.depth > 96) this.unsupported('式の入れ子が検査上限を超えました。');
        let left = this.atom(where);
        while (this.peek()) {
            const token = this.peek();
            if (!['operator', 'word'].includes(token.kind)) break;
            const operator = token.kind === 'word' ? keywordText(token) : token.raw;
            const precedence = operators.get(operator);
            if (precedence === undefined || precedence < minimum) break;
            if (['?', '?|', '?&', '->', '->>'].includes(operator) && this.dialect !== 'postgresql') this.unsupported();
            if (token.kind === 'word') this.keyword(operator);
            else this.spacedOperators.add(this.take());
            if (where && (operator === 'AND' || operator === 'OR')) this.verticalBefore.set(token, 0);
            let right;
            if (operator === 'IN') {
                this.parenthesized(() => {
                    if (this.atWord('SELECT') || this.atWord('WITH')) this.select(false);
                    else this.list(() => this.expression());
                }, this.atWordAt('SELECT', 1));
                right = { kind: 'complex' };
            } else if (operator === 'IS') {
                if (this.atWord('NOT')) this.keyword('NOT');
                this.keyword('NULL');
                right = { kind: 'complex' };
            } else {
                right = this.expression(precedence + 1, where);
            }
            left = { kind: 'binary', operator, left, right };
        }
        this.depth--;
        return left;
    }

    /**
     * @param {string} word 大文字のキーワード。
     * @param {number} offset 先読み位置。
     * @returns {boolean} 一致の有無。
     */
    atWordAt(word, offset) {
        return keywordText(this.peek(offset)) === word;
    }

    /**
     * @param {boolean} where WHEREまたはONの式か。
     * @returns {Expression} 単一値または括弧・接頭辞付きの式。
     */
    atom(where) {
        const token = this.peek();
        if (!token || this.at(')') || this.at(',') || this.at(';') || expressionBoundaries.has(keywordText(token))) {
            this.error('式または値が必要です。');
        }
        if (this.at('(')) {
            const open = this.peek();
            if (this.atWordAt('SELECT', 1) || this.atWordAt('WITH', 1)) this.unsupported('この位置での副問い合わせは対象外です。');
            const value = this.parenthesized(() => this.expression(0, where));
            if (where && ['AND', 'OR'].includes(value.operator)) {
                this.verticalAfter.set(open, 1);
                this.verticalBefore.set(this.tokens[this.index - 1], -1);
            }
            return { kind: 'group', value };
        }
        if (this.atWord('EXISTS')) {
            this.keyword('EXISTS');
            this.parenthesized(() => this.select(false), true);
            return { kind: 'complex' };
        }
        if (this.at('+') || this.at('-') || this.atWord('NOT')) {
            if (this.atWord('NOT')) this.keyword('NOT');
            else this.take();
            // 単項演算子が過度に連続する入力も式の深さ制限で止める。
            return { kind: 'unary', token, value: this.expression(9, where) };
        }
        let kind = token.kind;
        if (['parameter', 'number', 'string', 'special'].includes(kind)) {
            this.take();
        } else if (this.atWord('NULL')) {
            this.keyword('NULL');
            kind = 'null';
        } else if (this.atWord('TRUE') || this.atWord('FALSE')) {
            if (!['sqlite', 'postgresql', 'mysql', 'mariadb'].includes(this.dialect)) this.unsupported();
            this.keyword(token.raw.toUpperCase());
            kind = 'boolean';
        } else {
            this.qualifiedName();
            kind = 'column';
            if (this.at('(')) {
                this.parenthesized(() => {
                    if (this.at('*')) this.take();
                    else if (!this.at(')')) this.list(() => this.expression());
                });
                kind = 'call';
            }
        }
        if (this.at('::')) {
            if (this.dialect !== 'postgresql') this.unsupported();
            this.take();
            this.qualifiedName();
            return { kind: 'complex' };
        }
        return { kind, token };
    }
}
