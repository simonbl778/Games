import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,getLevel} from '../docs/silbengenerator/curriculum.js';
import {ReadingGenerator,availableWords} from '../docs/silbengenerator/reading-generator.js';
import {normalizeSyllableWeights} from '../docs/silbengenerator/generator.js';
import {readingUnits} from '../docs/silbengenerator/reading-units.js';
import {normalizeReadingMaterial,textAvailability,TextReadingGenerator,TEXT_SENTENCES,TEXT_STORIES,PICTURES} from '../docs/silbengenerator/reading-texts.js';

function randomSource(seed=23){let value=seed;return()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/2**32);}
const isText=card=>card.kind==='sentence'||card.kind==='story';
const hasPicture=card=>Boolean(card.tokens?.some(token=>token.kind==='picture'));
const dictionary=(level,selected,maximum)=>new Map(availableWords(level,selected,maximum).map(word=>[word.text.toLowerCase(),word]));

function verifyCard(card,level,maximum,selected=getLevel(level).syllables){
  const words=dictionary(level,selected,maximum),chosen=new Set(selected.map(part=>part.toLowerCase()));
  if(!isText(card)){
    assert.ok(card.count>=1&&card.count<=maximum);
    assert.equal(card.count,card.syllables.length);
    assert.ok(card.syllables.every(part=>chosen.has(part.toLowerCase())));
    if(card.isWord)assert.ok(words.has(card.text.toLowerCase()),card.text);
    return;
  }
  const printed=card.tokens.filter(token=>token.kind==='word');
  assert.equal(card.isWord,false);assert.ok(printed.length>0&&printed.length<=12);
  assert.deepEqual(card.syllables,printed.flatMap(word=>word.syllables));
  assert.equal(card.count,card.syllables.length);assert.ok(card.count<=40);
  let accessible='';
  for(const token of card.tokens){
    if(token.kind==='punctuation'){
      assert.match(token.text,/^[.,!?:;]$/);accessible+=token.text;continue;
    }
    accessible+=(accessible?' ':'')+(token.kind==='picture'?token.label:token.text);
    if(token.kind==='picture'){
      assert.equal(token.label,PICTURES[token.id]);
      assert.deepEqual(Object.keys(token).sort(),['id','kind','label']);
      assert.equal(dictionary(level,undefined,5).has(token.label.toLowerCase()),false,'A learned noun must not become a picture');
      continue;
    }
    assert.equal(token.kind,'word');
    const reference=words.get(token.text.toLowerCase());assert.ok(reference,`${level}: ${token.text}`);
    assert.equal(token.count,reference.count);assert.ok(token.count<=maximum);
    assert.deepEqual(token.syllables,reference.syllables);
    assert.ok(token.syllables.every(part=>chosen.has(part.toLowerCase())));
  }
  assert.equal(card.text,accessible);assert.ok(card.tokens.filter(token=>token.kind==='picture').length<=1);
  if(card.kind==='sentence')assert.equal(card.story,null);
  else{assert.ok(card.story.index>=1&&card.story.index<=card.story.total);assert.ok(TEXT_STORIES.some(story=>story.id===card.story.id));}
}

test('material normalization preserves explicit legacy modes and safely defaults stale values',()=>{
  for(const mode of ['auto','words','mixed','sentences','stories'])assert.equal(normalizeReadingMaterial(mode),mode);
  for(const mode of [undefined,null,'WORDS','random','chains',0])assert.equal(normalizeReadingMaterial(mode),'auto');
});

test('the curated corpus is substantial and every printed word and title is introduced honestly',()=>{
  assert.ok(TEXT_STORIES.length>=20);assert.ok(TEXT_SENTENCES.length+TEXT_STORIES.reduce((sum,story)=>sum+story.cards.length,0)>=60);
  const ids=new Set();
  for(const item of [...TEXT_SENTENCES,...TEXT_STORIES]){
    assert.ok(!ids.has(item.id),item.id);ids.add(item.id);
    const bank=dictionary(item.level,undefined,5),number=getLevel(item.level).number;
    assert.ok(number>=(item.cards?8:7));
    const cards=item.cards||[item.text];let pictures=0;
    for(const text of [item.title||'',...cards]){
      const placeholders=text.match(/\{[a-z]+\}/g)||[];pictures+=placeholders.length;
      for(const token of placeholders)assert.ok(Object.hasOwn(PICTURES,token.slice(1,-1)));
      for(const word of text.replace(/\{[a-z]+\}/g,'').match(/[A-Za-zÄÖÜäöüß]+/gu)||[]){
        assert.ok(bank.has(word.toLowerCase()),`${item.id}, ${item.level}: ${word}`);
      }
      assert.doesNotMatch(text,/^[A-ZÄÖÜ][a-zäöüß]+,\s+(?:lese|esse)!/u,'No invented irregular imperative from an isolated dictionary form');
    }
    assert.ok(pictures<=1,`${item.id}: no picture sequence masquerades as reading`);
    if(item.cards)assert.ok(item.cards.length>=3&&item.cards.length<=8);
  }
  for(const level of LEVELS.filter(level=>level.number>=7)){
    const expected=TEXT_STORIES.filter(story=>getLevel(story.level).number<=level.number).length;
    assert.equal(textAvailability(level.id,undefined,5).stories,expected,`${level.id}: no authored story silently drops out`);
  }
});

test('sentences start at chapter7 and the first complete max2 story starts at chapter8',()=>{
  assert.equal(textAvailability('a06',undefined,2).sentences,0);
  assert.equal(textAvailability('a07',undefined,2).stories,0);
  assert.ok(textAvailability('a07',undefined,2).sentences>=3);
  const availability=textAvailability('a08',undefined,2);
  assert.equal(availability.firstSentenceLevelId,'a07');assert.equal(availability.firstStoryLevelId,'a08');
  assert.ok(availability.stories>=2);
  const generator=new TextReadingGenerator({levelId:'a08',practiceMode:'stories',random:()=>0});
  const expected=['Mama malt.','Timo malt mit.','Mama malt Timo.','Timo malt Mama.'];
  const cards=expected.map((text,index)=>{
    const card=generator.next(2);assert.equal(card.kind,'story');assert.equal(card.text,text);
    assert.deepEqual(card.story,{id:'mama-timo',title:'Mama malt',index:index+1,total:4});verifyCard(card,'a08',2);return card;
  });
  assert.deepEqual(cards.map(card=>card.count),[3,4,5,5]);
});

test('the old maximum limits each word and never the combined sentence',()=>{
  const selected=['ma','malt','mit','ti','mo'];
  const generator=new TextReadingGenerator({levelId:'a08',syllables:selected,practiceMode:'sentences',random:()=>0});
  const card=generator.next(2);assert.equal(card.text,'Mama malt mit Timo.');assert.equal(card.count,6);
  assert.deepEqual(card.tokens.filter(token=>token.kind==='word').map(token=>token.count),[2,1,1,2]);
  verifyCard(card,'a08',2,selected);
  assert.ok(textAvailability('b12',undefined,5).stories>textAvailability('b12',undefined,2).stories,'A higher per-word cap unlocks optional longer words, not basic text practice');
  const one=new TextReadingGenerator({levelId:'a08',practiceMode:'stories',random:()=>0});
  for(let index=0;index<30;index++)verifyCard(one.next(1),'a08',1);
});

test('whole-word ist and noun pictures never grant hidden letters or syllable credit',()=>{
  const selected=['mi','ist','im'];
  assert.ok(!getLevel('a07').units.includes('s'));assert.ok(!getLevel('a07').units.includes('t'));
  const early=new TextReadingGenerator({levelId:'a07',syllables:selected,practiceMode:'sentences',random:()=>0});
  const card=early.next(2);assert.equal(card.text,'Mimi ist im Haus.');assert.equal(card.count,4);
  assert.deepEqual(card.tokens.filter(token=>token.kind==='picture'),[{kind:'picture',id:'house',label:'Haus'}]);
  verifyCard(card,'a07',2,selected);
  const learned=new TextReadingGenerator({levelId:'b01',syllables:[...selected,'haus'],practiceMode:'sentences',random:()=>0});
  const complete=learned.next(2);assert.equal(complete.text,card.text);assert.equal(complete.count,5);assert.equal(hasPicture(complete),false);
  assert.equal(textAvailability('b01',selected,2).sentences,0,'A deselected learned Haus cannot return as a picture');
  const cat=['tom','malt','die'];
  assert.equal(hasPicture(new TextReadingGenerator({levelId:'b02',syllables:cat,practiceMode:'sentences',random:()=>0}).next(1)),true);
  const capped=new TextReadingGenerator({levelId:'b08',syllables:[...cat,'kat','ze'],practiceMode:'sentences',random:()=>0});
  for(let index=0;index<20;index++){
    const limited=capped.next(1);assert.equal(hasPicture(limited),false,'A learned two-syllable Katze cannot bypass max1 as a picture');
    verifyCard(limited,'b08',1,[...cat,'kat','ze']);
  }
});

