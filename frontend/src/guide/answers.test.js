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

test('questions in each supported language get replies in that language', () => {
  for (const t of TOPICS) {
    for (const lang of ['en', 'am', 'om', 'ti']) {
      assert.deepEqual(answer(t.prompts[lang], 'en'), t.answers[lang]);
    }
  }
});

test('natural questions in local scripts match app-help topics', () => {
  const saved = TOPICS.find((t) => t.q === 'How do I save a photo or recording?');
  const deleted = TOPICS.find((t) => t.q === 'How do I delete a file?');
  const report = TOPICS.find((t) => t.id === 'report');
  const about = TOPICS.find((t) => t.id === 'about');
  const offline = TOPICS.find((t) => t.id === 'offline');
  assert.deepEqual(answer('ፎቶ እንዴት አስቀምጥ?', 'en'), saved.answers.am);
  assert.deepEqual(answer('ሴቶች መብት እንዴት እንጠብቃለን?', 'en'), about.answers.am);
  assert.deepEqual(answer('ኢንተርኔት ሳይኖር ምን ይሰራል?', 'en'), offline.answers.am);
  assert.deepEqual(answer('ሪፖርቶች ለማን ይደርሳሉ?', 'en'), report.answers.am);
  assert.deepEqual(answer('Ragaa kuusuu akkamitti?', 'en'), saved.answers.om);
  assert.deepEqual(answer('Interneetiin malee maaltu hojjeta?', 'en'), offline.answers.om);
  assert.deepEqual(answer('Gabaasawwan eenyuuf ergamu?', 'en'), report.answers.om);
  assert.deepEqual(answer('Mela akkamittan banuu?', 'en'), TOPICS.find((t) => t.q === 'How do I open Mela?').answers.om);
  assert.deepEqual(answer('እቲ ፋይል ክድምስሶ እደሊ', 'en'), deleted.answers.ti);
  assert.deepEqual(answer('ኢንተርነት እንተዘይብሉ እንታይ ይሰርሕ?', 'en'), offline.answers.ti);
  assert.deepEqual(answer('ጸብጻባት ናብ መን ይኸዱ?', 'en'), report.answers.ti);
});

test('unsupported questions use the detected language fallback, not an unrelated answer', () => {
  assert.match(answer('Akkam jirtu?', 'en')[0], /Ani qajeelfama Mela/);
  assert.match(answer('Ani si gargaaruu barbaada', 'en')[0], /Ani qajeelfama Mela/);
  assert.match(answer('የእኔ ጥያቄ ይህ ነው', 'en')[0], /እኔ የመላ/);
  assert.match(answer('ኣነ እቲ ሕቶ ኣለኒ', 'en')[0], /ኣነ ናይ መላ/);
});

test('overlapping intents prefer the specific topic or use the localized fallback', () => {
  const myReports = TOPICS.find((t) => t.id === 'my-reports');
  const save = TOPICS.find((t) => t.id === 'save');
  const emergencyPin = TOPICS.find((t) => t.id === 'emergency-pin');
  assert.deepEqual(answer('status of my reports', 'en'), myReports.answers.en);
  assert.deepEqual(answer('ሪፖርቶቼ ሁኔታ', 'en'), myReports.answers.am);
  assert.deepEqual(answer('Haala gabaasa koo', 'en'), myReports.answers.om);
  assert.deepEqual(answer('ኩነታት ጸብጻባተይ', 'en'), myReports.answers.ti);
  assert.deepEqual(answer('start a recording', 'en'), save.answers.en);
  assert.deepEqual(answer('set emergency PIN', 'en'), emergencyPin.answers.en);
  assert.deepEqual(answer('PIN balaa', 'en'), emergencyPin.answers.om);
  assert.deepEqual(answer('የአደጋ PIN በአጭሩ', 'en'), emergencyPin.answers.am);
  assert.deepEqual(answer('PIN ህጹጽ ሕተት', 'en'), emergencyPin.answers.ti);
  assert.match(answer('save a report', 'en')[0], /guide/);
});

test('danger and unknown questions also use the selected language', () => {
  assert.deepEqual(answer('አደጋ ላይ ነኝ', 'am'), URGENT.answers.am);
  assert.deepEqual(answer('I am in danger', 'om'), URGENT.answers.om);
  assert.match(answer('weather tomorrow', 'ti')[0], /ካብ ኢንተርነት/);
});

test('unknown questions get the guide fallback', () => {
  assert.match(answer('what is the weather')[0], /guide/);
});
