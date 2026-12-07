const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve('_site');
const base = process.env.RESUME_BASE_PATH || '';
const browserPath = process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };

async function main() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const server = http.createServer(async (req, res) => {
    try {
      let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (base && !pathname.startsWith(`${base}/`)) throw new Error('Not found');
      pathname = pathname.slice(base.length);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = path.resolve(root, `.${pathname}`);
      if (!file.startsWith(`${root}${path.sep}`)) throw new Error('Not found');
      const contents = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(contents);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${server.address().port}${base}/resume/`;
  let browser;
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'resume-test-'));
  try {
    browser = await chromium.launch({ executablePath: browserPath, headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(address);
    await page.waitForFunction(() => !document.getElementById('resume-download').disabled);
    assert.equal(await page.locator('#resume-community-option').isChecked(), true);
    assert.equal(await page.locator('[data-optional="hobbies"]').isVisible(), false);
    assert.equal(await page.locator('.resume-skills [role="meter"]').count(), 0);
    assert.ok((await page.locator('.resume-skills').innerText()).includes('Software Development'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile page must not overflow horizontally');
    assert.deepEqual(await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    }), [], 'rendered page must not contain duplicate IDs');
    await page.locator('#resume-hobbies-option').focus();
    await page.keyboard.press('Space');
    assert.equal(await page.locator('[data-optional="hobbies"]').isVisible(), true);
    await page.keyboard.press('Space');
    if (process.env.RESUME_SCREENSHOT) await page.screenshot({ path: process.env.RESUME_SCREENSHOT, fullPage: true });

    async function checkPdf(name, expected, choices) {
      for (const [selector, value] of Object.entries(choices)) {
        const locator = page.locator(selector);
        if (typeof value === 'boolean') await locator.setChecked(value);
        else await locator.selectOption(value);
      }
      const pending = page.waitForEvent('download', { timeout: 30000 });
      await page.locator('#resume-download').click();
      const download = await pending;
      const file = path.join(temp, `${name}.pdf`);
      await download.saveAs(file);
      const task = pdfjs.getDocument({ data: new Uint8Array(await fs.readFile(file)), useSystemFonts: true });
      const pdf = await task.promise;
      let text = '';
      let firstPageText = '';
      const links = [];
      const sizes = new Set();
      const firstPageItems = [];
      const allItems = [];
      const annotations = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const pdfPage = await pdf.getPage(i);
        const viewport = pdfPage.getViewport({ scale: 1 });
        assert.ok(Math.abs(viewport.width - 595.28) < 1 && Math.abs(viewport.height - 841.89) < 1, 'PDF must be A4');
        const items = (await pdfPage.getTextContent()).items;
        allItems.push(...items.filter(item => item.str).map(item => ({ ...item, page: i })));
        if (i === 1) firstPageItems.push(...items.filter(item => item.str));
        if (name === 'standard' && i === 1 && process.env.RESUME_PDF_SCREENSHOT) {
          const { createCanvas } = require('@napi-rs/canvas');
          const imageViewport = pdfPage.getViewport({ scale: 1.5 });
          const canvas = createCanvas(Math.ceil(imageViewport.width), Math.ceil(imageViewport.height));
          await pdfPage.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: imageViewport }).promise;
          await fs.writeFile(process.env.RESUME_PDF_SCREENSHOT, canvas.toBuffer('image/png'));
        }
        const pageText = items.map(item => item.str || '').join(' ');
        if (i === 1) firstPageText = pageText;
        text += pageText + '\n';
        for (const item of items.filter(item => item.str)) {
          sizes.add(Math.round(item.height * 100) / 100);
          assert.ok(item.transform[4] >= 0 && item.transform[4] + item.width <= viewport.width + 1, `text outside horizontal page: ${item.str}`);
          assert.ok(item.transform[5] > 0 && item.transform[5] + item.height <= viewport.height + 1, `text outside vertical page: ${item.str}`);
          if (i === 1 && item.transform[4] < 223) {
            assert.ok(item.transform[4] + item.width <= 210, `sidebar text crosses its column: ${item.str}`);
          }
          if (item.transform[4] >= 223) {
            assert.ok(item.height >= 9.5, `main-column text below 9.5pt: ${item.str}`);
          }
        }
        const pageAnnotations = await pdfPage.getAnnotations();
        annotations.push(...pageAnnotations.map(annotation => ({ ...annotation, page: i })));
        links.push(...pageAnnotations.map(annotation => annotation.url).filter(Boolean));
      }
      for (const value of expected.present) assert.ok(text.includes(value), `${name}: missing text ${value}`);
      for (const value of expected.absent || []) assert.ok(!text.includes(value), `${name}: unexpected text ${value}`);
      if (expected.pages) assert.equal(pdf.numPages, expected.pages, `${name}: incorrect page count`);
      if (expected.firstPage) assert.ok(firstPageText.includes(expected.firstPage), `${name}: professional content did not fit on page one`);
      assert.ok(Math.min(...sizes) >= 8, `${name}: text below minimum size`);
      const sidebarUrls = [
        ['coderstech.github.io', `http://127.0.0.1:${server.address().port}${base}/`],
        ['github.com/coderstech', 'https://github.com/coderstech'],
        ['hackerearth.com/@codetechrs', 'https://www.hackerearth.com/@codetechrs'],
        ['linkedin.com/in/rishbh-sharma-49873a24/', 'https://www.linkedin.com/in/rishbh-sharma-49873a24/'],
        ['hackerrank.com/profile/RishbhSharma', 'https://www.hackerrank.com/profile/RishbhSharma']
      ];
      for (const [label, target] of sidebarUrls) {
        const item = firstPageItems.find(item => item.str === label);
        assert.ok(item, `${name}: sidebar URL wraps or is missing: ${label}`);
        assert.ok(item.height >= 8, `${name}: sidebar URL below 8pt: ${label}`);
        assert.ok(annotations.some(annotation =>
          annotation.page === 1 && annotation.url === target &&
          Math.abs(item.transform[4] - annotation.rect[0]) < 1 &&
          item.transform[5] >= annotation.rect[1] - 1 && item.transform[5] <= annotation.rect[3] + 1
        ), `${name}: incorrect sidebar link annotation: ${label}`);
      }
      if (expected.longUrl) {
        const segments = annotations.filter(annotation => annotation.url === expected.longUrl);
        assert.ok(segments.length > 1, `${name}: long URL should wrap with multiple link annotations`);
        const parts = segments.map(annotation => {
          const item = allItems.find(candidate =>
            candidate.page === annotation.page &&
            Math.abs(candidate.transform[4] - annotation.rect[0]) < 1 &&
            candidate.transform[5] >= annotation.rect[1] - 1 &&
            candidate.transform[5] <= annotation.rect[3] + 1
          );
          assert.ok(item, `${name}: no text for URL annotation`);
          assert.ok(item.height >= 8, `${name}: wrapped URL text below 8pt`);
          return item.str;
        });
        assert.equal(parts.join(''), expected.longLabel, `${name}: wrapped URL text must remain complete`);
      }
      for (const url of [
        'https://coderstech.github.io/AI-Pong/', 'https://github.com/CodeRSTech/AI-Pong',
        'https://coderstech.github.io/Blurzy/', 'https://github.com/CodeRSTech/Blurzy'
      ]) {
        assert.ok(text.includes(url), `${name}: visible project URL missing: ${url}`);
        assert.ok(links.includes(url), `${name}: project URL link missing: ${url}`);
      }
      assert.ok(links.some(link => link.startsWith('mailto:')), 'email link missing');
      assert.ok(links.some(link => link.includes('github.com/CodeRSTech/AI-Pong')), 'project source link missing');
      assert.ok(links.some(link => link.startsWith(`http://127.0.0.1:${server.address().port}${base}/`)), 'site link ignores base URL');
      console.log(`${name}: ${pdf.numPages} pages, ${links.length} links, text sizes ${[...sizes].sort((a, b) => a - b).join(', ')}pt; ${await page.locator('#resume-status').innerText()}`);
      await task.destroy();
    }

    await checkPdf('standard', { pages: 2, firstPage: 'Himachal Pradesh', present: ['RISHBH SHARMA', 'Software Development', 'Coder + Learner', 'Community Engagement', '2024 – Present', 'Himachal Pradesh'], absent: ['Python (8/10)', 'Photography', 'Language proficiency'] }, {});
    await checkPdf('ats', { pages: 2, firstPage: 'Himachal Pradesh', present: ['Software Development', 'Software Developer & Competitive Programmer', 'Freelance Software Developer', 'Language proficiency', 'Photography'], absent: ['Community Engagement'] }, {
      '#resume-format': 'ats', '#resume-theme': 'light', '#resume-size': 'larger',
      '#resume-community-option': false, '#resume-hobbies-option': true, '#resume-languages-option': true
    });
    await checkPdf('navy', { pages: 2, firstPage: 'Himachal Pradesh', present: ['Community Engagement', 'Himachal Pradesh'], absent: ['Photography'] }, {
      '#resume-theme': 'navy', '#resume-size': 'large', '#resume-community-option': true,
      '#resume-hobbies-option': false, '#resume-languages-option': false
    });
    await checkPdf('paper', { pages: 1, firstPage: 'Himachal Pradesh', present: ['Himachal Pradesh'], absent: ['Community Engagement', 'Photography'] }, {
      '#resume-format': 'standard', '#resume-theme': 'paper', '#resume-size': 'regular',
      '#resume-community-option': false
    });
    assert.equal(await page.locator('[data-optional-page]').isVisible(), false);
    await page.emulateMedia({ media: 'print' });
    const printTask = pdfjs.getDocument({ data: new Uint8Array(await page.pdf({ format: 'A4', printBackground: true })), useSystemFonts: true });
    const printPdf = await printTask.promise;
    let printText = '';
    for (let i = 1; i <= printPdf.numPages; i++) {
      printText += (await (await printPdf.getPage(i)).getTextContent()).items.map(item => item.str || '').join(' ');
    }
    assert.ok(printText.includes('RISHBH SHARMA'), 'print output must include the resume');
    assert.ok(!printText.includes('Download PDF'), 'print output must hide controls');
    assert.ok(!printText.includes('Community Engagement'), 'print output must honor optional sections');
    assert.ok(printText.includes('Software Development'), 'print output must include added skills');
    assert.ok(!printText.includes('Python (8/10)'), 'print output must not include self-assigned skill ratings');
    await printTask.destroy();
    await page.emulateMedia({ media: 'screen' });

    await page.route('**/resume/', async route => {
      const response = await route.fetch();
      const html = await response.text();
      const modified = html.replace(/(<script id="resume-data" type="application\/json">)([\s\S]*?)(<\/script>)/, (_, start, json, end) => {
        const resume = JSON.parse(json);
        resume.standard.intro = 'Extra professional content for overflow testing. '.repeat(100);
        return start + JSON.stringify(resume).replace(/<\//g, '<\\/') + end;
      });
      await route.fulfill({ response, body: modified });
    });
    await page.reload();
    await page.waitForFunction(() => !document.getElementById('resume-download').disabled);
    await page.locator('#resume-community-option').uncheck();
    await checkPdf('overflow', { present: ['Extra professional content for overflow testing', 'Himachal Pradesh'], absent: ['Community Engagement'] }, {});
    assert.match(await page.locator('#resume-status').innerText(), /extra page/);
    await page.unroute('**/resume/');

    const longLabel = `example.com/${'longaddress'.repeat(10)}`;
    const longUrl = `https://${longLabel}`;
    await page.route('**/resume/', async route => {
      const response = await route.fetch();
      const html = await response.text();
      const modified = html.replace(/(<script id="resume-data" type="application\/json">)([\s\S]*?)(<\/script>)/, (_, start, json, end) => {
        const resume = JSON.parse(json);
        resume.links.push({ name: 'Long link', label: longLabel, url: longUrl });
        return start + JSON.stringify(resume).replace(/<\//g, '<\\/') + end;
      });
      await route.fulfill({ response, body: modified });
    });
    await page.reload();
    await page.waitForFunction(() => !document.getElementById('resume-download').disabled);
    await checkPdf('long-url', { present: ['Himachal Pradesh'], longLabel, longUrl }, {});
    await page.unroute('**/resume/');

    const failurePage = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await failurePage.route('**/DejaVuSans.ttf', route => route.abort());
    await failurePage.goto(address);
    await failurePage.locator('#resume-download').click();
    await failurePage.waitForFunction(() => document.getElementById('resume-status').textContent.includes('PDF download failed'));
    assert.equal(await failurePage.locator('#resume-download').isEnabled(), true);
    assert.equal(await failurePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'desktop page must not overflow horizontally');
    await failurePage.close();
    const libraryFailurePage = await browser.newPage();
    await libraryFailurePage.route('**/jspdf.umd.min.js', route => route.abort());
    await libraryFailurePage.goto(address);
    await libraryFailurePage.waitForFunction(() => document.getElementById('resume-status').textContent.includes('PDF library could not be loaded'));
    assert.equal(await libraryFailurePage.locator('#resume-download').isDisabled(), true);
    await libraryFailurePage.close();
    const noJsPage = await browser.newPage({ javaScriptEnabled: false });
    await noJsPage.goto(address);
    assert.equal(await noJsPage.locator('#resume-download').isDisabled(), true);
    assert.equal(await noJsPage.locator('#resume-format').isDisabled(), true);
    assert.equal(await noJsPage.locator('.resume-header h1').first().innerText(), 'RISHBH SHARMA');
    await noJsPage.close();
    assert.deepEqual(errors, []);
    console.log('Resume checks passed.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    for (const name of ['standard.pdf', 'ats.pdf', 'navy.pdf', 'paper.pdf', 'overflow.pdf', 'long-url.pdf']) {
      await fs.unlink(path.join(temp, name)).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    await fs.rmdir(temp);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
