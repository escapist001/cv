export const strokes = [
  { direction: 'left', control: [[116, 37], [101, 126], [43, 175]] },
  { direction: 'right', control: [[103, 95], [133, 142], [186, 175]] },
];

const choices = {
  meaning: ['you', 'me', 'he'],
  listen: ['thanks', 'hello', 'bye'],
  retry: ['you', 'me'],
};

export function startLesson() {
  return {
    queue: ['meaning', 'listen', 'write'],
    finished: [],
    result: null,
    review: null,
    strokeCount: 0,
  };
}

export function submitChoice(state, choice) {
  const [current, ...remaining] = state.queue;
  if (!choices[current]?.includes(choice) || mayAdvance(state)) return state;
  const correct = choice === choices[current][0];
  const result = { correct, choice };
  if (current !== 'meaning') return { ...state, result };

  // Первая проверка задаёт интервал карточки. Следующие упражнения меняют только очередь.
  return {
    ...state,
    queue: correct ? state.queue : [current, ...remaining, 'retry'],
    result,
    review: correct ? { stage: 3, days: 3 } : { stage: 1, days: 1 },
  };
}

export function submitStroke(state, direction) {
  if (state.queue[0] !== 'write' || state.strokeCount === strokes.length) return state;
  const correct = direction === strokes[state.strokeCount].direction;
  return { ...state, result: { correct }, strokeCount: state.strokeCount + Number(correct) };
}

export function mayAdvance(state) {
  const [current] = state.queue;
  if (current === 'write') return state.strokeCount === strokes.length;
  if (current === 'meaning') return state.result !== null;
  return Boolean(state.result?.correct);
}

export function advanceLesson(state) {
  if (!mayAdvance(state)) return state;
  const [current, ...queue] = state.queue;
  return { ...state, queue, finished: [...state.finished, current], result: null };
}

const distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b);

export function matchesStroke(points, index) {
  const stroke = strokes[index];
  if (!stroke || points.length < 2) return false;
  const [start, middle, end] = stroke.control;
  if (distance(points[0], start) > 25 || distance(points.at(-1), end) > 28) return false;

  // Проверяем направление и допуск вдоль образца, чтобы учесть неровность рукописной линии.
  const path = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    return start.map((value, axis) =>
      (1 - t) ** 2 * value + 2 * (1 - t) * t * middle[axis] + t ** 2 * end[axis]);
  });
  return points.every(point => path.some(sample => distance(sample, point) <= 23));
}
