/** @file 既存の手動テストと同じSQLで、方言別の構文判定と書き換えを確認する。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { INPUT_LIMIT, processSql } from '../../resources/js/sql-tools-engine.js';

/**
 * @param {string} name 拡張子なしのテストファイル名。
 * @returns {string} SQL原文。
 */
const fixture = name => readFileSync(new URL('../fixtures/sql-tools/' + name + '.sql', import.meta.url), 'utf8');

/**
 * @param {string} input SQL原文。
 * @param {Partial<import('../../resources/js/sql-tools-engine.js').SqlRequest>} [options] 方言と処理の指定。
 * @returns {ReturnType<typeof processSql>} 構文チェックまたは書き換えの結果。
 */
const run = (input, options) => processSql({ dialect: 'sqlite', operation: 'check', input, ...options });

const dialectCases = [
    ['sqlite', [['?2', 1, 8], ['?', 1, 12], [':name', 1, 15], [':name', 1, 22, true], ['@n', 1, 29], ['$x', 1, 33], ['?', 1, 37]]],
    ['oracle', [[':id', 3, 7]]],
    ['sql-server', [['@id', 3, 12]]],
    ['postgresql', [['$1', 3, 12], ['$1', 3, 30, true]]],
    ['mysql', [['?', 3, 12], ['?', 3, 27]]],
    ['mariadb', [['?', 3, 12]]],
];

for (const [dialect, expected] of dialectCases) {
    test(dialect + ' の参照を引用やコメントと区別する', () => {
        const original = fixture(dialect);
        const checked = run(original, { dialect });
        assert.equal(checked.status, 'ok');
        assert.equal(checked.output, undefined);
        assert.deepEqual(checked.references, expected.map(([raw, line, column, repeated = false], index) => ({
            raw, line, column, repeated, order: index + 1,
        })));

        for (const style of ['standard', 'vertical']) {
            const options = { dialect, style, operation: 'format' };
            const formatted = run(original, options);
            assert.equal(formatted.status, 'ok');
            assert.deepEqual(formatted.references, checked.references);
            assert.equal(run(formatted.output, options).output, formatted.output);
        }
    });
}

// 手動用SQLと出力例を共有し、方言による差がない対応構文を比較する。
for (const [dialect] of dialectCases) {
    for (const name of ['multiline-select', 'multi-table-join', 'nested-select-in-exists']) {
        test(dialect + ' で ' + name + ' の構文チェックと整形結果が一致する', () => {
            const original = fixture(name);
            const checked = run(original, { dialect });
            assert.equal(checked.status, 'ok');
            assert.equal(checked.output, undefined);

            const options = { dialect, operation: 'format', style: 'vertical', indent: '2', keywords: 'upper' };
            const formatted = run(original, options);
            assert.equal(formatted.status, 'ok');
            assert.equal(formatted.output, fixture('expected-' + name));
            assert.equal(run(formatted.output, options).output, formatted.output);
        });
    }

    test(dialect + ' で式の途中で終わるWHEREをエラーと判定する', () => {
        for (const operation of ['check', 'format']) {
            const result = run(fixture('incomplete-where'), { dialect, operation });
            assert.equal(result.status, 'error');
            assert.equal(result.message, '式または値が必要です。');
            assert.equal(result.output, undefined);

            const beforeOrderBy = run(fixture('incomplete-before-order-by'), { dialect, operation });
            assert.equal(beforeOrderBy.output, undefined);
        }
    });

    test(dialect + ' でSELECT項目に置く副問い合わせを対象外と判定する', () => {
        for (const operation of ['check', 'format']) {
            const result = run(fixture('select-list-subquery'), { dialect, operation });
            assert.equal(result.status, 'unsupported');
            assert.equal(result.message, 'この位置での副問い合わせは対象外です。');
            assert.equal(result.line, 1);
            assert.equal(result.column, 14);
            assert.equal(result.output, undefined);
        }
    });
}

// 後続の句があっても、対応構文の式が欠けていれば構文エラーになるべき。
test('WHEREの式を欠いたとき、後続のORDER BYをエラー位置として表示する', () => {
    const original = fixture('incomplete-before-order-by');
    const results = dialectCases.flatMap(([dialect]) => ['check', 'format'].map(operation => {
        const { status, line, column } = run(original, { dialect, operation });
        return { dialect, operation, status, line, column };
    }));
    assert.deepEqual(results, results.map(result => ({ ...result, status: 'error', line: 5, column: 1 })));
});

