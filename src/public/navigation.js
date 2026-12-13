import {iconLabel} from '../browser/components/html.js';

export function mountNavigation(main, location, canCloseMenu) {
  const nav = document.getElementById('nav');
  const toggle = document.getElementById('menu-toggle');
  let rendered;
  const close = () => toggle.setAttribute('aria-expanded','false');

  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && canCloseMenu() && toggle.getAttribute('aria-expanded') === 'true') {
      close();
      toggle.focus();
    }
  });
  nav.addEventListener('click', event => {
    if (event.target.closest('a')?.hash === '#' + location().page) {
      close();
      main.focus();
    }
  });
  document.getElementById('skip').addEventListener('click', event => {
    event.preventDefault();
    main.focus();
  });

  return {
    render(page) {
      const parent = page === 'prepare' ? 'home' : ['exam','detail','results'].includes(page) ? 'library' : page;
      const links = [['home','Explore','⌂'],['dashboard','My dashboard','▦'],['library','My tests','▤'],
        ['notebook','Mistake notebook','⚑'],['import','Import','⇧'],['prompt','AI prompt','✦'],['settings','Settings','⚙︎']]
        .map(([route,label,icon]) => `<a class="navlink" href="#${route}" title="${label}" ${parent === route ? `aria-current="${page === route ? 'page' : 'location'}"` : ''}>${iconLabel(label,icon)}</a>`).join('');
      if (rendered !== links) {
        nav.innerHTML = links;
        rendered = links;
      }
    },
    focusPage() {
      close();
      main.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  };
}
