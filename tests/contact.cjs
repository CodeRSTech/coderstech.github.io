const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(process.env.CONTACT_SITE || '_site');
const base = (process.env.CONTACT_BASE_PATH || '').replace(/\/$/, '');
const browserPath = process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const endpoint = 'https://api.web3forms.com/submit';

async function main() {
  const server = http.createServer(async (req, res) => {
    try {
      let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (base && !pathname.startsWith(`${base}/`)) { res.writeHead(404).end(); return; }
      pathname = pathname.slice(base.length);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = path.resolve(root, `.${pathname}`);
      if (!file.startsWith(`${root}${path.sep}`)) { res.writeHead(404).end(); return; }
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }).end(await fs.readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserPath, headless: true });
    const context = await browser.newContext({ viewport: { width: 375, height: 700 } });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}${base}/`);

    const form = page.locator('.contact-form');
    const status = page.locator('.contact-status');
    const button = form.getByRole('button', { name: 'Send message' });
    assert.equal(await page.locator('.layout-home > section').last().getAttribute('id'), 'contact');
    assert.equal(await form.getAttribute('action'), endpoint);
    assert.equal(await form.getAttribute('method'), 'POST');
    assert.equal(await page.locator(`script[src="${base}/assets/js/contact.js"]`).count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    let requests = 0;
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await context.route(endpoint, async route => {
      requests++;
      const request = route.request();
      assert.equal(request.method(), 'POST');
      const body = request.postData();
      for (const value of ['access_key', 'faefb15a-19d3-46d1-bf4c-40d7f54aceb7', 'name', 'Test Person', 'email', 'test@example.com', 'message', 'Hello there']) {
        assert.ok(body.includes(value), `missing ${value} in request`);
      }
      await gate;
      await route.fulfill({ json: { success: true } });
    });

    await button.click();
    assert.equal(requests, 0, 'required fields must prevent submission');
    await form.getByLabel('Name').fill('Test Person');
    await form.getByLabel('Email').fill('invalid-email');
    await form.getByLabel('Message').fill('Hello there');
    await button.click();
    assert.equal(requests, 0, 'invalid email must prevent submission');
    await form.getByLabel('Email').fill('test@example.com');
    await button.click();
    await page.waitForFunction(() => document.querySelector('.contact-fields').disabled);
    assert.equal(await status.textContent(), 'Sending your message...');
    await form.evaluate(el => el.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(requests, 1, 'a pending submission must not be duplicated');
    release();
    await page.waitForFunction(() => document.querySelector('.contact-status').textContent.includes('has been sent'));
    assert.equal(await form.getByLabel('Name').inputValue(), '');
    assert.equal(await button.isEnabled(), true);

    for (const failure of ['http', 'application', 'malformed', 'network']) {
      await context.unroute(endpoint);
      await context.route(endpoint, route => {
        if (failure === 'network') return route.abort();
        if (failure === 'malformed') return route.fulfill({ contentType: 'application/json', body: 'not json' });
        return route.fulfill({ status: failure === 'http' ? 500 : 200, json: { success: false } });
      });
      await form.getByLabel('Name').fill('Test Person');
      await form.getByLabel('Email').fill('test@example.com');
      await form.getByLabel('Message').fill('Hello there');
      await button.click();
      await page.waitForFunction(() => document.querySelector('.contact-status').textContent.includes('could not be sent'));
      assert.equal(await form.getByLabel('Message').inputValue(), 'Hello there');
      assert.equal(await button.isEnabled(), true);
    }
    assert.deepEqual(errors, []);
    await context.close();

    const noJs = await browser.newContext({ javaScriptEnabled: false });
    await noJs.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    let fallback;
    await noJs.route(endpoint, route => {
      fallback = route.request().postData();
      return route.fulfill({ contentType: 'text/html', body: 'Mock submission' });
    });
    const fallbackPage = await noJs.newPage();
    await fallbackPage.goto(`${origin}${base}/`);
    const fallbackForm = fallbackPage.locator('.contact-form');
    await fallbackForm.getByLabel('Name').fill('Fallback Person');
    await fallbackForm.getByLabel('Email').fill('fallback@example.com');
    await fallbackForm.getByLabel('Message').fill('Fallback message');
    await fallbackForm.getByRole('button', { name: 'Send message' }).click();
    assert.ok(fallback.includes('Fallback+Person') || fallback.includes('Fallback%20Person'));
    assert.ok(fallback.includes('access_key='));
    await noJs.close();
    console.log('Contact form checks passed (all submissions intercepted).');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
