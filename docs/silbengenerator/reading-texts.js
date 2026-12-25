import {getLevel} from './curriculum.js';
import {ReadingGenerator,availableWords} from './reading-generator.js';
import {validateMaxSyllables,normalizeSyllableWeights,syllableWeight} from './generator.js';
import {readingUnits} from './reading-units.js';

const MATERIALS=new Set(['auto','words','mixed','sentences','stories']);
export const PICTURES=Object.freeze({house:'Haus',ball:'Ball',cat:'Katze',sun:'Sonne',tree:'Baum'});
export function normalizeReadingMaterial(value){return MATERIALS.has(value)?value:'auto';}

// Original, curated text; no chapter texts from a workbook are reproduced.
// Braces name a concrete noun that can be pictured before its chapter. A noun
// already introduced by the chapter must obey the same selection/word limit.
export const TEXT_SENTENCES=Object.freeze([
  {id:'mama-male',level:'a07',text:'Mama, male!'},
  {id:'mimi-haus',level:'a07',text:'Mimi ist im {house}.'},
  {id:'oma-baum',level:'a07',text:'Oma ist am {tree}.'},
  {id:'mimi-lila',level:'a07',text:'Mimi ist lila.'},
  {id:'milo-lila',level:'a07',text:'Milo ist lila.'},
  {id:'oma-male',level:'a07',text:'Oma, male!'},
  {id:'emil-male',level:'a07',text:'Emil, male!'},
  {id:'lola-male',level:'a07',text:'Lola, male!'},
  {id:'mama-mal',level:'a07',text:'Mama, mal!'},
  {id:'mama-timo-malen',level:'a08',text:'Mama malt mit Timo.'},
  {id:'melone-essen',level:'a13',text:'Mama und Lena essen Melone.'},
  {id:'tomaten-essen',level:'a13',text:'Lena und Sina essen Tomaten.'},
  {id:'wassermelone-teilen',level:'a16',text:'Mama teilt eine Wassermelone.'},
  {id:'katzenbild',level:'a16',text:'Lena malt eine {cat}.'},
  {id:'tom-katze',level:'b02',text:'Tom malt die {cat}.'},
  {id:'kinderbuecher',level:'b05',text:'Lena und Mama lesen Kinderbücher.'},
].map(Object.freeze));

export const TEXT_STORIES=Object.freeze([
  {id:'mama-timo',level:'a08',title:'Mama malt',cards:[
    'Mama malt.','Timo malt mit.','Mama malt Timo.','Timo malt Mama.']},
  {id:'oma-mimi',level:'a08',title:'Oma malt',cards:[
    'Oma malt.','Mimi malt mit.','Oma malt Mimi.','Mimi malt Oma.']},
  {id:'tim-tom',level:'a08',title:'Tim malt',cards:[
    'Tom malt.','Tim malt mit.','Tom malt Tim.','Tim malt Tom.']},
  {id:'matteo',level:'a08',title:'Matteo malt',cards:[
    'Matteo malt.','Timo malt mit Matteo.','Matteo malt Mama.','Mama malt mit Matteo.']},
  {id:'rot-lila',level:'a09',title:'Rot / lila',cards:[
    'Mama malt rot.','Timo malt lila.','Mimi malt mit.','Mimi malt Mama.']},
  {id:'salat',level:'a10',title:'Salat',cards:[
    'Susi isst Salat.','Oma isst Salat.','Susi ist satt.','Oma ist satt.']},
  {id:'am-wasser',level:'a11',title:'Am Wasser',cards:[
    'Willi ist am Wasser.','Mama ist am Wasser.','Willi malt.','Mama malt mit Willi.']},
  {id:'rad',level:'a12',title:'Das Rad',cards:[
    'Da ist das Rad.','Das Rad ist alt.','Dora malt das Rad.','Dora malt das Rad rot.']},
  {id:'namen',level:'a13',title:'Namen',cards:[
    'Lena lernt Namen.','Lena nennt Mama.','Lena nennt Timo.','Mama nennt Lena.']},
  {id:'lesen',level:'a13',title:'Lesen',cards:[
    'Wir lernen lesen.','Lena lernt lesen.','Sina lernt lesen.','Nun lesen wir.']},
  {id:'anna-am-see',level:'a13',title:'Anna am See',cards:[
    'Anna ist am See.','Anna watet im See.','Nun ist Anna nass.','Lena wartet am See.']},
  {id:'am-see',level:'a13',title:'Am See',cards:[
    'Lena und Sina malen am See.','Lena malt den See.','Sina malt den Rasen.','Lena und Sina lernen malen.']},
  {id:'schule',level:'a14',title:'In der Schule',cards:[
    'Lena ist in der Schule.','Mama ist an der Tür.','Lena lernt lesen.','Mama wartet an der Tür.']},
  {id:'muesli',level:'a14',title:'Müsli',cards:[
    'Mama und Lena essen Müsli.','Lena isst Müsli.','Mama isst mit.','Lena ist satt.']},
  {id:'eis-teilen',level:'a16',title:'Eis teilen',cards:[
    'Lena und Timo essen Eis.','Lena teilt ein Eis mit Timo.','Timo teilt ein Eis mit Mama.',
    'Mama isst mit.','Lena ist satt.','Timo ist satt.']},
  {id:'ei-im-nest',level:'a16',title:'Ein Ei',cards:[
    'Ein Ei ist im Nest.','Lena nennt es ein Ei.','Mama malt das Ei.','Lena malt ein Nest.']},
  {id:'melone-teilen',level:'a16',title:'Melone teilen',cards:[
    'Mama teilt eine Melone.','Lena isst Melone.','Timo isst Wassermelone.','Mama und Lena essen Melonensalat.']},
  {id:'kamel',level:'a17',title:'Ein Kamel',cards:[
    'Karin ist im Tal.','Ein Kamel ist im Tal.','Karin reitet ein Kamel.','Nun ist Karin müde.']},
  {id:'kiste',level:'a17',title:'Eine Kiste',cards:[
    'Eine Kiste ist im Keller.','Kira klettert in den Keller.','In der Kiste ist ein Kissen.','Kira: Das Kissen ist meins.']},
  {id:'schokolade',level:'a17',title:'Schokolade',cards:[
    'Kira und Kim essen Schokolade.','Kim isst Schokoladeneis.','Kira isst Karamelleis.','Kira und Kim teilen ein Eis.']},
  {id:'beet',level:'a18',title:'Am Beet',cards:[
    'Bibi ist am Beet.','Bibi sät im Beet.','Bibi malt eine Blume.','Das Bild ist lila.']},
  {id:'brot',level:'a18',title:'Brot teilen',cards:[
    'Ben und Bibi essen Brot.','Ben teilt ein Brot.','Bibi isst mit Ben.','Bibi ist satt.']},
  {id:'am-bett',level:'a18',title:'Am Bett',cards:[
    'Lena ist im Bett.','Mama ist am Bett.','Mama und Lena lesen.','Mama ist leise.','Lena ist müde.']},
  {id:'baum',level:'a19',title:'Am Baum',cards:[
    'Lena und Timo laufen.','Timo ist am Baum.','Lena findet ein Blatt.','Lena und Timo schauen auf das Blatt.']},
  {id:'rotes-auto',level:'a19',title:'Das Auto',cards:[
    'Ein Auto ist am {house}.','Das Auto ist rot.','Flora malt das Auto.','Mama malt mit Flora.']},
  {id:'garten',level:'b01',title:'Im Garten',cards:[
    'Lena ist im Garten.','Mama ist im Garten.','Lena findet eine Blume.','Mama malt eine Blume.']},
  {id:'hund',level:'b01',title:'Der Hund',cards:[
    'Ein Hund ist am Haus.','Der Hund ist nass.','Lena ist mit dem Hund am Haus.','Lena malt den Hund.']},
  {id:'biene',level:'b02',title:'Auf der Wiese',cards:[
    'Eine Biene ist auf der Wiese.','Die Biene ist leise.','Lena malt die Biene.','Mama malt die Wiese.']},
  {id:'lila-bild',level:'b02',title:'Ein Bild',cards:[
    'Tom malt im Garten.','Mama malt mit Tom.','Tom malt die {cat}.','Das Bild ist lila.']},
  {id:'papier',level:'b03',title:'Papier',cards:[
    'Papa faltet Papier.','Lena faltet mit.','Lena malt eine Blume auf Papier.','Papa malt mit Lena.']},
  {id:'apfel',level:'b03',title:'Ein Apfel',cards:[
    'Opa teilt einen Apfel.','Lena isst einen Teil.','Opa isst mit Lena.','Lena ist satt.']},
  {id:'buch',level:'b05',title:'Ein Buch',cards:[
    'Lena und Mama lesen ein Buch.','Im Buch ist ein Hase.','Der Hase ist im Garten.',
    'Lena und Mama suchen den Hasen.','Da ist der Hase.','Lena und Mama lachen.']},
  {id:'steine',level:'b07',title:'Steine',cards:[
    'Lena und Timo finden Steine.','Ein Stein ist rund.','Lena malt einen Stern auf den Stein.','Timo malt mit Lena.']},
  {id:'spinne',level:'b07',title:'Eine Spinne',cards:[
    'Lena findet eine Spinne.','Die Spinne ist im Garten.','Lena malt die Spinne.','Mama malt mit Lena.']},
  {id:'stift-stern',level:'b07',title:'Ein Stift',cards:[
    'Lena findet einen Stift.','Der Stift ist rot.','Lena malt einen Stern.','Der Stern ist rot.']},
  {id:'zoo',level:'b08',title:'Im Zoo',cards:[
    'Lena ist mit Mama im Zoo.','Im Zoo ist ein Zebra.','Das Zebra ist leise.','Lena malt das Zebra.']},
  {id:'ring',level:'b10',title:'Ein Ring',cards:[
    'Ein Ring ist im Sand.','Lena und Mama suchen den Ring.','Lena findet den Ring.','Lena und Mama singen.']},
  {id:'jojo',level:'b11',title:'Ein Jojo',cards:[
    'Jonas ist im Garten.','Jonas findet eine Jacke.','Ein Jojo ist in der Jacke.',
    'Das Jojo ist rot.','Jonas und Jana spielen mit dem Jojo.','Jonas und Jana lachen.']},
  {id:'eule',level:'b12',title:'Eine Eule',cards:[
    'Eine Eule ist im Baum.','Lena und Mama schauen auf die Eule.','Die Eule ist leise.','Lena malt die Eule.']},
  {id:'feuerwehrauto',level:'b12',title:'Ein Feuerwehrauto',cards:[
    'Jonas malt ein Feuerwehrauto.','Das Feuerwehrauto ist rot.','Jana malt eine Feuerwehr.','Jonas und Jana malen im Haus.']},
  {id:'vogel',level:'b13',title:'Ein Vogel',cards:[
    'Ein Vogel ist im Baum.','Lena und Vater schauen auf den Vogel.','Vater malt den Vogel.','Lena malt mit dem Vater.']},
  {id:'maeuse-baeume',level:'b14',title:'Mäuse und Bäume',cards:[
    'Lena und Mama malen.','Lena malt Mäuse.','Mama malt Bäume.','Lena und Mama träumen.']},
  {id:'quelle',level:'b15',title:'An der Quelle',cards:[
    'Lena und Mama wandern.','Eine Quelle ist am Baum.','An der Quelle ist eine Blume.',
    'Lena und Mama malen die Blume.','Lena und Mama quaken.','Lena und Mama lachen.']},
  {id:'clown',level:'b16',title:'Ein Clown',cards:[
    'Ein Clown ist im Garten.','Der Clown malt ein Auto.','Lena malt mit dem Clown.','Lena und Mama lachen.']},
  {id:'max-hexe',level:'b17',title:'Max malt',cards:[
    'Max malt eine Hexe.','Die Hexe ist im Haus.','Ein Fuchs ist am Haus.','Max malt den Fuchs.']},
  {id:'hexenbuch',level:'b17',title:'Das Buch',cards:[
    'Lena und Max finden ein Buch.','Lena und Max lesen leise.','Im Buch ist eine Hexe.',
    'Die Hexe ist im Haus.','An dem Haus ist ein Fuchs.','Die Hexe malt den Fuchs.','Lena und Max lachen.']},
].map(story=>Object.freeze({...story,cards:Object.freeze(story.cards)})));

