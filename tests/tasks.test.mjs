import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarFile, editorOccurrence, firstOccurrence, mergeTask, occurs, occurrencesOn, moveOccurrence, shift, saveEditorTask, deleteOccurrence, deleteTask, isMealTitle, tracksMeals, setMeal, previousMeal, foodHistory, unfavorite, backupFile, parseBackup, timeOf, retimeOccurrence, dropTime} from '../model.js';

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

test('moving coincident series dates preserves both occurrences and independent checks', () => {
  const series = {...task, rule:{unit:'day', every:1}, done:[task.start]};
  const next = '2026-12-11', later = '2026-12-12';
  const moved = moveOccurrence(series, task.start, task.start, next);
  assert.deepEqual(occurrencesOn(moved, task.start), []);
  assert.deepEqual(occurrencesOn(moved, next), [task.start, next]);
  assert.deepEqual(moved.done, [task.start]);
  assert.equal(moveOccurrence(moved, task.start, task.start, next), undefined);
  const again = moveOccurrence(moved, task.start, next, later);
  assert.deepEqual(occurrencesOn(again, next), [next]);
  assert.deepEqual(occurrencesOn(again, later), [task.start, later]);
  const restored = moveOccurrence(again, task.start, later, task.start);
  assert.deepEqual(occurrencesOn(restored, task.start), [task.start]);
  assert.deepEqual(restored.moves, {});
  const ics = calendarFile(moved);
  assert.match(ics, /RECURRENCE-ID:20261210T183000/);
  assert.match(ics, /DTSTART:20261211T183000/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
});

test('one-off moves and undo preserve completion and other edits across year boundaries', () => {
  const day = '2026-12-31', next = shift(day, 1);
  const moved = moveOccurrence({...task, start:day, done:[day]}, day, day, next);
  assert.deepEqual(occurrencesOn(moved, day), []);
  assert.deepEqual(moved.done, ['2027-01-01']);
  const undone = moveOccurrence({...moved, time:'20:00'}, next, next, day);
  assert.equal(undone.time, '20:00');
  assert.deepEqual(undone.done, [day]);
  assert.deepEqual(occurrencesOn(undone, day), [day]);
});

test('priority and deletion identify the original occurrence after a collision', () => {
  const series = {...task, rule:{unit:'day',every:1}, favorite:true};
  const day = task.start, next = shift(day,1);
  const saved = saveEditorTask(series, series, series, day, day, true);
  const moved = moveOccurrence(saved,day,day,next);
  assert.deepEqual(moved.priorities,[day]);
  const deleted = deleteOccurrence(moved,day,next);
  assert.deepEqual(occurrencesOn(deleted,next),[next]);
  assert.deepEqual(occurrencesOn(deleted,day),[]);
  assert.deepEqual(deleted.priorities,[]);
  assert.match(calendarFile(deleted),/EXDATE:20261210T183000/);
  assert.doesNotMatch(calendarFile(deleted),/RECURRENCE-ID/);
  assert.equal(saveEditorTask(moved,moved,deleted,day,next,true),undefined);
});

test('one-off priority moves and deleting the favorite retains only its reusable fields', () => {
  const next = shift(task.start,1);
  const saved = saveEditorTask(null,{...task,favorite:true},undefined,undefined,task.start,true);
  const moved = moveOccurrence(saved,task.start,task.start,next);
  assert.deepEqual(moved.priorities,[next]);
  const template = deleteOccurrence(moved,next,next);
  assert.equal(template.templateOnly,true);
  assert.equal(template.time, task.time);
  assert.deepEqual(occurrencesOn(template,next),[]);
  assert.equal(mergeTask(moved,moved,template),undefined);
  assert.equal(deleteTask(task),null);
});

test('after changing rhythm, priority and navigation skip an excluded series start', () => {
  const daily = {...task, rule:{unit:'day', every:1}, excluded:[task.start]};
  const friday = shift(task.start,1);
  const draft = {...daily, rule:{unit:'week', every:1, days:[3]}};
  const saved = saveEditorTask(daily,draft,daily,friday,friday,true);
  const target = editorOccurrence(saved,friday);
  assert.equal(target,'2026-12-17');
  assert.deepEqual(saved.priorities,[target]);
  assert.deepEqual(occurrencesOn(saved,target),[target]);
  assert.match(calendarFile(saved),/DTSTART:20261210T183000/);
});

test('visible fallback compares moved dates with the next regular date across short months', () => {
  const monthly = {...task, start:'2027-01-31', rule:{unit:'month',every:1},
    excluded:['2027-01-31'], moves:{'2027-03-31':'2027-06-05'}};
  assert.equal(editorOccurrence(monthly),'2027-05-31');
  monthly.moves['2027-03-31'] = '2027-04-01';
  assert.equal(editorOccurrence(monthly),'2027-03-31');
  assert.deepEqual(occurrencesOn(monthly,'2027-04-01'),['2027-03-31']);
});

test('meal titles enable food tracking unless the switch says otherwise', () => {
  for (const title of ['Frühstück', 'Mittagessen 🍝', 'Abendessen mit Lea', 'snack']) assert.equal(isMealTitle(title), true, title);
  for (const title of ['Lesen', 'Frühstücksfernsehen', 'Essen kochen']) assert.equal(isMealTitle(title), false, title);
  assert.equal(tracksMeals({title: 'Frühstück'}), true);
  assert.equal(tracksMeals({title: 'Frühstück', meal: false}), false);
  assert.equal(tracksMeals({title: 'Proteinshake', meal: true}), true);
});

test('food is stored per occurrence, trimmed and without duplicates', () => {
  const breakfast = {...task, title: 'Frühstück', rule: {unit: 'day', every: 1, days: []}};
  const saved = setMeal(breakfast, '2026-12-11', '2026-12-11', [
    {name: ' Haferflocken ', amount: ' 60 g ', kcal: '225'}, {name: 'haferflocken'}, {name: 'Kaffee', kcal: ''}, {name: '  '}
  ]);
  assert.deepEqual(saved.meals, {'2026-12-11': [{name: 'Haferflocken', amount: '60 g', kcal: 225}, {name: 'Kaffee'}]});
  assert.equal(setMeal(breakfast, '2026-12-09', '2026-12-09', [{name: 'Ei'}]), undefined);
  assert.deepEqual(setMeal(saved, '2026-12-11', '2026-12-11', []).meals, {});
  const moved = moveOccurrence(saved, '2026-12-11', '2026-12-11', '2026-12-12');
  assert.ok(setMeal(moved, '2026-12-11', '2026-12-12', [{name: 'Ei'}]));
  assert.equal(deleteOccurrence(saved, '2026-12-11', '2026-12-11').meals['2026-12-11'], undefined);
});

test('a moved one-off meal keeps its food and the previous entry fills "Wie gestern"', () => {
  const lunch = setMeal({...task, title: 'Mittagessen'}, task.start, task.start, [{name: 'Suppe'}]);
  assert.deepEqual(moveOccurrence(lunch, task.start, task.start, '2026-12-11').meals, {'2026-12-11': [{name: 'Suppe'}]});
  const series = {...task, rule: {unit: 'day', every: 1, days: []}, meals: {
    '2026-12-10': [{name: 'Brot'}], '2026-12-11': [{name: 'Müsli'}], '2026-12-13': [{name: 'Ei'}]}};
  assert.deepEqual(previousMeal(series, '2026-12-12'), {day: '2026-12-11', items: [{name: 'Müsli'}]});
  assert.equal(previousMeal(series, '2026-12-10'), null);
});

test('food history lists the most recent foods first with their latest details', () => {
  const tasks = [
    {meals: {'2026-12-10': [{name: 'Kaffee', amount: '1 Tasse'}, {name: 'Brot'}]}},
    {meals: {'2026-12-11': [{name: 'kaffee', amount: '2 Tassen', kcal: 10}], '2026-12-09': [{name: 'Apfel'}]}},
    {title: 'ohne Essen'}
  ];
  assert.deepEqual(foodHistory(tasks), [
    {name: 'kaffee', amount: '2 Tassen', kcal: 10}, {name: 'Brot'}, {name: 'Apfel'}
  ]);
});

test('deleting a task keeps its eaten food as a hidden template for suggestions', () => {
  const breakfast = {...task, title:'Frühstück', meal:true, rule:{unit:'day', every:1, days:[]},
    meals:{'2026-12-10':[{name:'Müsli', kcal:350}]}};
  const kept = deleteTask(breakfast);
  assert.equal(kept.templateOnly, true);
  assert.equal(kept.favorite, false);
  assert.equal(kept.meal, true);
  assert.deepEqual(kept.meals, breakfast.meals);
  assert.deepEqual(occurrencesOn(kept, '2026-12-10'), []);
  assert.deepEqual(foodHistory([kept]).map(item => item.name), ['Müsli']);
  assert.equal(deleteTask({...breakfast, meals:{'2026-12-10':[]}}), null);
  assert.equal(deleteTask({...breakfast, meals:{}, favorite:true}).meals, undefined);
});

test('removing a favorite keeps a template only while it holds eaten food', () => {
  const template = deleteTask({...task, favorite:true});
  assert.equal(unfavorite(template), null);
  const withFood = {...template, meals:{'2026-12-10':[{name:'Tee'}]}};
  assert.deepEqual(unfavorite(withFood), {...withFood, favorite:false});
  assert.deepEqual(unfavorite({...task, favorite:true}), {...task, favorite:false});
  assert.equal(unfavorite(task), undefined);
});

test('food suggestions follow the latest entry, even when details were removed', () => {
  const history = foodHistory([{...task, meals:{
    '2026-12-02':[{name:'müsli'}],
    '2026-12-01':[{name:'Müsli', amount:'1 Schale', kcal:400}],
  }}]);
  assert.deepEqual(history, [{name:'müsli'}]);
});

test('meal detection ignores preparing food and a bare "Mittag" inside other titles', () => {
  for (const title of ['Frühstück', 'Mittag', 'Snack am Nachmittag', 'Lunch mit Tom']) assert.equal(isMealTitle(title), true, title);
  for (const title of ['Mittag: Arzt anrufen', 'Abendessen kochen', 'Mittagspause', 'Snackbar', '']) assert.equal(isMealTitle(title), false, title);
});

test('a backup restores every row and rejects foreign or damaged files', () => {
  const rows = [task, deleteTask({...task, id:'fav', favorite:true})];
  assert.deepEqual(parseBackup(backupFile(rows, new Date('2026-12-12T08:00:00Z'))), rows);
  assert.throws(() => parseBackup('kein json'), /keine Sicherung/);
  assert.throws(() => parseBackup(JSON.stringify([task])), /keine Sicherung/);
  assert.throws(() => parseBackup(JSON.stringify({app:'tagesliste', version:2, tasks:[]})), /neueren Version/);
  assert.throws(() => parseBackup(JSON.stringify({app:'tagesliste', version:1, tasks:[{...task, start:'morgen'}]})), /beschädigt/);
});

test('a dropped task takes the time halfway between its new neighbors', () => {
  assert.equal(dropTime('08:00', '09:00'), '08:30');
  assert.equal(dropTime('08:00', '08:20'), '08:10');
  assert.equal(dropTime('08:00', '08:07'), '08:05');
  assert.equal(dropTime('08:00', '08:03'), '08:01');
  assert.equal(dropTime('08:00', '08:01'), '08:00');
  assert.equal(dropTime('09:00', '09:00'), '09:00');
  assert.equal(dropTime(null, '07:30'), '07:00');
  assert.equal(dropTime(null, '00:10'), '00:00');
  assert.equal(dropTime('21:00', null), '21:30');
  assert.equal(dropTime('23:50', null), '23:59');
  assert.equal(dropTime(null, null), null);
});

test('retiming a one-off changes its time, a series only this occurrence', () => {
  assert.equal(retimeOccurrence(task, task.start, task.start, '08:30').time, '08:30');
  assert.equal(retimeOccurrence(task, task.start, '2026-12-11', '08:30'), undefined);
  assert.equal(retimeOccurrence(task, task.start, task.start, '8:30'), undefined);
  const series = {...task, rule:{unit:'day', every:1, days:[]}};
  const next = '2026-12-11';
  const retimed = retimeOccurrence(series, next, next, '07:15');
  assert.equal(retimed.time, '18:30');
  assert.equal(timeOf(retimed, next), '07:15');
  assert.equal(timeOf(retimed, task.start), '18:30');
  assert.deepEqual(retimeOccurrence(retimed, next, next, '18:30').times, {});
  const ics = calendarFile(retimed);
  assert.match(ics, /RECURRENCE-ID:20261211T183000\r\n/);
  assert.match(ics, /DTSTART:20261211T071500/);
  const moved = moveOccurrence(retimed, next, next, '2026-12-13');
  assert.match(calendarFile(moved), /DTSTART:20261213T071500/);
  assert.equal((calendarFile(moved).match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal(deleteOccurrence(retimed, next, next).times[next], undefined);
  assert.equal(mergeTask(retimed, {...retimed, rule:null}, retimed).times, undefined);
});
