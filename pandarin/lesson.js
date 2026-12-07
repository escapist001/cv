import {
  advanceLesson, matchesStroke, mayAdvance, startLesson, strokes, submitChoice, submitStroke,
} from './lesson-state.js?v=3';

const translations = {
  ru: {
    tasks: { meaning: 'Перевод', listen: 'Аудирование', write: 'Письмо', retry: 'Повтор перевода' },
    active: 'Сейчас', complete: 'Готово',
    progress: (step, total) => 'Шаг ' + step + ' из ' + total,
    finished: 'Урок пройден',
    pending: 'После первого ответа',
    stage: stage => 'Ступень повторения ' + stage,
    when: days => days === 1 ? 'Завтра' : 'Через три дня',
    date: value => 'Следующая проверка ' + value[0].toLowerCase() + value.slice(1) + '.',
    due: (when, value) => when + ', ' + value,
    meaningWrong: '你 значит «ты». После двух заданий слово вернётся с вопросом попроще.',
    meaningCorrect: 'Верно. 你 значит «ты».',
    listenWrong: 'Пока нет. Послушай запись ещё раз или открой подсказку.',
    listenCorrect: 'Верно. 谢谢 значит «спасибо».',
    firstStroke: 'Первая черта принята. Теперь проведи вправо вниз.',
    strokeWrong: count => count === 0
      ? 'Первую черту веди от точки вниз и влево.'
      : 'Вторую черту веди от точки вниз и вправо.',
    writeComplete: 'Обе черты на месте. 人 (rén) значит «человек».',
    retryWrong: 'Подсказка: 你 — обращение к собеседнику. Попробуй ещё раз.',
    retryCorrect: 'Верно. Дата повторения сохранилась после первой попытки.',
    next: 'Дальше', finish: 'Завершить урок',
  },
  en: {
    tasks: { meaning: 'Translation', listen: 'Listening', write: 'Handwriting', retry: 'Translation retry' },
    active: 'Now', complete: 'Done',
    progress: (step, total) => 'Step ' + step + ' of ' + total,
    finished: 'Lesson complete',
    pending: 'After your first answer',
    stage: stage => 'Review level ' + stage,
    when: days => days === 1 ? 'Tomorrow' : 'In three days',
    date: value => 'Next review ' + value[0].toLowerCase() + value.slice(1) + '.',
    due: (when, value) => when + ', ' + value,
    meaningWrong: '你 means “you.” An easier question will return after two exercises.',
    meaningCorrect: 'Correct. 你 means “you.”',
    listenWrong: 'Try listening again, or open the hint.',
    listenCorrect: 'Correct. 谢谢 means “thank you.”',
    firstStroke: 'First stroke accepted. Now draw down and to the right.',
    strokeWrong: count => count === 0
      ? 'Start at the dot and draw the first stroke down and left.'
      : 'Start at the dot and draw the second stroke down and right.',
    writeComplete: 'Both strokes accepted. 人 (rén) means “person.”',
    retryWrong: 'Hint: 你 is how you address someone. Try once more.',
    retryCorrect: 'Correct. The first attempt still determines the review date.',
    next: 'Continue', finish: 'Finish lesson',
  },
};

const lesson = document.querySelector('[data-lesson]');
const get = name => lesson.querySelector('[data-' + name + ']');
const copy = translations[document.documentElement.lang];
const dateFormat = new Intl.DateTimeFormat(document.documentElement.lang, { day: 'numeric', month: 'long' });
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const views = new Map(Array.from(lesson.querySelectorAll('[data-task]'), view => [view.dataset.task, view]));
const queue = lesson.querySelectorAll('[data-queue-item]');
const progress = get('progress');
const review = get('review');
const feedback = get('feedback');
const footer = feedback.parentElement;
const next = get('next');
const restart = get('restart');
const reset = get('reset');
const audio = get('audio');
const play = get('play');
const audioError = get('audio-error');
const board = get('writing');
const trace = get('line');
const dot = get('dot');
const guides = board.querySelectorAll('[data-guide]');
let state = startLesson();
let started = new Date();
let activeView;
let pointer;

for (const item of queue) {
  item.firstElementChild.textContent = copy.tasks[item.dataset.queueItem];
  item.append(document.createElement('small'));
}
for (const [index, guide] of Array.from(guides).entries()) {
  const [start, middle, end] = strokes[index].control;
  guide.setAttribute('d', 'M' + start.join(' ') + ' Q' + middle.join(' ') + ' ' + end.join(' '));
}