const FULL_CHAPTER=new Map();
function wholeChapter(levelId){
  if(!FULL_CHAPTER.has(levelId))FULL_CHAPTER.set(levelId,new Set(availableWords(levelId,undefined,5).map(word=>word.text.toLowerCase())));
  return FULL_CHAPTER.get(levelId);
}
function plainText(tokens){
  return tokens.reduce((text,token)=>text+(token.kind==='punctuation'?'':text?' ':'')+
    (token.kind==='picture'?token.label:token.text),'');
}
function compile(text,words,chapterWords){
  const parts=text.match(/\{[a-z]+\}|[A-Za-zÄÖÜäöüß]+|[.,!?:;]/gu)||[];
  if(parts.join('')!==text.replace(/\s/gu,''))throw new Error('Ungültiger kuratierter Lesetext.');
  const tokens=[];
  for(const part of parts){
    if(/^[.,!?:;]$/.test(part)){tokens.push({kind:'punctuation',text:part});continue;}
    const picture=part.startsWith('{')?part.slice(1,-1):null;
    const label=picture?PICTURES[picture]:part;
    if(!label)throw new Error('Unbekanntes Lesebild.');
    const word=words.get(label.toLowerCase());
    if(word){tokens.push({kind:'word',text:label,syllables:[...word.syllables],count:word.count});continue;}
    // Images do not bypass a deselected syllable or the per-word maximum.
    if(!picture||chapterWords.has(label.toLowerCase()))return null;
    tokens.push({kind:'picture',id:picture,label});
  }
  const printed=tokens.filter(token=>token.kind==='word');
  const syllables=printed.flatMap(token=>token.syllables);
  if(!printed.length||printed.length>12||syllables.length>40||tokens.filter(token=>token.kind==='picture').length>1)return null;
  return {kind:'sentence',text:plainText(tokens),tokens,syllables,count:syllables.length,isWord:false,story:null};
}
function pools(levelId,syllables,maximum){
  validateMaxSyllables(maximum);
  const level=getLevel(levelId),words=availableWords(level.id,syllables,maximum);
  const byText=new Map(words.map(word=>[word.text.toLowerCase(),word])),full=wholeChapter(level.id);
  const cards=[],stories=[];
  for(const item of TEXT_SENTENCES){
    if(getLevel(item.level).number>level.number)continue;
    const card=compile(item.text,byText,full);if(card)cards.push({...card,introduced:getLevel(item.level).number});
  }
  for(const item of TEXT_STORIES){
    const introduced=getLevel(item.level).number;if(introduced>level.number)continue;
    const compiled=item.cards.map(text=>compile(text,byText,full));
    for(const card of compiled)if(card)cards.push({...card,introduced});
    if(compiled.every(Boolean)&&compiled.flatMap(card=>card.tokens).filter(token=>token.kind==='picture').length<=1){
      stories.push({...item,introduced,cards:compiled});
    }
  }
  const unique=new Map();
  for(const card of cards){
    const key=JSON.stringify(card.tokens),previous=unique.get(key);
    if(!previous||card.introduced<previous.introduced)unique.set(key,card);
  }
  return {sentences:[...unique.values()],stories,words};
}