test('pictures have a strict one-in-eight cadence even with only pictured text eligible',()=>{
  const scenarios=[
    {levelId:'a07',syllables:['mi','ist','im'],practiceMode:'sentences'},
    {levelId:'b02',syllables:['tom','malt','im','gar','ten','ma','mit','die','das','bild','ist','li','la'],practiceMode:'stories'},
    ...['auto','sentences','stories'].map(practiceMode=>({levelId:'a19',practiceMode})),
  ];
  for(const options of scenarios){
    const generator=new TextReadingGenerator({...options,random:randomSource(79)});let last=-8,pictures=0;
    for(let index=0;index<240;index++){
      const card=generator.next(2);verifyCard(card,options.levelId,2,options.syllables);
      if(hasPicture(card)){assert.ok(index-last>=8,`${options.practiceMode}: images at ${last}/${index}`);last=index;pictures++;}
    }
    assert.ok(pictures<=30);
    if(options.syllables)assert.ok(pictures>0,'The deterministic sparse-picture fixture really exercises pictures');
  }
});

test('all representative chapters, selected syllables and maxima keep strict printed-word eligibility',()=>{
  for(const levelId of ['a07','a08','a13','a16','a19','b01','b08','b17','b21'])for(const maximum of [1,2,5]){
    for(const practiceMode of ['auto','sentences','stories']){
      const generator=new TextReadingGenerator({levelId,practiceMode,random:randomSource(51)});
      for(let index=0;index<36;index++)verifyCard(generator.next(maximum),levelId,maximum);
    }
  }
  for(const [levelId,removed]of [['a07','ist'],['a13','na'],['a16','ei'],['b08','kat']]){
    const selected=getLevel(levelId).syllables.filter(part=>part!==removed);
    const generator=new TextReadingGenerator({levelId,syllables:selected,practiceMode:'stories',random:randomSource(91)});
    for(let index=0;index<90;index++)verifyCard(generator.next(2),levelId,2,selected);
  }
});

test('unavailable text honestly falls back without widening the chapter or custom selection',()=>{
  const selected=['ma'];assert.deepEqual(textAvailability('a13',selected,2).sentences,0);
  const generator=new TextReadingGenerator({levelId:'a13',syllables:selected,practiceMode:'stories',random:()=>0});
  for(let index=0;index<10;index++){const card=generator.next(2);assert.equal(card.kind,undefined);assert.equal(card.text,'Mama');verifyCard(card,'a13',2,selected);}
  for(const practiceMode of ['auto','sentences','stories']){
    const late=new TextReadingGenerator({levelId:'b01',syllables:['mu'],practiceMode,random:()=>0});
    assert.throws(()=>late.next(2),/kein passendes echtes Wort/,'PartB never silently introduces random chains');
  }
  const early=new TextReadingGenerator({levelId:'a07',syllables:['mu'],practiceMode:'sentences',random:()=>0});
  assert.equal(early.next(1).isWord,false);
});

test('auto material grows progressively while explicit words and mixed preserve their generators',()=>{
  const shares=[];
  for(const levelId of ['a06','a07','a08','a13','a16','b01']){
    const generator=new TextReadingGenerator({levelId,practiceMode:'auto',random:randomSource()});let texts=0,stories=0;
    for(let index=0;index<600;index++){
      const card=generator.next(2);texts+=isText(card);stories+=card.kind==='story';
      if(getLevel(levelId).number>=20&&!isText(card))assert.equal(card.isWord,true);
    }
    shares.push(texts/600);if(getLevel(levelId).number>=8)assert.ok(stories>0);
  }
  assert.equal(shares[0],0);for(let index=1;index<shares.length;index++)assert.ok(shares[index]>shares[index-1],String(shares));
  assert.ok(shares[2]<0.5&&shares[3]>0.6&&shares[4]>0.78&&shares[5]>0.85);
  for(const levelId of ['a07','a13','b08'])for(const practiceMode of ['words','mixed']){
    const wrapped=new TextReadingGenerator({levelId,practiceMode,random:randomSource(122)});
    const original=new ReadingGenerator({levelId,practiceMode,random:randomSource(122)});
    for(let index=0;index<50;index++)assert.deepEqual(wrapped.next(2),original.next(2));
  }
});

