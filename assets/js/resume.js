(() => {
  'use strict';

  const script = document.currentScript;
  const preview = document.getElementById('resume-preview');
  const status = document.getElementById('resume-status');
  const download = document.getElementById('resume-download');
  const ids = {
    format: 'format', theme: 'theme', size: 'size', layout: 'layout', font: 'font',
    spacing: 'spacing', margin: 'margin', column: 'column', line: 'line-spacing',
    section: 'section-spacing', community: 'community-option', hobbies: 'hobbies-option',
    languages: 'languages-option'
  };
  const controls = Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, document.getElementById(`resume-${id}`)]));
  const data = JSON.parse(document.getElementById('resume-data').textContent);
  const presets = {
    compact: { line: 1.15, section: 5 },
    comfortable: { line: 1.3, section: 11 },
    spacious: { line: 1.5, section: 18 }
  };
  // Preview and PDF consume the same palette values.
  const palettes = {
    dark:  { background: '#121b19', sidebar: '#192b22', text: '#f2f8f3', muted: '#c4d2c8', accent: '#65eaa1', border: '#46564e', secondary: '#7be8df', light: false },
    light: { background: '#ffffff', sidebar: '#edf6f1', text: '#1a2c28', muted: '#435b53', accent: '#126a58', border: '#a7bbb0', secondary: '#086c76', light: true },
    navy:  { background: '#121d33', sidebar: '#1b2c4b', text: '#f4f7ff', muted: '#c9d5e8', accent: '#90c8ff', border: '#596c89', secondary: '#a8e8f3', light: false },
    paper: { background: '#fffdf6', sidebar: '#f3ede0', text: '#29251f', muted: '#5b5144', accent: '#784b27', border: '#c7bfae', secondary: '#70452b', light: true },
    slate: { background: '#1b2028', sidebar: '#29323e', text: '#f5f7fa', muted: '#d3dbe6', accent: '#a9d8ff', border: '#8190a1', secondary: '#c2e6ff', light: false },
    plum:  { background: '#241a29', sidebar: '#38263d', text: '#fdf4ff', muted: '#e4d2e8', accent: '#f2b9f4', border: '#a888ab', secondary: '#ffd1ee', light: false },
    forest:{ background: '#10251e', sidebar: '#1a382a', text: '#f4fff7', muted: '#cce2d2', accent: '#a8eebc', border: '#71967c', secondary: '#c0f1d0', light: false },
    sky:   { background: '#f8fcff', sidebar: '#e4f2fc', text: '#152c3e', muted: '#415b6e', accent: '#075883', border: '#8faec0', secondary: '#075c79', light: true },
    rose:  { background: '#fffafa', sidebar: '#faecec', text: '#3a2428', muted: '#684c50', accent: '#8a3545', border: '#c9a7ab', secondary: '#813b4a', light: true },
    mono:  { background: '#ffffff', sidebar: '#f0f0f0', text: '#181818', muted: '#444444', accent: '#222222', border: '#888888', secondary: '#333333', light: true }
  };
  const families = { sans: 'DejaVuSans', serif: 'DejaVuSerif', mono: 'DejaVuSansMono' };
  const storageKey = 'resume-settings-v1';
  const numbers = { margin: [5, 20], column: [50, 75], line: [1.1, 1.8], section: [2, 24] };
  let storageWarning = '';
  let message = 'PDF downloads use A4 paper and include selectable text and links.';

  function showStatus() {
    status.textContent = [message, storageWarning].filter(Boolean).join(' ');
  }

  function settings() {
    return Object.fromEntries(Object.entries(controls).map(([key, control]) =>
      [key, control.type === 'checkbox' ? control.checked : numbers[key] ? Number(control.value) : control.value]
    ));
  }

  function syncSpacingPreset() {
    const preset = Object.entries(presets).find(([, values]) =>
      Number(controls.line.value) === values.line && Number(controls.section.value) === values.section
    );
    controls.spacing.value = preset ? preset[0] : 'custom';
  }

  function validValue(key, value) {
    const control = controls[key];
    if (!control) return false;
    if (control.type === 'checkbox') return typeof value === 'boolean';
    if (numbers[key]) {
      const [min, max] = numbers[key];
      return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max &&
        Math.abs((value - min) / Number(control.step) - Math.round((value - min) / Number(control.step))) < 0.00001;
    }
    return typeof value === 'string' && Array.from(control.options).some(option => option.value === value);
  }

  function validateNumbers() {
    const invalid = Object.keys(numbers).find(name =>
      !controls[name].value || !validValue(name, Number(controls[name].value))
    );
    if (!invalid) return true;
    const field = controls[invalid];
    const details = field.closest('details');
    if (details) details.open = true;
    message = `Enter a valid ${field.labels[0].textContent.trim()} value.`;
    field.reportValidity();
    showStatus();
    return false;
  }

  function restore() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return;
      const values = JSON.parse(saved);
      if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Invalid saved settings');
      for (const [key, value] of Object.entries(values)) {
        if (!validValue(key, value)) continue;
        if (controls[key].type === 'checkbox') controls[key].checked = value;
        else controls[key].value = String(value);
      }
    } catch (error) {
      console.warn('Could not restore resume settings:', error);
      storageWarning = 'Saved settings could not be restored; defaults are in use.';
    }
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings()));
    } catch (error) {
      console.warn('Could not save resume settings:', error);
      storageWarning = 'Settings could not be saved in this browser.';
    }
    showStatus();
  }

  function updatePreview(replaceDocument) {
    const chosen = settings();
    if (replaceDocument || preview.dataset.format !== chosen.format) {
      preview.replaceChildren(document.getElementById(`resume-${chosen.format}-template`).content.cloneNode(true));
      preview.dataset.format = chosen.format;
    }
    const palette = palettes[chosen.theme];
    Object.assign(preview.dataset, { theme: chosen.theme, size: chosen.size, layout: chosen.layout, font: chosen.font, tone: palette.light ? 'light' : 'dark' });
    preview.style.setProperty('--resume-line-spacing', chosen.line);
    preview.style.setProperty('--resume-section-spacing', `${chosen.section}pt`);
    preview.style.setProperty('--resume-margin', `${chosen.margin}mm`);
    preview.style.setProperty('--resume-sidebar-width', `${chosen.column}mm`);
    preview.style.setProperty('--resume-sidebar-fraction', `${chosen.column / (210 - 2 * chosen.margin) * 100}%`);
    for (const page of preview.querySelectorAll('.resume-page')) {
      const values = {
        '--bg-surface': palette.background, '--resume-sidebar-background': palette.sidebar,
        '--text-main': palette.text, '--text-muted': palette.muted, '--resume-primary-accent': palette.accent,
        '--border-ghost': palette.border, '--accent-cyan': palette.secondary,
        '--resume-project-background': palette.background, '--resume-badge-background': palette.sidebar
      };
      for (const [name, value] of Object.entries(values)) page.style.setProperty(name, value);
    }
    for (const section of preview.querySelectorAll('[data-optional]')) section.hidden = !chosen[section.dataset.optional];
    preview.querySelector('[data-optional-page]').hidden = !(chosen.community || chosen.hobbies || chosen.languages);
    controls.column.disabled = chosen.layout === 'single' || chosen.layout === 'single-a';
  }

  restore();
  syncSpacingPreset();
  for (const control of Object.values(controls)) control.disabled = false;
  updatePreview(false);
  for (const [key, control] of Object.entries(controls)) {
    control.addEventListener('change', () => {
      if (!validateNumbers()) return;
      if (key === 'spacing' && presets[control.value]) {
        controls.line.value = presets[control.value].line;
        controls.section.value = presets[control.value].section;
      } else if (key === 'line' || key === 'section') {
        syncSpacingPreset();
      }
      message = 'PDF downloads use A4 paper and include selectable text and links.';
      updatePreview(key === 'format');
      save();
    });
  }

  function absoluteSiteUrl(url) {
    return new URL(url.replace(/^\//, ''), new URL(script.dataset.base, window.location.href)).href;
  }

  const bareUrl = url => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

  function content(chosen) {
    const variant = data[chosen.format];
    const header = [];
    const sidebar = [];
    const main = [];
    const extra = [];
    const add = (list, text, options = {}) => list.push({ text: String(text), ...options });
    const title = (list, text) => add(list, text, { heading: true });
    add(header, data.name, { name: true });
    add(header, data.subtitle, { bold: true });
    title(sidebar, 'Skills');
    add(sidebar, data.skills[chosen.format].join(' · '));
    title(sidebar, 'External profiles');
    const he = data.profiles.hackerearth;
    const hr = data.profiles.hackerrank;
    add(sidebar, `${he.name}: ${he.points} points, ${he.solved} solved`, { bold: true });
    add(sidebar, he.tags.join(' · '));
    add(sidebar, `${hr.name}: ${hr.badge}`, { bold: true });
    add(sidebar, hr.skills.filter(skill => skill.stars > 3).map(skill => `${skill.name}: ${skill.stars}/5`).join(' · '));
    title(sidebar, 'Links');
    for (const link of data.links) add(sidebar, link.label, { fitUrl: true, link: /^https?:/.test(link.url) ? link.url : absoluteSiteUrl(link.url) });
    title(sidebar, 'Contact');
    add(sidebar, data.contact.email, { link: `mailto:${data.contact.email}` });
    add(sidebar, data.contact.location);
    title(main, 'Profile');
    add(main, variant.intro);
    title(main, 'Experience');
    for (const item of variant.experience) {
      add(main, [item.title, item.duration || item.level].filter(Boolean).join(' | '), { bold: true, gap: true, keep: (item.bullets ? item.bullets.length : 1) + 1 });
      if (item.bullets) item.bullets.forEach(bullet => add(main, `• ${bullet}`));
      else add(main, item.description);
    }
    title(main, 'Projects');
    for (const project of variant.projects) {
      add(main, project.name, { bold: true, gap: true, link: project.public_url, keep: project.details ? 7 : 6 });
      add(main, project.public_url, { link: project.public_url });
      add(main, project.description);
      add(main, `Tech: ${project.tech}`);
      add(main, `Libraries: ${project.libraries}`);
      add(main, project.source_url, { link: project.source_url });
      if (project.details) add(main, project.details);
    }
    title(main, 'Education');
    add(main, variant.education.course, { bold: true, keep: 3 });
    add(main, variant.education.institution);
    add(main, variant.education.result);
    if (chosen.community) {
      title(extra, data.community.heading);
      add(extra, data.community.organization, { bold: true });
      add(extra, `${data.community.role} | ${data.community.dates}`);
      data.community.bullets.forEach(bullet => add(extra, `• ${bullet}`));
    }
    if (chosen.hobbies) {
      title(extra, 'Hobbies');
      data.hobbies.forEach(hobby => add(extra, `• ${hobby}`));
    }
    if (chosen.languages) {
      title(extra, 'Language proficiency');
      data.languages.forEach(language => add(extra, `${language.name}: ${language.proficiency}`));
    }
    if (chosen.layout === 'single-a') {
      const compact = [];
      add(compact, data.subtitle, { bold: true });
      add(compact, `${data.contact.email} | ${data.contact.location}`, { link: `mailto:${data.contact.email}` });
      // Visible URLs keep the links usable in plain-text and printed copies; rows of 3 + 2 keep each on one line.
      const linkParts = data.links.map(link => ({ text: link.label, link: /^https?:/.test(link.url) ? link.url : absoluteSiteUrl(link.url) }));
      add(compact, '', { parts: linkParts.slice(0, 3) });
      add(compact, '', { parts: linkParts.slice(3) });
      const sections = [];
      let current;
      for (const entry of main) {
        if (entry.heading) sections.push(current = []);
        current.push(entry);
      }
      const [profile, experience, projects, education] = sections;
      const [skills, profiles] = [sidebar.slice(0, 2), sidebar.slice(2, 7)];
      const compactProjects = [projects[0]];
      for (const project of variant.projects) {
        add(compactProjects, project.name, { gap: true, keep: 4, parts: [
          { text: project.name, bold: true }, { text: bareUrl(project.public_url), link: project.public_url, sep: '  –  ' }, { text: bareUrl(project.source_url), link: project.source_url }
        ] });
        add(compactProjects, project.description);
        add(compactProjects, `Tech: ${project.tech} | Libraries: ${project.libraries}`);
      }
      return { header: [header[0], ...compact], sidebar: [], extra,
        main: [...profile, ...experience, ...compactProjects, ...skills, ...profiles, ...education] };
    }
    return { header, sidebar, main, extra };
  }

  async function loadFont(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load a PDF font (HTTP ${response.status}).`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
  }
  const fontPromises = new Map();
  function fontsFor(family) {
    if (!fontPromises.has(family)) {
      const base = script.dataset.fontBase;
      const promise = Promise.all([loadFont(`${base}${family}.ttf`), loadFont(`${base}${family}-Bold.ttf`)])
        .catch(error => { fontPromises.delete(family); throw error; });
      fontPromises.set(family, promise);
    }
    return fontPromises.get(family);
  }

  function createPdf(chosen, fonts, scale = 1) {
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
    const family = families[chosen.font];
    doc.addFileToVFS(`${family}.ttf`, fonts[0]);
    doc.addFileToVFS(`${family}-Bold.ttf`, fonts[1]);
    doc.addFont(`${family}.ttf`, family, 'normal');
    doc.addFont(`${family}-Bold.ttf`, family, 'bold');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const mm = 72 / 25.4;
    const margin = chosen.margin * mm;
    const columnWidth = chosen.column * mm;
    const gutter = 14;
    const mainX = margin + columnWidth + gutter;
    const mainWidth = pageWidth - margin - mainX;
    const fullWidth = pageWidth - 2 * margin;
    const palette = palettes[chosen.theme];
    const { header, sidebar, main, extra } = content(chosen);
    const bottom = pageHeight - margin;
    const size = { regular: 11, large: 12, larger: 13 }[chosen.size] * scale;
    let pages = 0;
    let professionalPages = 1;

    function ensurePage(number, columns) {
      while (pages < number) {
        if (pages) doc.addPage();
        pages++;
        doc.setFillColor(palette.background);
        doc.rect(0, 0, pageWidth, pageHeight, 'F');
        if (columns) {
          doc.setFillColor(palette.sidebar);
          doc.rect(0, 0, margin + columnWidth + gutter / 2, pageHeight, 'F');
          if (chosen.layout === 'header' && pages === 1) {
            const headerHeight = margin + size * (1.45 + 1) * chosen.line + size * 0.7 + chosen.section / 2;
            doc.rect(0, 0, pageWidth, headerHeight, 'F');
          }
        }
      }
      doc.setPage(number);
    }
    function blockHeight(block, width) {
      return block.reduce((total, entry) => {
        const fontSize = entry.heading ? size * 1.12 : size;
        doc.setFont(family, entry.bold || entry.heading ? 'bold' : 'normal');
        doc.setFontSize(fontSize);
        const count = entry.parts ? 1 : doc.splitTextToSize(entry.text, width).length;
        return total + (entry.gap ? size * 0.35 : 0) + count * fontSize * chosen.line + size * 0.35;
      }, 0);
    }
    function drawParts(parts, x, y, fontSize, width) {
      const pieces = parts.map((part, i) => ({ ...part, sep: part.sep ?? (i ? ' | ' : '') }));
      const measure = size => pieces.reduce((total, piece) => {
        doc.setFont(family, piece.bold ? 'bold' : 'normal');
        doc.setFontSize(size);
        return total + doc.getTextWidth(piece.sep + piece.text);
      }, 0);
      const total = measure(fontSize);
      const fitted = total > width ? Math.max(8, fontSize * width / total) : fontSize;
      let cursor = x;
      for (const piece of pieces) {
        doc.setFont(family, piece.bold ? 'bold' : 'normal');
        doc.setFontSize(fitted);
        doc.setTextColor(palette.text);
        doc.text(piece.sep, cursor, y + fitted);
        cursor += doc.getTextWidth(piece.sep);
        const textWidth = doc.getTextWidth(piece.text);
        doc.setTextColor(piece.link && !piece.bold ? palette.accent : palette.text);
        doc.text(piece.text, cursor, y + fitted);
        if (piece.link) doc.link(cursor, y, textWidth, fitted * chosen.line, { url: piece.link });
        cursor += textWidth;
      }
    }
    function draw(entries, x, width, startPage, startY, columns) {
      let page = startPage;
      let y = startY;
      ensurePage(page, columns);
      for (const [index, entry] of entries.entries()) {
        let fontSize = entry.name ? size * 1.45 : entry.heading ? size * 1.12 : size;
        const fontWeight = entry.bold || entry.name || entry.heading ? 'bold' : 'normal';
        doc.setFont(family, fontWeight);
        doc.setFontSize(fontSize);
        if (entry.fitUrl) {
          const textWidth = doc.getTextWidth(entry.text);
          if (textWidth > width - 0.25) fontSize = Math.max(8, fontSize * (width - 0.25) / textWidth);
          doc.setFontSize(fontSize);
        }
        const lines = entry.parts ? [''] : doc.splitTextToSize(entry.text, width);
        const lineHeight = fontSize * chosen.line;
        const before = entry.heading ? chosen.section * scale : entry.gap ? size * 0.35 : 0;
        const after = size * 0.35;
        const next = entries[index + 1];
        const nextSize = next && (next.name ? size * 1.45 : next.heading ? size * 1.12 : size);
        const nextLine = !next || !(entry.heading || entry.gap) ? 0
          : next.keep ? blockHeight(entries.slice(index + 1, index + 1 + next.keep), width) : nextSize * chosen.line + after;
        // Keep a block (e.g. one project) on a single page instead of splitting it.
        const keepHeight = entry.keep ? blockHeight(entries.slice(index, index + entry.keep), width) : 0;
        if (keepHeight && y > margin + 1 && y + before + keepHeight > bottom) { page++; ensurePage(page, columns); y = margin; }
        else if (y + before + lineHeight + nextLine > bottom) { page++; ensurePage(page, columns); y = margin + before; }
        else y += before;
        doc.setFont(family, fontWeight);
        doc.setFontSize(fontSize);
        doc.setTextColor(entry.heading || entry.name ? palette.accent : palette.text);
        if (entry.parts) {
          drawParts(entry.parts, x, y, fontSize, width);
          y += lineHeight + after;
          continue;
        }
        for (const line of lines) {
          if (y + lineHeight > bottom) { page++; ensurePage(page, columns); y = margin; }
          doc.text(line, x, y + fontSize);
          if (entry.link) doc.link(x, y, doc.getTextWidth(line), lineHeight, { url: entry.link });
          y += lineHeight;
        }
        y += after;
      }
      return { page, y };
    }
    if (chosen.layout === 'single' || chosen.layout === 'single-a') {
      const end = draw([...header, ...sidebar, ...main], margin, fullWidth, 1, margin, false);
      professionalPages = end.page;
    } else {
      let sideStart = margin;
      let mainStart = margin;
      if (chosen.layout === 'header') {
        const top = draw(header, margin, fullWidth, 1, margin, true);
        sideStart = top.y + chosen.section;
        mainStart = sideStart;
      }
      const side = draw(chosen.layout === 'sidebar' ? [...header, ...sidebar] : sidebar, margin, columnWidth, 1, sideStart, true);
      const body = draw(main, mainX, mainWidth, 1, mainStart, true);
      professionalPages = Math.max(side.page, body.page);
    }
    if (extra.length) draw([...header, { text: 'Additional information' }, ...extra], margin, fullWidth, professionalPages + 1, margin, false);
    return { doc, overflow: professionalPages > 1 };
  }

  // Single column - A targets one page: shrink content step by step until it fits.
  function createFittedPdf(chosen, fonts) {
    let result = createPdf(chosen, fonts);
    if (chosen.layout !== 'single-a') return result;
    for (let scale = 0.96; result.overflow && scale >= 0.8; scale -= 0.04) result = createPdf(chosen, fonts, scale);
    return result;
  }

  if (window.jspdf && window.jspdf.jsPDF) download.disabled = false;
  else message = 'The PDF library could not be loaded. Reload the page or use your browser’s print dialog.';
  showStatus();
  download.addEventListener('click', async () => {
    if (!validateNumbers()) return;
    download.disabled = true;
    message = 'Preparing your PDF…';
    showStatus();
    try {
      if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library could not be loaded.');
      const chosen = settings();
      const fonts = await fontsFor(families[chosen.font]);
      const result = createFittedPdf(chosen, fonts);
      result.doc.save(`resume-${chosen.format}.pdf`);
      message = result.overflow
        ? 'Downloaded. Professional content continues on additional pages with your selected settings.'
        : 'PDF downloaded. Optional sections, if selected, follow the professional resume.';
    } catch (error) {
      console.error('Resume PDF generation failed:', error);
      message = `PDF download failed: ${error.message} Please try again or use your browser’s print dialog.`;
    } finally {
      download.disabled = false;
      showStatus();
    }
  });
})();
