import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSpoken, ruleLabel} from '../speech.js';

// Friday, 18 December 2026, 14:10
const now = new Date(2026, 11, 18, 14, 10);
const parse = text => parseSpoken(text, now);

test('day, time and duration are taken out and the rest becomes the title', () => {
  assert.deepEqual(parse('Morgen um 8 Zahnarzt eine Stunde'),
    {title:'Zahnarzt', start:'2026-12-19', time:'08:00', guessed:false, duration:60, rule:null});
  assert.deepEqual(parse('Übermorgen 14:30 Friseur'),
    {title:'Friseur', start:'2026-12-20', time:'14:30', guessed:false, duration:0, rule:null});
});

test('dictation punctuation is ignored, abbreviations stay', () => {
  const result = parse('Zahnarzt Dr. Müller, morgen 9 Uhr 30.');
  assert.equal(result.title, 'Zahnarzt Dr. Müller');
  assert.equal(result.time, '09:30');
  assert.equal(parse('Morgen um 8:00 Uhr Zahnarzt, eine Stunde.').duration, 60);
});

test('relative times count from now and suggest the next hour without a time', () => {
  assert.deepEqual(parse('In 30 Minuten Wäsche aufhängen'),
    {title:'Wäsche aufhängen', start:'2026-12-18', time:'14:40', guessed:false, duration:0, rule:null});
  const late = parseSpoken('Mama anrufen', new Date(2026, 11, 18, 23, 20));
  assert.deepEqual([late.title, late.start, late.time, late.guessed], ['Mama anrufen', '2026-12-19', '00:00', true]);
  assert.deepEqual([parse('Mama anrufen').time, parse('Mama anrufen').guessed], ['15:00', true]);
});

test('spoken clock phrases and evenings', () => {
  assert.equal(parse('Am 24.12. um halb 7 Bescherung').time, '06:30');
  assert.equal(parse('Am 24.12. um halb 7 Bescherung').start, '2026-12-24');
  assert.equal(parse('Heute Abend um 7 Kino').time, '19:00');
  assert.equal(parse('Heute Abend um 7 Kino').title, 'Kino');
  assert.equal(parse('viertel nach 9 Meeting').time, '09:15');
  assert.equal(parse('Freitag abends um 7 Kino mit Lisa zwei Stunden').start, '2026-12-25');
  assert.equal(parse('Erinnere mich morgen früh um 6 an Müll rausbringen').title, 'Müll rausbringen');
  assert.equal(parse('Termin am 3.1. um 10').start, '2027-01-03');
});

test('repetitions become series starting on the next matching day', () => {
  const sport = parse('Jeden Montag 18 Uhr Sport');
  assert.deepEqual([sport.title, sport.start, sport.time], ['Sport', '2026-12-21', '18:00']);
  assert.deepEqual(sport.rule, {unit:'week', every:1, days:[0]});
  assert.equal(ruleLabel(sport.rule), 'Jeden Montag');
  const yoga = parse('Dienstags Yoga 90 Minuten um 19 Uhr');
  assert.deepEqual([yoga.title, yoga.duration, ruleLabel(yoga.rule)], ['Yoga', 90, 'Jeden Dienstag']);
  const vitamins = parse('Täglich um 7:15 Vitamine nehmen');
  assert.deepEqual([vitamins.title, vitamins.rule, ruleLabel(vitamins.rule)], ['Vitamine nehmen', {unit:'day', every:1, days:[]}, 'Täglich']);
  assert.deepEqual(parse('Jede Woche Müll rausbringen').rule, {unit:'week', every:1, days:[4]});
});

test('a sentence without a title says so', () => {
  assert.equal(parse('morgen um 9').title, '');
});
