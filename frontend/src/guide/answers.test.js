import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, URGENT, TOPICS } from './answers.js';

const topic = (q) => TOPICS.find((t) => t.q === q).a;

test('danger words get the emergency answer first', () => {
  assert.deepEqual(answer('he is going to hit me'), URGENT.a);
});

test('common questions find the right answer', () => {
  assert.deepEqual(answer('how do i open the app'), topic('How do I open Mela?'));
  assert.deepEqual(answer('who receives my report?'), topic('Who gets my report?'));
  assert.deepEqual(answer('what is 731'), topic('What is 731?'));
  assert.deepEqual(answer('delete a photo'), topic('How do I delete a file?'));
  assert.deepEqual(answer('someone is coming, how do i hide it fast'), topic('How do I close Mela quickly?'));
  assert.deepEqual(answer('how to exit'), topic('How do I close Mela quickly?'));
  assert.deepEqual(answer('i forgot my pin what can i do'), topic('I forgot my PIN'));
});

test('starter questions answer themselves', () => {
  for (const t of TOPICS) assert.deepEqual(answer(t.q), t.a);
});

test('unknown questions get the guide fallback', () => {
  assert.match(answer('what is the weather')[0], /guide/);
});
