(() => {
  'use strict';

  const script = document.currentScript;
  const preview = document.getElementById('resume-preview');
  const status = document.getElementById('resume-status');
  const download = document.getElementById('resume-download');
  const controls = {
    format: document.getElementById('resume-format'),
    theme: document.getElementById('resume-theme'),
    size: document.getElementById('resume-size'),
    community: document.getElementById('resume-community-option'),
    hobbies: document.getElementById('resume-hobbies-option'),
    languages: document.getElementById('resume-languages-option')
  };
  const data = JSON.parse(document.getElementById('resume-data').textContent);
  const palettes = {
    dark: { background: '#121b19', sidebar: '#192b22', text: '#f2f8f3', accent: '#65eaa1' },
    light: { background: '#ffffff', sidebar: '#edf6f1', text: '#1a2c28', accent: '#126a58' },
    navy: { background: '#121d33', sidebar: '#1b2c4b', text: '#f4f7ff', accent: '#90c8ff' },
    paper: { background: '#fffdf6', sidebar: '#f3ede0', text: '#29251f', accent: '#784b27' }
  };

  function settings() {
    return {
      format: controls.format.value, theme: controls.theme.value, size: controls.size.value,
      community: controls.community.checked, hobbies: controls.hobbies.checked,
      languages: controls.languages.checked
    };
  }

  function updatePreview(replaceDocument) {
    const chosen = settings();
    if (replaceDocument) {
      preview.replaceChildren(document.getElementById(`resume-${chosen.format}-template`).content.cloneNode(true));
    }
    preview.dataset.theme = chosen.theme;
    preview.dataset.size = chosen.size;
    for (const section of preview.querySelectorAll('[data-optional]')) {
      section.hidden = !chosen[section.dataset.optional];
    }
    preview.querySelector('[data-optional-page]').hidden = !(chosen.community || chosen.hobbies || chosen.languages);
  }

  controls.format.addEventListener('change', () => updatePreview(true));
  for (const control of Object.values(controls)) {
    if (control !== controls.format) control.addEventListener('change', () => updatePreview(false));
    control.disabled = false;
  }
  updatePreview(false);

  function absoluteSiteUrl(url) {
    const base = new URL(script.dataset.base, window.location.href);
    return new URL(url.replace(/^\//, ''), base).href;
  }

  function content(chosen) {
    const variant = data[chosen.format];
    const sidebar = [];
    const main = [];
    const extra = [];
    const add = (list, text, options = {}) => list.push({ text: String(text), ...options });
    const title = (list, text) => add(list, text, { heading: true });

    add(sidebar, data.name, { name: true });
    add(sidebar, data.subtitle, { bold: true });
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
    for (const link of data.links) {
      add(sidebar, link.label, { fitUrl: true, link: /^https?:/.test(link.url) ? link.url : absoluteSiteUrl(link.url) });
    }
    title(sidebar, 'Contact');
    add(sidebar, data.contact.email, { link: `mailto:${data.contact.email}` });
    add(sidebar, data.contact.location);

    title(main, 'Profile');
    add(main, variant.intro);
    title(main, 'Experience');
    for (const item of variant.experience) {
      add(main, [item.title, item.duration || item.level].filter(Boolean).join(' | '), { bold: true, gap: true });
      if (item.bullets) item.bullets.forEach(bullet => add(main, `• ${bullet}`));
      else add(main, item.description);
    }
    title(main, 'Projects');
    for (const project of variant.projects) {
      add(main, project.name, { bold: true, gap: true, link: project.public_url });
      add(main, project.public_url, { link: project.public_url });
      add(main, project.description);
      add(main, `Tech: ${project.tech}`);
      add(main, `Libraries: ${project.libraries}`);
      add(main, project.source_url, { link: project.source_url });
      if (project.details) add(main, project.details);
    }
    title(main, 'Education');
    add(main, variant.education.course, { bold: true });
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
    return { sidebar, main, extra };
  }

  async function loadFont(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load a PDF font (HTTP ${response.status}).`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }

  function createPdf(chosen, fonts) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library could not be loaded.');
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
    doc.addFileToVFS('DejaVuSans.ttf', fonts[0]);
    doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts[1]);
    doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal');
    doc.addFont('DejaVuSans-Bold.ttf', 'DejaVu', 'bold');

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 24;
    const columnWidth = 185;
    const gutter = 14;
    const mainX = margin + columnWidth + gutter;
    const mainWidth = pageWidth - margin - mainX;
    const palette = palettes[chosen.theme];
    const { sidebar, main, extra } = content(chosen);
    const pageBottom = pageHeight - margin;
    let pages = 0;

    function ensurePage(number, twoColumns) {
      while (pages < number) {
        if (pages) doc.addPage();
        pages++;
        doc.setFillColor(palette.background);
        doc.rect(0, 0, pageWidth, pageHeight, 'F');
        if (twoColumns) {
          doc.setFillColor(palette.sidebar);
          doc.rect(0, 0, margin + columnWidth + gutter / 2, pageHeight, 'F');
        }
      }
      doc.setPage(number);
    }

    function linesFor(entry, width, size, compact) {
      let fontSize = entry.name ? size * 1.45 : entry.heading ? size * 1.12 : size;
      doc.setFont('DejaVu', entry.bold || entry.name || entry.heading ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      if (entry.fitUrl) {
        const textWidth = doc.getTextWidth(entry.text);
        if (textWidth > width - 0.25) fontSize = Math.max(8, fontSize * (width - 0.25) / textWidth);
        doc.setFontSize(fontSize);
      }
      const lines = doc.splitTextToSize(entry.text, width);
      const lineHeight = fontSize * (compact ? 1.17 : 1.28);
      const before = entry.heading ? size * (compact ? 0.6 : 1) : entry.gap ? size * 0.35 : 0;
      const after = size * (compact ? 0.18 : 0.35);
      return { lines, fontSize, lineHeight, before, after };
    }

    function heightOf(entries, width, size, compact) {
      return entries.reduce((height, entry) => {
        const layout = linesFor(entry, width, size, compact);
        return height + layout.before + layout.lines.length * layout.lineHeight + layout.after;
      }, 0);
    }

    let fontSize = { regular: 11, large: 12, larger: 13 }[chosen.size];
    let compact = false;
    const available = pageBottom - margin;
    const fits = () => Math.max(heightOf(sidebar, columnWidth, fontSize, compact), heightOf(main, mainWidth, fontSize, compact)) <= available;
    if (!fits()) compact = true;
    while (!fits() && fontSize > 9.5) fontSize = Math.max(9.5, fontSize - 0.25);
    const overflow = !fits();

    function draw(entries, x, width, size, startPage, twoColumns, useCompact) {
      let page = startPage;
      let y = margin;
      ensurePage(page, twoColumns);
      for (const entry of entries) {
        const layout = linesFor(entry, width, size, useCompact);
        y += layout.before;
        doc.setFont('DejaVu', entry.bold || entry.name || entry.heading ? 'bold' : 'normal');
        doc.setFontSize(layout.fontSize);
        doc.setTextColor(entry.heading || entry.name ? palette.accent : palette.text);
        for (const line of layout.lines) {
          if (y + layout.lineHeight > pageBottom) {
            page++;
            ensurePage(page, twoColumns);
            y = margin;
          }
          doc.text(line, x, y + layout.fontSize);
          if (entry.link) doc.link(x, y, doc.getTextWidth(line), layout.lineHeight, { url: entry.link });
          y += layout.lineHeight;
        }
        y += layout.after;
      }
      return page;
    }

    const sidebarEnd = draw(sidebar, margin, columnWidth, fontSize, 1, true, compact);
    const mainEnd = draw(main, mainX, mainWidth, fontSize, 1, true, compact);
    if (extra.length) {
      const header = [
        { text: data.name, name: true },
        { text: 'Additional information' },
        ...extra
      ];
      draw(header, margin, pageWidth - 2 * margin, { regular: 11, large: 12, larger: 13 }[chosen.size], Math.max(sidebarEnd, mainEnd) + 1, false, false);
    }
    return { doc, overflow, fontSize };
  }

  let fontPromise;
  if (window.jspdf && window.jspdf.jsPDF) {
    download.disabled = false;
    status.textContent = 'PDF downloads use A4 paper and include selectable text and links.';
  } else {
    status.textContent = 'The PDF library could not be loaded. Reload the page or use your browser’s print dialog.';
  }
  download.addEventListener('click', async () => {
    download.disabled = true;
    status.textContent = 'Preparing your PDF…';
    try {
      if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library could not be loaded. Check your connection and reload the page.');
      if (!fontPromise) fontPromise = Promise.all([loadFont(script.dataset.fontRegular), loadFont(script.dataset.fontBold)]);
      let fonts;
      try {
        fonts = await fontPromise;
      } catch (error) {
        fontPromise = undefined;
        throw error;
      }
      const chosen = settings();
      const result = createPdf(chosen, fonts);
      result.doc.save(`resume-${chosen.format}.pdf`);
      if (result.overflow) {
        status.textContent = 'Downloaded. Professional content needed an extra page to keep text readable.';
      } else {
        const selectedSize = { regular: 11, large: 12, larger: 13 }[chosen.size];
        const adjustment = result.fontSize < selectedSize ? ` Professional text was adjusted to ${result.fontSize}pt to fit.` : '';
        status.textContent = `PDF downloaded.${adjustment} Optional sections, if selected, follow the professional resume.`;
      }
    } catch (error) {
      console.error('Resume PDF generation failed:', error);
      status.textContent = `PDF download failed: ${error.message} Please try again or use your browser’s print dialog.`;
    } finally {
      download.disabled = false;
    }
  });
})();