for (const [dialect] of dialectCases) {
    test(dialect + ' で複数の非再帰CTEの定義と参照を整形する', () => {
        const input = fixture('with-multiple');
        assert.equal(run(input, { dialect }).status, 'ok');

        const formatted = run(input, { dialect, operation: 'format' });
        assert.equal(formatted.output, fixture('expected-with-multiple'));
        assert.equal(run(formatted.output, { dialect, operation: 'format' }).output, formatted.output);

        const single = 'with active_orders as (select id from orders) select id from active_orders';
        const options = { dialect, operation: 'format', style: 'vertical', indent: 'tab', keywords: 'lower' };
        const vertical = run(single, options).output;
        assert.equal(vertical, 'with active_orders as (\n\tselect\n\t\tid\n\tfrom orders\n)\nselect\n\tid\nfrom active_orders\n');
        assert.equal(run(vertical, options).output, vertical);
    });
}

test('CTEと主文のプレースホルダーを原文順に保持し、パラメーター化を止める', () => {
    const input = fixture('with-references-postgresql');
    const dialect = 'postgresql';
    const checked = run(input, { dialect, parameterize: true });
    assert.equal(checked.status, 'ok');
    assert.deepEqual(checked.references.map(({ raw, line }) => [raw, line]), [['$1', 2], ['$2', 3], ['$3', 4]]);

    const formatted = run(input, { dialect, operation: 'format', indent: '4', keywords: 'original' });
    assert.match(formatted.output, /^WiTh active_orders aS \(\n    -- \$9 はコメント\n    select/m);
    assert.match(formatted.output, /'WITH; \$8'/);
    assert.deepEqual(formatted.references, checked.references);
    assert.equal(run(input, { dialect, operation: 'format', parameterize: true }).message,
        'WITH句を整形するには「値をパラメーター化」をオフにしてください。');
});

test('CTEの定義の不足と対象外を区別する', () => {
    const cases = [
        [fixture('with-incomplete'), 'error', /主文のSELECT/],
        ['WITH x (id) (SELECT id FROM t) SELECT id FROM x;', 'error', /AS/],
        ['WITH x AS SELECT id FROM t;', 'error', /記号/],
        ['WITH x AS (SELECT id FROM t; SELECT id FROM x;', 'error', /括弧が閉じていません/],
        ['WITH x AS () SELECT * FROM x;', 'error', /定義内にSELECT/],
        ['WITH x AS (SELECT id FROM t) y AS (SELECT id FROM t) SELECT * FROM x;', 'error', /区切りにカンマ/],
        ['WITH x AS (SELECT id FROM t), x AS (SELECT id FROM t) SELECT * FROM x;', 'error', /CTE名/],
        [fixture('with-recursive'), 'unsupported', /再帰CTE/],
        ['WITH x AS (SELECT id FROM x) SELECT id FROM x;', 'unsupported', /CTE自身/],
        ['WITH x AS (SELECT id FROM y), y AS (SELECT id FROM t) SELECT * FROM x;', 'unsupported', /後で定義/],
        ['WITH x AS (SELECT id FROM t ORDER BY id) SELECT id FROM x;', 'unsupported', /最上位ORDER BY/],
        ['WITH x AS (SELECT id FROM t) DELETE FROM x;', 'unsupported', /主文のSELECT/],
        ['WITH x AS (DELETE FROM t) SELECT id FROM x;', 'unsupported', /定義内はSELECT/],
        ['WITH x AS MATERIALIZED (SELECT id FROM t) SELECT id FROM x;', 'unsupported', /マテリアライズ/],
        ['WITH x AS NOT MATERIALIZED (SELECT id FROM t) SELECT id FROM x;', 'unsupported', /マテリアライズ/],
        ['WITH x AS (SELECT id FROM t) SEARCH DEPTH FIRST BY id SET path SELECT id FROM x;', 'unsupported', /主文のSELECT/],
        ['WITH x AS (SELECT id FROM t) CYCLE id SET mark USING path SELECT id FROM x;', 'unsupported', /主文のSELECT/],
        ['WITH x AS (WITH y AS (SELECT id FROM t) SELECT id FROM y) SELECT id FROM x;', 'unsupported', /入れ子/],
        [';WITH x AS (SELECT id FROM t) SELECT id FROM x;', 'unsupported', /複数文/],
    ];
    for (const [input, status, message] of cases) {
        for (const operation of ['check', 'format']) {
            const result = run(input, { operation });
            assert.equal(result.status, status, input);
            assert.match(result.message, message);
            assert.equal(result.output, undefined);
        }
    }
    const qualified = 'WITH x AS (SELECT id FROM schema_name.x WHERE id IN (SELECT id FROM schema_name.y)) SELECT id FROM x;';
    assert.equal(run(qualified).status, 'ok');
    assert.equal(run('WITH "X" AS (SELECT id FROM x) SELECT id FROM "X";', { dialect: 'postgresql' }).status, 'ok');
    assert.equal(run('WITH "X" AS (SELECT id FROM x) SELECT id FROM "X";', { dialect: 'oracle' }).status, 'unsupported');
});

test('了承した標準と縦展開の結果、2・4スペース・タブとキーワード表記', () => {
    const original = fixture('format');
    assert.equal(run(original, { operation: 'format' }).output, fixture('expected-standard'));
    assert.equal(run(original, { operation: 'format', style: 'vertical' }).output, fixture('expected-vertical'));
    for (const [indent, unit] of [['4', '    '], ['tab', '\t']]) {
        assert.equal(run(original, { operation: 'format', style: 'vertical', indent }).output,
            fixture('expected-vertical').replace(/^  /gm, unit));
    }
    assert.match(run(original, { operation: 'format', keywords: 'original' }).output, /^SeLeCt id, name\nFrOm products\nWhErE.*AnD/m);
    assert.match(run(original, { operation: 'format', keywords: 'lower' }).output, /^select id, name\nfrom products\nwhere.*and/m);
    assert.equal(run('select INSerTıon, éXists, "SeLeCt" from MiXeD;', { operation: 'format' }).output,
        'SELECT INSerTıon, éXists, "SeLeCt"\nFROM MiXeD;\n');
});

test('多段の副問い合わせと括弧付き論理条件をタブで展開する', () => {
    const options = { dialect: 'postgresql', operation: 'format', style: 'vertical', indent: 'tab' };
    const original = fixture('nested');
    const output = run(original, options).output;
    assert.match(output, /FROM \(\n\tSELECT\n\t\tid,/);
    assert.match(output, /\n\) p\nWHERE\n\t\(/);
    assert.match(output, /\n\t\tOR \(\n\t\t\tp.id = 1\n\t\t\tAND EXISTS \(\n\t\t\t\tSELECT/);
    assert.match(output, /\n\t\t\t\)\n\t\t\)\n\t\)\n\tAND p.active = 1;/);
    assert.equal(run(output, options).output, output);
});

test('CRUD、演算子の字句境界、引用・コメント内部を保持する', () => {
    for (const name of ['insert', 'update', 'delete']) {
        const result = run(fixture(name), { operation: 'format', style: 'vertical' });
        assert.equal(result.status, 'ok');
        assert.equal(result.references[0].raw, ':id');
    }
    assert.equal(run(fixture('operator-spacing'), { operation: 'format' }).output, 'SELECT 1 - -2;\n');
    assert.match(run(fixture('oracle'), { dialect: 'oracle', operation: 'format' }).output, /^SELECT \/\*\+ FIRST_ROWS\(1\) \*\/ q'\[東京's :skip; --\]'/);
    assert.match(run(fixture('mysql'), { dialect: 'mysql', operation: 'format' }).output, /FROM products # \? skip\nWHERE/);
    const selected = "select 'a\r\nb' /* c\r\nd */ from t;";
    const output = run(selected, { operation: 'format' }).output;
    assert.match(output, /'a\r\nb'/);
    assert.match(output, /\/\* c\r\nd \*\//);
    assert.doesNotMatch(output, /\r\nFROM/);
});

test('SQLのモードや空白の意味を確定できない入力から結果を作らない', () => {
    for (const dialect of ['mysql', 'mariadb']) {
        const mysql = { dialect, operation: 'format' };
        assert.equal(run('select COUNT(x), COUNT (x) from t;', mysql).output, 'SELECT COUNT(x), COUNT (x)\nFROM t;\n');
        for (const input of ['select /*! STRAIGHT_JOIN */ id from t;', 'select /*M! foo */ id from t;']) {
            const result = run(input, mysql);
            assert.equal(result.status, 'unsupported');
            assert.equal(result.output, undefined);
        }
    }
    const folded = run("select 'a'\n'b';", { dialect: 'postgresql', operation: 'format' });
    assert.equal(folded.status, 'unsupported');
    assert.equal(folded.output, undefined);
});

test('6方言のパラメーター化で整形と同時に実行し、文字列と大きい数値を保持する', () => {
    const expected = {
        sqlite: ['?', '?', '?', '?'],
        mysql: ['?', '?', '?', '?'],
        mariadb: ['?', '?', '?', '?'],
        postgresql: ['$1', '$2', '$3', '$4'],
        oracle: [':p1', ':p2', ':p3', ':p4'],
        'sql-server': ['@p1', '@p2', '@p3', '@p4'],
    };
    for (const [dialect, targets] of Object.entries(expected)) {
        const [name, alias, code, score] = targets;
        const result = run(fixture('parameterize'), { operation: 'format', parameterize: true, dialect });
        assert.equal(result.output, `SELECT id\nFROM products\nWHERE (name = ${name} OR alias = ${alias}) AND code = ${code} AND score = ${score};\n`);
        assert.equal(result.suffix, '-parameterized.sql');
        assert.deepEqual(result.bindings, ['東京\'店', '東京\'店', '00123', '9007199254740993'].map((value, index) => ({
            value, raw: targets[index], kind: index === 3 ? '数値' : '文字列', order: index + 1,
        })));
    }
});

test('引用符に隣接するANDが置換後のパラメーター名に結合しない', () => {
    const input = "select name from products where name='東京'and active=1;";
    for (const [dialect, first, second] of [['oracle', ':p1', ':p2'], ['postgresql', '$1', '$2'], ['sql-server', '@p1', '@p2']]) {
        const result = run(input, { dialect, operation: 'format', parameterize: true });
        assert.equal(result.output, `SELECT name\nFROM products\nWHERE name = ${first} AND active = ${second};\n`);
    }
});

test('パラメーター化を既存参照、列以外、未対応の値やWHEREなしで止める', () => {
    const options = { dialect: 'postgresql', operation: 'format', parameterize: true };
    const input = fixture('existing-parameter');
    assert.match(run(input, options).message, /既存のプレースホルダー/);
    for (const where of ["fn(name)='A'", "name='A' OR city IN ('B')", 'a=-1', 'a=NULL', 'a=$$foo$$', 'a::text=1', 'a=1+2', "a=E'AB'"]) {
        const result = run('select name from t where ' + where + ';', options);
        assert.equal(result.status, 'unsupported');
        assert.equal(result.output, undefined);
    }
    assert.equal(run('insert into t values (1);', options).status, 'unsupported');
});

test('検査対象の誤りの位置と判定対象外を区別する', () => {
    for (const [name, message] of [
        ['syntax-error', /SELECTに項目/], ['incomplete-paren', /括弧/],
        ['incomplete-string', /引用符/], ['incomplete-comment', /コメント/],
    ]) {
        for (const options of [{ operation: 'check' }, { operation: 'format' }, { operation: 'format', parameterize: true }]) {
            const result = run(fixture(name), options);
            assert.equal(result.status, 'error');
            assert.match(result.message, message);
            assert.ok(result.line > 0 && result.column > 0);
            assert.equal(result.output, undefined);
        }
    }
    assert.equal(run(fixture('multiple-statements')).status, 'unsupported');
    assert.equal(run(fixture('with-recursive')).status, 'unsupported');
    assert.equal(run('INSERT OR REPLACE INTO t VALUES (1);').status, 'unsupported');
    assert.equal(run('').status, 'error');
});

test('UTF-8のサイズ制限とファイル原文のCRLF上の参照位置', () => {
    const crlf = fixture('utf8-bom-crlf').replace(/^\uFEFF/, '');
    assert.deepEqual(run(crlf).references, [{ raw: ':id', order: 1, line: 3, column: 13, repeated: false }]);
    const head = 'SELECT 1; /*';
    const tail = '*/';
    const core = 'a'.repeat(INPUT_LIMIT - head.length - tail.length);
    assert.equal(run(head + core + tail).status, 'ok');
    assert.match(run(head + core + 'a' + tail).message, /512 KiB/);
    assert.match(run(head + '界'.repeat(INPUT_LIMIT / 3) + tail).message, /512 KiB/);
});

test('対応する節、関数、別名と非対応の追加句を区別する', () => {
    const input = 'select distinct shop.id AS code, count(*) from stores AS shop where id in (1, 2) and name is not null group by shop.id having count(*)>0 order by shop.id asc, count(*) desc;';
    const result = run(input, { operation: 'format' });
    assert.equal(result.status, 'ok');
    assert.equal(result.output, 'SELECT DISTINCT shop.id AS code, count(*)\nFROM stores AS shop\nWHERE id IN (1, 2) AND name IS NOT NULL\nGROUP BY shop.id\nHAVING count(*) > 0\nORDER BY shop.id ASC, count(*) DESC;\n');
    const derived = run('select value from (select 1 AS value) AS derived;', { operation: 'format' });
    assert.equal(derived.status, 'ok');
    for (const input of [
        'select 1 from sales AS s;', 'select 1 from (select 1 from sales) AS q;',
        'select 1 from products where code IS DISTINCT FROM NULL;',
    ]) {
        assert.equal(run(input, { dialect: 'oracle' }).status, 'unsupported');
    }

    for (const input of ['select id from;', 'select id from t order;', 'select );', 'select id from t where;', 'select 1+;']) {
        assert.equal(run(input).status, 'error');
    }
    assert.equal(run('select i from t limit 1;').status, 'unsupported');
    assert.equal(run('select true, false;', { dialect: 'sql-server' }).status, 'unsupported');
    assert.equal(run('select true, false;').status, 'ok');
    assert.equal(run('select ::?;').status, 'unsupported');
    assert.equal(run('select (select 1);').status, 'unsupported');
});

test('字句の方言差、エスケープと正しく閉じていない引用を区別する', () => {
    const pg = { operation: 'format', dialect: 'postgresql' };
    const mysql = { operation: 'format', dialect: 'mysql' };
    assert.equal(run("select E'a\\'b' /* outer /* nested */ end */, doc ?& $1, doc->>'x';", pg).status, 'ok');
    assert.equal(run("select `a``b`, 'c\\'d', @variable; -- comment", mysql).status, 'ok');
    assert.equal(run("select q'{a } b}' from dual;", { dialect: 'oracle' }).status, 'ok');
    assert.equal(run('select [a]]b] from dbo.t;', { dialect: 'sql-server' }).status, 'ok');
    assert.equal(run("select X'AB';").status, 'ok');
    assert.equal(run("select q'{abc' from dual;", { dialect: 'oracle' }).status, 'error');
    assert.equal(run("select $tag$abc;", { dialect: 'postgresql' }).status, 'error');
    assert.equal(run('select 1 /* outer /* inner */;', { dialect: 'sql-server' }).status, 'error');
    assert.equal(run('select 1 § 2;').status, 'unsupported');
    assert.equal(run('select 1--2;', mysql).status, 'ok');
    assert.equal(run('select 1--2;', mysql).output, 'SELECT 1 - -2;\n');
});

test('未選択・未対応の処理、入れ子と出力上限で結果を返さない', () => {
    assert.equal(run('select 1;', { dialect: 'unknown' }).status, 'error');
    assert.equal(run('select 1;', { operation: 'unknown' }).status, 'error');
    const deep = 'select ' + '('.repeat(97) + '1' + ')'.repeat(97) + ';';
    assert.match(run(deep).message, /入れ子/);
    const nested = 'select 1 where exists ('.repeat(15) + 'select id from t where a=1' + ' and a=1'.repeat(20000) + ')'.repeat(15) + ';';
    const result = run(nested, { operation: 'format', style: 'vertical', indent: '4' });
    assert.equal(result.status, 'unsupported');
    assert.match(result.message, /2 MiB/);
    assert.equal(result.output, undefined);
});

test('6方言でJOINとUNIONを含むINSERT SELECTをチェック・整形・置換する', () => {
    const original = fixture('insert-select-join-union');
    const expected = fixture('expected-insert-select-parameterized');
    const placeholders = {
        sqlite: ['?', '?'], oracle: [':p1', ':p2'], 'sql-server': ['@p1', '@p2'],
        postgresql: ['$1', '$2'], mysql: ['?', '?'], mariadb: ['?', '?'],
    };

    for (const [dialect, [first, second]] of Object.entries(placeholders)) {
        const checked = run(original, { dialect, parameterize: true });
        assert.equal(checked.status, 'ok');
        assert.equal(checked.output, undefined);
        const plain = run(original, { dialect, operation: 'format' });
        assert.equal(plain.output, expected.replace('$1', "'東京'").replace('$2', '10'));
        const converted = run(original, { dialect, operation: 'format', parameterize: true });
        assert.equal(converted.status, 'ok');
        assert.equal(converted.output, expected.replace('$1', first).replace('$2', second));
        assert.equal(converted.suffix, '-parameterized.sql');
        assert.deepEqual(converted.bindings.map(({ raw, value }) => [raw, value]), [[first, '東京'], [second, '10']]);
    }
});

test('複数JOINのONと入れ子のUNIONをタブで展開し、括弧と結合順を保つ', () => {
    const original = "select p.id from products as p inner join categories c on (p.category_id=c.id and c.active=1) left outer join (select id from tags union select id from old_tags) q on q.id=p.id cross join flags f where p.score=10;";
    const options = { dialect: 'postgresql', operation: 'format', style: 'vertical', indent: 'tab' };
    const { output } = run(original, options);
    assert.match(output, /INNER JOIN categories c\n\tON \(\n\t\tp.category_id = c.id\n\t\tAND c.active = 1\n\t\)/);
    assert.match(output, /LEFT OUTER JOIN \(\n\tSELECT\n\t\tid\n\tFROM tags\n\tUNION\n\tSELECT\n\t\tid\n\tFROM old_tags\n\) q\n\tON q.id = p.id\nCROSS JOIN flags f\nWHERE\n\tp.score = 10;/);
    assert.equal(run(output, options).output, output);
    assert.equal(run('select t.i from t join u on t.i=u.i;').status, 'ok');
});

test('UNION全体の並べ替え、枝順、コメント、各枝の既存参照を保つ', () => {
    const options = { operation: 'format' };
    assert.equal(run(fixture('union-order'), options).output, 'SELECT id\nFROM products -- a branch comment\nUNION ALL\nSELECT id\nFROM archived_products\nUNION\nSELECT id\nFROM seasonal_products\nORDER BY id DESC;\n');
    const input = 'select c from t where c = $1 union select d from u where d = $2 order by c;';
    const result = run(input, { dialect: 'postgresql', operation: 'format' });
    assert.deepEqual(result.references.map(({ raw }) => raw), ['$1', '$2']);
    assert.match(result.output, /WHERE d = \$2\nORDER BY c;/);
    for (const nested of [
        'select a from t where exists (select a from t union select a from u);',
        'select a from t where a in (select a from t union all select a from u);',
    ]) {
        assert.equal(run(nested, options).status, 'ok');
    }
});

test('不足したJOIN・UNION・INSERTの構文を対象外の構文と区別する', () => {
    for (const input of [
        'select t.id from t join u where t.id=1;',
        'select t.id from t inner join u on;',
        'select id from t union all;',
        'insert into history (id);',
    ]) {
        assert.equal(run(input).status, 'error', input);
    }
    for (const input of [
        'select t.id from t right join u on t.id=u.id;',
        'select t.id from t full outer join u on t.id=u.id;',
        'select id from t natural join u;',
        'select t.id from t join u using (id);',
        'select t.id from t cross apply t.id;',
        'select id from t union (select id from u);',
        'select id from t union distinct select id from u;',
        'select id from t order by id union select id from u;',
        'insert into history select id from t order by id;',
        'insert into history select id from t on conflict do nothing;',
    ]) {
        assert.equal(run(input).status, 'unsupported', input);
    }
    const deep = 'select * from ('.repeat(97) + 'select id from t' + ') x'.repeat(97);
    assert.match(run(deep).message, /SELECTの入れ子/);
});

test('WHEREのないUNION枝と入れ子のWHEREは保持し、対象条件の失敗で全体を停止する', () => {
    const options = { dialect: 'postgresql', operation: 'format', parameterize: true, style: 'vertical', keywords: 'lower' };
    const input = "select id from (select id from t where status='active') s union select id from u where id=1 union all select id from v where id=2;";
    const result = run(input, options);
    assert.match(result.output, /status = 'active'/);
    assert.match(result.output, /id = \$1[\s\S]*id = \$2/);
    assert.deepEqual(result.bindings.map(({ value }) => value), ['1', '2']);
    for (const query of [
        'select id from t where id=1 union select id from u where id is null;',
        'select id from (select id from t where id=$7) s where id=1;',
        'select id from t where id=1 union select id from u join v on u.id=$1 where u.id=2;',
    ]) {
        const rejected = run(query, options);
        assert.equal(rejected.status, 'unsupported');
        assert.equal(rejected.output, undefined);
        assert.equal(rejected.bindings, undefined);
    }
});
