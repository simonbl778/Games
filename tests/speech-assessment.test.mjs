import test from 'node:test';
import assert from 'node:assert/strict';
import {assessReading} from '../docs/silbengenerator/speech-assessment.js';
import {WORDS} from '../docs/silbengenerator/words.js';

const word = (text, syllables = [text]) => ({isWord: true, text, syllables, count: syllables.length});
const mama = word('Mama', ['Ma', 'ma']);
const speech = (text, overrides = {}) => ({
  alternatives: [text], confidences: [0.96],
  speechDurationMs: 1200, longestPauseMs: 120, timingReliable: true,
  ...overrides,
});
const correct = {kind: 'correct', reason: 'match'};
const unclear = {kind: 'uncertain', reason: 'unclear'};
const retry = {kind: 'retry', reason: 'not-fluent'};
const nativeFinal = (alternatives = ['Mama'], overrides = {}) => ({
  type: 'result', alternatives, confidences: [],
  speechDurationMs: 0, longestPauseMs: 0, timingReliable: false,
  ...overrides,
});

test('only the complete final top word matches; case, NFC and punctuation are harmless', () => {
  for (const text of ['Mama', 'mama', ' MAMA! ', '„Mama.“', '\nMama\t']) {
    assert.deepEqual(assessReading(mama, speech(text)), correct, text);
  }
  assert.deepEqual(assessReading(word('Mäuse', ['Mäu', 'se']), speech('MA\u0308USE.')), correct);
  for (const text of ['Ma', 'Mam']) {
    assert.deepEqual(assessReading(mama, speech(text)), {kind: 'uncertain', reason: 'incomplete'});
  }
  for (const text of ['oh Mama', 'Mama bitte', 'die Mama', 'Mama Papa', 'Mamamia', 'Mamamama']) {
    const result = assessReading(mama, speech(text));
    assert.equal(result.kind, 'uncertain', text);
    assert.equal(result.syllableIndex, undefined, text);
  }
});

test('all supplied real words and names can match without optional confidence or timing', () => {
  for (const reference of WORDS) {
    assert.deepEqual(assessReading({...reference, isWord: true}, {
      type: 'result', alternatives: [reference.text],
    }), correct, reference.text);
  }
  for (const [text, syllables] of [['Matteo', ['Mat', 'te', 'o']], ['Lia', ['Li', 'a']],
    ['Emilia', ['E', 'mi', 'li', 'a']], ['Timo', ['Ti', 'mo']]]) {
    assert.deepEqual(assessReading(word(text, syllables), speech(text.toLowerCase())), correct);
  }
});

test('ß/ss are compatible without erasing umlauts', () => {
  assert.deepEqual(assessReading(word('Straße', ['Stra', 'ße']), speech('STRASSE')), correct);
  assert.deepEqual(assessReading(word('Masse', ['Mas', 'se']), speech('Maße')), correct);
  for (const [expected, actual] of [['Hüte', 'Hute'], ['Mäuse', 'Mause'], ['schön', 'schon']]) {
    assert.deepEqual(assessReading(word(expected), speech(actual)), unclear);
  }
});

test('ASR syllable splits need the exact supplied segmentation and reliable fluent timing', () => {
  for (const text of ['Ma ma', 'Ma, ma', 'Ma-ma']) {
    assert.deepEqual(assessReading(mama, speech(text)), correct);
  }
  for (const text of ['Mam a', 'M a ma', 'M a m a', 'Ma ma ma', 'Mamma']) {
    assert.equal(assessReading(mama, speech(text)).kind, 'uncertain', text);
  }
  assert.deepEqual(assessReading(mama, speech('Ma ma', {timingReliable: false})), unclear);
  assert.deepEqual(assessReading(mama, speech('Ma ma', {speechDurationMs: 0})), unclear);
  assert.deepEqual(assessReading(mama, speech('Ma ma', {longestPauseMs: 1600})), retry);
  assert.deepEqual(assessReading(mama, nativeFinal(['Ma ma'])), unclear);
  for (const confidences of [undefined, [], [-1]]) {
    assert.deepEqual(assessReading(mama, speech('Ma ma', {confidences})), correct);
  }
  for (const confidences of [[0], [0.12], [0.719]]) {
    assert.deepEqual(assessReading(mama, speech('Ma ma', {confidences})), unclear);
  }
  assert.deepEqual(assessReading(mama, speech('Ma ma', {confidences: [0.72]})), correct);
  assert.deepEqual(assessReading(word('Material', ['Ma', 'te', 'ri', 'al']), speech('Ma terial')), {
    kind: 'uncertain', reason: 'different-word',
  });
});

