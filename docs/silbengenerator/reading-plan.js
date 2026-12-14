import {getLevel} from './curriculum.js';
import {validateMaxSyllables} from './generator.js';

const MODES=new Set(['auto','words','mixed']);
const PATTERNS=Object.freeze({
  none:Object.freeze([false]),
  early:Object.freeze([false,true]),
  growing:Object.freeze([true,true,false]),
  advanced:Object.freeze([true,true,true,true,false]),
  words:Object.freeze([true]),
});

export function normalizePracticeMode(value){return MODES.has(value)?value:'auto';}

export function wordPattern(levelId,mode='auto'){
  const number=getLevel(levelId).number;
  mode=normalizePracticeMode(mode);
  if(mode==='words'||(mode==='auto'&&number>=20))return PATTERNS.words;
  if(number===1)return PATTERNS.none;
  return number>=13?PATTERNS.advanced:number>=8?PATTERNS.growing:PATTERNS.early;
}

export function wordInterval(levelId,mode='auto'){
  const pattern=wordPattern(levelId,mode);
  if(!pattern.some(Boolean))return 0;
  let longest=0,run=0;
  for(const word of [...pattern,...pattern]){
    run=word?0:run+1;longest=Math.max(longest,run);
  }
  return longest+1;
}

/** Practical app defaults, not scientifically standardized chapter cutoffs. */
export function practicePlan(levelId,maximum,mode='auto'){
  validateMaxSyllables(maximum);
  const number=getLevel(levelId).number;
  const pattern=wordPattern(levelId,mode);
  return {mode:normalizePracticeMode(mode),maximum,pattern,interval:wordInterval(levelId,mode),
    onlyWords:pattern.every(Boolean),chainMaximum:Math.min(maximum,number>=8?3:2),
    wordTarget:Math.min(maximum,number>=13?3:2)};
}
