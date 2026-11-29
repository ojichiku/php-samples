/** @file DNS画面の一覧導線・照会操作を、外部通信のない固定応答で確認する。 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const baseUrl = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:8191';
const output = process.env.TEST_ARTIFACT_DIR ?? 'test-results/browser/dns-lookup';
const browser = await chromium.launch();
await mkdir(output, { recursive: true });

const longText = 'v=example test='.padEnd(290, 'a');
const markupText = '<strong>架空のTXTレコード</strong>';
const records = [
    { type: 'CNAME', status: 'empty', values: [] },
    { type: 'MX', status: 'ok', values: ['10 mx.example.com.'] },
    { type: 'TXT', status: 'ok', values: [longText, markupText] },
    { type: 'NS', status: 'nxdomain', values: [] },
    { type: 'SOA', status: 'timeout', values: [] },
];

try {
    for (const width of [320, 390, 1280]) {
        const context = await browser.newContext({ viewport: { width, height: 980 } });
        const page = await context.newPage();
        const pageErrors = [];
        const external = [];
        const requests = [];
        let respondToLastRequest = null;
        page.on('pageerror', error => pageErrors.push(error.message));
        await page.route('**/*', async route => {
            if (new URL(route.request().url()).origin !== new URL(baseUrl).origin) {
                external.push(route.request().url());
                await route.abort();
                return;
            }
            await route.continue();
        });
        await page.route('**/dns-lookup/query', async route => {
            const body = route.request().postData();
            requests.push(body);
            assert.equal(route.request().method(), 'POST');
            assert.match(body, /name="_token"\r\n\r\n[^\r\n]+/);
            if (body.includes('invalid-target')) {
                await route.fulfill({ status: 422, json: { errors: { target: ['公開ドメイン名を入力してください。'] } } });
                return;
            }
            if (body.includes('limited.example.com')) {
                await route.fulfill({ status: 429, headers: { 'Retry-After': '23' }, json: { message: '照会回数の上限に達しました。' } });
                return;
            }
            if (body.includes('delayed.example.com')) {
                await new Promise(resolve => { respondToLastRequest = resolve; });
            }
            if (body.includes('multi.example.com')) {
                await route.fulfill({ json: { target: 'multi.example.com', results: records } });
                return;
            }
            if (body.includes('8.8.8.8')) {
                await route.fulfill({ json: { target: '8.8.8.8', results: [{ type: 'PTR', status: 'empty', values: [] }] } });
                return;
            }
            assert.match(body, /name="type"\r\n\r\nTXT/);
            await route.fulfill({
                json: { target: '_dmarc.example.com', results: [{ type: 'TXT', status: 'ok', values: [markupText] }] },
            });
        });

        await page.goto(baseUrl);
        await page.locator('#catalog-purpose').selectOption('data-web');
        await page.locator('#catalog-name').fill('逆引き');
        assert.equal(await page.locator('.tool-grid .available:visible').count(), 1);
        await page.getByRole('link', { name: 'DNS名前解決を開く' }).click();
        await page.waitForURL('**/dns-lookup');
        await page.getByRole('heading', { name: 'DNS名前解決', exact: true }).waitFor();

        const selectOperation = page.getByLabel('照会の種類');
        const selectType = page.getByLabel('レコードの種類');
        const input = page.locator('#dns-target');
        const result = page.locator('#dns-result');
        const formButton = page.locator('#dns-submit');
        const copy = page.getByRole('button', { name: '結果をコピー' });
        assert.equal(await formButton.isDisabled(), true);
        assert.equal(await selectType.isVisible(), false);
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: { writeText: async value => { window.dnsCopied = value; } },
            });
        });

        await selectOperation.selectOption('records');
        await input.fill('multi.example.com');
        await page.getByRole('button', { name: 'まとめて照会' }).click();
        await page.getByText('照会が時間内に完了しませんでした。').waitFor();
        assert.equal(await result.locator('h3').count(), 5);
        assert.equal(await result.locator('strong').count(), 0);
        await page.getByText(markupText, { exact: true }).waitFor();
        await copy.click();
        assert.equal(await page.evaluate(() => window.dnsCopied), `MX\n10 mx.example.com.\n\nTXT\n${longText}\n${markupText}`);
        await page.getByText('結果をコピーしました。').waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
        if (width === 390 || width === 1280) {
            await page.screenshot({ path: path.join(output, `dns-lookup-${width}.png`), fullPage: true });
        }

        await selectOperation.selectOption('record');
        await selectType.selectOption('TXT');
        assert.equal(await result.isVisible(), false);
        await input.fill('_dmarc.example.com');
        await formButton.click();
        await page.getByText(markupText, { exact: true }).waitFor();
        assert.equal(await result.locator('h3').count(), 1);

        await input.fill('delayed.example.com');
        await formButton.click();
        await page.getByText('照会しています。').waitFor();
        assert.equal(await formButton.isDisabled(), true);
        await page.evaluate(() => document.querySelector('#dns-form').requestSubmit());
        await input.fill('invalid-target');
        assert.equal(await formButton.isDisabled(), true);
        for (let attempt = 0; respondToLastRequest === null && attempt < 50; attempt++) {
            await new Promise(resolve => setTimeout(resolve, 20));
        }
        assert.ok(respondToLastRequest, '遅延照会が固定応答に到達しました');
        respondToLastRequest();
        await page.waitForFunction(() => !document.querySelector('#dns-submit').disabled);
        assert.equal(requests.length, 3);
        assert.equal(await result.isVisible(), false);
        await formButton.click();
        await page.getByText('公開ドメイン名を入力してください。').waitFor();
        assert.equal(await input.getAttribute('aria-invalid'), 'true');

        await input.fill('limited.example.com');
        await formButton.click();
        await page.getByText('照会回数の上限に達しました。23秒後にやり直してください。').waitFor();

        await selectOperation.selectOption('reverse');
        assert.equal(await page.getByLabel('IPアドレス').isVisible(), true);
        assert.equal(await selectType.isVisible(), false);
        await input.fill('8.8.8.8');
        await formButton.click();
        await page.getByText('PTRレコードなし').waitFor();
        assert.equal(await copy.isDisabled(), true);

        await page.getByRole('link', { name: 'ツール一覧に戻る' }).click();
        await page.waitForURL(baseUrl + '/');
        assert.equal(await page.locator('#catalog-name').inputValue(), '逆引き');
        assert.equal(requests.length, 6);
        assert.deepEqual(external, []);
        assert.deepEqual(pageErrors, []);
        console.log(`DNS名前解決 Chromium ${width}px: 成功`);
        await context.close();
    }
} finally {
    await browser.close();
}
