import { layoutSchoolChain } from './school-script.js';

let drawingId = 0;
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** Keep the exact text, case, connected forms and ownership of every colored stroke. */
export function renderChain(element, chain, alternateColors = false, readingFont = 'print') {
  const handwriting = readingFont === 'la' || readingFont === 'va';
  element.classList.toggle('school-script-run', handwriting);
  element.classList.toggle('alternating-syllables', alternateColors && !handwriting);
  if (handwriting) {
    const run = layoutSchoolChain(chain, readingFont, alternateColors);
    const document = element.ownerDocument;
    const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
    svg.setAttribute('class', 'school-script-svg');
    svg.setAttribute('stroke', 'none');
    svg.setAttribute('viewBox', `${run.left} ${-run.top} ${run.width} ${run.height}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.style.width = `${run.width / run.unitsPerEm}em`;
    svg.style.height = `${run.height / run.unitsPerEm}em`;
    const title = document.createElementNS(SVG_NAMESPACE, 'title');
    title.textContent = chain.text;
    const guides = document.createElementNS(SVG_NAMESPACE, 'g');
    guides.setAttribute('class', 'school-script-guides');
    for (const height of run.guides) {
      const line = document.createElementNS(SVG_NAMESPACE, 'line');
      line.setAttribute('x1', String(run.left));
      line.setAttribute('x2', String(run.left + run.width));
      line.setAttribute('y1', String(-height));
      line.setAttribute('y2', String(-height));
      line.setAttribute('stroke', 'var(--ink)');
      line.setAttribute('stroke-width', '1');
      line.setAttribute('stroke-opacity', '0.16');
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      guides.append(line);
    }
    const definitions = document.createElementNS(SVG_NAMESPACE, 'defs');
    const runId = ++drawingId;
    let glyphIndex = 0;
    const group = document.createElementNS(SVG_NAMESPACE, 'g');
    group.setAttribute('transform', 'scale(1 -1)');
    for (const glyph of run.glyphs) {
      const addPath = (data, color, character, syllable, part, clip = null) => {
        const path = document.createElementNS(SVG_NAMESPACE, 'path');
        path.setAttribute('d', data);
        path.setAttribute('transform', `translate(${glyph.x} 0)`);
        path.setAttribute('fill', color);
        path.setAttribute('stroke', 'none');
        path.setAttribute('data-character', character);
        path.setAttribute('data-syllable', String(syllable));
        path.setAttribute('data-part', part);
        if (clip) path.setAttribute('clip-path', `url(#${clip})`);
        group.append(path);
      };
      // Preserve the complete contour, then recolor the second half of the shared swing.
      addPath(glyph.path, glyph.color, glyph.character, glyph.syllable, 'letter');
      if (glyph.connection) {
        const connection = glyph.connection;
        let clipId = null;
        if (connection.clipToOwnContour) {
          clipId = `school-join-${runId}-${glyphIndex}`;
          const clip = document.createElementNS(SVG_NAMESPACE, 'clipPath'); clip.setAttribute('id', clipId);
          const contour = document.createElementNS(SVG_NAMESPACE, 'path'); contour.setAttribute('d', glyph.path); contour.setAttribute('fill', '#000');
          clip.append(contour); definitions.append(clip);
        }
        addPath(connection.secondPath, connection.color, connection.character, connection.syllable, 'connection-end', clipId);
      }
      glyphIndex++;
    }
    svg.append(title, guides, group);
    if (run.native) svg.append(definitions);
    element.replaceChildren(svg);
    return;
  }
  if (!alternateColors) {
    element.textContent = chain.text;
    return;
  }
  let offset = 0;
  const parts = chain.syllables.map((syllable, index) => {
    const span = element.ownerDocument.createElement('span');
    span.className = 'chain-syllable';
    span.setAttribute('data-syllable', String(index));
    span.textContent = chain.text.slice(offset, offset + syllable.length);
    offset += syllable.length;
    return span;
  });
  element.replaceChildren(...parts);
}

const PICTURES=Object.freeze({
  house:[['path',{d:'M8 30 32 10 56 30M14 27v29h36V27M27 56V37h11v19M19 32h6v7h-6'}]],
  ball:[['circle',{cx:32,cy:32,r:24}],['path',{d:'M12 19c18 3 28 16 31 34M21 10c-3 18 10 35 33 32M9 35c17-8 30-8 46-5'}]],
  cat:[['path',{d:'m14 26 1-17 15 11h5L49 9l2 18c7 21-4 29-19 29S7 46 14 26M24 33h1M40 33h1M29 40h6l-3 4-3-4M32 44v5M9 39l13 3M7 47l15-2M43 42l13-3M43 45l15 2'}]],
  sun:[['circle',{cx:32,cy:32,r:14}],['path',{d:'M32 4v8M32 52v8M4 32h8M52 32h8M12 12l6 6M46 46l6 6M12 52l6-6M46 18l6-6'}]],
  tree:[['path',{d:'M28 39h8v20h-8z'}],['path',{d:'M18 45c-15-1-15-19-4-23-3-13 13-21 21-13 12-4 22 7 17 17 12 9 4 22-7 20z'}]]
});

/** Fixed local symbols only; picture labels never become reading syllables. */
function renderPicture(document,token){
  const shapes=PICTURES[token.id];
  if(!shapes)throw new RangeError('Unbekanntes Lesebild.');
  const picture=document.createElement('span');picture.className='reading-picture';
  picture.setAttribute('role','img');picture.setAttribute('aria-label',token.label);
  picture.setAttribute('data-picture',token.id);picture.setAttribute('title',token.label);
  const svg=document.createElementNS(SVG_NAMESPACE,'svg');
  for(const [name,value] of Object.entries({viewBox:'0 0 64 64','aria-hidden':'true',focusable:'false',fill:'none',stroke:'currentColor','stroke-width':'3','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(name,value);
  for(const [tag,attributes] of shapes){
    const shape=document.createElementNS(SVG_NAMESPACE,tag);
    for(const [name,value] of Object.entries(attributes))shape.setAttribute(name,String(value));
    svg.append(shape);
  }
  picture.append(svg);return picture;
}

/** A whole text wraps between words; school-script joins stay inside each word. */
export function renderReadingCard(element,card,alternateColors=false,readingFont='print'){
  const text=card.kind==='sentence'||card.kind==='story';
  element.classList.toggle('reading-text',text);
  if(!text){renderChain(element,card,alternateColors,readingFont);return;}
  element.classList.toggle('school-script-run',false);element.classList.toggle('alternating-syllables',false);
  const document=element.ownerDocument,units=[];
  for(const token of card.tokens){
    if(token.kind==='punctuation'){
      const mark=document.createElement('span');mark.className='reading-punctuation';mark.textContent=token.text;
      if(units.length)units.at(-1).append(mark);else units.push(mark);
      continue;
    }
    const unit=document.createElement('span');unit.className='reading-unit';
    if(token.kind==='word'){
      const word=document.createElement('span');word.className='reading-word';
      word.setAttribute('data-syllable-count',String(token.count));
      renderChain(word,token,alternateColors,readingFont);unit.append(word);
    }else if(token.kind==='picture')unit.append(renderPicture(document,token));
    else throw new RangeError('Unbekannter Lesebaustein.');
    units.push(unit);
  }
  const children=[];
  for(const unit of units){
    if(children.length){const space=document.createElement('span');space.textContent=' ';children.push(space);}
    children.push(unit);
  }
  element.replaceChildren(...children);
}
