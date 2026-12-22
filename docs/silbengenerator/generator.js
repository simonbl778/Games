import { SYLLABLES } from './config.js';
import { hasUnlearnedCombination } from './reading-units.js';

const NORMALIZED_SYLLABLES = SYLLABLES.map((syllable) => syllable.toLowerCase());
const MAX_ATTEMPTS = 8;
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'ä', 'ö', 'ü', 'y']);

/** Die gewählte Höchstzahl muss eine ganze Zahl zwischen 1 und 5 sein. */
export function validateMaxSyllables(value) {
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    throw new RangeError('Die maximale Silbenzahl muss eine ganze Zahl von 1 bis 5 sein.');
  }
  return value;
}

/** Ab drei Silben liegt die Untergrenze genau eine Silbe unter der Höchstzahl. */
export function getMinSyllables(maxSyllables) {
  return Math.max(1, validateMaxSyllables(maxSyllables) - 1);
}

function randomIndex(size, random) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('Die Zufallsquelle muss einen Wert von 0 bis kleiner als 1 liefern.');
  }
  return Math.floor(value * size);
}

/** Unknown syllables keep an unfamiliarity weight; all weights stay bounded. */
export function normalizeSyllableWeights(value){
  const weights=Object.create(null);
  if(value===null||typeof value!=='object'||Array.isArray(value)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(value)))return weights;
  for(const [part,weight] of Object.entries(value)){
    if(/^[a-zäöüß]{1,24}$/i.test(part)&&typeof weight==='number'&&Number.isFinite(weight)){
      weights[part.toLowerCase()]=Math.min(2,Math.max(0.75,weight));
    }
  }
  return weights;
}
export function syllableWeight(part,weights){return weights[part.toLowerCase()]??1.5;}

function drawSyllable(pool, preferred, random, weights) {
  const focus=pool.filter(part=>preferred.has(part));
  const candidates=focus.length&&focus.length<pool.length&&random()<0.6 ? focus : pool;
  const value=random();
  if(!Number.isFinite(value)||value<0||value>=1)throw new RangeError('Die Zufallsquelle muss einen Wert von 0 bis kleiner als 1 liefern.');
  let draw=value*candidates.reduce((sum,part)=>sum+syllableWeight(part,weights),0);
  for(const part of candidates){draw-=syllableWeight(part,weights);if(draw<0)return part;}
  return candidates.at(-1);
}

function makeChain(maxSyllables, random, pool, preferred, learned, weights) {
  const minimum = getMinSyllables(maxSyllables);
  const count = minimum + randomIndex(maxSyllables - minimum + 1, random);
  const syllables = [];
  for (let index = 0; index < count; index += 1) {
    const prefix=syllables.join('');
    const canAppend=part=>!(prefix.endsWith('m')&&part.startsWith('m')) &&
      (!learned||!hasUnlearnedCombination(prefix+part,learned));
    let next = drawSyllable(pool,preferred,random,weights);
    if(!canAppend(next)){
      const alternatives=pool.filter(canAppend);
      if(!alternatives.length)throw new RangeError('Diese Silben lassen sich ohne unbekannte Lautverbindung oder doppeltes m nicht verbinden.');
      next=drawSyllable(alternatives,preferred,random,weights);
    }
    if(index===0&&next.startsWith('ß')){
      const alternatives=pool.filter(part=>!part.startsWith('ß')&&canAppend(part));
      if(alternatives.length)next=drawSyllable(alternatives,preferred,random,weights);
    }
    const previousVowel = syllables[syllables.length - 1]?.slice(-1);
    if (previousVowel === 'm' && next.startsWith('m')) {
      const alternatives = pool.filter(part => !part.startsWith('m')&&canAppend(part));
      if (!alternatives.length) throw new RangeError('Diese Silben lassen sich ohne doppeltes m nicht verbinden.');
      next = drawSyllable(alternatives,preferred,random,weights);
    }
    if (VOWELS.has(previousVowel) && next.startsWith(previousVowel)) {
      // Accept only one in a hundred proposed doubled vowels. Otherwise choose
      // once from the compatible blocks; constant random sources still finish.
      if (randomIndex(100, random) !== 0) {
        const alternatives = pool.filter((part) => !part.startsWith(previousVowel)&&canAppend(part));
        if (alternatives.length) next = drawSyllable(alternatives,preferred,random,weights);
      }
    }
    syllables.push(next);
  }
  const lowercaseText = syllables.join('');
  const uppercaseStart = randomIndex(2, random) === 0;
  const text = uppercaseStart && lowercaseText.charAt(0).toUpperCase().length === 1
    ? lowercaseText.charAt(0).toUpperCase() + lowercaseText.slice(1)
    : lowercaseText;

  return { text, syllables, count };
}

/**
 * Neue Kette aus max(1, maxSyllables - 1) bis maxSyllables Bausteinen.
 * Die Länge wird gleichverteilt gezogen. Gleiche Vokale an Silbengrenzen werden
 * stark seltener gewählt. Doppeltes m an einer Silbengrenze ist ausgeschlossen.
 * Wiederholungen innerhalb einer Kette sind erlaubt. Nur der erste Buchstabe der gesamten
 * Kette wird zufällig groß- oder kleingeschrieben.
 *
 * Eine unmittelbar identische Anzeige wird erneut gezogen. Nach acht gleichen
 * Versuchen wechseln wir lediglich die Anfangsschreibung. So endet die Funktion
 * auch mit einer konstanten Zufallsquelle sicher und die Anzeige ändert sich.
 */
export function generateChain(maxSyllables, { random = Math.random, previousText = '', syllables = NORMALIZED_SYLLABLES, preferredSyllables = [], learnedUnits = null, syllableWeights = {} } = {}) {
  validateMaxSyllables(maxSyllables);
  if (typeof random !== 'function') {
    throw new TypeError('Die Zufallsquelle muss eine Funktion sein.');
  }

  if (!Array.isArray(syllables) || !syllables.length || syllables.some(s => typeof s !== 'string' || !/^[a-zäöüß]+$/i.test(s))) {
    throw new RangeError('Mindestens eine verfügbare Silbe auswählen.');
  }
  const pool = [...new Set(syllables.map(s => s.toLowerCase()))];
  const preferred = new Set(preferredSyllables.map(part=>part.toLowerCase()));
  const learned = learnedUnits===null ? null : new Set(learnedUnits);
  const weights=normalizeSyllableWeights(syllableWeights);
  if (pool.some(part => part.includes('mm'))) throw new RangeError('Eine ausgewählte Silbe enthält ein doppeltes m.');
  let chain;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    chain = makeChain(maxSyllables, random, pool, preferred, learned, weights);
    if (chain.text !== previousText) return chain;
  }

  const initial = chain.text.charAt(0);
  const swappedInitial = initial === initial.toUpperCase()
    ? initial.toLowerCase()
    : initial.toUpperCase();
  return { ...chain, text: swappedInitial.length === 1 ? swappedInitial + chain.text.slice(1) : chain.text };
}
