// Анимация следует за изменением состояния, а текст и показатели обновляются сразу.
function animateChange(element, keyframes, duration = 420, easing = 'cubic-bezier(.16, 1, .3, 1)') {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !element.animate) return;
  for (const animation of element.getAnimations()) animation.cancel();
  element.animate(keyframes, { duration, easing });
}

function setupReplay(root) {
  const events = [...root.querySelectorAll('[data-event]')];
  const controls = root.querySelector('[data-controls]');
  const play = root.querySelector('[data-play]');
  const back = root.querySelector('[data-back]');
  const next = root.querySelector('[data-next]');
  const stage = root.querySelector('.transport');
  const packet = root.querySelector('.transport-packet');
  const announcement = root.querySelector('[role="status"]');
  const last = events.length - 1;
  let step = 0;
  let timer = null;
  let startedAt;
  let elapsed = 0;

  function draw(animate = false) {
    const current = events[step];
    stage.dataset.state = current.dataset.state;
    back.setAttribute('aria-disabled', String(step === 0));
    next.textContent = step === last ? next.dataset.restart : next.dataset.advance;
    if (timer !== null) play.textContent = play.dataset.pauseLabel;
    else if (step === last) play.textContent = play.dataset.replayLabel;
    else play.textContent = step === 0 ? play.dataset.playLabel : play.dataset.resumeLabel;

    for (const [index, event] of events.entries()) {
      if (index === step) event.setAttribute('aria-current', 'step');
      else event.removeAttribute('aria-current');
    }

    if (!animate) return;
    // WAAPI перезапускает движение при быстрых нажатиях без отложенного обновления шага.
    animateChange(current.querySelector('.event-data'), [
      { opacity: .48, transform: 'translateX(-5px)' },
      { opacity: 1, transform: 'translateX(0)' },
    ], 325);
    // При обрыве импульс гаснет посередине линии: сервер больше не получает сообщения.
    const arrival = stage.dataset.state === 'offline' ? '46% 0' : '100% 0';
    animateChange(packet, [
      { translate: '0 0', opacity: .18 },
      { opacity: 1, offset: .24 },
      { translate: arrival, opacity: 0 },
    ], 540, 'ease-out');
    announcement.textContent = current.querySelector('.event-data').innerText;
  }

  function stop(keepTime = false) {
    elapsed = keepTime ? elapsed + performance.now() - startedAt : 0;
    clearTimeout(timer);
    timer = null;
  }

  function schedule() {
    // Интервалы в журнале учебные. Автопроигрывание следует этим же отметкам.
    const interval = (Number(events[step + 1].dataset.at) - Number(events[step].dataset.at)) * 1000;
    startedAt = performance.now();
    timer = setTimeout(() => {
      timer = null;
      elapsed = 0;
      step += 1;
      if (step < last) schedule();
      draw(true);
    }, Math.max(0, interval - elapsed));
  }

  play.addEventListener('click', () => {
    if (timer !== null) {
      stop(true);
      draw();
      return;
    }

    const restarting = step === last;
    if (restarting) step = 0;
    schedule();
    draw(restarting);
  });
  back.addEventListener('click', () => {
    if (step === 0) return;
    stop();
    step -= 1;
    draw(true);
  });
  next.addEventListener('click', () => {
    stop();
    step = (step + 1) % events.length;
    draw(true);
  });
  draw();
  controls.hidden = false;
}

function sliceLots(lots, region, law) {
  const selected = lots.filter((lot) => (!region || lot.region === region) && (!law || lot.law === law));
  return { selected, total: selected.reduce((sum, lot) => sum + lot.price, 0) };
}

function setupRadar(root) {
  const form = root.querySelector('form');
  const rows = [...root.querySelectorAll('[data-lot]')];
  const lots = rows.map((row) => {
    // Без JavaScript строки остаются обычным списком и не обещают действия.
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'radar-choice';
    button.append(...row.childNodes);
    row.append(button);
    return {
      row, button,
      mark: root.querySelector(`[data-mark="${row.dataset.lot}"]`),
      region: row.dataset.region,
      law: row.dataset.law,
      price: Number(row.dataset.price),
    };
  });
  const count = root.querySelector('[data-count]');
  const total = root.querySelector('[data-total]');
  const empty = root.querySelector('[data-empty]');
  const radar = root.querySelector('.radar-disc');
  const sweep = root.querySelector('.radar-sweep');
  const details = root.querySelector('[data-lot-details]');
  const title = root.querySelector('[data-lot-title]');
  const contribution = root.querySelector('[data-lot-contribution]');
  const share = root.querySelector('[data-lot-share]');
  const placeholder = title.textContent;
  const announcement = root.querySelector('[role="status"]');
  const locale = document.documentElement.lang === 'ru' ? 'ru-RU' : 'en-GB';
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'RUB', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 });
  const percentage = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  let active = null;
  let scope;

  function renderSelection() {
    for (const lot of lots) {
      const selected = lot === active;
      lot.button.setAttribute('aria-pressed', String(selected));
      lot.mark.classList.toggle('is-selected', selected);
    }
    title.textContent = active ? active.button.innerText.trim().split(/\s*\n\s*/).join(' · ') : placeholder;
    contribution.hidden = !active;
    share.textContent = active && scope.total > 0 ? percentage.format(active.price / scope.total) : '';
  }

  function draw(animate = false) {
    scope = sliceLots(lots, form.elements.region.value, form.elements.law.value);
    const { selected, total: sum } = scope;
    const matches = new Set(selected);
    if (!matches.has(active)) active = null;
    for (const lot of lots) {
      const match = matches.has(lot);
      lot.row.hidden = !match;
      lot.mark.classList.toggle('is-muted', !match);
    }

    count.textContent = selected.length;
    total.textContent = currency.format(sum);
    empty.hidden = selected.length > 0;
    details.hidden = selected.length === 0;
    radar.classList.toggle('is-empty', selected.length === 0);
    renderSelection();
    if (!animate) return;

    animateChange(sweep, [
      { rotate: '-110deg', opacity: .15 },
      { opacity: .8, offset: .32 },
      { rotate: '0deg', opacity: .55 },
    ], 530);
    const selectedLot = active ? ` ${title.textContent}. ${contribution.innerText}.` : '';
    announcement.textContent = `${count.parentElement.innerText}. ${total.parentElement.innerText}.${selectedLot}`;
  }

  for (const lot of lots) {
    lot.button.addEventListener('click', () => {
      active = active === lot ? null : lot;
      renderSelection();
      announcement.textContent = active ? `${title.textContent}. ${contribution.innerText}.` : placeholder;
    });
  }
  form.addEventListener('change', () => draw(true));
  draw();
  form.hidden = false;
}

const interactions = { ocpp: setupReplay, radar: setupRadar };
for (const root of document.querySelectorAll('[data-interaction]')) {
  interactions[root.dataset.interaction](root);
}
