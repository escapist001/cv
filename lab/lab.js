const projects = [
  [
    'ridgecut',
    'Ridgecut',
    'Маршрут на склоне',
    'A trail in relief',
    'Three.js  /  WebCodecs',
    'Поверни Маттерхорн, проведи по графику высоты и поставь отметку на гребне. Открой экспорт и выбери «Журнал». В видео подпись появится на подходе к гребню.',
    'Rotate the Matterhorn. Scrub the elevation profile, label a spot on the ridge, then export a magazine cover or a film. The label appears as the trail reaches it.',
    '',
    '#e0e7eb',
    '#be3918',
  ],
  [
    'cartonist',
    'Cartonist',
    'До печати',
    'Before you print',
    'Three.js  /  SVG  /  PDF',
    'Загрузи рисунок на сторону коробки и приблизь его. Открой «Проверить качество печати». На развёртке видно, где не хватает пикселей и какой размер нужен.',
    'Add an image to a panel and zoom in. Check print quality to find low-resolution artwork on the dieline and see the dimensions each panel needs.',
    '',
    '#f0e2c6',
    '#a44114',
  ],
  [
    'pulsefold',
    'Pulsefold',
    'Мелодия по шагам',
    'Step sequencer',
    'Web Audio  /  MIDI',
    'Нажми «Мелодия», на телефоне это кнопка с нотой. Переставь пару нот в партии Pluck, послушай результат и отправь трек по ссылке.',
    'Open Melody using the note button on your phone. Move a few pitches on Pluck, listen to the result and share your track as a link.',
    '',
    '#e6dcf2',
    '#625091',
  ],
  [
    'shtrikhpara',
    'Штрихпара',
    'Пробная сборка',
    'Assembly rehearsal',
    'Go  /  WebAssembly  /  Vue',
    'Пройди два шага сборки объектива. В первом перепутан порядок действий, во втором кольцо на схеме отличается от детали в ведомости. Распечатай инструкцию с пометками.',
    'Walk through the two assembly steps. A prerequisite comes too late, then a ring has the wrong part number. Print the instructions with your notes.',
    '#/projects/diafragma/manual?run=1',
    '#dfe5da',
    '#345736',
  ],
  [
    'ocpp-monitor',
    'OCPP Monitor',
    'Кадр перед сбоем',
    'Before an outage',
    'Python  /  WebSocket',
    'Открой «Историю сети», подожди несколько смен показаний и выбери «Потеря связи». Нажми на событие и передвинь ползунок на один кадр назад.',
    'Open the network history and wait for a few readings. Filter for lost connections. Select an incident, then step back one frame to see what happened before it.',
    '',
    '#c4dedf',
    '#175561',
  ],
  [
    'edu-procurement',
    'Радар госзаказа',
    'Своя подборка',
    'A shortlist of tenders',
    'Python  /  React  /  D3',
    'Открой «Реестр» и найди закупки по названию товара. Отметь несколько позиций из разных регионов, сравни начальные и итоговые цены и скачай таблицу.',
    'Open the register and search by product. Select tenders across regions, compare starting prices with known winning bids and export the shortlist.',
    '',
    '#e4e6d7',
    '#34543a',
  ],
  [
    'tg-planner',
    'Планер',
    'Неделя из списка',
    'Plan a week',
    'JavaScript  /  iCalendar',
    'Выбери «Список задач». Вставь несколько дел со сроками, по одному на строку. Исправь совпадения и сохрани нужные даты одним файлом для календаря.',
    'Paste one task per line with dates in Russian. Review conflicts, edit individual entries and download the selected dates in one calendar file.',
    '',
    '#f1e2d7',
    '#94401e',
  ],
  [
    'chinese',
    '中文',
    'Диктант с тонами',
    'Pinyin by ear',
    'JavaScript  /  Audio',
    'Выбери урок, послушай слово и запиши пиньинь с тонами. Тренажёр подскажет, в каком слоге ошибка, и даст повторить сложные слова.',
    'Choose a lesson and listen to a word. Type the pinyin with tones. Review each syllable and try the difficult words again.',
    '#/dictation/tones',
    '#eadfdf',
    '#933243',
  ],
  [
    'cv',
    'CV',
    'Резюме в деле',
    'An interactive CV',
    'HTML  /  CSS  /  JavaScript',
    'Выбери технологию в разделе проектов, открой ролик Ridgecut или поделись ссылкой на отфильтрованный список. На печать попадут все семь работ.',
    'Filter the project list by technology, watch the Ridgecut film or share the filtered URL. Printing keeps all seven projects.',
    '?tech=webcodecs#projects',
    '#e3ded1',
    '#614925',
  ],
];
const byId = (id) => document.getElementById(id);
const popup = document.querySelector('dialog');
const big = popup.querySelector('img');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const strip = byId('strip');
const shot = byId('shot');
const pages = 'https://escapist001.github.io/';
const english = [
  'Ridgecut',
  'Cartonist',
  'Pulsefold',
  'Shtrikhpara',
  'OCPP Monitor',
  'Tender Radar',
  'Planner',
  '中文',
  'CV',
];
let en = new URLSearchParams(location.search).get('lang') === 'en';
let size = '1400';
let current = 0;
const tr = (ru, eng) => (en ? eng : ru);
const pad = (number) => String(number).padStart(2, '0');
const asset = (slug, screen) => './' + slug + '-' + screen + '.png';
const title = (index) => (en ? english[index] : projects[index][1]);