test('new chapter units are prominent and adaptive syllable weights remain live',()=>{
  for(const levelId of ['a07','a13','a16','b08','b17']){
    const generator=new TextReadingGenerator({levelId,practiceMode:'sentences',random:randomSource()}),focus=new Set(getLevel(levelId).focusUnits);
    let focused=0,total=0;
    for(let index=0;index<500;index++){const card=generator.next(2);if(!isText(card))continue;total++;focused+=card.syllables.some(part=>readingUnits(part).some(unit=>focus.has(unit)));}
    assert.ok(focused/total>0.55,`${levelId}: ${focused}/${total}`);
  }
  const st=new TextReadingGenerator({levelId:'b07',practiceMode:'auto',random:randomSource(42)});
  const current=new Set(getLevel('b07').focusUnits);let stCards=0;
  for(let index=0;index<600;index++)stCards+=st.next(2).syllables.some(part=>readingUnits(part).some(unit=>current.has(unit)));
  assert.ok(stCards/600>=0.5,`Current St/Sp must survive old-story recency: ${stCards}/600`);
  const count=weight=>{
    const generator=new TextReadingGenerator({levelId:'a13',practiceMode:'sentences',random:randomSource(),syllableWeights:{na:weight}});
    let total=0;for(let index=0;index<2000;index++)total+=generator.next(2).syllables.filter(part=>part.toLowerCase()==='na').length;return total;
  };
  assert.ok(count(2)>count(0.75));
  const wrapped=new TextReadingGenerator({levelId:'a13',practiceMode:'words',random:randomSource(7)}),original=new ReadingGenerator({levelId:'a13',practiceMode:'words',random:randomSource(7)});
  for(const weights of [{ma:99,na:0.1},{ma:0.75,na:2}]){
    wrapped.syllableWeights=weights;original.syllableWeights=normalizeSyllableWeights(weights);
    for(let index=0;index<25;index++)assert.deepEqual(wrapped.next(2),original.next(2));
  }
});

test('story order stays contiguous; repeated stories/cards and caller mutations are avoided',()=>{
  const generator=new TextReadingGenerator({levelId:'a13',practiceMode:'stories',random:()=>0});let lastStory=null,previous='';
  for(let storyIndex=0;storyIndex<20;storyIndex++){
    const first=generator.next(2);assert.equal(first.kind,'story');assert.equal(first.story.index,1);assert.notEqual(first.story.id,lastStory);
    const source=TEXT_STORIES.find(story=>story.id===first.story.id);assert.equal(first.story.total,source.cards.length);
    for(let index=0;index<source.cards.length;index++){
      const card=index?generator.next(2):first;
      assert.equal(card.kind,'story');assert.equal(card.story.id,first.story.id);assert.equal(card.story.index,index+1);
      assert.notEqual(card.text,previous);previous=card.text;
    }
    lastStory=first.story.id;
  }
  const first=new TextReadingGenerator({levelId:'a08',practiceMode:'stories',random:()=>0}).next(2);
  first.syllables.fill('bad');first.tokens[0].syllables.fill('bad');first.story.id='changed';
  const other=new TextReadingGenerator({levelId:'a08',practiceMode:'stories',random:()=>0});
  assert.equal(other.next(2).text,'Mama malt.');verifyCard(other.next(2),'a08',2);
  const changing=new TextReadingGenerator({levelId:'a08',practiceMode:'stories',random:()=>0});changing.next(2);
  for(let index=0;index<12;index++)verifyCard(changing.next(1),'a08',1);
  assert.throws(()=>other.next(0),RangeError);assert.throws(()=>other.next(6),RangeError);
});
