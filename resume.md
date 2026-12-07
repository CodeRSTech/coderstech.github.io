---
layout: resume
title: "Resume"
description: "Resume of Rishbh Sharma, a software developer."
permalink: /resume/
resume_page: true
hide_navbar: true
hide_footer: true
stylesheets:
  - /assets/css/resume/shared.css
  - /assets/css/resume/configurator.css
---

<section class="resume-controls" aria-labelledby="resume-controls-heading">
  <div class="resume-controls-heading">
    <div><h1 id="resume-controls-heading">Resume</h1><p>Choose a format, then download a PDF.</p></div>
    <button id="resume-download" type="button" disabled>Download PDF</button>
  </div>
  <div class="resume-control-grid">
    <label>Format
      <select id="resume-format" disabled><option value="standard">Standard</option><option value="ats">ATS wording</option></select>
    </label>
    <label>Theme
      <select id="resume-theme" disabled><option value="dark">Dark green</option><option value="light">Light teal</option><option value="navy">Navy</option><option value="paper">Paper</option><option value="slate">Slate</option><option value="plum">Plum</option><option value="forest">Forest</option><option value="sky">Sky</option><option value="rose">Rose</option><option value="mono">Monochrome</option></select>
    </label>
    <label>Layout
      <select id="resume-layout" disabled><option value="sidebar">Sidebar first</option><option value="single">Single column</option><option value="single-a">Single column - A</option><option value="header">Header first</option></select>
    </label>
    <label>Font
      <select id="resume-font" disabled><option value="sans">Sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option></select>
    </label>
    <label>Spacing preset
      <select id="resume-spacing" disabled><option value="comfortable">Comfortable</option><option value="compact">Compact</option><option value="spacious">Spacious</option><option value="custom">Custom</option></select>
    </label>
    <label>Text size
      <select id="resume-size" disabled><option value="regular">Regular</option><option value="large">Large</option><option value="larger">Extra large</option></select>
    </label>
    <fieldset><legend>Optional sections</legend>
      <label><input id="resume-community-option" type="checkbox" checked disabled> Community</label>
      <label><input id="resume-hobbies-option" type="checkbox" disabled> Hobbies</label>
      <label><input id="resume-languages-option" type="checkbox" disabled> Languages</label>
    </fieldset>
  </div>
  <details class="resume-advanced">
    <summary>Page fitting</summary>
    <p>These settings are preserved in the PDF. Browser print and the responsive preview may wrap differently.</p>
    <div class="resume-control-grid">
      <label>Page margin (mm)<input type="number" id="resume-margin" min="5" max="20" step="0.5" value="8.5" required disabled></label>
      <label>Sidebar width (mm)<input type="number" id="resume-column" min="50" max="75" step="1" value="65" required disabled><small id="resume-column-note">Applies to two-column layouts.</small></label>
      <label>Line spacing<input type="number" id="resume-line-spacing" min="1.1" max="1.8" step="0.05" value="1.3" required disabled></label>
      <label>Section spacing (pt)<input type="number" id="resume-section-spacing" min="2" max="24" step="1" value="11" required disabled></label>
    </div>
  </details>
  <p id="resume-status" role="status" aria-live="polite">Enable JavaScript to customize and download the resume.</p>
</section>

<div id="resume-preview" data-theme="dark" data-size="regular">
  {% include resume/document.html variant="standard" %}
</div>
<template id="resume-standard-template">{% include resume/document.html variant="standard" %}</template>
<template id="resume-ats-template">{% include resume/document.html variant="ats" %}</template>
<script id="resume-data" type="application/json">{{ site.data.resume | jsonify | replace: '</', '<\/' }}</script>
<script defer src="{{ '/assets/vendor/resume/jspdf.umd.min.js' | relative_url }}"></script>
<script defer src="{{ '/assets/js/resume.js' | relative_url }}" data-base="{{ '/' | relative_url }}" data-font-base="{{ '/assets/vendor/resume/' | relative_url }}"></script>
