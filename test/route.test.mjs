import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extract, command, stepNumber, riderCommand } from '../public/js/extract.js';
import { initial, hear, steps, startGuided } from '../public/js/dialog.js';
import { encodeCard, decodeCard } from '../public/js/share.js';
import { SAMPLES } from '../public/js/samples.js';

const run = (lang, ...lines) => lines.reduce((s, line) => hear(s, line).state, initial(lang));
const sides = (r) => r.moves.map((m) => m.side);

test('full Hindi sentence without punctuation', () => {
  const r = extract('शिव मंदिर के बाद लेफ्ट लो तीसरा घर नीला गेट दूसरी मंज़िल');
  assert.equal(r.start, 'शिव मंदिर');
  assert.deepEqual(sides(r), ['left']);
  assert.equal(r.house, 'तीसरा घर नीला गेट');
  assert.equal(r.floor, 'दूसरी मंज़िल');
});

test('full Roman Hinglish sentence', () => {
  const r = extract('Shiv mandir ke baad left lo, teesra ghar, neela gate, doosri manzil.');
  assert.equal(r.start, 'Shiv mandir');
  assert.deepEqual(sides(r), ['left']);
  assert.match(r.house, /teesra ghar/);
  assert.match(r.house, /neela gate/);
  assert.equal(r.floor, 'doosri manzil');
});

test('two turns keep their order and places', () => {
  const r = extract('station se seedha chalo phir peepal ke ped se right lo laal gate wala ghar');
  assert.equal(r.start, 'station');
  assert.deepEqual(sides(r), ['straight', 'right']);
  assert.equal(r.moves[1].at, 'peepal ke ped');
  assert.equal(r.house, 'laal gate wala ghar');
});

test('English order: turn left after the temple', () => {
  const r = extract('from the bus stand turn left after the temple, third house with blue gate');
  assert.equal(r.start, 'bus stand');
  assert.deepEqual(sides(r), ['left']);
  assert.equal(r.moves[0].at, 'temple');
  assert.match(r.house, /blue gate/);
});

test('self-correction takes the last side', () => {
  const r = extract('पीपल के पेड़ से लेफ्ट नहीं राइट लाल गेट वाला घर');
  assert.deepEqual(sides(r), ['right']);
  assert.equal(r.corrected, true);
});

test('"seedhe haath" means right, not straight', () => {
  assert.deepEqual(sides(extract('chowk se seedhe haath mudo, hara gate')), ['right']);
});

test('a turn with no side is asked, not guessed', () => {
  const { state, say } = hear(initial('hi'), 'Shiv mandir ke baad mudo, neela gate wala ghar');
  assert.equal(state.field, 'side');
  assert.match(say, /बाएँ या दाएँ/);
  const after = hear(state, 'right').state;
  assert.equal(after.stage, 'review');
  assert.deepEqual(sides(after.route), ['right']);
});

test('nothing is invented for missing parts', () => {
  const state = run('en', 'near the water tank');
  assert.equal(state.stage, 'ask-field');
  assert.deepEqual(state.route.moves, []);
  assert.equal(state.route.house, '');
});

test('confirm only through review', () => {
  const state = run('en', 'from the temple turn left, blue gate house');
  assert.equal(state.stage, 'review');
  assert.equal(hear(state, 'yes').state.stage, 'confirmed');
});

test('correcting one step changes only that step', () => {
  let state = run('en', 'from the temple turn left, blue gate house', 'no');
  assert.equal(state.stage, 'pick-step');
  state = hear(state, 'step two').state;
  const done = hear(state, 'right').state;
  assert.equal(done.stage, 'review');
  assert.deepEqual(sides(done.route), ['right']);
  assert.equal(done.route.start, 'temple');
  assert.equal(done.route.house, 'blue gate house');
});

test('restart needs a yes', () => {
  const state = run('en', 'from the temple turn left, blue gate house', 'new');
  assert.equal(state.stage, 'confirm-restart');
  assert.equal(hear(state, 'no').state.stage, 'review');
  assert.equal(hear(state, 'yes').state.route.start, '');
});