for (const [i, [slug]] of projects.entries()) {
  const button = document.createElement('button');
  const cover = document.createElement('img');
  cover.src = './' + slug + '.jpg';
  cover.alt = '';
  button.append(cover, document.createElement('span'));
  button.onclick = () => select(i);
  strip.append(button);
}

function language() {
  document.documentElement.lang = tr('ru', 'en');
  byId('lang').textContent = tr('EN', 'RU');
  byId('lang').ariaLabel = tr('English', 'Русский');
  byId('owner').textContent = tr('Данила Мазов', 'Danila Mazov');
  byId('owner').href = pages + 'cv/' + tr('', 'en.html');
  byId('catalog').textContent = tr('Все работы', 'All projects');
  byId('modes').ariaLabel = tr('Вид экрана', 'Screen size');
  byId('back').ariaLabel = tr('Предыдущая работа', 'Previous project');
  byId('forward').ariaLabel = tr('Следующая работа', 'Next project');
  byId('demo').textContent = tr('Открыть демо ↗', 'Open demo ↗');
  byId('close').ariaLabel = tr('Закрыть', 'Close');
  byId('frame').ariaLabel = tr('Увеличить снимок', 'Enlarge screenshot');
  popup.ariaLabel = tr('Снимок проекта', 'Project screenshot');
  document.querySelector('[data-size="1400"]').textContent = tr('Компьютер', 'Desktop');
  document.querySelector('[data-size="390"]').textContent = tr('Телефон', 'Phone');
  document.querySelector('[data-size="cover"]').textContent = tr('Обложка', 'Cover');
  projects.forEach((row, i) => (strip.children[i].lastChild.textContent = title(i)));
}
function format() {
  document
    .querySelectorAll('[data-size]')
    .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.size === size)));
  byId('canvas').classList.toggle('phone', size === '390');
  const slug = projects[current][0];
  // У статичного кадра нет сетевых зависимостей. Анимацию запрашиваем
  // только при явном выборе обложки и разрешённом движении.
  shot.src = size === 'cover' ? './' + slug + '.jpg' : asset(slug, size);
  if (size === 'cover' && !motion.matches) {
    const moving = new Image();
    moving.onload = () => {
      if (size === 'cover' && projects[current][0] === slug && !motion.matches) {
        shot.src = moving.src;
        if (popup.open) big.src = shot.src;
      }
    };
    moving.src = './' + slug + '.webp';
  }
  shot.alt = title(current) + ' · ' + document.querySelector('h2').textContent;
  big.alt = shot.alt;
  if (popup.open) big.src = shot.src;
}
function select(index, write = true) {
  current = (index + projects.length) % projects.length;
  const [slug, , heading, headingEn, tools, text, textEn, suffix, background, brand] = projects[current];
  const name = title(current);
  document.title = name + ' · ' + byId('owner').textContent;
  const h1 = document.querySelector('h1');
  h1.textContent = name;
  h1.classList.toggle('long', name.length > 9);
  document.querySelector('h2').textContent = tr(heading, headingEn);
  byId('counter').textContent = pad(current + 1) + ' / ' + pad(projects.length);
  byId('description').textContent = tr(text, textEn);
  byId('tools').textContent = tools;
  byId('demo').href = pages + slug + '/' + (slug === 'cv' && en ? 'en.html' : '') + suffix;
  byId('code').href = 'https://github.com/escapist001/' + slug;
  document.body.style.setProperty('--tint', background);
  document.body.style.setProperty('--brand', brand);
  Array.from(strip.children).forEach((el, i) => el.setAttribute('aria-current', String(i === current)));
  const selected = strip.children[current];
  if (strip.scrollWidth > strip.clientWidth)
    strip.scrollTo({
      left: selected.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + selected.offsetWidth / 2,
      behavior: motion.matches ? 'auto' : 'smooth',
    });
  format();
  if (write) {
    if (location.protocol === 'file:') location.hash = slug;
    else history.replaceState(null, '', location.pathname + (en ? '?lang=en' : '') + '#' + slug);
    if (!motion.matches) {
      byId('copy').animate?.(
        [
          { opacity: 0.55, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 225 },
      );
      shot.animate?.(
        [
          { opacity: 0.6, transform: 'scale(.976)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 270, easing: 'ease-out' },
      );
    }
  }
}
function fromLink() {
  const target = projects.findIndex((row) => row[0] === location.hash.slice(1));
  select(target < 0 ? 0 : target, false);
}
function transition(fn) {
  if (document.startViewTransition && !motion.matches) document.startViewTransition(fn);
  else fn();
}
byId('frame').onclick = () => {
  big.src = shot.src;
  transition(() => popup.showModal());
};
const dismiss = () => transition(() => popup.close());
popup.querySelector('form').onsubmit = (e) => {
  e.preventDefault();
  dismiss();
};
popup.onclick = (e) => {
  if (e.target === popup) dismiss();
};
popup.onclose = () => byId('frame').focus({ preventScroll: true });
byId('back').onclick = () => select(current - 1);
byId('forward').onclick = () => select(current + 1);
byId('lang').onclick = () => {
  en = !en;
  language();
  select(current);
};
document.querySelectorAll('[data-size]').forEach(
  (button) =>
    (button.onclick = () => {
      size = button.dataset.size;
      transition(format);
    }),
);
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
  e.preventDefault();
  const onStrip = strip.contains(document.activeElement);
  select(current + (e.key === 'ArrowRight' ? 1 : -1));
  if (onStrip) strip.children[current].focus({ preventScroll: true });
});
motion.addEventListener('change', format);
window.addEventListener('hashchange', fromLink);
language();
fromLink();
