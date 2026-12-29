(() => {
  const root = document.documentElement;
  const colorPreference = matchMedia('(prefers-color-scheme: dark)');
  let savedTheme;

  // Сохранённая тема применяется до первой отрисовки. На новом устройстве берём тему системы.
  try { savedTheme = localStorage.getItem('cv-theme'); } catch {}
  if (savedTheme !== 'dark' && savedTheme !== 'light') savedTheme = null;
  root.dataset.theme = savedTheme || (colorPreference.matches ? 'dark' : 'light');

  document.addEventListener('DOMContentLoaded', () => {
    const themeButton = document.getElementById('themeBtn');

    function applyTheme(theme) {
      root.dataset.theme = theme;
      themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
    }

    applyTheme(root.dataset.theme);
    themeButton.hidden = false;
    themeButton.addEventListener('click', () => {
      savedTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(savedTheme);
      try { localStorage.setItem('cv-theme', savedTheme); } catch {}
    });
    colorPreference.addEventListener('change', event => {
      if (!savedTheme) applyTheme(event.matches ? 'dark' : 'light');
    });

    setupNavigation();
    setupArtwork();
  }, { once: true });

  function setupNavigation() {
    const header = document.querySelector('.site-header');
    const language = document.querySelector('.language');
    const languagePath = language.getAttribute('href');
    const entries = Array.from(document.querySelectorAll('.nav-links a'), link => ({
      link,
      hash: link.hash,
      section: document.getElementById(link.hash.slice(1)),
    }));

    function knownHash(hash) {
      if (hash === '#about') return '#skills';
      return entries.some(entry => entry.hash === hash) ? hash : '';
    }

    let selected = knownHash(location.hash);
    let queued = false;

    function update() {
      queued = false;
      const baseline = header.getBoundingClientRect().bottom + Math.min(innerHeight * .18, 120);
      const inReadingArea = entries.filter(({ section }) => {
        const { top, bottom } = section.getBoundingClientRect();
        return top <= baseline && bottom > baseline;
      });
      // На широком экране опыт и проекты стоят рядом. Сохраняем явный выбор читателя.
      const inSpread = inReadingArea.find(entry => entry.hash === selected);
      let current = inSpread || inReadingArea[0];
      const scrolledToEnd = window.scrollY + innerHeight >= root.scrollHeight - 2;
      if (scrolledToEnd) current = entries.at(-1);

      entries.forEach(({ link, hash }) => {
        const active = current?.hash === hash;
        link.classList.toggle('is-visible', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      const tech = new URLSearchParams(location.search).get('tech');
      const query = tech && document.querySelector('.project-list') ? '?tech=' + encodeURIComponent(tech) : '';
      language.href = languagePath + query + (current?.hash || selected);
    }

    function scheduleUpdate() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    }

    for (const { link, hash } of entries) {
      link.addEventListener('click', () => {
        selected = hash;
        scheduleUpdate();
      });
    }
    window.addEventListener('projectfilter', () => {
      selected = '#projects';
      update();
    });
    window.addEventListener('hashchange', () => {
      selected = knownHash(location.hash);
      scheduleUpdate();
    });
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    new ResizeObserver(() => {
      root.style.setProperty('--nav-offset', header.offsetHeight + 'px');
      scheduleUpdate();
    }).observe(header);
    document.fonts?.ready.then(scheduleUpdate);
    update();
  }

  function setupArtwork() {
    const surface = document.querySelector('.hero-art');
    const frame = surface.querySelector('.hero-art-frame');
    const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const x = { value: 0, velocity: 0, target: 0 };
    const y = { value: 0, velocity: 0, target: 0 };
    let activeFrame = 0;
    let previous = 0;

    // Критически затухающая пружина сохраняет скорость при смене направления указателя.
    function advance(axis, seconds) {
      const frequency = 16;
      const delta = axis.value - axis.target;
      const momentum = axis.velocity + frequency * delta;
      const falloff = Math.exp(-frequency * seconds);
      axis.value = axis.target + (delta + momentum * seconds) * falloff;
      axis.velocity = (axis.velocity - frequency * momentum * seconds) * falloff;
    }

    function render(now) {
      const seconds = previous ? Math.min((now - previous) / 1000, .04) : .016;
      previous = now;
      advance(x, seconds);
      advance(y, seconds);
      frame.style.setProperty('--tilt-x', x.value.toFixed(2) + 'deg');
      frame.style.setProperty('--tilt-y', y.value.toFixed(2) + 'deg');

      const isSettled = axis => Math.abs(axis.value - axis.target) < .02 && Math.abs(axis.velocity) < .05;
      if (isSettled(x) && isSettled(y)) {
        activeFrame = 0;
        previous = 0;
        return;
      }
      activeFrame = requestAnimationFrame(render);
    }

    function aim(nextX, nextY) {
      x.target = nextX;
      y.target = nextY;
      if (!activeFrame) activeFrame = requestAnimationFrame(render);
    }

    surface.addEventListener('pointermove', event => {
      if (!motion.matches || surface.dataset.cutMode || event.pointerType !== 'mouse') return;
      const rect = surface.getBoundingClientRect();
      aim((.5 - (event.clientY - rect.top) / rect.height) * 10, ((event.clientX - rect.left) / rect.width - .5) * 12);
    }, { passive: true });
    surface.addEventListener('pointerleave', () => {
      if (motion.matches) aim(0, 0);
    });
    motion.addEventListener('change', () => {
      if (motion.matches) return;
      cancelAnimationFrame(activeFrame);
      activeFrame = previous = 0;
      for (const axis of [x, y]) axis.value = axis.velocity = axis.target = 0;
      frame.style.removeProperty('--tilt-x');
      frame.style.removeProperty('--tilt-y');
    });
  }
})();

// Ролик загружается по жесту пользователя. Без поддержки dialog
// обычная ссылка откроет его в системном плеере.
document.addEventListener('DOMContentLoaded', () => {
  const film = document.querySelector('.film');
  const link = document.querySelector('.film-link');
  if (!film?.showModal || !link) return;
  const player = film.querySelector('video');
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    film.showModal();
    player.src = link.href;
    player.play().catch(() => {});
  });
  film.addEventListener('close', () => {
    player.pause();
    player.removeAttribute('src');
    player.load();
    link.focus({ preventScroll: true });
  });
  film.addEventListener('click', event => {
    if (event.target !== film) return;
    const rect = film.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) film.close();
  });
}, { once: true });