test('failures are counted so buttons can appear', () => {
  const state = run('en', 'from the temple turn left', '', '');
  assert.equal(state.failures, 2);
});

test('short replies are commands, sentences are not', () => {
  assert.equal(command('haan theek hai'), 'yes');
  assert.equal(command('नहीं'), 'no');
  assert.equal(command('फिर से'), 'repeat');
  assert.equal(command('mandir se left lo phir right lo'), null);
  assert.equal(stepNumber('step do'), 2);
});

test('samples behave as labelled', () => {
  for (const lang of ['hi', 'en']) {
    const [full, missing, corrected] = SAMPLES[lang];
    assert.equal(run(lang, full).stage, 'review', `${lang} full`);
    assert.equal(run(lang, missing).field, 'side', `${lang} missing`);
    const state = run(lang, corrected);
    assert.equal(state.route.corrected, true, `${lang} corrected`);
    assert.equal(state.stage, 'review', `${lang} corrected review`);
  }
});

test('card survives the link in both scripts', () => {
  const state = run('hi', SAMPLES.hi[0]);
  const card = decodeCard(encodeCard({ lang: 'hi', route: state.route }));
  assert.deepEqual(steps(card.route, 'hi').map((s) => s.text), steps(state.route, 'hi').map((s) => s.text));
});

test('damaged or hostile links are refused', () => {
  const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  assert.equal(decodeCard(''), null);
  assert.equal(decodeCard('!!!'), null);
  assert.equal(decodeCard(enc({ a: 1 })), null);
  assert.equal(decodeCard(enc([1, 'hi', 'x', [['constructor', 'y']], 'h', '', ''])), null);
  assert.equal(decodeCard(enc([1, 'hi', 'x'.repeat(500), [['l', '']], 'h', '', ''])), null);
  assert.equal(decodeCard('A'.repeat(9000)), null);
});

const FULL = 'shiv mandir se left lo neela gate dusri manzil';

test('only a plain yes confirms', () => {
  const review = run('hi', FULL);
  for (const reply of ['not correct', 'ok wait', 'is it ok', 'haan lekin step do', 'sahi nahi hai', 'hmm what']) {
    assert.notEqual(hear(review, reply).state.stage, 'confirmed', reply);
  }
  for (const reply of ['haan', 'theek hai', 'haan haan bilkul sahi hai ji', 'हाँ सही है', 'yes']) {
    assert.equal(hear(review, reply).state.stage, 'confirmed', reply);
  }
});

test('a rejected side is not travelled', () => {
  assert.deepEqual(sides(extract('temple se left mat lena right lena neela gate')), ['right']);
  const r = extract('do not turn left, turn right at the temple blue house');
  assert.deepEqual(sides(r), ['right']);
  assert.doesNotMatch(r.start, /not/);
});

test('non-answers never become card content', () => {
  for (const reply of ['haan', 'pata nahi', 'um']) {
    assert.equal(run('hi', 'shiv mandir se left', reply).route.house, '', reply);
  }
  assert.equal(run('hi', 'left lo neela gate', 'nahi').route.start, '');
  assert.equal(run('hi', 'haan').route.start, '');
  const editing = run('hi', FULL, 'nahi', 'step teen');
  for (const reply of ['haan', 'phir se']) assert.equal(hear(editing, reply).state.route.house, editing.route.house, reply);
  for (const reply of ['rehne do', 'nahi woh sahi tha']) {
    const kept = hear(editing, reply).state;
    assert.equal(kept.stage, 'review', reply);
    assert.equal(kept.route.house, editing.route.house, reply);
  }
});

test('floor correction keeps the later floor', () => {
  const r = extract('shiv mandir se left lo teesra ghar second floor nahi third floor');
  assert.equal(r.floor, 'third floor');
  assert.doesNotMatch(r.house, /second|nahi/);
});

test('too much text is refused before confirmation', () => {
  const state = run('en', `from the temple turn left, ${'very '.repeat(50)}big house`);
  assert.equal(state.stage, 'ask-route');
});