test('exact final top words accept provider-realistic unavailable, zero and low confidence without RMS', () => {
  assert.deepEqual(assessReading(mama, {type: 'result', alternatives: ['Mama']}), correct);
  for (const confidences of [undefined, [], [-1], [undefined], [0], [0.12], [0.719], [0.72]]) {
    assert.deepEqual(assessReading(mama, nativeFinal(['Mama'], {confidences})), correct,
      `unavailable RMS with confidence ${confidences}`);
    assert.deepEqual(assessReading(mama, {
      type: 'result', alternatives: ['Mama'], confidences,
    }), correct, `omitted RMS with confidence ${confidences}`);
    assert.deepEqual(assessReading(mama, speech('Mama', {confidences, speechDurationMs: 40})), correct,
      'a tiny RMS interval cannot veto an exact final word');
  }
  assert.deepEqual(assessReading(mama, nativeFinal([' MAMA! ', 'Papa'], {
    confidences: [0, 0.99],
  })), correct, 'confidence is not a calibrated pronunciation score');
});

test('missing metadata never accepts partial, incomplete, extra-word or lower-ranked expected text', () => {
  for (const alternatives of [['Ma'], ['Mam'], ['Mamamia'], ['oh Mama'], ['Mama bitte'],
    ['Mama Mama'], ['M a m a'], ['Ma ma'], ['Papa', 'Mama'], ['Moma', 'Mama']]) {
    for (const confidences of [[], [-1, -1], [0, 0.99]]) {
      const result = assessReading(mama, nativeFinal(alternatives, {confidences}));
      assert.equal(result.kind, 'uncertain', alternatives.join(' / '));
      assert.equal(result.syllableIndex, undefined);
    }
  }
  for (const marker of [{type: 'partial'}, {isFinal: false}, {final: false}]) {
    assert.deepEqual(assessReading(mama, nativeFinal(['Mama'], marker)), {
      kind: 'uncertain', reason: 'unsupported',
    });
  }
  assert.deepEqual(assessReading({...mama, isWord: false}, nativeFinal()), {
    kind: 'uncertain', reason: 'unsupported',
  });
});

test('reliable long pauses and extreme stretching request a general fluent retry', () => {
  assert.deepEqual(assessReading(mama, speech('Mama', {longestPauseMs: 1499})), correct);
  assert.deepEqual(assessReading(mama, speech('Mama', {longestPauseMs: 1500})), retry);
  for (const confidences of [undefined, [], [-1], [0], [0.12]]) {
    assert.deepEqual(assessReading(mama, speech('Mama', {confidences, longestPauseMs: 1500})), retry,
      'reliable pause evidence still applies without a usable confidence score');
  }
  assert.deepEqual(assessReading(mama, speech('Mama', {speechDurationMs: 8000})), correct);
  assert.deepEqual(assessReading(mama, speech('Mama', {speechDurationMs: 8001})), retry);
  assert.deepEqual(assessReading(word('Wassermelone', ['Was', 'ser', 'me', 'lo', 'ne']),
    speech('Wassermelone', {speechDurationMs: 15000})), correct);
  assert.deepEqual(assessReading(mama, speech('Mama', {
    longestPauseMs: 5000, speechDurationMs: 30000, timingReliable: false,
  })), correct, 'unreliable timing is not negative evidence');
  assert.deepEqual(assessReading(mama, speech('Moma', {longestPauseMs: 1500})), unclear);
  assert.deepEqual(assessReading(mama, speech('Mama bitte', {longestPauseMs: 1500})), {
    kind: 'uncertain', reason: 'different-word',
  });
});

test('a single clear simple vowel mismatch identifies the exact expected syllable', () => {
  for (const [reference, actual, syllableIndex] of [
    [mama, 'Moma', 0], [mama, 'Mamo', 1],
    [word('Melone', ['Me', 'lo', 'ne']), 'Melune', 1],
    [word('Melone', ['Me', 'lo', 'ne']), 'Melona', 2],
    [word('Omi', ['O', 'mi']), 'Umi', 0],
    [word('Emilia', ['E', 'mi', 'li', 'a']), 'Emulia', 1],
  ]) {
    assert.deepEqual(assessReading(reference, speech(actual)), {
      kind: 'retry', reason: 'different-word', syllableIndex,
    }, actual);
  }
  assert.deepEqual(assessReading(mama, speech('Moma', {confidences: [0.899]})), unclear);
  assert.deepEqual(assessReading(mama, speech('Moma', {timingReliable: false})), unclear);
  for (const confidences of [undefined, [], [-1], [0], [0.12]]) {
    assert.deepEqual(assessReading(mama, speech('Moma', {confidences})), unclear);
    assert.deepEqual(assessReading(mama, nativeFinal(['Moma'], {confidences})), unclear);
  }
});

