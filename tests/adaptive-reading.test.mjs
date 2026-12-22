import test from 'node:test';
import assert from 'node:assert/strict';
import {generateChain} from '../docs/silbengenerator/generator.js';
import {ReadingGenerator,availableWords} from '../docs/silbengenerator/reading-generator.js';
import {getLevel} from '../docs/silbengenerator/curriculum.js';
import {practicePlan} from '../docs/silbengenerator/reading-plan.js';
import {readingUnits} from '../docs/silbengenerator/reading-units.js';

function randomSource(seed=37){
  let state=seed;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
}

test('bounded chain weights increase unfamiliar practice while every selected syllable remains reachable',()=>{
  const syllables=['ma','mi','mu'],random=randomSource(),counts={ma:0,mi:0,mu:0};
  for(let index=0;index<6000;index++){
    const chain=generateChain(1,{syllables,random,syllableWeights:{ma:0.75,mi:2,mu:0.75,qu:2}});
    counts[chain.syllables[0]]++;
    assert.ok(syllables.includes(chain.syllables[0]));
  }
  assert.ok(counts.mi>3000);assert.ok(counts.ma>1000);assert.ok(counts.mu>1000);
});

test('chapter preference remains prominent when older chain syllables have the highest adaptive weight',()=>{
  const random=randomSource(),counts={ma:0,ta:0,ti:0};
  for(let index=0;index<3000;index++){
    const chain=generateChain(1,{syllables:['ma','ta','ti'],preferredSyllables:['ta','ti'],
      syllableWeights:{ma:2,ta:0.75,ti:0.75},random});
    counts[chain.syllables[0]]++;
  }
  assert.ok((counts.ta+counts.ti)/3000>0.73);assert.ok(counts.ma/3000>0.15);
});

test('real words retain their difficulty weight and use the average adaptive weight of their actual syllables',()=>{
  const options={levelId:'previous',syllables:['ma','mi','o'],practiceMode:'words',random:()=>0.4};
  const baseline=new ReadingGenerator(options),weighted=new ReadingGenerator({...options,syllableWeights:{ma:2,mi:0.75,o:0.75}});
  assert.equal(baseline.drawWord(2).text,'Mio');assert.equal(weighted.drawWord(2).text,'Mama');
  assert.ok(weighted.drawWord(2).syllables.every(part=>options.syllables.includes(part.toLowerCase())));
});

test('invalid weights are harmless, finite values are clamped, and constructor weights are a snapshot',()=>{
  const options={levelId:'previous',syllables:['ma','mi','o'],practiceMode:'words'};
  const input={ma:100,mi:-100,o:NaN};
  const supplied=new ReadingGenerator({...options,random:randomSource(),syllableWeights:input});
  const bounded=new ReadingGenerator({...options,random:randomSource(),syllableWeights:{ma:2,mi:0.75}});
  input.ma=0.75;input.mi=2;
  assert.deepEqual(Array.from({length:80},()=>supplied.next(2)),Array.from({length:80},()=>bounded.next(2)));
  for(const invalid of [null,[],42,'ma',Object.create({ma:2})]){
    const actual=new ReadingGenerator({...options,random:randomSource(),syllableWeights:invalid});
    const expected=new ReadingGenerator({...options,random:randomSource()});
    assert.deepEqual(Array.from({length:20},()=>actual.next(2)),Array.from({length:20},()=>expected.next(2)));
  }
});

test('adaptive emphasis keeps chapter focus, due-word quotas and selected learned syllables together',()=>{
  for(const levelId of ['a08','a13','b01']){
    const level=getLevel(levelId),focus=new Set(level.focusUnits),hasFocus=part=>readingUnits(part).some(unit=>focus.has(unit));
    // Older, practiced material competes at the strongest allowed weight; the
    // current chapter still receives its separate focus draw before adaptation.
    const syllableWeights=Object.fromEntries(level.syllables.map(part=>[part,hasFocus(part)?0.75:2]));
    syllableWeights.ququ=2;
    const generator=new ReadingGenerator({levelId,practiceMode:'mixed',syllableWeights,random:randomSource(42)});
    const tasks=Array.from({length:350},()=>generator.next(5));
    const plan=practicePlan(levelId,5,'mixed'),minimum=plan.pattern.filter(Boolean).length;
    for(let start=0;start<=tasks.length-plan.pattern.length;start++){
      assert.ok(tasks.slice(start,start+plan.pattern.length).filter(task=>task.isWord).length>=minimum,levelId);
    }
    const words=tasks.filter(task=>task.isWord),chains=tasks.filter(task=>!task.isWord);
    assert.ok(words.filter(task=>task.syllables.some(hasFocus)).length/words.length>0.6,`${levelId}: chapter words`);
    assert.ok(chains.flatMap(task=>task.syllables).filter(hasFocus).length/chains.flatMap(task=>task.syllables).length>0.55,`${levelId}: chapter chains`);
    const allowed=new Set(availableWords(levelId).map(word=>word.text));
    for(const task of tasks){
      assert.ok(task.syllables.every(part=>level.syllables.includes(part.toLowerCase())),levelId);
      assert.ok(!/mm/i.test(task.text));
      if(task.isWord)assert.ok(allowed.has(task.text));
      else assert.ok(task.count<=plan.chainMaximum);
    }
    assert.ok(words.some(task=>!task.syllables.some(hasFocus)),`${levelId}: previous material remains`);
  }
});