export function textAvailability(levelId,syllables=getLevel(levelId).syllables,maximum=5){
  const available=pools(levelId,syllables,maximum);
  return {sentences:available.sentences.length,stories:available.stories.length,
    firstSentenceLevelId:'a07',firstStoryLevelId:'a08',levelNumber:getLevel(levelId).number,maximum};
}

function randomValue(random){
  const value=random();
  if(!Number.isFinite(value)||value<0||value>=1)throw new RangeError('Die Zufallsquelle muss einen Wert von 0 bis kleiner als 1 liefern.');
  return value;
}
const AUTO_EARLY=['word','word','word','sentence','word','word','word','story'];
function materialPlan(number){
  if(number<8)return ['word','word','sentence','word'];
  if(number<13)return AUTO_EARLY;
  if(number<16)return ['word','sentence','word','story','sentence','word'];
  if(number<20)return ['sentence','word','story','sentence','sentence','word','story'];
  return ['story','sentence','word','story','sentence'];
}
function freshCard(card,story=null){
  const {introduced,...result}=card;
  return {...result,kind:story?'story':'sentence',story,
    syllables:[...card.syllables],tokens:card.tokens.map(token=>token.kind==='word'?{...token,syllables:[...token.syllables]}:{...token})};
}

export class TextReadingGenerator{
  constructor({levelId='previous',syllables=getLevel(levelId).syllables,practiceMode='auto',random=Math.random,syllableWeights={}}={}){
    if(typeof random!=='function')throw new TypeError('Die Zufallsquelle muss eine Funktion sein.');
    const level=getLevel(levelId);
    this.levelId=level.id;this.syllables=[...syllables];this.practiceMode=normalizeReadingMaterial(practiceMode);this.random=random;
    this.focusUnits=new Set(level.focusUnits||[]);this.cache=new Map();this.materialIndex=0;
    this.activeStory=null;this.previousText='';this.recentTexts=[];this.recentStories=[];this.lastWasStory=false;
    this.cardsSincePicture=7;
    const mode=['words','mixed'].includes(this.practiceMode)?this.practiceMode:
      level.number>=7||['sentences','stories'].includes(this.practiceMode)?'words':'auto';
    this.readingGenerator=new ReadingGenerator({levelId,syllables,practiceMode:mode,random,syllableWeights});
    this.chainFallback=null;
  }
  get syllableWeights(){return this.readingGenerator.syllableWeights;}
  set syllableWeights(value){
    const weights=normalizeSyllableWeights(value);this.readingGenerator.syllableWeights=weights;
    if(this.chainFallback)this.chainFallback.syllableWeights=weights;
  }
  available(maximum){
    validateMaxSyllables(maximum);
    if(!this.cache.has(maximum))this.cache.set(maximum,pools(this.levelId,this.syllables,maximum));
    return this.cache.get(maximum);
  }
  choose(items,isStory=false){
    if(!items.length)return null;
    const pictured=item=>(isStory?item.cards:[item]).some(card=>card.tokens.some(token=>token.kind==='picture'));
    let pool=items.filter(item=>(isStory?item.cards[0].text:item.text)!==this.previousText&&
      (this.cardsSincePicture>=7||!pictured(item)));
    if(!pool.length)return null;
    if(isStory){
      const different=pool.filter(item=>item.id!==this.recentStories.at(-1));
      if(different.length)pool=different;
      else if(this.lastWasStory)return null;
    }
    const parts=item=>isStory?item.cards.flatMap(card=>card.syllables):item.syllables;
    const focused=pool.filter(item=>parts(item).some(part=>readingUnits(part).some(unit=>this.focusUnits.has(unit))));
    if(focused.length&&randomValue(this.random)<0.7)pool=focused;
    // Current chapter practice takes priority over broad old-story freshness.
    // Recency still rotates within that chosen pool and immediate repeats above
    // remain excluded, even when only a few focused stories exist.
    const recent=new Set(isStory?this.recentStories:this.recentTexts);
    const fresh=pool.filter(item=>!recent.has(isStory?item.id:item.text));if(fresh.length)pool=fresh;
    const weights=pool.map(item=>{
      const syllables=parts(item),adaptive=syllables.reduce((sum,part)=>sum+syllableWeight(part,this.syllableWeights),0)/syllables.length;
      return adaptive*(1+0.12*Math.max(0,item.introduced-getLevel(this.levelId).number+5));
    });
    let value=randomValue(this.random)*weights.reduce((sum,weight)=>sum+weight,0);
    for(let index=0;index<pool.length;index++){value-=weights[index];if(value<0)return pool[index];}
    return pool.at(-1);
  }
  remember(card){
    this.cardsSincePicture=card.tokens?.some(token=>token.kind==='picture')?0:Math.min(7,this.cardsSincePicture+1);
    this.lastWasStory=card.kind==='story';
    this.previousText=card.text;this.recentTexts=[...this.recentTexts.filter(text=>text!==card.text),card.text].slice(-4);return card;
  }
  fallback(maximum,available){
    if(available.words.length||['words','mixed'].includes(this.practiceMode)||getLevel(this.levelId).number>=20){
      return this.remember(this.readingGenerator.next(maximum));
    }
    if(!this.chainFallback)this.chainFallback=new ReadingGenerator({levelId:this.levelId,syllables:this.syllables,
      practiceMode:'auto',random:this.random,syllableWeights:this.syllableWeights});
    return this.remember(this.chainFallback.next(maximum));
  }
  storyCard(){
    const active=this.activeStory,card=active.story.cards[active.index];active.index++;
    const result=freshCard(card,{id:active.story.id,title:active.story.title,index:active.index,total:active.story.cards.length});
    if(active.index===active.story.cards.length)this.activeStory=null;
    return this.remember(result);
  }
  next(maximum){
    validateMaxSyllables(maximum);
    if(['words','mixed'].includes(this.practiceMode)||getLevel(this.levelId).number<7&&this.practiceMode==='auto'){
      return this.remember(this.readingGenerator.next(maximum));
    }
    const available=this.available(maximum);
    if(this.activeStory&&this.activeStory.maximum!==maximum)this.activeStory=null;
    if(this.activeStory)return this.storyCard();
    const plan=materialPlan(getLevel(this.levelId).number);
    const material=this.practiceMode==='auto'?plan[this.materialIndex++%plan.length]:this.practiceMode;
    if(material==='story'||material==='stories'){
      const story=this.choose(available.stories,true);
      if(story){this.recentStories=[...this.recentStories.filter(id=>id!==story.id),story.id].slice(-3);
        this.activeStory={story,index:0,maximum};return this.storyCard();}
    }
    if(material==='sentence'||material==='sentences'||material==='story'&&this.practiceMode==='auto'){
      const card=this.choose(available.sentences);if(card)return this.remember(freshCard(card));
    }
    return this.fallback(maximum,available);
  }
}
