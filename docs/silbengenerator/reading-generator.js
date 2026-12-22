import {getLevel} from './curriculum.js';
import {generateChain, getMinSyllables, validateMaxSyllables, normalizeSyllableWeights, syllableWeight} from './generator.js';
import {WORDS} from './words.js';
import {readingUnits, hasLearnedUnits, hasUnlearnedCombination, isWholeWordBlock} from './reading-units.js';
import {normalizePracticeMode, practicePlan, wordPattern, wordInterval} from './reading-plan.js';
import {isUnreviewedForm} from './lexicon/word-guard.js';

export {wordPattern,wordInterval};
const BY_TEXT=new Map(WORDS.map(word=>[word.text.toLowerCase(),word]));
const VOWELS=new Set(['a','e','i','o','u','ä','ö','ü','y','ei','ie','ai','au','eu','äu']);

/** Count and practice use exactly the same explicitly selected word syllables. */
export function availableWords(levelId,selected=getLevel(levelId).syllables,maximum=5){
  validateMaxSyllables(maximum);
  const level=getLevel(levelId);
  const selectedSet=new Set(selected.map(part=>part.toLowerCase()));
  const activeUnits=new Set([...selectedSet].flatMap(readingUnits).filter(unit=>!level.units||level.units.includes(unit)));
  const wholeWords=new Set((level.wholeWordBlocks||[]).filter(word=>selectedSet.has(word)));
  return WORDS.filter(word=>word.firstLevel<=(level.number||4)&&word.count<=maximum&&!/mm/i.test(word.text)&&
    (hasLearnedUnits(word,activeUnits)||isWholeWordBlock(word,wholeWords))&&
    word.syllables.every(part=>selectedSet.has(part.toLowerCase())));
}

function randomValue(random){
  const value=random();
  if(!Number.isFinite(value)||value<0||value>=1)throw new RangeError('Die Zufallsquelle muss einen Wert von 0 bis kleiner als 1 liefern.');
  return value;
}

function wordWeight(word,target){
  const extra=Math.max(0,word.count-target);
  const length=extra===0?1:extra===1?0.35:0.12;
  let clusters=0;
  for(const part of word.syllables){
    let consonants=0;
    for(const unit of readingUnits(part)){
      consonants=VOWELS.has(unit)?0:consonants+1;
      if(consonants>1)clusters+=1;
    }
  }
  // Syllable count is only one part of difficulty; known consonant clusters
  // and letter length also matter. These are app heuristics, not test norms.
  return length/(1+0.15*clusters+0.025*Math.max(0,word.text.length-7));
}

function weightedWord(pool,target,random,syllableWeights){
  const weights=pool.map(word=>wordWeight(word,target)*
    word.syllables.reduce((sum,part)=>sum+syllableWeight(part,syllableWeights),0)/word.syllables.length);
  let draw=randomValue(random)*weights.reduce((sum,weight)=>sum+weight,0);
  for(let index=0;index<pool.length;index++){
    draw-=weights[index];if(draw<0)return pool[index];
  }
  return pool.at(-1);
}

export class ReadingGenerator{
  constructor({levelId='previous',syllables=getLevel(levelId).syllables,practiceMode='auto',random=Math.random,syllableWeights={}}={}){
    if(typeof random!=='function')throw new TypeError('Die Zufallsquelle muss eine Funktion sein.');
    const level=getLevel(levelId);
    this.levelId=level.id;this.practiceMode=normalizePracticeMode(practiceMode);
    this.syllables=[...syllables];
    this.syllableWeights=normalizeSyllableWeights(syllableWeights);
    this.learnedUnits=new Set(this.syllables.flatMap(readingUnits));
    if(level.units)this.learnedUnits=new Set([...this.learnedUnits].filter(unit=>level.units.includes(unit)));
    this.focusUnits=new Set(level.focusUnits||[]);
    this.preferredSyllables=this.syllables.filter(part=>readingUnits(part).some(unit=>this.focusUnits.has(unit)));
    this.words=availableWords(levelId,syllables);
    this.byText=new Map(this.words.map(word=>[word.text.toLowerCase(),word]));
    this.interval=wordInterval(levelId,this.practiceMode);
    this.pattern=wordPattern(levelId,this.practiceMode);
    this.random=random;this.previousText='';this.sinceWord=0;this.taskIndex=0;this.recentWords=[];
  }

