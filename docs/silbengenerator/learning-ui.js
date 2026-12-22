import {READERS,aggregateHistory} from './learning-history.js';
import {ReadingSync} from './reading-sync.js';

const localDay=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const garden=name=>`${name.endsWith('s')?`${name}’`:`${name}s`} Lesegarten`;
const messages={unsupported:'Die Raspberry-Verbindung ist in der Android-App verfügbar. Hier bleibt alles auf diesem Gerät.',
  'not-configured':'Noch kein Raspberry Pi verbunden. Freigegebene Übungen warten auf diesem Handy.',
  ready:'Raspberry Pi verbunden. Abgleich erfolgt, wenn er im WLAN erreichbar ist.',
  syncing:'Mit deinem Raspberry Pi abgleichen …',synced:'Mit deinem Raspberry Pi abgeglichen.',
  'wifi-required':'Kein passendes WLAN. Freigegebene Übungen bleiben bis zum nächsten Abgleich hier.',
  unreachable:'Raspberry Pi gerade nicht erreichbar. Deine Übungen bleiben hier gespeichert.',
  'pairing-invalid':'Der Verbindungscode ist ungültig. Bitte vollständig vom Raspberry Pi übernehmen.',
  'server-mismatch':'Der erreichte Server passt nicht zur gespeicherten Raspberry-Verbindung.',
  'invalid-data':'Der Abgleich wurde wegen unpassender Daten nicht übernommen. Die lokalen Übungen bleiben erhalten.',
  storage:'Die empfangenen Daten konnten hier nicht gespeichert werden. Bitte Speicherplatz prüfen.',
  busy:'Ein Abgleich läuft gerade. Bitte kurz warten.'};

export class LearningUi {
  constructor({history,storage,onReaderChange=()=>{},onSynced=()=>{},getSyllables=()=>[]}={}){
    this.history=history;this.storage=storage;this.onReaderChange=onReaderChange;this.onSynced=onSynced;this.getSyllables=getSyllables;
    this.$=id=>document.getElementById(id);this.month=new Date();this.month.setDate(1);
    this.sync=new ReadingSync({history,onState:state=>this.syncState(state)});
    let reader='';try{reader=storage?.getItem('silbengenerator.reader')||'';}catch{/* Optional preference. */}
    if(READERS.some(value=>value.id===reader))document.querySelector(`input[name="reader"][value="${reader}"]`).checked=true;
    for(const input of document.querySelectorAll('input[name="reader"]'))input.addEventListener('change',()=>{
      try{storage?.setItem('silbengenerator.reader',this.reader);}catch{/* Optional preference. */}
      this.$('reader-error').hidden=true;this.onReaderChange(this.reader);this.render();
    });
    this.$('statistics-button').addEventListener('click',()=>{
      if(!this.reader)return;this.$('statistics-reader').value=this.reader;this.renderStatistics();this.$('statistics-dialog').showModal();
    });
    this.$('statistics-close').addEventListener('click',()=>this.$('statistics-dialog').close());
    this.$('statistics-reader').addEventListener('change',()=>this.renderStatistics());
    this.$('calendar-previous').addEventListener('click',()=>this.moveMonth(-1));
    this.$('calendar-next').addEventListener('click',()=>this.moveMonth(1));
    this.$('pi-connect').addEventListener('click',async()=>{
      try{await this.sync.configure(this.$('pi-code').value);this.$('pi-code').value='';await this.sync.run();}
      catch(error){this.syncState({code:error.message,supported:!!this.sync.bridge,configured:this.sync.configured});}
    });
    this.$('pi-disconnect').addEventListener('click',async()=>{
      try{await this.sync.clear();this.$('pi-code').value='';}
      catch(error){this.syncState({code:error.message,supported:!!this.sync.bridge,configured:this.sync.configured});}
    });
    this.$('pi-sync').addEventListener('click',()=>{void this.sync.run();});
    window.addEventListener('online',()=>{if(document.getElementById('game-screen').hidden)void this.sync.run();});
    window.addEventListener('storage',()=>this.render());
    this.render();void this.sync.check().then(available=>{if(available)void this.sync.run();});
  }
  get reader(){return document.querySelector('input[name="reader"]:checked')?.value||'';}
  summary(reader=this.reader){return aggregateHistory(this.history.list(),reader);}
  weights(){return Object.fromEntries(this.summary().syllables.map(row=>[row.syllable,row.weight]));}
  syncState(state){
    const pending=Number.isInteger(state.pending)?state.pending:this.history.pending().length;
    this.$('sync-status').textContent=(messages[state.code]||messages.unreachable)+(pending?` ${pending} freigegebene ${pending===1?'Übung wartet':'Übungen warten'} auf Abgleich.`:'');
    this.$('pi-connect').disabled=!state.supported||state.code==='syncing';
    this.$('pi-code').disabled=!state.supported||state.code==='syncing';
    this.$('pi-sync').disabled=!state.supported||!state.configured||state.code==='syncing';
    this.$('pi-disconnect').disabled=!state.supported||!state.configured||state.code==='syncing';
    if(state.code==='synced'){this.render();this.onSynced();}
  }
  render(){
    const reader=READERS.find(value=>value.id===this.reader),summary=this.summary();
    this.$('statistics-button').disabled=!reader;
    this.$('learning-name').textContent=reader?garden(reader.name):'Wer liest heute?';
    const today=summary.days.find(day=>day.day===localDay(new Date())),count=today?.syllables||0,stars=today?.stars||0;
    this.$('learning-today').textContent=reader?`Heute ${count.toLocaleString('de-DE')} Silben · ${stars} ${stars===1?'Stern':'Sterne'} ★`:'Wähle Luis oder Viola aus.';
    this.$('learning-progress').value=count%100;
    this.$('learning-progress').setAttribute('aria-valuetext',`${100-count%100} Silben bis zum nächsten Stern`);
    if(this.history.error)this.$('learning-status').textContent='Der Lesestand konnte hier nicht sicher geladen oder gespeichert werden. Bitte die App-Daten nicht löschen; der vorhandene Stand bleibt erhalten.';
    if(this.$('statistics-dialog').open)this.renderStatistics();
  }
  saved(upload){
    this.$('learning-status').textContent=upload?'Übung gespeichert und für den Raspberry-Abgleich freigegeben.':'Übung nur auf diesem Handy gespeichert.';
    this.render();if(upload)void this.sync.run();
  }
  moveMonth(direction){
    const next=new Date(this.month);next.setMonth(next.getMonth()+direction);
    if(next.getFullYear()<2020||next.getFullYear()>2100)return;
    this.month=next;this.renderStatistics();
  }
  renderStatistics(){
    const reader=this.$('statistics-reader').value,summary=this.summary(reader),name=READERS.find(value=>value.id===reader)?.name||'';
    this.$('statistics-title').textContent=garden(name);
    const stars=summary.days.reduce((total,day)=>total+day.stars,0);
    this.$('statistics-total').textContent=`${stars} ${stars===1?'Lesestern':'Lesesterne'} ★ · ${summary.totalSyllables.toLocaleString('de-DE')} Silben · ${summary.days.length} ${summary.days.length===1?'Lesetag':'Lesetage'}`;
    this.$('calendar-month').textContent=this.month.toLocaleDateString('de-DE',{month:'long',year:'numeric'});
    const cells=[],first=(this.month.getDay()+6)%7,days=new Date(this.month.getFullYear(),this.month.getMonth()+1,0).getDate(),byDay=new Map(summary.days.map(day=>[day.day,day]));
    for(let i=0;i<Math.ceil((first+days)/7)*7;i++){
      const cell=document.createElement('td'),day=i-first+1;
      if(day<1||day>days){cell.className='empty';cells.push(cell);continue;}
      const date=new Date(this.month.getFullYear(),this.month.getMonth(),day),key=localDay(date),entry=byDay.get(key);
      cell.textContent=String(day);if(key===localDay(new Date())){cell.classList.add('today');cell.setAttribute('aria-current','date');}
      if(entry){
        cell.classList.add('has-reading');const mark=document.createElement('span');mark.className='calendar-stars';
        mark.textContent=entry.stars?(entry.stars<=5?'★'.repeat(entry.stars):`★ × ${entry.stars}`):'•';mark.setAttribute('aria-hidden','true');
        const label=document.createElement('span');label.className='calendar-count';label.textContent=`${entry.syllables} Silben`;
        cell.append(mark,label);cell.setAttribute('aria-label',`${date.toLocaleDateString('de-DE')}: ${entry.syllables} Silben, ${entry.stars} Sterne`);
      }
      cells.push(cell);
    }
    const rows=[];for(let i=0;i<cells.length;i+=7){const row=document.createElement('tr');row.append(...cells.slice(i,i+7));rows.push(row);}this.$('calendar-days').replaceChildren(...rows);
    const syllables=new Map(summary.syllables.map(row=>[row.syllable,row]));
    if(reader===this.reader)for(const syllable of this.getSyllables())if(!syllables.has(syllable))syllables.set(syllable,{syllable,count:0,timedCount:0,averageMs:null,status:'Noch kennenlernen'});
    const ordered=[...syllables.values()].sort((a,b)=>a.syllable.localeCompare(b.syllable,'de'));
    this.$('syllable-statistics-rows').replaceChildren(...ordered.map(entry=>{
      const row=document.createElement('tr');
      const time=entry.timedCount>=3&&Number.isFinite(entry.averageMs)?`${(entry.averageMs/1000).toLocaleString('de-DE',{maximumFractionDigits:1})} s`:'—';
      for(const value of [entry.syllable,String(entry.count),time,entry.status]){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}return row;
    }));
  }
}
