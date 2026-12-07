import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startLesson, submitChoice, submitStroke, advanceLesson, matchesStroke,
} from '../pandarin/lesson-state.js';

const completeWriting = state => advanceLesson(submitStroke(submitStroke(state, 'left'), 'right'));

test('перевод 你 проверяется по варианту, а ошибка ставит повтор в конец очереди', () => {
  const initial = startLesson();
  assert.equal(advanceLesson(initial), initial);
  assert.equal(submitChoice(initial, 'invalid'), initial);
  const mistake = submitChoice(initial, 'me');
  assert.equal(mistake.result.correct, false);
  assert.deepEqual(mistake.queue, ['meaning', 'listen', 'write', 'retry']);
  assert.deepEqual(mistake.review, { stage: 1, days: 1 });
  assert.equal(submitChoice(mistake, 'you'), mistake);
});

test('правильный перевод 你 назначает повторение через три дня', () => {
  const answer = submitChoice(startLesson(), 'you');
  assert.equal(answer.result.correct, true);
  assert.deepEqual(answer.review, { stage: 3, days: 3 });
  assert.deepEqual(advanceLesson(answer).queue, ['listen', 'write']);
});

test('слово на слух нужно распознать до перехода к письму', () => {
  const state = advanceLesson(submitChoice(startLesson(), 'you'));
  const missed = submitChoice(state, 'hello');
  assert.equal(missed.result.correct, false);
  assert.equal(advanceLesson(missed), missed);
  const correct = submitChoice(missed, 'thanks');
  assert.equal(correct.result.correct, true);
  assert.deepEqual(advanceLesson(correct).queue, ['write']);
});

test('в письме проверяются направление и порядок обеих черт', () => {
  const state = advanceLesson(submitChoice(advanceLesson(submitChoice(startLesson(), 'you')), 'thanks'));
  const wrong = submitStroke(state, 'right');
  assert.equal(wrong.strokeCount, 0);
  assert.equal(advanceLesson(wrong), wrong);
  const first = submitStroke(wrong, 'left');
  assert.equal(first.strokeCount, 1);
  assert.equal(advanceLesson(first), first);
  const complete = submitStroke(first, 'right');
  assert.equal(complete.strokeCount, 2);
  assert.deepEqual(advanceLesson(complete).queue, []);
});

test('облегчённый вопрос проверяется и сохраняет дату первой попытки', () => {
  const first = submitChoice(startLesson(), 'he');
  const heard = advanceLesson(submitChoice(advanceLesson(first), 'thanks'));
  const retry = completeWriting(heard);
  assert.deepEqual(retry.queue, ['retry']);
  const result = advanceLesson(submitChoice(retry, 'you'));
  assert.deepEqual(result.queue, []);
  assert.deepEqual(result.review, { stage: 1, days: 1 });
  assert.deepEqual(result.finished, ['meaning', 'listen', 'write', 'retry']);
});

test('черта принимается по направлению и месту, обратная не засчитывается', () => {
  const left = [[116,37],[113,59],[107,84],[97,109],[83,132],[66,154],[43,175]];
  const right = [[103,95],[117,112],[132,131],[147,150],[165,164],[186,175]];
  assert.equal(matchesStroke(left, 0), true);
  assert.equal(matchesStroke(right, 1), true);
  assert.equal(matchesStroke([...left].reverse(), 0), false);
  assert.equal(matchesStroke([[3,5],[52,80],[98,185]], 1), false);
  assert.equal(matchesStroke([[116,37],[50,60],[10,115],[43,175]], 0), false);
  assert.equal(matchesStroke([], 0), false);
});
