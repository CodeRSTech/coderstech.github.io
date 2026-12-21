(() => {
  const root = document.documentElement;
  const themeColors = { light: '#fafafa', dark: '#161616' };
  const meta = document.querySelector('meta[name="theme-color"]');

  const apply = (theme) => {
    root.setAttribute('data-theme', theme);
    if (meta) meta.setAttribute('content', themeColors[theme]);
    document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', String(theme === 'dark'));
      button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    });
  };

  apply(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

  document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      apply(next);
      try { localStorage.setItem('theme', next); } catch (e) {}
    });
  });

  const pills = document.querySelectorAll('.skill-pill');
  if (!pills.length || !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  pills.forEach((pill) => {
    pill.style.setProperty('--i', Array.prototype.indexOf.call(pill.parentNode.children, pill));
    pill.classList.add('will-reveal');
    observer.observe(pill);
  });
})();