  asWord(word){return {text:word.text,syllables:[...word.syllables],count:word.count,isWord:true};}

  drawWord(maximum){
    const plan=practicePlan(this.levelId,maximum,this.practiceMode);
    const allowed=this.words.filter(word=>word.count<=maximum);
    if(!allowed.length)throw new RangeError('Für diese Auswahl gibt es noch kein passendes echtes Wort.');
    const different=allowed.filter(word=>word.text!==this.previousText);
    const eligible=different.length?different:allowed;
    const recent=new Set(this.recentWords.slice(-3));
    const fresh=eligible.filter(word=>!recent.has(word.text));
    let pool=fresh.length?fresh:eligible;
    const focused=pool.filter(word=>word.syllables.some(part=>readingUnits(part).some(unit=>this.focusUnits.has(unit))));
    // Keep the new chapter content prominent even in a session containing only
    // real words. A short focused word need not compete with five-syllable words.
    if(focused.length&&randomValue(this.random)<0.65)pool=focused;
    return this.asWord(weightedWord(pool,plan.wordTarget,this.random,this.syllableWeights));
  }

  practiceChain(plan,allowed){
    for(let attempt=0;attempt<8;attempt++){
      const chain=generateChain(plan.chainMaximum,{random:this.random,previousText:this.previousText,
        syllables:this.syllables,preferredSyllables:this.preferredSyllables,learnedUnits:this.learnedUnits,syllableWeights:this.syllableWeights});
      const recognized=BY_TEXT.get(chain.text.toLowerCase());
      if(!recognized&&!(chain.count>1&&isUnreviewedForm(chain.text)))return {...chain,isWord:false};
      const permitted=this.byText.get(chain.text.toLowerCase());
      if(permitted&&permitted.count<=plan.maximum&&permitted.text!==this.previousText)return this.asWord(permitted);
      // A word with unselected actual syllables must not reappear disguised as
      // a randomly capitalized chain with an incorrect color boundary.
    }
    // Deterministic, bounded escape for constant random sources and tiny pools.
    for(let count=getMinSyllables(plan.chainMaximum);count<=plan.chainMaximum;count++)for(const part of this.syllables){
      const text=part.repeat(count).toLowerCase();
      if(/mm/i.test(text)||hasUnlearnedCombination(text,this.learnedUnits)||BY_TEXT.has(text)||(count>1&&isUnreviewedForm(text))||text===this.previousText.toLowerCase())continue;
      return {text,syllables:Array(count).fill(part),count,isWord:false};
    }
    if(allowed.length)return this.drawWord(plan.maximum);
    throw new RangeError('Mit diesen Silben lässt sich gerade keine passende Aufgabe bilden.');
  }

  next(maximum){
    const plan=practicePlan(this.levelId,maximum,this.practiceMode);
    const allowed=this.words.filter(word=>word.count<=maximum);
    if(plan.onlyWords&&!allowed.length)throw new RangeError('Für diese Auswahl gibt es noch kein passendes echtes Wort.');
    const due=plan.pattern[this.taskIndex%plan.pattern.length]||(plan.interval&&this.sinceWord>=plan.interval-1);
    const loneRepeat=plan.pattern.length===2&&allowed.length===1&&allowed[0].text===this.previousText&&this.sinceWord===0;
    const chain=due&&allowed.length&&!loneRepeat?this.drawWord(maximum):this.practiceChain(plan,allowed);
    if(chain.isWord){
      this.sinceWord=0;
      this.recentWords=[...this.recentWords.filter(text=>text!==chain.text),chain.text].slice(-8);
    }else this.sinceWord+=1;
    this.previousText=chain.text;this.taskIndex+=1;
    return chain;
  }
}