test('step selection by voice', () => {
  const review = run('hi', FULL);
  assert.equal(hear(review, 'doosra wala galat hai').state.editing, 1);
  assert.equal(stepNumber('bata do'), null);
  assert.equal(stepNumber('step nau'), 9);
});

test('"naya gate" describes a house, it does not erase', () => {
  assert.equal(run('hi', 'shiv mandir se left', 'naya gate wala ghar').stage, 'review');
});

test('guided mode asks one thing at a time and keeps answers whole', () => {
  let state = startGuided('hi').state;
  const answer = (text) => { state = hear(state, text).state; return state; };
  assert.equal(answer('purani sabzi mandi ke saamne wala bank').field, 'move');
  assert.equal(answer('left').field, 'more');
  assert.equal(answer('petrol pump se right').field, 'more');
  assert.equal(answer('bas').field, 'house');
  assert.equal(answer('hara gate jahan tulsi ka paudha hai').stage, 'review');
  assert.deepEqual(sides(state.route), ['left', 'right']);
  assert.equal(state.route.moves[1].at, 'petrol pump');
  assert.match(state.route.start, /sabzi mandi/);
  assert.match(state.route.house, /tulsi/);
});

test('house answers keep every word', () => {
  for (const house of ['neele gate wala ghar', 'gupta ji ka makaan', 'पीपल के पेड़ के पास वाला घर', 'school ke peeche', 'naya gate wala ghar']) {
    assert.equal(run('hi', 'shiv mandir se left', house).route.house, house);
  }
});

test('guided mode never traps the speaker', () => {
  const upToMore = () => ['ram mandir', 'left'].reduce((s, t) => hear(s, t).state, startGuided('hi').state);
  for (const reply of ['bas itna hi', 'no more turns', 'that is it', 'aur koi nahi hai']) {
    assert.equal(hear(upToMore(), reply).state.field, 'house', reply);
  }
  assert.equal(hear(hear(upToMore(), 'xyz').state, 'xyz').state.field, 'house');
  assert.equal(hear(upToMore(), 'bas wahi par ghar hai').state.stage, 'review');
});

test('natural yes confirms, doubtful replies do not', () => {
  const review = run('hi', 'shiv mandir se left lo neela gate');
  for (const reply of ['yes that is right', 'ji haan sab theek hai', 'haan bhai ekdum sahi hai', 'bilkul', 'haan send kar do']) {
    assert.equal(hear(review, reply).state.stage, 'confirmed', reply);
  }
  for (const reply of ['is it ok', 'haan lekin step do', 'not correct']) assert.notEqual(hear(review, reply).state.stage, 'confirmed', reply);
});

test('visitor commands', () => {
  assert.equal(riderCommand('अगला'), 'next');
  assert.equal(riderCommand('phir se bolo'), 'repeat');
  assert.equal(riderCommand('haan pahunch gaya'), 'arrived');
  assert.equal(riderCommand('ruko'), 'stop');
  assert.equal(riderCommand('traffic bahut hai'), null);
});

test('location pin travels in the link and bad pins are refused', () => {
  const route = run('hi', 'shiv mandir se left lo neela gate').route;
  const card = decodeCard(encodeCard({ lang: 'hi', route, pin: { lat: 28.61, lng: 77.2 } }));
  assert.deepEqual(card.pin, { lat: 28.61, lng: 77.2 });
  assert.equal(decodeCard(encodeCard({ lang: 'hi', route })).pin, undefined);
  assert.equal(decodeCard(encodeCard({ lang: 'hi', route, pin: { lat: 999, lng: 1 } })), null);
});

test('a spoken correction without a pause keeps one turn', () => {
  for (const s of ['from temple turn left no turn right blue house', 'mandir se left lo nahi right lo neela gate']) {
    assert.deepEqual(sides(extract(s)), ['right'], s);
  }
});

test('a floor can be added at review', () => {
  const state = run('en', 'from the temple turn left, blue gate house', 'i live on the fourth floor');
  assert.equal(state.stage, 'review');
  assert.equal(state.route.floor, 'fourth floor');
});