test('the only consonant correction rule is initial m/n before a simple vowel', () => {
  assert.deepEqual(assessReading(mama, speech('Nama')), {
    kind: 'retry', reason: 'different-word', syllableIndex: 0,
  });
  assert.deepEqual(assessReading(word('Nase', ['Na', 'se']), speech('Mase')), {
    kind: 'retry', reason: 'different-word', syllableIndex: 0,
  });
  for (const actual of ['Mana', 'Lama', 'Papa', 'Baba']) {
    assert.deepEqual(assessReading(mama, speech(actual)), unclear, actual);
  }
});

test('spelling homophones, diphthongs, length changes and multiple changes have no syllable claim', () => {
  for (const [expected, actual] of [
    ['Rad', 'Rat'], ['Bund', 'Bunt'], ['ab', 'ap'], ['Tag', 'Tak'],
    ['Wal', 'Val'], ['Fall', 'Vall'], ['Clara', 'Klara'], ['Phase', 'Fase'],
    ['Seite', 'Saite'], ['Hai', 'Hei'], ['Mahl', 'Mehl'],
    ['Mama', 'Mamma'], ['Mama', 'Maama'], ['Mama', 'Mimi'], ['Mama', 'Mopa'],
    ['Straße', 'Strosse'], ['Boot', 'Beot'],
  ]) {
    assert.deepEqual(assessReading(word(expected), speech(actual)), unclear, `${expected}/${actual}`);
  }
});

test('correct or competing alternatives cause uncertainty but never grant acceptance', () => {
  for (const confidences of [[0.96, 0.95], [0.96, 0.05], [0.96, -1]]) {
    assert.deepEqual(assessReading(mama, speech('Moma', {
      alternatives: ['Moma', 'Mama'], confidences,
    })), unclear);
  }
  assert.deepEqual(assessReading(mama, speech('Papa', {
    alternatives: ['Papa', 'Mama'], confidences: [0.96, 0.95],
  })), unclear);
  assert.deepEqual(assessReading(mama, speech('Moma', {
    alternatives: ['Moma', 'Mamo'], confidences: [0.96, 0.8],
  })), unclear);
  assert.deepEqual(assessReading(mama, speech('Moma', {
    alternatives: ['Moma', 'Ma ma'], confidences: [0.96, 0.1],
  })), unclear);
  assert.deepEqual(assessReading(mama, speech('Mama', {
    alternatives: ['Mama', 'Papa'], confidences: [0.96, 0.8],
  })), correct);
});

test('malformed, unsupported and explicitly partial inputs never throw or claim a syllable', () => {
  for (const chain of [null, {}, {...mama, isWord: false}, {...mama, isWord: 'true'},
    {...mama, count: 1}, {...mama, syllables: ['Ma', 'mi']}, {...mama, text: 'Mama Papa'},
    {...mama, syllables: ['Ma', null]}, {...mama, count: NaN},
    {isWord: true, text: 'ma', syllables: [, 'ma'], count: 2}]) {
    assert.deepEqual(assessReading(chain, speech('Mama')), {kind: 'uncertain', reason: 'unsupported'});
  }
  for (const result of [null, {}, {alternatives: []}, {alternatives: [null]}, {alternatives: Array(1)},
    speech(''), speech('...'), speech('Mama 🎉'), speech('123'),
    speech('Mama', {confidences: [NaN]}), speech('Mama', {confidences: [2]}),
    speech('Mama', {confidences: [-2]}), speech('Mama', {confidences: ['0.96']}),
    speech('Mama', {speechDurationMs: -1}), speech('Mama', {longestPauseMs: Infinity}),
    speech('Mama', {timingReliable: 'true'})]) {
    assert.deepEqual(assessReading(mama, result), unclear);
  }
  for (const marker of [{isFinal: false}, {final: false}, {type: 'partial'}]) {
    assert.deepEqual(assessReading(mama, speech('Mama', marker)), {
      kind: 'uncertain', reason: 'unsupported',
    });
  }
});

test('comparison is stateless and does not mutate caller-owned references or results', () => {
  const chain = Object.freeze({...mama, syllables: Object.freeze([...mama.syllables])});
  const result = Object.freeze({...speech('Moma'),
    alternatives: Object.freeze(['Moma']), confidences: Object.freeze([0.96])});
  const before = structuredClone({chain, result});
  assert.deepEqual(assessReading(chain, result), assessReading(chain, result));
  assert.deepEqual({chain, result}, before);
  // Event freshness belongs to the controller; a former word is simply compared
  // against the supplied current reference, never accepted as a substring.
  assert.equal(assessReading(word('Papa', ['Pa', 'pa']), speech('Mama')).kind, 'uncertain');
});
