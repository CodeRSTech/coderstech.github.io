(function () {
  'use strict';

  var script = document.currentScript;
  var profiles = {};

  function destination(value) {
    try {
      var url = new URL(value, document.baseURI);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      return url.origin + url.pathname.replace(/\/+$/, '');
    } catch (error) {
      return '';
    }
  }

  ['hackerearth', 'hackerrank', 'linkedin', 'github'].forEach(function (name) {
    var value = script && script.getAttribute('data-profile-' + name);
    if (value) profiles[destination(value)] = name;
  });

  function track(name) {
    if (!window.umami || typeof window.umami.track !== 'function') return;
    try {
      var result = window.umami.track(name);
      if (result && typeof result.catch === 'function') result.catch(function () {});
    } catch (error) {
      // Analytics must never interrupt navigation or page rendering.
    }
  }

  function trackClick(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    var link = event.target instanceof Element && event.target.closest('a[href]');
    if (!link) return;

    var marked = link.closest('[data-analytics-event]');
    var name = marked && marked.getAttribute('data-analytics-event');
    if (!name) {
      var profile = profiles[destination(link.href)];
      if (profile) name = 'click_profile_' + profile;
    }
    if (name) track(name);
  }

  document.addEventListener('click', trackClick);
  document.addEventListener('auxclick', trackClick);

  var sections = Array.prototype.slice.call(document.querySelectorAll('#main-content .layout-home > section'));
  if (!sections.length) return;

  var remaining = new Set(sections);
  function record(section) {
    if (!remaining.delete(section)) return;
    var index = sections.indexOf(section) + 1;
    var label = section.getAttribute('aria-labelledby') || section.getAttribute('aria-label') || 'section-' + index;
    var key = label.replace(/-title$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    track('view_home_' + (key || 'section_' + index));
  }

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        record(entry.target);
        observer.unobserve(entry.target);
      });
      if (!remaining.size) observer.disconnect();
    });
    sections.forEach(function (section) { observer.observe(section); });
  } else {
    var scheduled = false;
    function checkVisibility() {
      scheduled = false;
      remaining.forEach(function (section) {
        var rect = section.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth) record(section);
      });
      if (!remaining.size) {
        window.removeEventListener('scroll', scheduleCheck);
        window.removeEventListener('resize', scheduleCheck);
      }
    }
    function scheduleCheck() {
      if (!scheduled) {
        scheduled = true;
        window.requestAnimationFrame(checkVisibility);
      }
    }
    window.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', scheduleCheck);
    checkVisibility();
  }
}());
