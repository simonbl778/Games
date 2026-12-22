import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS, getLevel} from '../docs/silbengenerator/curriculum.js';
import {ReadingGenerator, availableWords, wordInterval} from '../docs/silbengenerator/reading-generator.js';
import {WORDS} from '../docs/silbengenerator/words.js';
import {hasLearnedUnits,isWholeWordBlock} from '../docs/silbengenerator/reading-units.js';
import {practicePlan,normalizePracticeMode} from '../docs/silbengenerator/reading-plan.js';
import {layoutSchoolChain} from '../docs/silbengenerator/school-script.js';

function randomSource(seed = 37) {
  let state = seed;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

test('der Wortschatz enthält reale Schreibungen, eindeutige Einträge und vollständige Silben', () => {
  const seen = new Set();
  for (const word of WORDS) {
    assert.match(word.text, /^[A-Za-zÄÖÜäöüß]+$/);
    assert.ok(!seen.has(word.text.toLowerCase()), `Doppelter Eintrag: ${word.text}`);
    seen.add(word.text.toLowerCase());
    assert.equal(word.text, word.syllables.join(''));
    assert.ok(word.count >= 1 && word.count <= 5);
    const learnedCharacters = new Set(LEVELS.find(level => level.number === word.firstLevel).syllables.join(''));
    assert.ok([...word.text.toLowerCase()].every(character => learnedCharacters.has(character)),
      `${word.text} enthält auf seiner Mindeststufe noch unbekannte Buchstaben`);
  }
  for (const [text, parts] of [
    ['Mama', ['Ma', 'ma']], ['Omi', ['O', 'mi']], ['lila', ['li', 'la']],
    ['Material', ['Ma', 'te', 'ri', 'al']], ['Wassermelone', ['Was', 'ser', 'me', 'lo', 'ne']],
    ['Feuerwehrauto', ['Feu', 'er', 'wehr', 'au', 'to']],
  ]) assert.deepEqual(WORDS.find(word => word.text === text)?.syllables, parts);
});

test('Lautverbindungen werden erst auf ihrer eigenen Lernstufe verwendet', () => {
  for (const [before, after, text] of [
    ['a03', 'a04', 'Mama'], ['a15', 'a16', 'Ei'], ['a16', 'a17', 'Kakao'],
    ['b01', 'b02', 'Biene'], ['b02', 'b03', 'Papa'], ['b03', 'b04', 'aß'],
    ['b04', 'b05', 'ich'], ['b06', 'b07', 'Spiele'], ['b07', 'b08', 'Ziege'],
    ['b08', 'b09', 'Mai'], ['b09', 'b10', 'eng'], ['b11', 'b12', 'Eule'],
    ['b13', 'b14', 'Mäuse'], ['b14', 'b15', 'quasi'], ['b16', 'b17', 'Ochse'],
  ]) {
    assert.ok(!availableWords(before).some(word => word.text === text), text);
    assert.ok(availableWords(after).some(word => word.text === text), text);
  }
});

test('ab der T-Stufe mindestens jedes dritte Wort; höhere Stufen erreichen ihre Wortanteile in jedem gleitenden Fenster',()=>{
  for(const [id,window,minimum] of [['a07',4,1],['a08',3,1],['a12',3,1],['a13',3,2],['a19',3,2],['b01',5,4],['b21',5,4]]){
    for(let maximum=1;maximum<=5;maximum++){
      const generator=new ReadingGenerator({levelId:id,random:randomSource(maximum+19)});
      const tasks=Array.from({length:45},()=>generator.next(maximum));
      for(let i=0;i<=tasks.length-window;i++)assert.ok(tasks.slice(i,i+window).filter(task=>task.isWord).length>=minimum,`${id}, max ${maximum}: Wortanteil fehlt`);
    }
  }
});

test('aktuelle Buchstaben kommen in Zufallssilben und echten Wörtern deutlich häufiger vor; alte Inhalte bleiben erhalten',()=>{
  for(const [id,focus] of [['a08',/t/i],['a13',/n/i],['b01',/[gh]/i]]){
    const level=getLevel(id),generator=new ReadingGenerator({levelId:id,practiceMode:'mixed',random:randomSource(812)});
    const tasks=Array.from({length:450},()=>generator.next(3));
    const words=tasks.filter(task=>task.isWord),parts=tasks.filter(task=>!task.isWord).flatMap(task=>task.syllables);
    const bank=availableWords(id,level.syllables,3);
    const baseWords=bank.filter(word=>focus.test(word.text)).length/bank.length;
    const baseParts=level.syllables.filter(part=>focus.test(part)).length/level.syllables.length;
    assert.ok(words.filter(word=>focus.test(word.text)).length/words.length>baseWords+0.15,`${id}: neue Wörter zu selten`);
    assert.ok(parts.filter(part=>focus.test(part)).length/parts.length>baseParts+0.15,`${id}: neue Silben zu selten`);
    assert.ok(words.some(word=>!focus.test(word.text)));
    assert.ok(parts.some(part=>!focus.test(part)));
  }
  const syllables=['ma','mi','am'];
  const reduced=new ReadingGenerator({levelId:'a08',syllables,random:randomSource()});
  for(let i=0;i<30;i++)assert.ok(reduced.next(3).syllables.every(part=>syllables.includes(part.toLowerCase())));
});

test('Ei und ie entstehen vor ihrem Kapitel auch nicht über Silbengrenzen oder über Ersatzbausteine',()=>{
  for(const level of LEVELS.filter(level=>level.number&&level.number<16)){
    for(const random of [randomSource(level.number),()=>0.1,()=>0.75]){
      const generator=new ReadingGenerator({levelId:level.id,random});
      for(let i=0;i<24;i++)assert.ok(!/ei|ie/i.test(generator.next(5).text),`${level.id}: zu frühes ei/ie`);
    }
  }
  const noEi=getLevel('a16').syllables.filter(part=>!part.includes('ei'));
  const without=new ReadingGenerator({levelId:'a16',syllables:noEi,random:randomSource()});
  for(let i=0;i<60;i++)assert.ok(!/ei/i.test(without.next(5).text));
  assert.ok(!availableWords('a19').some(word=>word.text==='Ferien'));
  assert.ok(availableWords('b02').some(word=>word.text==='Ferien'));
  for(const [id,syllables,text] of [['a16',['ei'],'Ei'],['b02',['bie','ne'],'Biene']]){
    const generator=new ReadingGenerator({levelId:id,syllables,random:randomSource()});
    assert.ok(Array.from({length:12},()=>generator.next(2)).some(task=>task.text===text));
  }
});

test('in jeder laufenden Vierergruppe steht ab Stufe 4 ein echtes Wort, auch bei maximal fünf Silben', () => {
  for (const level of LEVELS.filter(level => level.number >= 4)) {
    for (let maximum = 1; maximum <= 5; maximum++) {
      const generator = new ReadingGenerator({levelId: level.id, random: randomSource(level.number * 123 + maximum)});
      const displayed = Array.from({length: 120}, () => generator.next(maximum));
      for (let start = 0; start <= displayed.length - 4; start++) {
        assert.ok(displayed.slice(start, start + 4).some(chain => chain.isWord),
          `Stufe ${level.number}, Maximum ${maximum}, Aufgabe ${start + 1}`);
      }
      for (let start = 0; start <= displayed.length - wordInterval(level.id); start++) {
        assert.ok(displayed.slice(start, start + wordInterval(level.id)).some(chain => chain.isWord));
      }
      for (const chain of displayed) {
        assert.ok(chain.count <= maximum);
        assert.ok(!/mm/i.test(chain.text), `${level.id}: ${chain.text}`);
        assert.ok(chain.syllables.every(part => level.syllables.includes(part.toLowerCase())), `${level.id}: ungewählte Silbe in ${chain.text}`);
        assert.equal(chain.text.toLowerCase(), chain.syllables.join('').toLowerCase());
        if (chain.isWord) {
          assert.ok(availableWords(level.id, level.syllables, maximum).some(word => word.text === chain.text));
        } else {
          const cap=practicePlan(level.id,maximum).chainMaximum;
          assert.ok(chain.count >= Math.max(1,cap-1)&&chain.count<=cap);
          assert.ok(chain.syllables.every(part => level.syllables.includes(part)));
        }
      }
    }
  }
});

test('fünf bleibt eine Höchstzahl: kurze Wörter haben Vorrang, lange echte Wörter bleiben möglich', () => {
  const early = new ReadingGenerator({levelId: 'a04', random: () => 0});
  const chains = Array.from({length: 4}, () => early.next(5));
  assert.ok(chains[3].isWord);
  assert.ok(chains[3].count <= 2);
  assert.ok(!/^(Mama){2,}/.test(chains[3].text));
  for (const id of ['a13', 'b01', 'b12', 'b21']) {
    const generator = new ReadingGenerator({levelId: id, random: () => 0.4});
    const draws=Array.from({length:250},()=>generator.next(5)).filter(task=>task.isWord);
    assert.ok(draws.filter(word=>word.count<=3).length/draws.length>=0.8,`${id}: zu viele lange Wörter`);
  }
  const syllables = ['feu', 'er', 'wehr', 'au', 'to'];
  const selected = new ReadingGenerator({levelId: 'b21', syllables, random: randomSource(21)});
  const five = Array.from({length:200},()=>selected.next(5)).find(word=>word.text==='Feuerwehrauto');
  assert.ok(five,'Ein langes freigegebenes Wort bleibt gelegentlich möglich.');
  assert.equal(five.text, 'Feuerwehrauto');assert.equal(five.count, 5);
  assert.ok(five.syllables.every(part => syllables.includes(part.toLowerCase())));
});

test('Mumm aus den Screenshots ist weder bei kompletter Stufe 4 noch bei mu allein zulässig', () => {
  assert.ok(!WORDS.some(word => word.text === 'Mumm'));
  assert.deepEqual(availableWords('a04', ['mu'], 1), []);
  assert.equal(new ReadingGenerator({levelId:'a04',syllables:['mu']}).next(1).text.toLowerCase(),'mu');
  assert.throws(()=>new ReadingGenerator({levelId:'a04',syllables:['mu'],practiceMode:'words'}).next(1),/kein passendes echtes Wort/);
  assert.deepEqual(new Set(availableWords('a04', undefined, 1).map(word => word.text)), new Set(['um', 'im', 'am']));
  for (const level of LEVELS) for (const word of availableWords(level.id)) {
    assert.ok(!/mm/i.test(word.text));
    assert.ok(word.syllables.every(part => level.syllables.includes(part.toLowerCase())));
  }
  assert.ok(!availableWords('b21', ['mu', 'um']).some(word => word.text === 'Mumm'));
  assert.ok(!availableWords('a05', ['em', 'ma']).some(word => /mm/i.test(word.text)));
});

test('vollständige Kapitel bieten echte Wortendsilben an; eigene Abwahlen bleiben verbindlich', () => {
  assert.ok(!availableWords('a04').some(word => word.text === 'Mumm'));
  assert.ok(availableWords('a09').some(word => word.text === 'Material'));
  assert.ok(availableWords('a13').some(word => word.text === 'Wassermelone'));
  assert.ok(!availableWords('a09', ['ma','te','ri']).some(word => word.text === 'Material'));
  const noSer=getLevel('a13').syllables.filter(part=>part!=='ser');
  assert.ok(!availableWords('a13',noSer).some(word => word.text === 'Wassermelone'));
  const generator = new ReadingGenerator({levelId: 'a13', random: () => 0});
  const first = generator.drawWord(5);assert.ok(first.count>=1&&first.count<=5);
  generator.recentWords = [first.text];generator.previousText = 'mamamama';
  const next = generator.drawWord(5);assert.notEqual(next.text, first.text);
  assert.ok(next.syllables.every(part => getLevel('a13').syllables.includes(part.toLowerCase())));
});

test('jedes Kapitel von Teil A enthält alle freigegebenen Wörter; Listen bleiben bei gleicher Höchstzahl geschachtelt',()=>{
 const chapters=LEVELS.filter(level=>level.part==='A');
 assert.equal(chapters.length,19);
 for(let maximum=1;maximum<=5;maximum++){
  let previous=new Set();
  for(const level of chapters){
   const words=availableWords(level.id,level.syllables,maximum);
   const texts=new Set(words.map(word=>word.text));
   for(const text of previous)assert.ok(texts.has(text),`${level.title}: ${text} verloren`);
   for(const word of words){
    assert.ok(hasLearnedUnits(word,new Set(level.units))||isWholeWordBlock(word,level.wholeWordBlocks),`${level.title}: ${word.text} noch nicht lesbar`);
    assert.ok(word.count<=maximum);
   }
   if(level.number>=7)assert.deepEqual(texts,new Set(WORDS.filter(word=>word.firstLevel<=level.number&&word.count<=maximum).map(word=>word.text)));
   previous=texts;
  }
 }
 for(const [id,text] of [['a07','mal'],['a08','mit'],['a11','wir'],['a13','Wassermelone'],['a18','Ball'],['a19','Schaufel']]){
  const word=availableWords(id).find(word=>word.text===text);assert.ok(word,`${id}: ${text}`);
  for(const part of word.syllables){
   const reduced=getLevel(id).syllables.filter(s=>s!==part.toLowerCase());
   assert.ok(!availableWords(id,reduced).some(w=>w.text===text),`${text}: Abwahl ${part} ignoriert`);
  }
 }
 assert.deepEqual(getLevel('a14').syllables,getLevel('a15').syllables);
 assert.ok(!getLevel('a19').syllables.some(part=>part.includes('ng')||part.includes('ch')&&!part.includes('sch')));
});

test('neue Namen mit einzelnen Vokalen erhalten tatsächliche Silben für Zähler und Farbhilfe',()=>{
 for(const [text,parts] of [['Matteo',['Mat','te','o']],['Maria',['Ma','ri','a']],['Lia',['Li','a']],['Emilia',['E','mi','li','a']]]){
  assert.deepEqual(WORDS.find(word=>word.text===text)?.syllables,parts);
 }
});

test('Nomen und Namen bleiben groß, Verben und Adjektive klein, auch bei Zufallstreffern', () => {
  const mama = new ReadingGenerator({levelId: 'a04', syllables: ['ma'], random: () => 0.8});
  const word = mama.next(2);
  assert.equal(word.text, 'Mama');
  assert.equal(word.isWord, true);
  const next = mama.next(2);
  assert.notEqual(next.text, word.text);
  assert.notEqual(next.text, 'mama');
  assert.equal(next.count, 1);
  const lila = new ReadingGenerator({levelId: 'a07', syllables: ['li', 'la'], random: randomSource()});
  const readings = Array.from({length: 60}, () => lila.next(2));
  assert.ok(readings.some(chain => chain.text === 'lila' && chain.isWord));
  for (const chain of readings.filter(chain => chain.isWord)) {
    assert.equal(chain.text, WORDS.find(w => w.text.toLowerCase() === chain.text.toLowerCase()).text);
  }
});

test('eigene Silbenauswahl fügt weder unbekannte Silben noch abgewählte Lautverbindungen hinzu', () => {
  assert.ok(availableWords('a04', ['ma']).some(word => word.text === 'Mama'));
  assert.ok(!availableWords('a04', ['ma']).some(word => word.text === 'Omi'));
  assert.deepEqual(availableWords('a04', ['i']), []);
  assert.ok(new ReadingGenerator({levelId:'a04',syllables:['i']}).next(5).syllables.every(part=>part==='i'));
  assert.equal(new ReadingGenerator({levelId:'a04',syllables:['ma']}).next(1).text.toLowerCase(),'ma');
  const withoutNg = getLevel('b10').syllables.filter(part => !part.includes('ng') && !part.includes('nk'));
  assert.ok(!availableWords('b10', withoutNg).some(word => ['danke', 'Bank', 'singen'].includes(word.text)));
  const generator = new ReadingGenerator({levelId: 'a04', syllables: ['ma'], random: randomSource()});
  for (const chain of Array.from({length: 50}, () => generator.next(5))) {
    assert.ok(chain.isWord ? chain.text === 'Mama' : chain.syllables.every(part => part === 'ma'));
  }
});

test('die Automatik steigt sinnvoll, echte Wörter sind früher wählbar und Silbenmix bleibt auch in Teil B möglich',()=>{
  for(const [id,window,minimum] of [['a04',2,1],['a08',3,2],['a13',5,4],['b01',1,1]]){
    const g=new ReadingGenerator({levelId:id,random:randomSource(59)});
    const tasks=Array.from({length:100},()=>g.next(5));
    for(let i=0;i<=tasks.length-window;i++)assert.ok(tasks.slice(i,i+window).filter(t=>t.isWord).length>=minimum,id);
    assert.ok(tasks.every(t=>t.isWord||t.count<=(getLevel(id).number<8?2:3)));
  }
  const words=new ReadingGenerator({levelId:'a08',practiceMode:'words',random:randomSource()});
  assert.ok(Array.from({length:60},()=>words.next(5)).every(t=>t.isWord));
  const mixed=new ReadingGenerator({levelId:'b01',practiceMode:'mixed',random:randomSource()});
  const mix=Array.from({length:80},()=>mixed.next(5));
  assert.ok(mix.some(t=>!t.isWord));assert.ok(mix.filter(t=>t.isWord).length>=64);
  assert.equal(normalizePracticeMode('ungültig'),'auto');
});

test('kurze echte Wörter behalten den aktuellen Kapitel-Schwerpunkt auch in reinen Wortübungen',()=>{
  for(const [id,focus] of [['a08',/t/i],['a13',/n/i],['b01',/[gh]/i]]){
    const pool=availableWords(id),g=new ReadingGenerator({levelId:id,practiceMode:'words',random:randomSource(42)});
    const tasks=Array.from({length:400},()=>g.next(5));
    const base=pool.filter(word=>focus.test(word.text)).length/pool.length;
    assert.ok(tasks.filter(word=>focus.test(word.text)).length/tasks.length>base+0.15,id);
    assert.ok(tasks.some(word=>!focus.test(word.text)),`${id}: frühere Inhalte fehlen`);
    assert.ok(tasks.filter(word=>word.count<=3).length/tasks.length>0.8,id);
  }
});

test('Zufallstreffer werden als ganze Wörter erkannt, korrekt geschrieben und nie mit abgewählten Wortgrenzen getarnt',()=>{
  for(const [id,parts,text] of [['a07',['mo','le'],'Mole'],['a07',['mu','li'],'Muli'],['a10',['mu','se'],'Muse'],['a10',['o','a','se'],'Oase'],['a07',['li','la'],'lila']]){
    const generator=new ReadingGenerator({levelId:id,syllables:parts,random:randomSource(8)});
    const tasks=Array.from({length:140},()=>generator.next(3));
    assert.ok(tasks.some(task=>task.text===text));
    for(const task of tasks)if(task.text.toLowerCase()===text.toLowerCase()){
      assert.equal(task.text,text);assert.equal(task.isWord,true);
      assert.deepEqual(task.syllables,WORDS.find(word=>word.text===text).syllables);
    }
  }
  const unreviewed=new ReadingGenerator({levelId:'a07',syllables:['ma','li'],random:randomSource()});
  for(let i=0;i<60;i++)assert.notEqual(unreviewed.next(5).text.toLowerCase(),'mali');
  const limited=new ReadingGenerator({levelId:'a08',syllables:['tom','a','te'],random:randomSource(99)});
  for(let i=0;i<200;i++){
    const task=limited.next(3);assert.notEqual(task.text.toLowerCase(),'tomate');
    assert.ok(task.syllables.every(part=>['tom','a','te'].includes(part.toLowerCase())));
  }
});

test('neue Sitzungen setzen die Wortfolge zurück; konstante Zufallsquellen enden und Schreibweisen bleiben korrekt', () => {
  for (const random of [() => 0, () => 0.99999]) {
    for (const level of ['a04', 'a10', 'b21']) {
      const generator = new ReadingGenerator({levelId: level, random});
      const words = Array.from({length: 24}, () => generator.next(5));
      assert.ok(words.slice(0, 4).some(word => word.isWord));
      const restart = new ReadingGenerator({levelId: level, random});
      assert.equal(restart.sinceWord, 0);
      assert.equal(restart.previousText, '');
    }
  }
  for (const random of [() => 1, () => -1, () => NaN, () => '0.5']) {
    assert.throws(() => new ReadingGenerator({levelId: 'a04', random}).drawWord(5), RangeError);
  }
});

test('alle echten Wörter bleiben in beiden Schreibschriften vollständig und richtig eingefärbt', () => {
  for (const model of ['la', 'va']) {
    for (const word of WORDS) {
      const run = layoutSchoolChain(word, model, true);
      assert.equal(run.glyphs.map(glyph => glyph.character).join(''), word.text);
      const letters = run.glyphs.flatMap(glyph => [...glyph.character].map(character => ({character, syllable: glyph.syllable})));
      const boundaries = word.syllables.map(part => part.length);
      let offset = 0;
      for (let index = 0; index < boundaries.length; index++) {
        for (const glyph of letters.slice(offset, offset + boundaries[index])) assert.equal(glyph.syllable, index);
        offset += boundaries[index];
      }
      assert.ok(run.width > 0 && Number.isFinite(run.width));
    }
  }
});
