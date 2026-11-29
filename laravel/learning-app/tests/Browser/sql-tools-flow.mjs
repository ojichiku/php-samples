/** @file LaravelのSQLツールを利用者の操作順で確認する。 */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = new URL(process.env.TEST_BASE_URL ?? 'http://127.0.0.1:8000');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname));
const fixture = name => new URL('../fixtures/sql-tools/' + name, import.meta.url);
const artifacts = process.env.TEST_ARTIFACT_DIR;
if (artifacts) await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch();

try {
    for (const width of [320, 390, 1280]) {
        const page = await browser.newPage({
            viewport: { width, height: 900 },
            permissions: ['clipboard-read', 'clipboard-write'],
        });
        const unexpected = [];
        const processingRequests = [];
        const errors = [];
        let observeProcessing = false;
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => {
            if (observeProcessing && !/\/build\/assets\/.*\.js$/.test(new URL(request.url()).pathname)) {
                processingRequests.push(request.url());
            }
        });
        await page.route('**/*', route => {
            const request = route.request();
            if (new URL(request.url()).origin === base.origin && request.method() === 'GET') return route.continue();
            unexpected.push([request.method(), request.url()]);
            return route.abort();
        });

        const field = name => page.locator('#sql-' + name);
        const loadFile = async name => {
            await field('file').setInputFiles(fileURLToPath(fixture(name)));
            await field('file-status').getByText(name, { exact: true }).waitFor();
        };
        const run = async (operation, expected = /対象範囲のチェック完了/) => {
            await field(operation).click();
            await field('status').getByText(expected).waitFor();
        };

        assert.equal((await page.goto(new URL('/', base).href)).status(), 200);
        assert.equal((await page.goto(new URL('/sql-tools', page.url()).href)).status(), 200);
        await page.waitForURL('**/sql-tools');
        assert.equal(await page.locator('.site-header a.brand[aria-current=page]').count(), 0);
        await page.locator('.site-header a.brand').click();
        await page.locator('.tool-card.available').getByRole('link', { name: 'SQLをチェックする' }).click();
        await page.waitForURL('**/sql-tools');
        assert.equal(await page.locator('main .ad-preview').count(), 2);

        const scope = field('scope-title').locator('..');
        assert(await scope.getByText('SQLは1文ずつ入力してください。', { exact: false }).isVisible());
        const scopeToggle = scope.locator('summary');
        assert(await scope.getByText('WITH句は、非再帰CTE', { exact: false }).isHidden());
        await scopeToggle.focus();
        await page.keyboard.press('Enter');
        assert(await scope.getByText('WITH句は、非再帰CTE', { exact: false }).isVisible());
        await page.keyboard.press('Space');
        assert(await scope.getByText('WITH句は、非再帰CTE', { exact: false }).isHidden());

        await loadFile('format.sql');
        for (const operation of ['format', 'check']) assert(await field(operation).isDisabled());
        assert.equal(await field('parameterize').isChecked(), false);
        const reference = field('database-reference');
        assert(await reference.isHidden());
        const references = [
            ['mariadb', 'MariaDB', 'https://mariadb.com/docs/server/reference/sql-statements'],
            ['mysql', 'MySQL', 'https://dev.mysql.com/doc/refman/8.4/en/sql-statements.html'],
            ['oracle', 'Oracle Database', 'https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/toc.htm'],
            ['postgresql', 'PostgreSQL', 'https://www.postgresql.org/docs/current/sql-commands.html'],
            ['sql-server', 'SQL Server', 'https://learn.microsoft.com/en-us/sql/t-sql/language-reference'],
            ['sqlite', 'SQLite', 'https://sqlite.org/lang.html'],
        ];
        assert.deepEqual(await field('database').locator('option').allTextContents(), ['選択してください', ...references.map(([, label]) => label)]);
        for (const [dialect, label, url] of references) {
            await field('database').selectOption(dialect);
            assert((await reference.innerText()).startsWith(label));
            assert.equal(await reference.getAttribute('href'), url);
            assert.equal(await reference.getAttribute('target'), '_blank');
            assert.match(await reference.getAttribute('rel'), /noreferrer/);
        }
        await field('database').selectOption('');
        assert(await reference.isHidden());
        assert.equal(await reference.getAttribute('href'), null);
        await field('database').selectOption('sqlite');
        // 別タブへの遷移はPlaywrightで応答し、実ネットワークには送らない。
        const sqliteReferenceUrl = references.at(-1)[2];
        const navigation = [];
        await page.context().route(sqliteReferenceUrl, route => {
            const request = route.request();
            navigation.push({ url: request.url(), referer: request.headers().referer });
            return route.fulfill({ body: 'SQLite documentation test' });
        });
        const popupEvent = page.waitForEvent('popup');
        await reference.click();
        const popup = await popupEvent;
        await popup.waitForLoadState();
        assert.equal(popup.url(), sqliteReferenceUrl);
        assert.deepEqual(navigation, [{ url: sqliteReferenceUrl, referer: undefined }]);
        await popup.close();
        await page.bringToFront();
        observeProcessing = true;
        await run('format');
        assert.equal(await field('output').textContent(), await readFile(fixture('expected-standard.sql'), 'utf8'));
        await field('copy').click();
        await field('action-status').getByText('コピーしました。').waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await field('output').textContent());
        const downloadEvent = page.waitForEvent('download');
        await field('download').click();
        const download = await downloadEvent;
        assert.equal(download.suggestedFilename(), 'format-formatted.sql');
        assert.deepEqual(await readFile(await download.path()), await readFile(fixture('expected-standard.sql')));

        await field('style').selectOption('vertical');
        assert(await field('output').isHidden());
        assert(await field('download').isDisabled());
        await run('format');
        assert.equal(await field('output').textContent(), await readFile(fixture('expected-vertical.sql'), 'utf8'));

        await loadFile('utf8-bom-crlf.sql');
        await run('check');
        assert.match(await field('reference-rows').innerText(), /:id\s+3行13列/);
        assert(await field('download').isDisabled());

        await loadFile('insert-select-join-union.sql');
        await field('database').selectOption('postgresql');
        await field('style').selectOption('standard');
        await field('parameterize').check();
        await run('check');
        assert(await field('output-panel').isHidden());
        await field('parameterize').uncheck();
        assert.match(await field('status').textContent(), /対象範囲のチェック完了/);
        await run('format');
        assert.match(await field('output').textContent(), /WHERE p.name = '東京'/);
        await field('parameterize').check();
        assert(await field('output-panel').isHidden());
        await run('format');
        const expected = await readFile(fixture('expected-insert-select-parameterized.sql'), 'utf8');
        assert.equal(await field('output').textContent(), expected);
        assert.match(await field('binding-rows').innerText(), /\$1\s+東京[\s\S]*\$2\s+10/);
        if (artifacts && width !== 320) {
            await page.screenshot({ path: artifacts + `/sql-tools-${width}.png`, fullPage: true });
        }
        const parameterizedDownloadEvent = page.waitForEvent('download');
        await field('download').click();
        const parameterizedDownload = await parameterizedDownloadEvent;
        assert.equal(parameterizedDownload.suggestedFilename(), 'insert-select-join-union-parameterized.sql');
        assert.equal(await readFile(await parameterizedDownload.path(), 'utf8'), expected);
        await field('file').setInputFiles(fileURLToPath(fixture('invalid-utf8.sql')));
        await field('file-status').getByText(/UTF-8のファイルとして読み込めません/).waitFor();
        assert(await field('output').isVisible());
        assert.match(await field('text').inputValue(), /where p.name = '東京'/);

        await loadFile('existing-parameter.sql');
        await run('format', /既存のプレースホルダー/);
        assert(await field('download').isDisabled());
        await field('parameterize').uncheck();
        await run('format');
        assert.match(await field('output').textContent(), /\$1/);

        await field('database').selectOption('sql-server');
        assert(await field('output').isHidden());
        await loadFile('sql-server.sql');
        await run('check');
        assert.equal(await field('reference-title').textContent(), '変数参照');
        assert.match(await field('reference-rows').innerText(), /@id\s+3行12列/);

        await field('database').selectOption('postgresql');
        await field('style').selectOption('vertical');
        await field('indent').selectOption('tab');
        await loadFile('nested.sql');
        await run('format');
        assert.match(await field('output').textContent(), /\n\t\t\t\tSELECT\n/);

        await field('database').selectOption('sqlite');
        await field('indent').selectOption('2');
        // 同じ入力をチェックと整形の両方で使い、画面から保存可能になる条件を確かめる。
        for (const name of ['multiline-select', 'multi-table-join', 'nested-select-in-exists']) {
            await loadFile(name + '.sql');
            await run('check');
            assert(await field('output').isHidden());
            assert(await field('download').isDisabled());
            await run('format');
            assert.equal(await field('output').textContent(), await readFile(fixture('expected-' + name + '.sql'), 'utf8'));
            assert(!(await field('download').isDisabled()));
        }

        const invalidCases = [
            ['incomplete-where.sql', /^エラー。.*式または値が必要/],
            ['incomplete-before-order-by.sql', /^エラー。.*5行1列/],
            ['with-incomplete.sql', /^エラー。.*主文のSELECT/],
            ['with-recursive.sql', /^対象外・判定不能。.*再帰CTE/],
            ['select-list-subquery.sql', /^対象外・判定不能。.*副問い合わせ.*1行14列/],
        ];
        for (const [filename, diagnostic] of invalidCases) {
            await loadFile(filename);
            const original = await readFile(fixture(filename), 'utf8');
            for (const operation of ['check', 'format']) {
                await run(operation, diagnostic);
                assert.equal(await field('text').inputValue(), original);
                assert(await field('output').isHidden());
                assert(await field('copy').isDisabled());
                assert(await field('download').isDisabled());
            }
        }
        await field('style').selectOption('standard');
        await loadFile('with-multiple.sql');
        const withInput = await field('text').inputValue();
        await run('check');
        await run('format');
        const withOutput = await readFile(fixture('expected-with-multiple.sql'), 'utf8');
        assert.equal(await field('output').textContent(), withOutput);
        await scopeToggle.click();
        assert.equal(await field('text').inputValue(), withInput);
        assert.equal(await field('output').textContent(), withOutput);
        await scopeToggle.click();

        await field('parameterize').check();
        await run('format', /対象外・判定不能。.*パラメーター化.*オフ/);
        assert(await field('copy').isDisabled());
        assert(await field('download').isDisabled());
        await field('parameterize').uncheck();

        await field('indent').selectOption('tab');

        await loadFile('syntax-error.sql');
        await run('check', /^エラー。.*行.*列/);
        assert(await field('copy').isDisabled());
        await loadFile('multiple-statements.sql');
        await run('check', /^対象外・判定不能。.*複数文/);
        assert(await field('download').isDisabled());
        await field('text').fill('a'.repeat(512 * 1024 + 1));
        assert(await field('check').isDisabled());
        assert.match(await field('input-status').textContent(), /512 KiB/);
        await field('clear').click();
        assert.equal(await field('database').inputValue(), 'sqlite');
        assert.equal(await field('indent').inputValue(), 'tab');
        assert.equal(await field('text').inputValue(), '');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        assert.deepEqual(processingRequests, []);
        assert.deepEqual(unexpected, []);
        assert.deepEqual(errors, []);

        observeProcessing = false;
        await page.getByRole('link', { name: 'ツール一覧に戻る' }).click();
        assert.equal(new URL(page.url()).pathname, '/');
        await page.close();
        console.log(`SQLツール: ${width}pxで成功`);
    }
} finally {
    await browser.close();
}
