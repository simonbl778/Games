/**
 * Conservative comparison of a complete, final ASR utterance with a real word.
 *
 * This is transcription feedback, not validated pronunciation or phoneme scoring.
 * The controller must restrict it to word-only practice and reject partial/stale
 * events before calling it: this stateless function cannot establish event ownership.
 */
const SPLIT_ACCEPT_CONFIDENCE = 0.72;
const CORRECTION_CONFIDENCE = 0.9;
const INTERNAL_PAUSE_MS = 1500;
const SIMPLE_VOWELS = 'aeiou';
const ALL_VOWELS = 'aeiouäöüy';
const LETTERS = /^[a-zäöüß]+$/u;

const uncertain = (reason = 'unclear') => ({kind: 'uncertain', reason});
const spelling = text => text.normalize('NFC').toLowerCase();
const equivalentSpelling = text => text.replaceAll('ß', 'ss');

function referenceWord(chain) {
  if (!chain || chain.isWord !== true || typeof chain.text !== 'string' ||
      !Array.isArray(chain.syllables) || !Number.isInteger(chain.count) ||
      chain.count < 1 || chain.count > 5 || chain.count !== chain.syllables.length ||
      Array.from(chain.syllables).some(part => typeof part !== 'string')) return null;
  const text = spelling(chain.text);
  const syllables = chain.syllables.map(spelling);
  if (!LETTERS.test(text) || syllables.some(part => !LETTERS.test(part)) ||
      syllables.join('') !== text) return null;
  return {text, syllables, key: equivalentSpelling(text)};
}

function transcript(value) {
  // Punctuation creates a boundary; removing it could join unrelated fragments.
  const text = spelling(value).replace(/\p{P}/gu, ' ').trim().replace(/\s+/gu, ' ');
  const tokens = text.split(' ');
  if (tokens.some(token => !LETTERS.test(token))) return null;
  return {text, tokens, key: equivalentSpelling(text)};
}

function validResult(result) {
  if (!result || !Array.isArray(result.alternatives) || !result.alternatives.length ||
      Array.from(result.alternatives).some(value => typeof value !== 'string')) return false;
  if (result.confidences !== undefined && (!Array.isArray(result.confidences) ||
      Array.from(result.confidences).some(value => value !== undefined &&
        (typeof value !== 'number' || !Number.isFinite(value) ||
          (value !== -1 && (value < 0 || value > 1)))))) return false;
  if (result.timingReliable !== undefined && typeof result.timingReliable !== 'boolean') return false;
  for (const field of ['speechDurationMs', 'longestPauseMs']) {
    if (result[field] !== undefined && (typeof result[field] !== 'number' ||
        !Number.isFinite(result[field]) || result[field] < 0)) return false;
  }
  return true;
}

function confidenceAt(result, index) {
  const value = result.confidences?.[index];
  return value === undefined || value === -1 ? null : value;
}

function matchingForm(candidate, reference) {
  if (candidate.tokens.length === 1 && candidate.key === reference.key) return 'word';
  if (candidate.tokens.length === reference.syllables.length && candidate.tokens.length > 1 &&
      candidate.tokens.every((token, index) =>
        equivalentSpelling(token) === equivalentSpelling(reference.syllables[index]))) return 'syllables';
  return null;
}

function timingEvidence(result, reference) {
  // Generous limits avoid imposing an adult reading speed on beginners. Only
  // reliable evidence of a long internal pause or extreme stretching asks retry.
  const duration = result.speechDurationMs ?? 0;
  const pause = result.longestPauseMs ?? 0;
  const reliable = result.timingReliable === true;
  const maximumDuration = Math.max(8000, reference.syllables.length * 4000);
  return {
    notFluent: reliable && (pause >= INTERNAL_PAUSE_MS || duration > maximumDuration),
    // Zero is the native bridge's "unknown" sentinel. A tiny RMS interval alone
    // cannot justify joining syllable tokens or giving targeted feedback.
    supportsMatch: reliable && duration >= 120 && duration <= maximumDuration && pause < INTERNAL_PAUSE_MS,
  };
}

