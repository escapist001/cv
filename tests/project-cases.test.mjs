import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const cases = new URL('../cases/', import.meta.url);
const read = (file) => readFile(new URL(file, cases), 'utf8');

test('обе версии резюме открывают Cartonist, Ridgecut и одну и ту же аранжировку Pulsefold', async () => {
  const tracks = new Set();
  for (const [file, language] of [['index.html', 'RU'], ['en.html', 'EN']]) {
    const cv = await read('../' + file);
    const cards = cv.match(/<article class="project">[\s\S]*?<\/article>/g);
    assert.ok(cv.includes('class="first-project">· Cartonist</span>'));
    for (const [i, name] of ['cartonist', 'pulsefold', 'ridgecut'].entries()) {
      const card = cards[i];
      assert.ok(card.includes(`href="https://github.com/escapist001/${name}"`));
      assert.ok(card.includes(`href="https://escapist001.github.io/${name}/`));
      const icon = `media/${name}-icon.webp`;
      assert.ok(card.includes(`src="${icon}"`));
      const image = await readFile(new URL('../' + icon, import.meta.url));
      assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    }
    // В адресе после решётки хранится аранжировка для демо.
    const score = cards[1].match(/pulsefold\/#([\w-]+)"/);
    assert.ok(score);
    tracks.add(score[1]);
    const pdf = `pdf/Danila_Mazov_CV_${language}.pdf`;
    assert.ok(cv.includes(`href="${pdf}" download`));
    const document = await readFile(new URL('../' + pdf, import.meta.url));
    assert.equal(document.toString('ascii', 0, 5), '%PDF-');
  }
  assert.equal(tracks.size, 1);
});

test('планер открывает работающий парсер и исходники прямо из обеих версий CV', async () => {
  for (const [front, title] of [['index.html', 'Планер для Telegram'], ['en.html', 'Telegram Planner']]) {
    const cv = await read('../' + front);
    const cards = cv.match(/<article class="project">[\s\S]*?<\/article>/g);
    assert.equal(cards.length, 7);
    const planner = cards.find(card => card.includes(`<h3>${title}</h3>`));
    assert.ok(planner);
    assert.ok(planner.includes('href="https://escapist001.github.io/tg-planner/"'));
    assert.ok(planner.includes('href="https://github.com/escapist001/tg-planner"'));
    assert.ok(planner.includes('src="media/planner-icon.webp"'));
    assert.doesNotMatch(cv, /cases\/planner/);
  }
  const image = await readFile(new URL('../media/planner-icon.webp', import.meta.url));
  assert.equal(image.toString('ascii', 8, 12), 'WEBP');
});

test('каждый кейс подхватывает тему сайта до показа содержимого', async () => {
  const theme = await read('theme.js');
  for (const slug of ['ocpp', 'radar', 'shtrikhpara']) {
    for (const suffix of ['', '-en']) {
      const page = await read(slug + suffix + '.html');
      assert.match(page.split('</head>')[0], /<script src="theme\.js"><\/script>/);
    }
  }
  for (const value of ['light', 'dark', 'invalid']) {
    const dataset = {};
    const localStorage = { getItem: key => key === 'cv-theme' ? value : null };
    runInNewContext(theme, { document: { documentElement: { dataset } }, localStorage });
    assert.equal(dataset.theme, value === 'invalid' ? undefined : value);
  }
});

for (const [slug, repo, marker, count] of [
  ['ocpp', 'ocpp-monitor', 'data-event=', 5],
  ['radar', 'edu-procurement', 'data-lot=', 6],
]) {
  test(`${slug}: обе версии связаны, весь учебный пример доступен в HTML`, async () => {
    for (const [lang, file, alternate, home] of [
      ['ru', `${slug}.html`, `${slug}-en.html`, 'index.html'],
      ['en', `${slug}-en.html`, `${slug}.html`, 'en.html'],
    ]) {
      const html = await read(file);

      assert.ok(html.includes(`<html lang="${lang}">`));
      assert.ok(html.includes(`href="${alternate}"`));
      assert.ok(html.includes(`href="../${home}#projects"`));
      assert.ok(html.includes(`src="art/${slug}.webp" width="1920" height="1080" loading="eager"`));
      assert.ok(html.includes(`href="https://escapist001.github.io/${repo}/"`));
      assert.ok(html.includes(`href="https://github.com/escapist001/${repo}"`));
      assert.equal(html.split(marker).length - 1, count);
      assert.doesNotMatch(html, new RegExp(`<[^>]+(?:${marker}[^>]*\\bhidden\\b|\\bhidden\\b[^>]*${marker})`));
    }
  });
}

test('Штрихпара: обе версии CV ведут к кейсу, кадры и манифест соответствуют примеру', async () => {
  const studio = 'https://escapist001.github.io/shtrikhpara/';
  const film = studio + '#/showcase';
  const review = studio + '#/projects/perelist/reviews?from=R1&amp;to=R2&amp;part=slot-12';
  for (const [front, file, alternate, heading] of [
    ['index.html', 'shtrikhpara.html', 'shtrikhpara-en.html', 'Как это работает'],
    ['en.html', 'shtrikhpara-en.html', 'shtrikhpara.html', 'How it works'],
  ]) {
    const cv = await read('../' + front);
    const page = await read(file);
    assert.ok(cv.includes(`href="cases/${file}"`));
    for (const url of [film, review]) {
      assert.ok(cv.includes(`href="${url}"`));
      assert.ok(page.includes(`href="${url}"`));
    }
    assert.ok(page.includes(`href="../${front}#projects"`));
    assert.ok(page.includes(`href="${alternate}"`));
    assert.ok(page.includes(`<h2 id="example-title">${heading}</h2>`));
    assert.equal(page.match(/data-review-sheet>/g).length, 3);
    assert.ok(page.includes('href="https://escapist001.github.io/shtrikhpara/"'));
    assert.ok(page.includes('href="https://github.com/escapist001/shtrikhpara"'));
    assert.ok(page.includes('href="shtrikhpara/release-manifest.json" download'));
    assert.ok(page.includes('src="shtrikhpara/perelist.webp"'));
  }
  const manifest = JSON.parse(await read('shtrikhpara/release-manifest.json'));
  assert.equal(manifest.open, 0);
  assert.equal(manifest.checks.filter(({ state }) => state === 'resolved').length, 3);
  const photo = manifest.checks.find(({ kind }) => kind === 'photo');
  for (const [file, hash] of [['r3.webp', photo.previousSha256], ['r4.webp', photo.photoSha256]]) {
    const image = await readFile(new URL(`shtrikhpara/${file}`, cases));
    assert.equal(createHash('sha256').update(image).digest('hex'), hash);
  }
});

test('радар применяет оба фильтра и складывает цены подходящих лотов', async () => {
  const script = await read('case.js');
  const lots = [
    { region: 'kazan', law: '44', price: 250000 },
    { region: 'kazan', law: '44', price: 190000 },
    { region: 'kazan', law: '223', price: 120000 },
    { region: 'perm', law: '44', price: 60000 },
  ];
  const evaluate = (region, law) => {
    const result = runInNewContext(`${script}\nsliceLots(lots, region, law)`, {
      document: { querySelectorAll: () => [] },
      lots, region, law,
    });
    return { selected: Array.from(result.selected), total: result.total };
  };

  assert.deepEqual(evaluate('', ''), { selected: lots, total: 620000 });
  assert.deepEqual(evaluate('kazan', '44'), { selected: lots.slice(0, 2), total: 440000 });
  assert.deepEqual(evaluate('perm', '223'), { selected: [], total: 0 });
});

function node({ dataset = {}, children = {}, groups = {}, text = '', ...extras } = {}) {
  const handlers = new Map();
  const attributes = new Map();
  const classes = new Set();
  return {
    dataset,
    hidden: false,
    innerText: text,
    textContent: text,
    querySelector: (selector) => children[selector] ?? null,
    querySelectorAll: (selector) => groups[selector] ?? [],
    setAttribute: (name, value) => attributes.set(name, value),
    getAttribute: (name) => attributes.get(name) ?? null,
    removeAttribute: (name) => attributes.delete(name),
    addEventListener: (event, handler) => handlers.set(event, handler),
    fire: (event) => handlers.get(event)?.(),
    classList: {
      contains: (name) => classes.has(name),
      toggle(name, enable) { if (enable) classes.add(name); else classes.delete(name); },
    },
    getAnimations: () => [],
    animate() { this.animated = true; },
    ...extras,
  };
}

function rootFor(interaction, children, groups) {
  return node({ dataset: { interaction }, children, groups });
}

async function start(root, extras = {}) {
  const script = await read('case.js');
  const document = { querySelectorAll: () => [root], documentElement: { lang: 'ru' }, createElement: () => node() };
  runInNewContext(script, { document, matchMedia: () => ({ matches: true }), ...extras });
}

test('автопроигрывание следует журналу, ставится на паузу и останавливается в конце', async () => {
  const eventTimes = [0, 1, 4, 6, 8];
  const events = eventTimes.map((at) => node({
    dataset: { state: String(at), at: String(at) },
    children: { '.event-data': node({ text: String(at) }) },
  }));
  const play = node({ dataset: { playLabel: 'Проиграть', pauseLabel: 'Пауза', resumeLabel: 'Продолжить', replayLabel: 'Проиграть заново' } });
  const next = node({ dataset: { advance: 'Дальше', restart: 'С начала' } });
  const back = node();
  const root = rootFor('ocpp', {
    '[data-controls]': node(), '[data-play]': play, '[data-next]': next, '[data-back]': back,
    '.transport': node(), '.transport-packet': node(), '[role="status"]': node(),
  }, { '[data-event]': events });
  let key = 0;
  let now = 0;
  const timers = new Map();
  await start(root, {
    setTimeout(fn, delay) { timers.set(++key, { fn, delay }); return key; },
    clearTimeout(id) { timers.delete(id); },
    performance: { now: () => now },
  });
  const selected = () => events.findIndex((event) => event.getAttribute('aria-current') === 'step');
  function tick(delay) {
    assert.equal(timers.size, 1);
    const [id, timer] = timers.entries().next().value;
    assert.equal(timer.delay, delay);
    timers.delete(id);
    now += delay;
    timer.fn();
  }

  assert.equal(selected(), 0);
  assert.equal(timers.size, 0);
  play.fire('click');
  assert.equal(play.textContent, 'Пауза');
  tick(1000);
  assert.equal(selected(), 1);
  now += 450;
  play.fire('click');
  assert.equal(timers.size, 0);
  assert.equal(play.textContent, 'Продолжить');
  play.fire('click');
  tick(2550);
  tick(2000);
  tick(2000);
  assert.equal(selected(), 4);
  assert.equal(timers.size, 0);
  assert.equal(play.textContent, 'Проиграть заново');
  play.fire('click');
  assert.equal(selected(), 0);
  next.fire('click');
  assert.equal(timers.size, 0);
  assert.equal(selected(), 1);
  back.fire('click');
  assert.equal(selected(), 0);
});

test('выбранный лот сохраняется при уточнении среза и сбрасывается, если отфильтрован', async () => {
  const form = node({ elements: { region: { value: '' }, law: { value: '' } } });
  const buttons = [];
  const labels = ['Москва\n44-ФЗ\n100 ₽', 'Пермский край\n223-ФЗ\n300 ₽'];
  const rows = ['moscow', 'perm'].map((region, index) => {
    const row = node({ dataset: { lot: region, region, law: index ? '223' : '44', price: index ? '300' : '100' } });
    row.childNodes = [node({ text: labels[index] })];
    row.append = (button) => buttons.push(button);
    return row;
  });
  const marks = [node(), node()];
  const count = node({ parentElement: node() });
  const total = node({ parentElement: node() });
  const title = node();
  const contribution = node();
  const share = node();
  const root = rootFor('radar', {
    form,
    '[data-mark="moscow"]': marks[0], '[data-mark="perm"]': marks[1],
    '[data-count]': count, '[data-total]': total, '[data-empty]': node(),
    '.radar-disc': node(), '.radar-sweep': node(), '[role="status"]': node(),
    '[data-lot-details]': node(), '[data-lot-title]': title, '[data-lot-contribution]': contribution, '[data-lot-share]': share,
  }, { '[data-lot]': rows });
  const document = {
    querySelectorAll: () => [root], documentElement: { lang: 'ru' },
    createElement() {
      const button = node({
        append(...items) { this.innerText = items.map((item) => item.innerText).join(' '); },
      });
      return button;
    },
  };
  await start(root, { document });

  buttons[0].fire('click');
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
  assert.equal(marks[0].classList.contains('is-selected'), true);
  assert.equal(title.textContent, 'Москва · 44-ФЗ · 100 ₽');
  assert.match(share.textContent, /25/);
  form.elements.law.value = '44';
  form.fire('change');
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
  assert.match(share.textContent, /100/);
  form.elements.law.value = '223';
  form.fire('change');
  assert.equal(rows[0].hidden, true);
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'false');
  assert.equal(marks[0].classList.contains('is-selected'), false);
  assert.equal(contribution.hidden, true);
});
