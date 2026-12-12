# https://www.rishbhsharma.in

## Resume

Open `/resume/` to choose standard or ATS wording, one of ten themes, a layout, font, text size, spacing, and optional community, hobbies, and language sections. Page fitting controls allow adjustment of margins, sidebar width, line spacing, and section spacing. A spacing preset loads values that can be adjusted further. Your selections are saved in browser storage when available. Download PDF generates an A4 document locally in the browser with selectable text and links; no print dialog or server is required. JavaScript must be enabled. The preview also supports the browser's print command.

The PDF preserves the selected body text size, margins, line spacing, and section spacing. Sidebar URLs may use text as small as 8pt to avoid wrapping; longer URLs wrap instead of shrinking further. If professional content does not fit on one page, it continues on another page and displays a warning. Selected optional sections begin on a subsequent page. Responsive preview and browser print can wrap differently from the A4 PDF; ATS parsers may interpret the layouts differently.

The previous separate variant URLs have been removed. The PDF library and DejaVu Sans, Serif, and Sans Mono fonts are vendored under `assets/vendor/resume/` so GitHub Pages does not need a JavaScript build step. The PDF generator fetches only the selected font family. To update those files after changing the pinned dependencies, run `npm ci` followed by `npm run vendor:resume`; their licenses are included alongside the assets.

Resume content is maintained in `_data/resume.yml`. Standard and ATS-specific wording is kept in separate keys in that single file; shared contact, links, education, profiles, and community details are edited there once.

For the browser and PDF checks, install the development dependencies with `npm ci`, build with `jekyll build`, and run `npm run test:resume`. The test defaults to Microsoft Edge on Windows; set `BROWSER_PATH` to an installed Chromium-compatible browser elsewhere. To check a nonempty base URL, build with `jekyll build --baseurl /preview` and run the test with `RESUME_BASE_PATH=/preview`.

## Site maintenance

- **Add a project:** Add or update a card in `_data/featured.yml` for homepage work, including a concise description, tags, poster image, and Docs/Live/Source links. Add a fuller case study to `projects.md` when needed. Place optimized images under `assets/images/projects/`.
- **Add a log or post:** Create a dated Markdown file in `_posts/` with `layout: post`, a title, and category. Use `###` headings for sections; the Kramdown TOC plugin collects these automatically. Store optimized post images in `assets/images/posts/`.
- **Add a gallery image:** Add an optimized file under `assets/images/photography/`, then add its URL, title, alt text, and intrinsic pixel `width`/`height` to `_data/gallery.yml` and, for the hardware gallery, `_data/hwgallery.yml`. Keep `gallery_assets: true` in the corresponding page front matter.
- **Update a resume:** Edit `_data/resume.yml`. Use `standard` for the original resume copy and `ats` for ATS-specific copy; use the shared root-level `contact`, `links`, `profiles`, `community`, `hobbies`, `languages`, and skills data when content applies to both. The preview and PDF generator use this data on `/resume/`.
- **Update homepage profiles:** Edit `_data/profiles.yml` for platform links, logos, and HackerEarth/HackerRank achievements. The homepage switcher uses `_includes/ext_profiles.html` and `assets/js/home-profiles.js`; resume profiles are maintained separately in `_data/resume.yml`.
- **Add page styling:** Use `assets/css/core/` for tokens and shared primitives, `assets/css/pages/` for page-scoped styles, `assets/css/components/` for reusable components, and `assets/css/resume/` for isolated print/resume styles. Add page-specific CSS through the `stylesheets` front matter list.
