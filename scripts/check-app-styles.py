#!/usr/bin/env python3
"""Check the actual app DOM/CSS cascade, also directly from the packaged APK.

This integration check covers inherited SVG icon styles and syllable colors.
It is a CSS cascade check, not a device or browser test.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile
import cssselect2
import tinycss2
from lxml import etree, html

ROOT = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--apk', type=Path)
parser.add_argument('--model', choices=['print','la','va'])
parser.add_argument('--css', type=Path, help='Alternate CSS for regression reproduction')
args = parser.parse_args()
with tempfile.TemporaryDirectory(prefix='silben-app-style-') as temporary:
    base = ROOT / 'docs/silbengenerator'
    if args.apk:
        base = Path(temporary) / 'silbengenerator'
        with zipfile.ZipFile(args.apk) as archive:
            for name in archive.namelist():
                if name.startswith('assets/silbengenerator/') and not name.endswith('/'):
                    target = Path(temporary) / name.removeprefix('assets/')
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(archive.read(name))
        (Path(temporary) / 'package.json').write_text('{"type":"module"}')
    code = r'''
import { pathToFileURL } from 'node:url';
const { renderChain } = await import(pathToFileURL(process.argv[1]).href);
function node(tag='span') {
 const classes = new Set();
 const n = {tag,attributes:{},style:{},children:[],value:'',
  classList:{toggle(c,on){on?classes.add(c):classes.delete(c);}},
  setAttribute(k,v){this.attributes[k]=v;},append(...c){this.children.push(...c);},
  replaceChildren(...c){this.children=c;this.value='';},
  set textContent(t){this.children=[];this.value=t;},
  toJSON(){return {tag:this.tag,attributes:{...this.attributes,class:[...(this.attributes.class?[this.attributes.class]:[]),...(this.className?[this.className]:[]),...classes].join(' ')},style:this.style,children:this.children,value:this.value};}};
 n.ownerDocument={createElement:node,createElementNS:(ns,tag)=>node(tag)};
 return n;
}
const outputs=[];
for(const chain of [{text:'Amuaio',syllables:['a','mu','a','i','o']},{text:'Schüle',syllables:['schü','le']}]) for(const model of ['print','la','va']) for(const colors of [false,true]) {
 const n=node(); renderChain(n,chain,colors,model);
 outputs.push({model,colors,node:n});
}
process.stdout.write(JSON.stringify(outputs));
'''
    cases = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, str(base / 'presentation.js')], text=True))
    css = (args.css or base / 'styles.css').read_text()
    source_html = (base / 'index.html').read_text()
    def media_matches(text, width, height):
        for feature, value in re.findall(r'\(([\w-]+)\s*:\s*([^)]+)\)', text):
            if feature == 'orientation' and value.strip() != ('landscape' if width > height else 'portrait'):
                return False
            if feature == 'prefers-reduced-motion':
                return False
            if feature.startswith(('max-', 'min-')):
                actual = width if feature.endswith('width') else height
                limit = float(value.strip().removesuffix('px'))
                if feature.startswith('max-') and actual > limit or feature.startswith('min-') and actual < limit:
                    return False
        return True
    for width, height in [(1280,720),(1280,570),(960,540),(800,360),(390,844)]:
        matcher = cssselect2.Matcher()
        def add_rules(rules):
            for rule in rules:
                if rule.type == 'at-rule' and rule.lower_at_keyword == 'media' and media_matches(tinycss2.serialize(rule.prelude),width,height):
                    add_rules(tinycss2.parse_rule_list(rule.content,skip_whitespace=True,skip_comments=True))
                elif rule.type == 'qualified-rule':
                    declarations = [(d.lower_name,tinycss2.serialize(d.value).strip(),d.important) for d in tinycss2.parse_declaration_list(rule.content,skip_whitespace=True,skip_comments=True) if d.type=='declaration']
                    selector_text = tinycss2.serialize(rule.prelude)
                    if '::backdrop' in selector_text:
                        continue
                    for selector in cssselect2.compile_selector_list(selector_text):
                        matcher.add_selector(selector,declarations)
        add_rules(tinycss2.parse_stylesheet(css,skip_whitespace=True,skip_comments=True))
        for case in cases:
            if args.model and case['model'] != args.model:
                continue
            root=html.fromstring(source_html)
            body=root.find('body');body.set('class','game-mode'+(' cursive-reading '+case['model']+'-reading' if case['model']!='print' else ''))
            target=root.xpath('//*[@id="chain-text"]')[0]
            def populate(element,node):
                for key,value in node['attributes'].items():
                    if key=='class':element.set(key,(element.get(key,'')+' '+value).strip())
                    else:element.set(key,value)
                if node['style']:element.set('style',';'.join(k+':'+v for k,v in node['style'].items()))
                element.text=node['value']
                for child in node['children']:
                    tag=('{http://www.w3.org/2000/svg}'+child['tag']) if child['tag'] in ('svg','g','path','title','line','defs','clipPath') else child['tag']
                    populate(etree.SubElement(element,tag),child)
            populate(target,case['node'])
            catalog_list=root.xpath('//*[@id="word-list"]')[0]
            catalog_row=etree.SubElement(catalog_list,'li',{'class':'alternating-syllables'})
            for part in ['To','ma','te']:
                etree.SubElement(catalog_row,'span',{'class':'chain-syllable'}).text=part
            computed={}
            for wrapped in cssselect2.ElementWrapper.from_html_root(root).iter_subtree():
                element=wrapped.etree_element;parent=computed.get(element.getparent(),{})
                declarations={k:((False,(0,0,0,0),-1),v) for k,v in element.attrib.items() if k in ('fill','stroke','stroke-width','width','height')}
                for specificity,order,pseudo,values in matcher.match(wrapped):
                    if pseudo is not None:
                        continue
                    for key,value,important in values:
                        rank=(important,(0,*specificity),order)
                        if key not in declarations or rank>=declarations[key][0]:declarations[key]=(rank,value)
                for d in tinycss2.parse_declaration_list(element.get('style',''),skip_whitespace=True,skip_comments=True):
                    if d.type=='declaration':declarations[d.lower_name]=((d.important,(1,0,0,0),0),tinycss2.serialize(d.value).strip())
                style={k:v for k,v in parent.items() if k.startswith('--') or k in ('color','fill','stroke','stroke-width')}
                style.update({k:v for k,(rank,v) in declarations.items()})
                def resolve(value):
                    while 'var(' in value:
                        updated=re.sub(r'var\((--[\w-]+)\)',lambda m:style.get(m[1],m[0]),value)
                        if updated==value:break
                        value=updated
                    return style.get('color','#000000') if value.lower()=='currentcolor' else value
                if 'color' in style:style['color']=resolve(style['color'])
                for key in ('fill','stroke','stroke-width'):
                    if key in style:style[key]=resolve(style[key])
                computed[element]=style
            prefix=(case['model'],case['colors'],width,height)
            reward_video=root.xpath('//*[@id="reward-video"]')[0]
            back=root.xpath('//*[@id="back-button"]')[0]
            assert back.getparent() is target.getparent().getparent() and back.tag=='button',(prefix,'back must be a separate button, never nested in the reading button')
            assert computed[back]['width']=='44px' and computed[back]['height']=='44px' and computed[back[0]]['width']=='16px',(prefix,'small arrow with accessible touch target')
            preview=root.xpath('//*[@id="reward-preview"]')[0]
            assert computed[preview]['position']=='absolute' and computed[preview]['right']=='12px' and computed[preview]['pointer-events']=='none',(prefix,'preview in the free upper corner')
            assert preview[0].get('src')=='./media/six-seven-preview.jpg',(prefix,'offline preview image')
            assert computed[reward_video]['width']=='100%' and computed[reward_video]['object-fit']=='contain',(prefix,'reward clip must fit without stretching')
            assert reward_video.get('playsinline') is not None and reward_video.get('src')=='./media/six-seven.mp4',(prefix,'local inline video')
            reward_dialog=root.xpath('//*[@id="reward-dialog"]')[0]
            assert computed[reward_dialog]['overflow']=='auto' and computed[reward_dialog]['max-height']=='calc(100% - 24px)',(prefix,'reward must fit phone height')
            for control in ['play-reward','close-reward']:
                button=root.xpath('//*[@id="'+control+'"]')[0]
                assert computed[button]['min-height']=='44px' and computed[button]['font-size']=='.875rem',(prefix,'readable reward controls')
            word_count=root.xpath('//*[@id="word-count-summary"]')[0]
            catalog_list=root.xpath('//*[@id="word-list"]')[0]
            catalog_summary=root.xpath('//*[@id="word-list-details"]/summary')[0]
            assert computed[word_count]['font-size']=='1rem', (prefix,'readable word count')
            assert computed[catalog_list]['max-height']=='18rem' and computed[catalog_list]['overflow']=='auto', (prefix,'bounded scrollable complete word list')
            assert computed[catalog_summary]['font-size']=='.875rem', (prefix,'readable word list control')
            for index,span in enumerate(catalog_row):
                assert computed[span]['color']==('#9b4b46' if index%2 else '#253e38'),(prefix,'catalog syllable color',index)
            speed=root.xpath('//*[@id="practice-speed"]')[0]
            footer=speed.getparent()
            assert computed[footer]['display']=='grid' and computed[speed]['grid-column']==('1 / -1' if width<=500 else '2'), (prefix,'tempo must occupy the centered footer column or full narrow row')
            assert computed[speed]['justify-self']=='center' and computed[speed]['font-size']=='.8125rem', (prefix,'quiet readable tempo estimate')
            fullscreen=root.xpath('//*[@id="fullscreen-button"]')[0]
            actions=fullscreen.getparent()
            assert computed[actions]['grid-column']==('2' if width<=500 else '3') and fullscreen.get('aria-label'), (prefix,'accessible fullscreen control beside finish')
            finish=root.xpath('//*[@id="finish-button"]')[0]
            assert finish.getparent() is actions and computed[finish]['min-height']=='34px',(prefix,'finish must remain available beside fullscreen')
            note=root.xpath('//*[@class="reading-footer-note"]')[0]
            assert note.getparent() is footer and computed[note]['grid-column']=='1', (prefix,'quiet reading note belongs in the first footer column')
            assert computed[note]['min-height']=='36px', (prefix,'footer has a stable readable height')
            assert not root.xpath('//*[@id="auto-reading" or @id="speech-diagnostics"]'), (prefix,'retired speech controls must not remain')
            if width<=520:
                assert computed[fullscreen[-1]]['display']=='none', (prefix,'narrow footer keeps task controls compact')
            if case['model']!='print':
                svg=target[0];assert computed[svg].get('stroke','none')=='none',(prefix,'icon outline leaked into word SVG',computed[svg].get('stroke'))
                assert computed[svg]['width'].endswith('em') and computed[svg]['height']=='1.2em',prefix
                assert len(svg[1])==3,(prefix,'three handwriting guide lines required')
                for line in svg[1]:
                    assert computed[line]['stroke']=='#253e38',(prefix,'missing guide stroke')
                    assert computed[line]['stroke-width']=='1',(prefix,'guide stroke width')
                    assert line.get('stroke-opacity')=='0.16' and line.get('vector-effect')=='non-scaling-stroke',prefix
                for path in svg[2]:
                    index=int(path.get('data-syllable'))
                    color='#9b4b46' if case['colors'] and index%2 else '#253e38'
                    assert computed[path]['fill']==color,(prefix,index,computed[path]['fill'])
                    assert computed[path].get('stroke','none')=='none',(prefix,'extra letter outline')
            else:
                assert computed[target]['font-family'].startswith('"FibelNord"'), (prefix, 'wrong print family', computed[target].get('font-family'))
                assert computed[target]['font-weight']=='400', (prefix, 'synthetic print weight')
            if case['model']=='print' and case['colors']:
                for index,span in enumerate(target):
                    assert computed[span]['color']==('#9b4b46' if index%2 else '#253e38'),(prefix,'print syllable',index,computed[span]['color'])
            print_sample=root.xpath('//*[@class="font-sample"]')[0]
            assert print_sample.text=='Ma' and computed[print_sample]['font-family'].startswith('"FibelNord"'), (prefix,'print sample must show the school a')
            icon=root.xpath('//*[@id="tap-hint"]')[0][0]
            assert computed[icon].get('stroke') not in (None,'none'),(prefix,'tap icon lost its outline')
    print('Actual app CSS passed: complete glyph fills, no icon outlines on handwriting, red syllables in all three modes, phone/tablet sizes.')
