document.querySelectorAll('[data-profile-switcher]').forEach((switcher) => {
  const tablist = switcher.querySelector('.home-verified');
  const tabs = Array.from(switcher.querySelectorAll('[data-profile-target]'));
  const panels = Array.from(switcher.querySelectorAll('[data-profile-panel]'));
  const panelContainer = switcher.querySelector('.home-profile-panels');
  const count = switcher.querySelector('.home-proof-count');

  if (!tablist || !panelContainer || !tabs.length || tabs.length !== panels.length ||
      tabs.some((tab) => !panels.some((panel) => panel.id === tab.dataset.profileTarget))) {
    console.error('Profile switcher could not be initialized.');
    return;
  }

  const selectTab = (selected, focus = false) => {
    tabs.forEach((tab, index) => {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      const panel = panels.find((item) => item.id === tab.dataset.profileTarget);
      panel.hidden = !active;
      if (active && count) {
        count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(tabs.length).padStart(2, '0')}`;
      }
    });
    if (focus) selected.focus();
  };

  tablist.setAttribute('role', 'tablist');
  tabs.forEach((tab) => {
    const panel = panels.find((item) => item.id === tab.dataset.profileTarget);
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (event) => {
      const index = tabs.indexOf(tab);
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectTab(tabs[next], true);
    });
  });
  selectTab(tabs[0]);
  panelContainer.classList.add('is-enhanced');
  tablist.hidden = false;
  if (count) count.hidden = false;
});
