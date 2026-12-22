import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,getLevel,normalizeSelection,readSelection,saveSelection} from '../docs/silbengenerator/curriculum.js';
import {WORDS} from '../docs/silbengenerator/words.js';
import {ReadingGenerator,availableWords} from '../docs/silbengenerator/reading-generator.js';
import {readingUnits,hasLearnedUnits,hasUnlearnedCombination,isWholeWordBlock} from '../docs/silbengenerator/reading-units.js';
import {renderChain} from '../docs/silbengenerator/presentation.js';
import {layoutSchoolChain} from '../docs/silbengenerator/school-script.js';

function randomSource(seed=37){
  let state=seed;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
}
function memory(){
  const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
}
const previousDefault=level=>level.syllables.filter(part=>part!=='ist'||level.number>=10);

test('das Buchwort „ist“ ist erst ab dem L-Kapitel als Standardbaustein verfügbar',()=>{
  for(const level of LEVELS){
    assert.equal(level.syllables.includes('ist'),level.number>=7,level.id);
    assert.equal(normalizeSelection({levelId:level.id}).syllables.includes('ist'),level.number>=7,level.id);
    if(level.number>=7){
      assert.deepEqual(level.wholeWordBlocks,['ist']);
      assert.ok(level.syllables.includes('im'));assert.ok(level.syllables.includes('am'));
    }
  }
  assert.deepEqual(getLevel('a07').focusUnits,['l']);
  assert.deepEqual(getLevel('a08').focusUnits,['t']);assert.deepEqual(getLevel('a10').focusUnits,['s']);
  assert.deepEqual(getLevel('b07').focusUnits,['st','sp']);
  assert.ok(!getLevel('a07').units.includes('s'));assert.ok(!getLevel('a07').units.includes('t'));
  assert.ok(getLevel('a08').units.includes('t'));assert.ok(!getLevel('a09').units.includes('s'));
  assert.ok(getLevel('a10').units.includes('s'));
  for(const level of LEVELS.filter(level=>level.number&&level.number<26)){
    assert.ok(!level.units.includes('st'),level.id);assert.ok(!level.units.includes('sp'),level.id);
    assert.ok(!level.syllables.some(part=>/^(st|sp)/.test(part)),level.id);
  }
});

test('ist bleibt ein kleingeschriebenes echtes Wort mit einem Baustein und einer Zählung',()=>{
  const entry=WORDS.find(word=>word.text==='ist');
  assert.deepEqual(entry,{text:'ist',syllables:['ist'],count:1,firstLevel:7});
  assert.equal(WORDS.filter(word=>word.text.toLowerCase()==='ist').length,1);
  for(const level of LEVELS.filter(level=>level.number<7))assert.ok(!availableWords(level.id,['ist'],1).length);
  assert.deepEqual(availableWords('a07',['ist'],1),[entry]);
  assert.ok(availableWords('a07',undefined,1).some(word=>word.text==='ist'));
  for(const practiceMode of ['auto','mixed','words']){
    const generator=new ReadingGenerator({levelId:'a07',syllables:['ist'],practiceMode,random:randomSource()});
    for(let index=0;index<8;index++)assert.deepEqual(generator.next(1),{text:'ist',syllables:['ist'],count:1,isWord:true});
  }
});

test('die Buchwortausnahme gilt nur für das ganze ausgewählte Wort und führt keine S/T-Lautkenntnis ein',()=>{
  const word=WORDS.find(word=>word.text==='ist'),level=getLevel('a07'),learned=new Set(level.units);
  assert.equal(hasLearnedUnits(word,learned),false);assert.equal(isWholeWordBlock(word,level.wholeWordBlocks),true);
  assert.equal(isWholeWordBlock(word,[]),false);
  assert.equal(isWholeWordBlock(word,'mist'),false);assert.equal(isWholeWordBlock(word,null),false);
  assert.equal(isWholeWordBlock({text:'ist',syllables:['i','st'],count:1},['ist']),false);
  assert.equal(isWholeWordBlock({text:'istist',syllables:['ist','ist'],count:2},['ist']),false);
  assert.equal(isWholeWordBlock({text:'ist',syllables:['is'],count:1},['ist']),false);
  assert.deepEqual(availableWords('a07',['ist','es','mit'],1).map(word=>word.text),['ist']);
  const generator=new ReadingGenerator({levelId:'a07',random:randomSource(),syllableWeights:{ist:2}});
  assert.ok(!generator.learnedUnits.has('s'));assert.ok(!generator.learnedUnits.has('t'));
  for(let index=0;index<150;index++){
    const task=generator.next(5);assert.ok(!/ei|ie/i.test(task.text));
    for(const part of task.syllables){
      if(part==='ist')continue;
      assert.ok(readingUnits(part).every(unit=>learned.has(unit)),part);
    }
  }
  assert.deepEqual(readingUnits('ist'),['i','s','t']);
  assert.equal(hasUnlearnedCombination('istla',learned),false);
  assert.equal(hasUnlearnedCombination('stila',learned),true);assert.equal(hasUnlearnedCombination('spila',learned),true);
});

