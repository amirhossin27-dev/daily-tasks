import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarFile, firstOccurrence, mergeTask, occurs} from '../model.js';

const task = {
  id: 'existing', title: 'Lesen', start: '2026-12-10', time: '18:30',
  duration: 30, reminder: 10, rule: null, done: []
};

test('separate edits from two tabs preserve each other and the current completion', () => {
  const current = {...task, time: '20:00', done: [task.start]};
  const draft = {...task, title: 'Buch lesen'};
  assert.deepEqual(mergeTask(task, draft, current), {...current, title: draft.title});
});

test('a stale edit cannot overwrite a conflicting value or resurrect a deleted task', () => {
  const draft = {...task, title: 'Entwurf'};
  assert.equal(mergeTask(task, draft, {...task, title: 'Andere Fassung'}), undefined);
  assert.equal(mergeTask(task, draft, undefined), undefined);
});

test('moving a completed one-off task moves its completion with it', () => {
  const draft = {...task, start: '2026-12-12'};
  const current = {...task, done: [task.start]};
  assert.deepEqual(mergeTask(task, draft, current).done, [draft.start]);
  assert.deepEqual(mergeTask(task, draft, task).done, []);
});

test('moving a series preserves the completion dates of its individual occurrences', () => {
  const series = {...task, rule: {unit: 'week', every: 2, days: [0, 3]}, done: [task.start]};
  const draft = {...series, start: '2026-12-15'};
  const saved = mergeTask(series, draft, series);
  assert.deepEqual(saved.done, [task.start]);
  assert.equal(firstOccurrence(saved), '2026-12-17');
  assert.equal(occurs(saved, '2026-12-21'), false);
  assert.equal(occurs(saved, '2026-12-28'), true);
  assert.match(calendarFile(saved), /DTSTART:20261217T183000/);
  assert.match(calendarFile(saved), /BYDAY=MO,TH/);
  assert.equal(firstOccurrence({...series, rule: {...series.rule, days: [0]}}), '2026-12-21');
});
