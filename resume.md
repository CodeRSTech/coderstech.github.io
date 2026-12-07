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
      <select id="resume-theme" disabled><option value="dark">Dark green</option><option value="light">Light teal</option><option value="navy">Navy</option><option value="paper">Paper</option></select>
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
  <p id="resume-status" role="status" aria-live="polite">Enable JavaScript to customize and download the resume.</p>
</section>

<div id="resume-preview" data-theme="dark" data-size="regular">
  {% include resume/document.html variant="standard" %}
</div>
<template id="resume-standard-template">{% include resume/document.html variant="standard" %}</template>
<template id="resume-ats-template">{% include resume/document.html variant="ats" %}</template>
<script id="resume-data" type="application/json">{{ site.data.resume | jsonify | replace: '</', '<\/' }}</script>
<script defer src="{{ '/assets/vendor/resume/jspdf.umd.min.js' | relative_url }}"></script>
<script defer src="{{ '/assets/js/resume.js' | relative_url }}" data-base="{{ '/' | relative_url }}" data-font-regular="{{ '/assets/vendor/resume/DejaVuSans.ttf' | relative_url }}" data-font-bold="{{ '/assets/vendor/resume/DejaVuSans-Bold.ttf' | relative_url }}"></script>
