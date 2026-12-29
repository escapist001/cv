// Источник фильтров — строки стека на карточках. Новая технология попадёт в список автоматически.
(function () {
  const key = value => value.trim().toLowerCase().replace(/\s+/g, '-');
  function indexProjects(stacks) {
    const groups = new Map();
    stacks.forEach((text, index) => {
      for (const label of text.split('·').map(part => part.trim()).filter(Boolean)) {
        const id = key(label);
        if (!groups.has(id)) groups.set(id, { label, items: new Set() });
        groups.get(id).items.add(index);
      }
    });
    return groups;
  }
  if (typeof module !== 'undefined') {
    module.exports = { indexProjects };
    return;
  }
  document.addEventListener('DOMContentLoaded', () => {
    const list = document.querySelector('.project-list');
    if (!list) return;
    const en = document.documentElement.lang === 'en';
    const cards = Array.from(list.querySelectorAll('.project'));
    const groups = indexProjects(cards.map(card => card.querySelector('.project-stack').textContent));
    const make = tag => document.createElement(tag);
    const bar = make('div');
    bar.className = 'project-filter';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', en ? 'Filter projects by technology' : 'Проекты по технологиям');
    const status = make('span');
    status.setAttribute('role', 'status');
    const options = make('select');
    options.setAttribute('aria-label', en ? 'Technology' : 'Технология');
    options.add(new Option(en ? 'More' : 'Ещё', ''));
    const buttons = new Map();
    const common = ['', 'typescript', 'three.js', 'react', 'python'];
    for (const id of common) {
      const group = groups.get(id);
      if (id && !group) continue;
      const label = group?.label || (en ? 'All' : 'Все');
      const button = make('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', label);
      const n = make('span');
      n.textContent = group?.items.size ?? cards.length;
      button.append(n);
      button.addEventListener('click', () => apply(active === id ? '' : id, true));
      buttons.set(id, button);
      bar.append(button);
    }
    for (const [id, group] of [...groups].sort(([a],[b]) => a.localeCompare(b))) {
      if (!common.includes(id)) options.add(new Option(group.label, id));
    }
    options.addEventListener('change', () => apply(options.value, true));
    bar.append(options, status);
    list.before(bar);

    let active = '';
    function apply(id, clicked) {
      const group = groups.get(id);
      active = group ? id : '';
      buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(active === k)));
      options.value = common.includes(active) ? '' : active;
      options.classList.toggle('is-chosen', Boolean(options.value));
      cards.forEach((card, index) => {
        const visible = !group || group.items.has(index);
        if (visible && card.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          card.animate?.([{ opacity: .35, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 180 });
        }
        card.hidden = !visible;
      });
      const n = group?.items.size ?? cards.length;
      status.textContent = en ? `Showing ${n} of ${cards.length} projects` : `Показано ${n} из ${cards.length}`;
      const first = document.querySelector('.first-project');
      if (first) first.textContent = '· ' + cards.find(c => !c.hidden).querySelector('h3').textContent;
      if (!clicked) return;
      const url = new URL(location.href);
      if (active) url.searchParams.set('tech', active);
      else url.searchParams.delete('tech');
      url.hash = 'projects';
      history.replaceState(history.state, '', url);
      window.dispatchEvent(new Event('projectfilter'));
    }
    function sync() { apply(new URLSearchParams(location.search).get('tech'), false); }
    window.addEventListener('popstate', sync);
    sync();
  }, { once: true });
})();