test('ist erhält auch bei farbiger Darstellung und Schreibschrift nur eine Farbe',()=>{
  function element(){
    return {children:[],attributes:{},classList:{toggle(){}},
      setAttribute(key,value){this.attributes[key]=value;},replaceChildren(...children){this.children=children;},
      ownerDocument:{createElement:()=>element()}};
  }
  const chain={text:'ist',syllables:['ist'],count:1,isWord:true},target=element();
  renderChain(target,chain,true);
  assert.equal(target.children.length,1);assert.equal(target.children[0].textContent,'ist');
  assert.equal(target.children[0].attributes['data-syllable'],'0');
  for(const model of ['la','va']){
    const glyphs=layoutSchoolChain(chain,model,true).glyphs;
    assert.equal(glyphs.map(glyph=>glyph.character).join(''),'ist');
    assert.ok(glyphs.every(glyph=>glyph.syllable===0&&glyph.color==='var(--ink)'));
  }
});

test('Abwahl von ist sperrt das Wort und den Baustein in allen Übungsarten einschließlich adaptiver Ketten',()=>{
  for(const levelId of ['a07','a08','a10','b01']){
    const syllables=getLevel(levelId).syllables.filter(part=>part!=='ist');
    assert.ok(!availableWords(levelId,syllables).some(word=>word.text==='ist'));
    for(const practiceMode of ['auto','mixed','words']){
      const generator=new ReadingGenerator({levelId,syllables,practiceMode,random:randomSource(),syllableWeights:{ist:2}});
      for(let index=0;index<90;index++){
        const task=generator.next(5);
        assert.ok(!task.syllables.includes('ist'));assert.notEqual(task.text.toLowerCase(),'ist');
        assert.ok(task.syllables.every(part=>syllables.includes(part.toLowerCase())));
      }
    }
  }
});

test('vollständige alte Version-3-Standards erhalten ist, eigene Auswahlen bleiben eingeschränkt',()=>{
  const storage=memory();
  for(const levelId of ['a07','a08','a09','a10','b01','b21']){
    const level=getLevel(levelId),old=previousDefault(level);
    storage.setItem('silbengenerator.selection',JSON.stringify({levelId,syllables:old,version:3}));
    assert.deepEqual(readSelection(storage).syllables,level.syllables);
    const custom=old.filter(part=>part!=='ma');
    storage.setItem('silbengenerator.selection',JSON.stringify({levelId,syllables:custom,version:3}));
    assert.deepEqual(new Set(readSelection(storage).syllables),new Set(custom));
  }
  const level=getLevel('a07');
  storage.setItem('silbengenerator.selection',JSON.stringify({levelId:level.id,syllables:level.legacySyllables,version:3}));
  assert.deepEqual(readSelection(storage).syllables,level.legacySyllables,'Ein eigener kleiner Version-3-Umfang ist kein alter Standard.');
});

test('gespeicherte explizite Abwahlen von ist werden nach der Migration nicht erneut ergänzt',()=>{
  const storage=memory(),level=getLevel('a07');
  storage.setItem('silbengenerator.selection',JSON.stringify({levelId:level.id,syllables:previousDefault(level),version:3}));
  const migrated=readSelection(storage);assert.ok(migrated.syllables.includes('ist'));
  saveSelection(storage,migrated);assert.equal(JSON.parse(storage.getItem('silbengenerator.selection')).version,4);
  const deselected={levelId:level.id,syllables:migrated.syllables.filter(part=>part!=='ist')};
  saveSelection(storage,deselected);
  for(let index=0;index<3;index++){
    const loaded=readSelection(storage);assert.deepEqual(loaded,deselected);saveSelection(storage,loaded);
  }
});

test('dieselbe Migration funktioniert pro Leser einschließlich alter Standard-Rückfallauswahl',()=>{
  const storage=memory(),level=getLevel('a07'),key='silbengenerator.selection';
  storage.setItem(key,JSON.stringify({levelId:level.id,syllables:previousDefault(level),version:3}));
  const profile=reader=>({getItem:key=>storage.getItem(`${key}.${reader}`)||storage.getItem(key),
    setItem:(key,value)=>storage.setItem(`${key}.${reader}`,value)});
  const luis=profile('luis'),viola=profile('viola');
  const custom=previousDefault(level).filter(part=>part!=='ma');
  storage.setItem(`${key}.viola`,JSON.stringify({levelId:level.id,syllables:custom,version:3}));
  assert.ok(readSelection(luis).syllables.includes('ist'));assert.deepEqual(readSelection(viola).syllables,custom);
  saveSelection(luis,readSelection(luis));saveSelection(viola,readSelection(viola));
  assert.equal(JSON.parse(storage.getItem(`${key}.luis`)).version,4);
  assert.equal(JSON.parse(storage.getItem(`${key}.viola`)).version,4);
  assert.equal(JSON.parse(storage.getItem(key)).version,3);
  saveSelection(luis,{levelId:level.id,syllables:previousDefault(level)});
  assert.ok(!readSelection(luis).syllables.includes('ist'));assert.deepEqual(readSelection(viola).syllables,custom);
});
