/** @file サーバー生成を4幅で操作し、コピー/検証/CSRF/メニューを確認するCLI。広告仮枠付きの起動済みLaravelが必要。TEST_BASE_URLへGET/POSTし、TEST_ARTIFACT_DIRへ結果JSONだけを保存する。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:8000';
const output = process.env.TEST_ARTIFACT_DIR || path.resolve(__dirname, '../../test-results/browser/tools');

/**
 * 横はみ出しがないことを確認する。
 * @param {import("playwright").Page} page 検証するページ。
 * @returns {Promise<void>} 幅の確認完了。
 * @throws {Error} はみ出しまたはブラウザー操作の失敗（Promiseの拒否）。
 */
async function noOverflow(page) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'unexpected horizontal scrolling');
}

(async () => {
    fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ headless: true });
    const results = [];
    try {
        for (const width of [320, 375, 768, 1280]) {
            const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
            const page = await context.newPage();
            const errors = [];
            const external = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('request', request => {
                if (new URL(request.url()).origin !== new URL(base).origin) external.push(new URL(request.url()).origin);
            });
            assert.equal((await page.goto(base + '/password-generator')).status(), 200);
            assert.equal(page.url(), base + '/password-generator/generate');
            assert.equal((await page.goto(base)).status(), 200);
            await noOverflow(page);
            // 個別CSSが共通配色を上書きしていないか、最終的な描画色で確認する。
            assert.equal(await page.locator('.site-header').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
            assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).color), 'rgb(36, 41, 47)');
            assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el, '::after').content), 'none');
            assert.equal(await page.locator('.tool-card a').first().evaluate(el => getComputedStyle(el).color), 'rgb(22, 92, 168)');
            if (width === 768) {
                await page.locator('.tool-card').filter({has: page.getByRole('heading', {name: 'パスワード生成', exact: true})}).getByRole('link', {name: 'サーバーで生成する', exact: true}).focus();
                await page.keyboard.press('Enter');
            } else {
                await page.locator('.tool-card').filter({has: page.getByRole('heading', {name: 'パスワード生成', exact: true})}).getByRole('link', {name: 'サーバーで生成する', exact: true}).click();
            }
            await page.waitForURL('**/password-generator/generate');
            await noOverflow(page);
            assert.equal(await page.locator('.ad-preview').count(), 2);
            assert.ok(await page.evaluate(() => {
                const settings = document.querySelector('[aria-labelledby="settings-heading"]').getBoundingClientRect();
                const result = document.querySelector('.result-panel').getBoundingClientRect();
                const ads = [...document.querySelectorAll('.ad-slot')].map(el => el.getBoundingClientRect());
                const tool = document.querySelector('#server-password-tool').getBoundingClientRect();
                return settings.bottom <= result.top && Math.abs(settings.width - result.width) < 1
                    && ads[0].bottom <= tool.top && tool.bottom <= ads[1].top;
            }), 'single column with ads outside the tool');
            assert.equal(await page.locator('#generated-password').inputValue(), '');
            assert.ok(await page.getByRole('button', { name: 'コピーする' }).isDisabled());
            await page.getByLabel('文字数', { exact: true }).fill('64');
            await page.locator('input[value=symbols]').check();
            const [response] = await Promise.all([
                page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
                page.getByRole('button', { name: 'パスワードを生成', exact: true }).click(),
            ]);
            assert.equal(response.status(), 200);
            assert.ok(response.headers()['cache-control'].includes('no-store'));
            await noOverflow(page);
            const value = await page.locator('#generated-password').inputValue();
            assert.equal(value.length, 64);
            for (const pattern of [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/]) assert.ok(pattern.test(value), 'missing selected character type');
            await page.getByRole('button', { name: 'コピーする' }).click();
            await page.getByText('コピーしました。', { exact: true }).waitFor();
            assert.ok(await page.evaluate(async value => (await navigator.clipboard.readText()) === value, value), 'clipboard content mismatch');
            assert.ok(await page.evaluate(() => localStorage.length === 0 && sessionStorage.length === 0), 'unexpected browser storage');
            assert.equal(new URL(page.url()).search, '');
            await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('blocked for test'); } } }); });
            await page.getByRole('button', { name: 'コピーする' }).click();
            await page.getByText('自動でコピーできませんでした。選択した生成値を手動でコピーしてください。', { exact: true }).waitFor();
            assert.ok(await page.locator('#generated-password').evaluate(element => element.selectionStart === 0 && element.selectionEnd === element.value.length));
            for (const box of await page.locator('input[type=checkbox]').all()) await box.uncheck();
            await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.getByRole('button', { name: 'パスワードを生成', exact: true }).click()]);
            await page.getByRole('alert').waitFor();
            assert.ok(await page.getByRole('alert').evaluate(element => document.activeElement === element), 'validation error should receive keyboard focus');
            assert.ok(await page.getByRole('alert').innerText().then(text => text.includes('1つ以上')));
            assert.equal(await page.locator('#generated-password').inputValue(), '');
            assert.equal(await page.locator('input[type=checkbox]:checked').count(), 0);
            await noOverflow(page);
            await page.getByRole('link', { name: 'ツール一覧に戻る' }).click();
            await page.waitForURL(base + '/');
            assert.equal(errors.length, 0, 'JavaScript error detected');
            assert.equal(external.length, 0, 'third-party request detected');
            results.push({ width, navigation: 'PASS', no_horizontal_scroll: 'PASS', generation_64: 'PASS', clipboard: 'PASS', clipboard_fallback: 'PASS', validation: 'PASS', external_requests: 0, javascript_errors: 0 });
            await context.close();
        }
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(base);
        const choice = page.locator('#catalog-purpose');
        const search = page.locator('#catalog-name');
        const cards = page.locator('.tool-grid .available:visible');
        assert.equal(await cards.count(), 20);
        assert.equal(await page.locator('.site-header a[aria-current=page]').count(), 1);
        await search.fill('コード');
        assert.equal(await cards.count(), 4);
        await choice.selectOption('data-web');
        assert.equal(await cards.count(), 3);
        await page.getByRole('button', { name: '絞り込みを解除' }).click();
        assert.equal(await cards.count(), 20);
        await choice.selectOption('date-time');
        await search.fill('ＵＴＣ');
        assert.equal(await cards.count(), 1);
        await page.getByRole('link', { name: 'Unix時刻を変換する' }).click();
        await page.waitForURL('**/unix-time-converter');
        assert.equal(await page.locator('.tool-guide a').count(), 0);
        assert.equal(await page.locator('.footer-links a').count(), 1);
        await page.locator('.site-header a').click();
        await search.waitFor();
        assert.equal(await search.inputValue(), 'ＵＴＣ');
        assert.equal(await choice.inputValue(), 'date-time');
        assert.equal(await page.getByRole('link', { name: 'ツール一覧に戻る', exact: true }).count(), 0);
        await search.fill('タイマー');
        assert.equal(await cards.count(), 1);
        await page.getByRole('link', { name: '時間ツールを開く' }).click();
        await page.waitForURL('**/time-tools');
        assert.equal(await page.locator('.tool-guide').count(), 0);
        assert.equal(await page.locator('.footer-links a').count(), 1);
        assert.equal(await page.locator('.footer-links a').evaluate(link => link.href), new URL('/', base).href);
        assert.ok(await page.getByText('MIT License', { exact: true }).isVisible());
        await page.getByRole('link', { name: 'ツール一覧に戻る', exact: true }).click();
        assert.equal(await search.inputValue(), 'タイマー');
        await search.fill('該当しない語');
        assert.equal(await cards.count(), 0);
        assert.ok(await page.locator('#catalog-empty').isVisible());

        const response = await context.request.post(base + '/password-generator/generate', { form: { length: '16', 'groups[0]': 'numbers' } });
        assert.equal(response.status(), 419, 'POST without CSRF token should be rejected');
        assert.ok(response.headers()['cache-control'].includes('no-store'));
        await context.close();
        fs.writeFileSync(path.join(output, 'browser-results.json'), JSON.stringify({ screens: results, csrf_missing: 419, keyboard_navigation: 'PASS' }, null, 2));
        console.log(JSON.stringify({ screens: results, csrf_missing: 419, keyboard_navigation: 'PASS' }, null, 2));
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error.message); process.exit(1); });
