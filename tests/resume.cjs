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
  const generated = [];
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
      generated.push(file);
      const pdfBytes = await fs.readFile(file);
      const fontName = await page.locator('#resume-font').inputValue();
      const fontBase = { sans: 'DejaVuSans', serif: 'DejaVuSerif', mono: 'DejaVuSansMono' }[fontName];
      assert.ok(pdfBytes.toString('latin1').includes(fontBase), `${name}: selected font not embedded`);
      const current = await page.evaluate(() => ({
        layout: document.getElementById('resume-layout').value,
        margin: Number(document.getElementById('resume-margin').value) * 72 / 25.4,
        column: Number(document.getElementById('resume-column').value) * 72 / 25.4,
        line: Number(document.getElementById('resume-line-spacing').value),
        section: Number(document.getElementById('resume-section-spacing').value),
        size: { regular: 11, large: 12, larger: 13 }[document.getElementById('resume-size').value],
        background: getComputedStyle(document.querySelector('.resume-primary-page')).getPropertyValue('--bg-surface').trim()
      }));
      const task = pdfjs.getDocument({ data: new Uint8Array(pdfBytes), useSystemFonts: true });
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
        if (i === 1 && expected.checkPalette) {
          const { createCanvas } = require('@napi-rs/canvas');
          const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
          const context = canvas.getContext('2d');
          await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;
          const pixel = [...context.getImageData(canvas.width - 2, canvas.height - 2, 1, 1).data].slice(0, 3);
          const expectedColor = current.background.match(/[a-f\d]{2}/gi).map(value => parseInt(value, 16));
          assert.ok(pixel.every((value, index) => Math.abs(value - expectedColor[index]) <= 1), `${name}: preview and PDF palette disagree`);
        }
        allItems.push(...items.filter(item => item.str).map(item => ({ ...item, page: i })));
        if (i === 1) firstPageItems.push(...items.filter(item => item.str));
        if (i === 1 && (name === 'standard' && process.env.RESUME_PDF_SCREENSHOT || process.env.RESUME_SNAPSHOT_DIR && ['standard', 'single', 'header'].includes(name))) {
          const { createCanvas } = require('@napi-rs/canvas');
          const imageViewport = pdfPage.getViewport({ scale: 1.5 });
          const canvas = createCanvas(Math.ceil(imageViewport.width), Math.ceil(imageViewport.height));
          await pdfPage.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: imageViewport }).promise;
          const output = process.env.RESUME_SNAPSHOT_DIR ? path.join(process.env.RESUME_SNAPSHOT_DIR, `resume-${name}.png`) : process.env.RESUME_PDF_SCREENSHOT;
          await fs.writeFile(output, canvas.toBuffer('image/png'));
        }
        const pageText = items.map(item => item.str || '').join(' ');
        if (i === 1) firstPageText = pageText;
        text += pageText + '\n';
        for (const item of items.filter(item => item.str && item.str.trim())) {
          sizes.add(Math.round(item.height * 100) / 100);
          assert.ok(item.transform[4] >= 0 && item.transform[4] + item.width <= viewport.width + 1, `text outside horizontal page: ${item.str}`);
          assert.ok(item.transform[5] > 0 && item.transform[5] + item.height <= viewport.height + 1, `text outside vertical page: ${item.str}`);
          if (i === 1 && current.layout !== 'single' && item.transform[4] < current.margin + current.column + 7 && (current.layout !== 'header' || item.str !== 'RISHBH SHARMA')) {
            assert.ok(item.transform[4] + item.width <= current.margin + current.column + 1, `sidebar text crosses its column: ${item.str}`);
          }
          if (current.layout !== 'single' && item.transform[4] >= current.margin + current.column + 13) {
            assert.ok(item.height >= 9.5, `main-column text below 9.5pt: ${item.str}`);
          }
        }
        const pageAnnotations = await pdfPage.getAnnotations();
        annotations.push(...pageAnnotations.map(annotation => ({ ...annotation, page: i })));
        links.push(...pageAnnotations.map(annotation => annotation.url).filter(Boolean));
      }
      for (const value of expected.present) assert.ok(text.includes(value) || text.replace(/\s+/g, '').includes(value.replace(/\s+/g, '')), `${name}: missing text ${value}`);
      for (const value of expected.absent || []) assert.ok(!text.includes(value), `${name}: unexpected text ${value}`);
      if (expected.exactSettings) {
        const nameItem = firstPageItems.find(item => item.str === 'RISHBH SHARMA');
        const subtitle = firstPageItems.find(item => item.str === 'Software Developer');
        const skills = firstPageItems.find(item => item.str === 'Skills');
        assert.ok(nameItem && subtitle && skills, `${name}: expected header text not found`);
        assert.ok(Math.abs(nameItem.transform[4] - current.margin) < 0.1, `${name}: selected margin not preserved`);
        assert.ok(Math.abs(subtitle.height - current.size) < 0.01, `${name}: body size was changed`);
        const expectedDelta = current.size * current.line + current.size * 0.35 + current.section + current.size * 0.12;
        assert.ok(Math.abs((subtitle.transform[5] - skills.transform[5]) - expectedDelta) < 0.2, `${name}: selected line or section spacing was changed`);
      }
      if (expected.exactColumns) {
        const profile = firstPageItems.find(item => item.str === 'Profile');
        assert.ok(profile, `${name}: profile heading missing`);
        assert.ok(Math.abs(profile.transform[4] - (current.margin + current.column + 14)) < 0.1, `${name}: selected sidebar width not preserved`);
      }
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
        if (expected.skipSingleLine) break;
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
        const segments = annotations.filter(annotation => annotation.url === url);
        const segmentText = segments.map(annotation => {
          const item = allItems.find(candidate => candidate.page === annotation.page &&
            Math.abs(candidate.transform[4] - annotation.rect[0]) < 1 &&
            candidate.transform[5] >= annotation.rect[1] - 1 && candidate.transform[5] <= annotation.rect[3] + 1);
          return item ? item.str : '';
        }).join('');
        assert.ok(segmentText.includes(url) || text.includes(url), `${name}: visible project URL missing: ${url}`);
        assert.ok(links.includes(url), `${name}: project URL link missing: ${url}`);
      }
      assert.ok(links.some(link => link.startsWith('mailto:')), 'email link missing');
      assert.ok(links.some(link => link.includes('github.com/CodeRSTech/AI-Pong')), 'project source link missing');
      assert.ok(links.some(link => link.startsWith(`http://127.0.0.1:${server.address().port}${base}/`)), 'site link ignores base URL');
      console.log(`${name}: ${pdf.numPages} pages, ${links.length} links, text sizes ${[...sizes].sort((a, b) => a - b).join(', ')}pt; ${await page.locator('#resume-status').innerText()}`);
      await task.destroy();
    }

    await checkPdf('standard', { present: ['RISHBH SHARMA', 'Software Development', 'Coder + Learner', 'Community Engagement', '2024 – Present', 'Himachal Pradesh'], absent: ['Python (8/10)', 'Photography', 'Language proficiency'] }, {});
    await checkPdf('exact-columns', { present: ['Himachal Pradesh'], exactColumns: true }, {});
    await checkPdf('ats', { present: ['Software Development', 'Software Developer & Competitive Programmer', 'Freelance Software Developer', 'Language proficiency', 'Photography'], absent: ['Community Engagement'] }, {
      '#resume-format': 'ats', '#resume-theme': 'light', '#resume-size': 'larger',
      '#resume-community-option': false, '#resume-hobbies-option': true, '#resume-languages-option': true
    });
    await checkPdf('navy', { present: ['Community Engagement', 'Himachal Pradesh'], absent: ['Photography'] }, {
      '#resume-theme': 'navy', '#resume-size': 'large', '#resume-community-option': true,
      '#resume-hobbies-option': false, '#resume-languages-option': false
    });
    await checkPdf('paper', { present: ['Himachal Pradesh'], absent: ['Community Engagement', 'Photography'] }, {
      '#resume-format': 'standard', '#resume-theme': 'paper', '#resume-size': 'regular',
      '#resume-community-option': false
    });
    await page.locator('summary').click();
    await page.locator('#resume-spacing').selectOption('compact');
    assert.equal(await page.locator('#resume-line-spacing').inputValue(), '1.15');
    assert.equal(await page.locator('#resume-section-spacing').inputValue(), '5');
    await page.locator('#resume-line-spacing').fill('1.4');
    await page.locator('#resume-line-spacing').dispatchEvent('change');
    assert.equal(await page.locator('#resume-spacing').inputValue(), 'custom');
    await page.locator('#resume-margin').fill('12');
    await page.locator('#resume-margin').dispatchEvent('change');
    await page.locator('#resume-column').fill('70');
    await page.locator('#resume-column').dispatchEvent('change');
    await page.locator('#resume-section-spacing').fill('14');
    await page.locator('#resume-section-spacing').dispatchEvent('change');
    await page.locator('#resume-margin').fill('21');
    await page.locator('#resume-margin').dispatchEvent('change');
    assert.match(await page.locator('#resume-status').innerText(), /valid.*margin/i);
    await page.locator('#resume-download').click();
    assert.match(await page.locator('#resume-status').innerText(), /valid.*margin/i);
    await page.locator('#resume-format').selectOption('ats');
    await page.locator('#resume-margin').fill('12');
    await page.locator('#resume-margin').dispatchEvent('change');
    assert.ok((await page.locator('.resume-main').first().innerText()).includes('Competitive Programmer'));
    await page.locator('#resume-format').selectOption('standard');
    await page.locator('#resume-layout').selectOption('single');
    assert.equal(await page.locator('#resume-column').isDisabled(), true);
    await page.setViewportSize({ width: 1200, height: 900 });
    for (const layout of ['sidebar', 'header', 'single']) {
      await page.locator('#resume-layout').selectOption(layout);
      const positions = await page.locator('.resume-primary-page').evaluate(element => {
        const rect = selector => {
          const box = element.querySelector(selector).getBoundingClientRect();
          return { x: box.x, y: box.y, bottom: box.bottom };
        };
        return { head: rect('.resume-primary-header'), side: rect('.resume-sidebar'), main: rect('.resume-main') };
      });
      if (layout === 'sidebar') assert.ok(positions.main.y < positions.side.y && positions.main.x > positions.side.x);
      if (layout === 'header') assert.ok(positions.main.y >= positions.head.bottom - 1 && positions.side.y >= positions.head.bottom - 1);
      if (layout === 'single') assert.ok(positions.main.y >= positions.side.bottom - 1 && Math.abs(positions.main.x - positions.side.x) < 1);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#resume-font').selectOption('serif');
    await page.reload();
    assert.equal(await page.locator('#resume-layout').inputValue(), 'single');
    assert.equal(await page.locator('#resume-font').inputValue(), 'serif');
    assert.equal(await page.locator('#resume-margin').inputValue(), '12');
    assert.equal(await page.locator('#resume-line-spacing').inputValue(), '1.4');
    assert.equal(await page.locator('#resume-spacing').inputValue(), 'custom');
    assert.equal(await page.locator('#resume-column').isDisabled(), true);
    for (const theme of ['dark', 'light', 'navy', 'paper', 'slate', 'plum', 'forest', 'sky', 'rose', 'mono']) {
      await page.locator('#resume-theme').selectOption(theme);
      assert.equal(await page.locator('#resume-preview').getAttribute('data-theme'), theme);
      const colors = await page.locator('.resume-primary-page').evaluate(element => {
        const styles = getComputedStyle(element);
        return [styles.getPropertyValue('--bg-surface').trim(), styles.getPropertyValue('--text-main').trim()];
      });
      assert.ok(colors.every(color => /^#[0-9a-f]{6}$/i.test(color)), `${theme}: palette missing`);
      const contrast = await page.locator('.resume-primary-page').evaluate(element => {
        const styles = getComputedStyle(element);
        const rgb = name => styles.getPropertyValue(name).trim().match(/[a-f\d]{2}/gi).map(value => parseInt(value, 16) / 255)
          .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        const luminance = name => { const [r, g, b] = rgb(name); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const values = [luminance(a), luminance(b)].sort((x, y) => y - x); return (values[0] + 0.05) / (values[1] + 0.05); };
        return [
          ratio('--text-main', '--bg-surface'), ratio('--text-main', '--resume-sidebar-background'),
          ratio('--resume-primary-accent', '--bg-surface'), ratio('--resume-primary-accent', '--resume-sidebar-background')
        ];
      });
      assert.ok(contrast.every(value => value >= 4.5), `${theme}: insufficient text contrast: ${contrast}`);
      await checkPdf(`theme-${theme}`, { present: ['Himachal Pradesh'], skipSingleLine: true, checkPalette: true }, {});
    }
    await checkPdf('single', { present: ['RISHBH SHARMA', 'Himachal Pradesh'], skipSingleLine: true, exactSettings: true, checkPalette: true }, {
      '#resume-theme': 'sky', '#resume-layout': 'single', '#resume-font': 'serif', '#resume-size': 'regular'
    });
    assert.match(await page.locator('#resume-status').innerText(), /additional pages/);
    await checkPdf('header', { present: ['RISHBH SHARMA', 'Himachal Pradesh'], skipSingleLine: true, checkPalette: true }, {
      '#resume-theme': 'plum', '#resume-layout': 'header', '#resume-font': 'mono', '#resume-spacing': 'spacious'
    });
    await page.locator('#resume-layout').selectOption('sidebar');
    await page.locator('#resume-font').selectOption('sans');
    await page.locator('summary').click();
    for (const [selector, value] of Object.entries({ '#resume-margin': '5', '#resume-column': '50', '#resume-line-spacing': '1.1', '#resume-section-spacing': '2' })) {
      await page.locator(selector).fill(value);
      await page.locator(selector).dispatchEvent('change');
    }
    await checkPdf('minimum-settings', { present: ['Himachal Pradesh'], skipSingleLine: true, exactColumns: true }, {});
    for (const [selector, value] of Object.entries({ '#resume-margin': '20', '#resume-column': '75', '#resume-line-spacing': '1.8', '#resume-section-spacing': '24' })) {
      await page.locator(selector).fill(value);
      await page.locator(selector).dispatchEvent('change');
    }
    await checkPdf('maximum-settings', { present: ['Himachal Pradesh'], skipSingleLine: true, exactColumns: true }, {});
    await page.locator('#resume-spacing').selectOption('comfortable');
    await page.locator('#resume-margin').fill('8.5');
    await page.locator('#resume-margin').dispatchEvent('change');
    await page.locator('#resume-column').fill('65');
    await page.locator('#resume-column').dispatchEvent('change');
    for (const layout of ['sidebar', 'header', 'single']) {
      await page.locator('#resume-layout').selectOption(layout);
      await page.emulateMedia({ media: 'print' });
      const task = pdfjs.getDocument({ data: new Uint8Array(await page.pdf({ format: 'A4', printBackground: true })), useSystemFonts: true });
      const printed = await task.promise;
      let output = '';
      for (let i = 1; i <= printed.numPages; i++) output += (await (await printed.getPage(i)).getTextContent()).items.map(item => item.str || '').join(' ');
      assert.ok(output.includes('RISHBH SHARMA') && output.includes('Himachal Pradesh'), `${layout}: print output missing content`);
      assert.ok(!output.includes('Download PDF'), `${layout}: print output shows controls`);
      await task.destroy();
      await page.emulateMedia({ media: 'screen' });
    }
    await page.locator('#resume-layout').selectOption('sidebar');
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
    assert.match(await page.locator('#resume-status').innerText(), /additional pages/);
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
    const invalidStoragePage = await browser.newPage();
    await invalidStoragePage.addInitScript(() => localStorage.setItem('resume-settings-v1', JSON.stringify({
      theme: 'unknown', layout: 'single', margin: 1000, line: 'invalid', community: 'yes'
    })));
    await invalidStoragePage.goto(address);
    assert.equal(await invalidStoragePage.locator('#resume-theme').inputValue(), 'dark');
    assert.equal(await invalidStoragePage.locator('#resume-layout').inputValue(), 'single');
    assert.equal(await invalidStoragePage.locator('#resume-margin').inputValue(), '8.5');
    assert.equal(await invalidStoragePage.locator('#resume-line-spacing').inputValue(), '1.3');
    assert.equal(await invalidStoragePage.locator('#resume-community-option').isChecked(), true);
    await invalidStoragePage.close();
    const unavailableStoragePage = await browser.newPage();
    await unavailableStoragePage.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage disabled'); } });
    });
    await unavailableStoragePage.goto(address);
    assert.match(await unavailableStoragePage.locator('#resume-status').innerText(), /could not be restored/);
    await unavailableStoragePage.locator('#resume-theme').selectOption('light');
    assert.match(await unavailableStoragePage.locator('#resume-status').innerText(), /could not be saved/);
    assert.equal(await unavailableStoragePage.locator('#resume-download').isEnabled(), true);
    await unavailableStoragePage.close();
    assert.deepEqual(errors, []);
    console.log('Resume checks passed.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    for (const file of generated) {
      await fs.unlink(file).catch(error => {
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
