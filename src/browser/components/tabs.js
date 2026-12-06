export function mountTabs(list, onSelect) {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  function select(id, {focus = false} = {}) {
    const active = tabs.find(tab => tab.id === id);
    if (!active) return;
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    if (focus) active.focus();
    onSelect?.(id);
  }
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => select(tab.id));
    tab.addEventListener('keydown', event => {
      const offset = {ArrowLeft: -1, ArrowRight: 1}[event.key];
      const next = offset ? (index + offset + tabs.length) % tabs.length :
        event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
      if (next === null) return;
      event.preventDefault();
      select(tabs[next].id, {focus: true});
    });
  }
  return select;
}

export function tabButton(id, label, panel, activeId) {
  const current = id === activeId;
  return `<button type="button" role="tab" id="${id}" aria-controls="${panel}" aria-selected="${current}" tabindex="${current ? 0 : -1}">${label}</button>`;
}
