export function projectMatches(groups, selected) {
  return selected === 'all' || String(groups).split(/\s+/).includes(selected);
}

if (typeof document !== 'undefined') {
  const controls = document.querySelector('.project-filter');
  const cards = [...document.querySelectorAll('[data-project-group]')];
  const counter = document.getElementById('projectCount');
  if (controls && counter) {
    function select(value) {
      let shown = 0;
      cards.forEach(card => {
        card.hidden = !projectMatches(card.dataset.projectGroup, value);
        if (!card.hidden) shown++;
      });
      controls.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.projectFilter === value)));
      counter.textContent = document.documentElement.lang === 'en' ? `Showing ${shown} of ${cards.length} projects` : `Показано ${shown} из ${cards.length} проектов`;
    }
    controls.addEventListener('click', event => {
      const button = event.target.closest('button[data-project-filter]');
      if (button) select(button.dataset.projectFilter);
    });
    controls.hidden = false;
    select('all');
    // В печатной версии остаётся полный список независимо от текущего фильтра.
    let beforePrint = 'all';
    window.addEventListener('beforeprint', () => { beforePrint = controls.querySelector('[aria-pressed="true"]').dataset.projectFilter; select('all'); });
    window.addEventListener('afterprint', () => select(beforePrint));
  }
}