function render(message = '', tone = '', moveFocus = false) {
  const current = state.queue[0] ?? 'end';
  const view = views.get(current);
  const changed = view !== activeView;
  const position = state.finished.length + 1;
  const total = state.finished.length + state.queue.length;
  const ready = mayAdvance(state);

  for (const [name, panel] of views) panel.hidden = name !== current;
  progress.textContent = current === 'end' ? copy.finished : copy.progress(position, total);
  next.hidden = !ready;
  get('next-label').textContent = state.queue.length > 1 ? copy.next : copy.finish;
  restart.hidden = current !== 'end';
  reset.hidden = (current === 'meaning' && !state.result) || current === 'end';

  for (const item of queue) {
    const name = item.dataset.queueItem;
    const complete = state.finished.includes(name);
    item.hidden = !complete && !state.queue.includes(name);
    item.toggleAttribute('data-completed', complete);
    if (name === current) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    item.lastElementChild.textContent = name === current ? copy.active : complete ? copy.complete : '';
  }
  review.textContent = copy.pending;
  if (state.review) {
    const due = new Date(started);
    due.setDate(due.getDate() + state.review.days);
    const date = document.createElement('time');
    date.dateTime = [due.getFullYear(), due.getMonth() + 1, due.getDate()]
      .map(value => String(value).padStart(2, '0')).join('-');
    date.textContent = copy.due(copy.when(state.review.days), dateFormat.format(due));
    const level = document.createElement('span');
    level.textContent = copy.stage(state.review.stage);
    review.replaceChildren(date, level);
    const reviewMessage = copy.date(date.textContent);
    get('summary').textContent = reviewMessage;
    if (current === 'meaning' && message) message += ' ' + reviewMessage;
  }

  for (const button of lesson.querySelectorAll('[data-choice]')) {
    const inView = view.contains(button);
    const selected = inView && state.result?.choice === button.dataset.choice;
    const reveal = inView && current === 'meaning' && ready && button.dataset.choice === 'you';
    if (selected) button.dataset.mark = state.result.correct ? 'correct' : 'wrong';
    else if (reveal) button.dataset.mark = 'correct';
    else delete button.dataset.mark;
    if (inView && ready) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  }

  guides.forEach((guide, index) => guide.toggleAttribute('data-done', index < state.strokeCount));
  const pendingStroke = strokes[state.strokeCount];
  if (pendingStroke) {
    const [x, y] = pendingStroke.control[0];
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
  }
  // SVG-элементы не обязаны уважать HTML-атрибут hidden во всех браузерах.
  dot.style.display = pendingStroke ? '' : 'none';
  get('directions').disabled = current === 'write' && ready;
  feedback.textContent = message;
  feedback.dataset.tone = tone;
  activeView = view;

  if (changed && moveFocus) {
    if (!motion.matches) view.animate?.([{ opacity: .68, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], {
      duration: 190, easing: 'ease-out',
    });
    view.querySelector('h3').focus({ preventScroll: true });
    const panel = lesson.querySelector('.lesson-panel');
    if (panel.getBoundingClientRect().top < 76) panel.scrollIntoView({ block: 'center' });
  } else if (ready && moveFocus) {
    next.focus({ preventScroll: true });
    if (footer.getBoundingClientRect().bottom > window.innerHeight) footer.scrollIntoView({ block: 'nearest' });
  }
}

function handleChoice(button) {
  if (!activeView.contains(button)) return;
  const current = state.queue[0];
  const updated = submitChoice(state, button.dataset.choice);
  if (updated === state) return;
  state = updated;
  const correct = state.result.correct;
  const messages = {
    meaning: correct ? copy.meaningCorrect : copy.meaningWrong,
    listen: correct ? copy.listenCorrect : copy.listenWrong,
    retry: correct ? copy.retryCorrect : copy.retryWrong,
  };
  render(messages[current], correct ? 'good' : 'wrong', true);
}

function handleStroke(direction) {
  const updated = submitStroke(state, direction);
  if (updated === state) return;
  state = updated;
  const { correct } = state.result;
  const message = correct
    ? (mayAdvance(state) ? copy.writeComplete : copy.firstStroke)
    : copy.strokeWrong(state.strokeCount);
  render(message, correct ? 'good' : 'wrong', true);
}

function newLesson() {
  if (pointer) {
    const { id } = pointer;
    pointer = undefined;
    trace.setAttribute('points', '');
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
  }
  audio.pause();
  audioError.hidden = true;
  lesson.querySelector('details').open = false;
  started = new Date();
  state = startLesson();
  render('', '', true);
}

lesson.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.getAttribute('aria-disabled') === 'true') return;
  if (button.hasAttribute('data-choice')) handleChoice(button);
  if (button.hasAttribute('data-stroke')) handleStroke(button.dataset.stroke);
  if (button === next) {
    const updated = advanceLesson(state);
    if (updated === state) return;
    if (audio.readyState) audio.pause();
    state = updated;
    render('', '', true);
  }
  if (button === restart || button === reset) newLesson();
});

play.addEventListener('click', () => {
  audioError.hidden = true;
  if (!audio.paused) {
    audio.pause();
    return;
  }
  if (audio.error) audio.load();
  audio.currentTime = 0;
  audio.play().catch(error => {
    if (error.name !== 'AbortError') audioError.hidden = false;
  });
});
audio.addEventListener('play', () => play.setAttribute('aria-pressed', 'true'));
for (const name of ['pause', 'ended', 'error']) {
  audio.addEventListener(name, () => play.setAttribute('aria-pressed', 'false'));
}

function boardPoint(event) {
  const rect = board.getBoundingClientRect();
  return [(event.clientX - rect.left) * 220 / rect.width, (event.clientY - rect.top) * 220 / rect.height];
}
function paintTrace() {
  trace.setAttribute('points', pointer.points.map(point => point.map(value => Math.round(value)).join(',')).join(' '));
}
board.addEventListener('pointerdown', event => {
  if (pointer || !event.isPrimary || event.button !== 0 || state.queue[0] !== 'write' || mayAdvance(state)) return;
  board.setPointerCapture(event.pointerId);
  pointer = { id: event.pointerId, points: [boardPoint(event)] };
  paintTrace();
});
board.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  pointer.points.push(boardPoint(event));
  paintTrace();
});
board.addEventListener('pointerup', event => {
  if (pointer?.id !== event.pointerId) return;
  const points = [...pointer.points, boardPoint(event)];
  pointer = undefined;
  trace.setAttribute('points', '');
  const index = state.strokeCount;
  handleStroke(matchesStroke(points, index) ? strokes[index].direction : '');
});
for (const name of ['pointercancel', 'lostpointercapture']) {
  board.addEventListener(name, event => {
    if (pointer?.id !== event.pointerId) return;
    pointer = undefined;
    trace.setAttribute('points', '');
  });
}

render();
lesson.hidden = false;
document.querySelector('[data-lesson-fallback]').hidden = true;