function simpleVowelAt(text, index) {
  return SIMPLE_VOWELS.includes(text[index]) &&
    !ALL_VOWELS.includes(text[index - 1] ?? ' ') &&
    !ALL_VOWELS.includes(text[index + 1] ?? ' ') && text[index + 1] !== 'h';
}

function clearlyDifferentSyllable(reference, actual) {
  // No insertion/deletion, edit-distance guess, phonetic model or syllable
  // realignment. In particular ß/ss must never shift a feedback index.
  if (actual.length !== reference.text.length) return null;
  const differences = [];
  for (let index = 0; index < actual.length; index += 1) {
    if (actual[index] !== reference.text[index]) differences.push(index);
  }
  if (differences.length !== 1) return null;
  const index = differences[0];
  const vowelChange = simpleVowelAt(reference.text, index) && simpleVowelAt(actual, index);
  // A deliberately tiny consonant rule: initial m/n before a simple vowel.
  // Other substitutions risk spelling homophones, devoicing, dialect or names.
  const consonantChange = index === 0 &&
    ((reference.text[0] === 'm' && actual[0] === 'n') ||
     (reference.text[0] === 'n' && actual[0] === 'm')) &&
    simpleVowelAt(reference.text, 1) && simpleVowelAt(actual, 1);
  if (!vowelChange && !consonantChange) return null;
  let end = 0;
  for (let syllableIndex = 0; syllableIndex < reference.syllables.length; syllableIndex += 1) {
    end += reference.syllables[syllableIndex].length;
    if (index < end) return syllableIndex;
  }
  return null;
}

/**
 * @param {{isWord:boolean,text:string,syllables:string[],count:number}} chain
 * @param {{alternatives:string[],confidences?:number[],speechDurationMs?:number,
 *   longestPauseMs?:number,timingReliable?:boolean}} result Complete final ASR result.
 * @returns {{kind:'correct'|'retry'|'uncertain',reason:string,syllableIndex?:number}}
 */
export function assessReading(chain, result) {
  const reference = referenceWord(chain);
  if (!reference) return uncertain('unsupported');
  if (!validResult(result)) return uncertain();
  // Defensive handling if a caller preserves an explicit partial marker.
  if (result.isFinal === false || result.final === false || result.type === 'partial') {
    return uncertain('unsupported');
  }
  const top = transcript(result.alternatives[0]);
  if (!top) return uncertain();
  const confidence = confidenceAt(result, 0);
  const timing = timingEvidence(result, reference);
  const form = matchingForm(top, reference);
  if (form) {
    // Joining separate tokens still needs the original confidence/fluency
    // safeguards; an exact complete single-word transcript needs no such guess.
    if (form === 'syllables' && confidence !== null && confidence < SPLIT_ACCEPT_CONFIDENCE) {
      return uncertain();
    }
    if (timing.notFluent) return {kind: 'retry', reason: 'not-fluent'};
    // Accept the exact complete final top word as a transcription match. ASR
    // confidence is optional and not a calibrated pronunciation score; missing
    // RMS timing is also not evidence that the reading was wrong or disfluent.
    if (form === 'syllables' && !timing.supportsMatch) return uncertain();
    return {kind: 'correct', reason: 'match'};
  }
  if (top.tokens.length > 1) return uncertain('different-word');
  if (reference.key.startsWith(top.key) && top.key.length < reference.key.length) {
    return uncertain('incomplete');
  }
  if (confidence === null || confidence < CORRECTION_CONFIDENCE || !timing.supportsMatch) {
    return uncertain();
  }
  for (let index = 1; index < result.alternatives.length; index += 1) {
    const alternative = transcript(result.alternatives[index]);
    const alternativeConfidence = confidenceAt(result, index);
    // Even a low-ranked correct candidate prevents specific correction; it
    // never grants acceptance. Other credible disagreements are also ambiguous.
    if (alternative && matchingForm(alternative, reference)) return uncertain();
    const plausible = alternativeConfidence === null || alternativeConfidence >= 0.5;
    if (plausible && (!alternative || alternative.key !== top.key)) return uncertain();
  }
  const syllableIndex = clearlyDifferentSyllable(reference, top.text);
  return syllableIndex === null
    ? uncertain()
    : {kind: 'retry', reason: 'different-word', syllableIndex};
}
