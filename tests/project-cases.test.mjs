import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const cases = new URL('../cases/', import.meta.url);
const read = (file) => readFile(new URL(file, cases), 'utf8');

for (const [slug, repo, marker, count] of [
  ['ocpp', 'ocpp-monitor', 'data-event=', 5],
  ['radar', 'edu-procurement', 'data-lot=', 6],
  ['planner', 'tg-planner', 'data-answer=', 3],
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

test('сроки планера совпадают с проверенными результатами парсера по Москве', async () => {
  const expected = [
    '2026-11-27T11:00:00+03:00',
    '2026-12-01T10:00:00+03:00', '2026-12-08T10:00:00+03:00',
    '2026-11-27T13:00:00+03:00',
    '2026-11-30T09:00:00+03:00', '2026-12-01T09:00:00+03:00',
  ];
  for (const file of ['planner.html', 'planner-en.html']) {
    const html = await read(file);
    const dates = Array.from(html.matchAll(/datetime="([^"]+)"/g), ([, date]) => date);
    assert.deepEqual(dates, expected);
  }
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

test('планер переносит повтор на ближайший срок, завершает разовую задачу и сбрасывает пример', async () => {
  const date = (datetime) => node({
    dateTime: datetime,
    children: Object.fromEntries(['.date-leaf strong', '.date-leaf span', '.date-clock span', '.date-clock strong'].map((selector) => [selector, node()])),
  });
  const first = date('2026-12-01T10:00:00+03:00');
  const once = date('2026-11-27T13:00:00+03:00');
  const nextTime = date('2026-12-08T10:00:00+03:00');
  const nextDue = node({ children: { time: nextTime } });
  const answers = [
    node({ dataset: { answer: 'weekly' }, text: 'Проверить сборку', children: { '.date-face': first, '[data-next-due]': nextDue } }),
    node({ dataset: { answer: 'relative' }, text: 'Отправить отчёт', children: { '.date-face': once } }),
  ];
  const choices = answers.map(({ dataset }) => node({ dataset: { choice: dataset.answer } }));
  const actions = node({ dataset: { advanced: 'Назначен следующий срок', completed: 'Задача выполнена' } });
  const done = node();
  const reset = node();
  const result = node();
  const status = node();
  const root = rootFor('planner', {
    '[data-controls]': node(), '[data-planner-actions]': actions, '[data-done]': done,
    '[data-reset]': reset, '[data-planner-result]': result, '[role="status"]': status,
  }, { '[data-choice]': choices, '[data-answer]': answers });
  await start(root, { matchMedia: () => ({ matches: false }) });

  done.fire('click');
  assert.equal(first.dateTime, nextTime.dateTime);
  assert.equal(first.querySelector('.date-leaf strong').textContent, '08');
  assert.equal(nextDue.hidden, true);
  assert.equal(done.getAttribute('aria-disabled'), 'true');
  assert.match(status.textContent, /Назначен следующий срок/);
  reset.fire('click');
  assert.equal(first.dateTime, '2026-12-01T10:00:00+03:00');
  assert.equal(nextDue.hidden, false);

  choices[1].fire('click');
  assert.equal(answers[0].hidden, true);
  assert.equal(answers[1].hidden, false);
  assert.equal(answers[1].animated, true);
  assert.match(status.textContent, /Отправить отчёт/);
  done.fire('click');
  assert.equal(answers[1].classList.contains('is-completed'), true);
  assert.equal(result.textContent, 'Задача выполнена');
  choices[0].fire('click');
  choices[1].fire('click');
  assert.equal(answers[1].classList.contains('is-completed'), false);
  assert.equal(done.getAttribute('aria-disabled'), 'false');
});
