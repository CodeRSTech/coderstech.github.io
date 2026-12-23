const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(process.env.ANALYTICS_SITE || '_site');
const base = (process.env.ANALYTICS_BASE_PATH || '').replace(/\/$/, '');
const browserPath = process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function main() {
  const server = http.createServer(async (req, res) => {
    try {
      let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (base && !pathname.startsWith(`${base}/`)) { res.writeHead(404).end(); return; }
      pathname = pathname.slice(base.length);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = path.resolve(root, `.${pathname}`);
      if (!file.startsWith(`${root}${path.sep}`)) { res.writeHead(404).end(); return; }
      const contents = await fs.readFile(file);
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type });
      res.end(contents);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserPath, headless: true });
    const context = await browser.newContext({ viewport: { width: 900, height: 600 } });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
    await context.route('https://cloud.umami.is/script.js', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await context.addInitScript(() => {
      window.analyticsEvents = [];
      window.umami = { track: name => window.analyticsEvents.push(name) };
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}${base}/`);
    assert.equal(await page.locator('script[src$="/assets/js/analytics.js"]').count(), 1, 'production build must include analytics');
    await page.waitForFunction(() => window.analyticsEvents.includes('view_home_portfolio_overview'));

    const sections = page.locator('#main-content .layout-home > section');
    const sectionCount = await sections.count();
    assert.ok(sectionCount > 0, 'home sections must exist');
    for (let i = 0; i < sectionCount; i++) {
      await sections.nth(i).scrollIntoViewIfNeeded();
      await page.waitForFunction(count => window.analyticsEvents.filter(name => name.startsWith('view_home_')).length >= count, i + 1);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(100);
    const views = await page.evaluate(() => window.analyticsEvents.filter(name => name.startsWith('view_home_')));
    assert.equal(views.length, sectionCount, 'each home section should be counted once');
    assert.equal(new Set(views).size, sectionCount, 'home sections should have distinct event names');

    await page.evaluate(() => {
      window.analyticsEvents = [];
      document.addEventListener('click', event => event.preventDefault());
      document.addEventListener('auxclick', event => event.preventDefault());
    });
    const click = async selector => {
      const element = page.locator(selector).first();
      assert.equal(await element.count(), 1, `missing ${selector}`);
      await element.evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    };
    await click('[data-analytics-event="click_nav_resume"] span');
    await click('[data-analytics-event="click_nav_ai_pong"]');
    await click('[data-analytics-event="click_nav_blurzy"]');
    for (const project of ['ai_pong', 'blurzy']) {
      const links = page.locator(`[data-analytics-event="click_section_${project}"] a`);
      assert.equal(await links.count(), 4, 'project title, docs, live, and source should all be tracked');
      for (let i = 0; i < await links.count(); i++) {
        await links.nth(i).evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
      }
    }
    for (const profile of ['hackerearth', 'hackerrank', 'linkedin', 'github']) {
      const count = await page.evaluate(name => {
        const script = document.querySelector('script[src$="/assets/js/analytics.js"]');
        const expected = new URL(script.getAttribute('data-profile-' + name));
        const normalize = url => url.origin + url.pathname.replace(/\/+$/, '');
        const links = [...document.querySelectorAll('a[href]')].filter(link => normalize(new URL(link.href)) === normalize(expected));
        links.forEach(link => link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
        return links.length;
      }, profile);
      assert.ok(count > 0, `${profile} should have at least one profile link`);
      assert.equal(await page.evaluate(name => window.analyticsEvents.filter(event => event === `click_profile_${name}`).length, profile), count);
    }
    const clickEvents = await page.evaluate(() => window.analyticsEvents.slice());
    assert.equal(clickEvents.filter(name => name === 'click_nav_resume').length, 1);
    assert.equal(clickEvents.filter(name => name === 'click_nav_ai_pong').length, 1);
    assert.equal(clickEvents.filter(name => name === 'click_nav_blurzy').length, 1);
    assert.equal(clickEvents.filter(name => name === 'click_section_ai_pong').length, 4);
    assert.equal(clickEvents.filter(name => name === 'click_section_blurzy').length, 4);
    const before = clickEvents.length;
    await click('.navbar-brand');
    await click('a[href^="mailto:"]');
    assert.equal(await page.evaluate(() => window.analyticsEvents.length), before, 'unselected links should not be tracked');
    await page.locator('[data-analytics-event="click_nav_resume"]').evaluate(el => el.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 })));
    assert.equal(await page.evaluate(() => window.analyticsEvents.length), before + 1, 'middle clicks should be tracked once');
    await page.evaluate(() => { delete window.umami; });
    await click('[data-analytics-event="click_nav_resume"]');
    assert.deepEqual(errors, [], 'missing Umami must not cause page errors');

    await page.goto(`${origin}${base}/resume/`);
    assert.deepEqual(await page.evaluate(() => window.analyticsEvents.filter(name => name.startsWith('view_home_'))), [], 'non-home sections must not be tracked');
    const resumeProfileCount = await page.evaluate(() => {
      document.addEventListener('click', event => event.preventDefault());
      const expected = new URL(document.querySelector('script[src$="/assets/js/analytics.js"]').getAttribute('data-profile-github'));
      const links = [...document.querySelectorAll('a[href]')].filter(link => new URL(link.href).origin + new URL(link.href).pathname.replace(/\/+$/, '') === expected.origin + expected.pathname.replace(/\/+$/, ''));
      links.forEach(link => link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
      return links.length;
    });
    assert.ok(resumeProfileCount > 0, 'resume should contain a GitHub profile link');
    assert.equal(await page.evaluate(() => window.analyticsEvents.filter(name => name === 'click_profile_github').length), resumeProfileCount);

    const fallbackPage = await context.newPage();
    await fallbackPage.addInitScript(() => { delete window.IntersectionObserver; });
    await fallbackPage.goto(`${origin}${base}/`);
    await fallbackPage.waitForFunction(() => window.analyticsEvents.includes('view_home_portfolio_overview'));
    const fallbackSections = fallbackPage.locator('#main-content .layout-home > section');
    for (let i = 0; i < sectionCount; i++) {
      await fallbackSections.nth(i).scrollIntoViewIfNeeded();
      await fallbackPage.waitForFunction(count => window.analyticsEvents.filter(name => name.startsWith('view_home_')).length >= count, i + 1);
    }
    await fallbackPage.evaluate(() => window.scrollTo(0, 0));
    await fallbackPage.waitForTimeout(100);
    assert.equal(await fallbackPage.evaluate(() => window.analyticsEvents.filter(name => name.startsWith('view_home_')).length), sectionCount, 'fallback should count each section once');
    console.log(`Analytics checks passed: ${sectionCount} home sections and selected links.`);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });


