/** Local milestone clip. Playback and loading never count as reading time. */
export class VideoReward {
  constructor({dialog,video,title,status,playButton,closeButton,onFinish,scope=globalThis}) {
    Object.assign(this,{dialog,video,title,status,playButton,closeButton,onFinish,scope});
    this.active=false;this.sequence=0;this.timer=null;this.suspended=false;
    video.addEventListener('ended',()=>{if(this.active&&!this.suspended)this.finish();});
    video.addEventListener('error',()=>{if(this.active)this.finish();});
    video.addEventListener('playing',()=>{
      if(!this.active)return;
      if(this.suspended){video.pause();return;}
      playButton.hidden=true;status.textContent='Gut gemacht! Gleich geht es weiter.';
    });
    playButton.addEventListener('click',()=>this.play());
    closeButton.addEventListener('click',()=>this.finish());
    dialog.addEventListener('cancel',event=>{event.preventDefault();this.finish();});
    // Closing from outside must also release the paused practice session.
    dialog.addEventListener('close',()=>{if(this.active&&!dialog.open)this.finish();});
  }
  clearTimer(){this.scope.clearTimeout(this.timer);this.timer=null;}
  show(syllables,{muted=false}={}) {
    this.cancel();this.active=true;this.suspended=false;
    this.title.textContent=`${syllables.toLocaleString('de-DE')} Silben geschafft!`;
    this.video.muted=muted;this.playButton.hidden=true;
    this.status.textContent='Eine kleine Belohnung für dich.';
    try {
      this.video.currentTime=0;
      this.dialog.showModal();
      this.closeButton.focus({preventScroll:true});
      this.play(); // Called directly from the child's tap, including on mobile.
      return true;
    } catch {this.cancel();return false;}
  }
  play() {
    if(!this.active||this.suspended)return;
    this.clearTimer();
    const sequence=++this.sequence;
    // A missing decoder or stalled file must never trap the child in the reward.
    this.timer=this.scope.setTimeout(()=>{if(sequence===this.sequence)this.finish();},15000);
    const blocked=(error)=>{
      if(!this.active||this.suspended||sequence!==this.sequence)return;
      if(this.video.error||error?.name==='NotSupportedError'){this.finish();return;}
      this.clearTimer();this.playButton.hidden=false;
      this.status.textContent='Tippe auf „Video starten“ oder lies gleich weiter.';
      this.playButton.focus({preventScroll:true});
    };
    try {const result=this.video.play();if(result?.catch)void result.catch(blocked);}catch{blocked();}
  }
  suspend(){
    if(!this.active)return;
    this.suspended=true;this.sequence++;this.clearTimer();this.video.pause();
  }
  resume(){
    if(!this.active||!this.suspended)return;
    this.suspended=false;
    if(this.video.ended)this.finish();else this.play();
  }
  cancel(){
    this.active=false;this.suspended=false;this.sequence++;this.clearTimer();
    this.video.pause();
    if(this.dialog.open)this.dialog.close();
  }
  finish(){
    if(!this.active)return;
    this.cancel();this.onFinish();
  }
}
