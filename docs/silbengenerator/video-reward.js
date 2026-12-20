/** Local milestone clip. Playback and loading never count as reading time. */
export class VideoReward {
  constructor({dialog,video,title,status,playButton,closeButton,onFinish,scope=globalThis}) {
    Object.assign(this,{dialog,video,title,status,playButton,closeButton,onFinish,scope});
    this.active=false;this.sequence=0;this.timer=null;this.suspended=false;
    this.events=scope.window||scope;this.nativePlayer=this.events.SilbenReward;
    this.nativeActive=false;this.nativeToken=0;this.nextToken=0;this.nativeEnded=false;
    this.events.addEventListener?.('silben-video',event=>{
      if(!this.active||!this.nativeActive||event.detail?.token!==this.nativeToken)return;
      if(event.detail.state==='ended'){this.nativeEnded=true;if(!this.suspended)this.finish();}
      else if(event.detail.state==='error')this.fallbackWeb();
    });
    video.addEventListener('ended',()=>{if(this.active&&!this.nativeActive&&!this.suspended)this.finish();});
    video.addEventListener('error',()=>{if(this.active&&!this.nativeActive)this.finish();});
    video.addEventListener('playing',()=>{
      if(!this.active||this.nativeActive)return;
      if(this.suspended){video.pause();return;}
      playButton.hidden=true;status.textContent='Gut gemacht! Gleich geht es weiter.';
    });
    playButton.addEventListener('click',()=>this.play());
    closeButton.addEventListener('click',()=>this.finish());
    dialog.addEventListener('cancel',event=>{event.preventDefault();this.finish();});
    // Closing from outside must also release the paused practice session.
    dialog.addEventListener('close',()=>{if(this.active&&!dialog.open)this.finish();});
  }
  prepare(){
    if(this.nativePlayer)return;
    try{this.video.preload='auto';this.video.load();}catch{/* Optional early loading. */}
  }
  clearTimer(){this.scope.clearTimeout(this.timer);this.timer=null;}
  show(syllables,{muted=false}={}) {
    this.cancel();this.active=true;this.suspended=false;
    this.title.textContent=`${syllables.toLocaleString('de-DE')} Silben geschafft!`;
    this.video.muted=muted;this.playButton.hidden=true;
    this.nativeActive=typeof this.nativePlayer?.play==='function';
    this.nativeToken=++this.nextToken;this.nativeEnded=false;this.syllables=syllables;this.webRetries=0;
    this.status.textContent='Eine kleine Belohnung für dich.';
    try {
      if(!this.nativeActive){
        this.video.currentTime=0;
        this.dialog.showModal();
        this.closeButton.focus({preventScroll:true});
      }
      this.play(); // Called directly from the child's tap, including on mobile.
      return true;
    } catch {this.cancel();return false;}
  }
  fallbackWeb(){
    if(!this.active)return;
    try{this.nativePlayer?.stop(this.nativeToken);}catch{/* Native cleanup is best effort. */}
    this.nativeActive=false;this.nativeEnded=false;
    try{
      this.video.load();this.video.currentTime=0;
      if(!this.dialog.open)this.dialog.showModal();
      if(!this.suspended)this.play();
    }catch{this.finish();}
  }
  play() {
    if(!this.active||this.suspended)return;
    this.clearTimer();
    const sequence=++this.sequence;
    // A missing decoder or stalled file must never trap the child in the reward.
    this.timer=this.scope.setTimeout(()=>{if(sequence===this.sequence){if(this.nativeActive)this.fallbackWeb();else this.finish();}},15000);
    if(this.nativeActive){
      try{this.nativePlayer.play(this.nativeToken,this.video.muted,this.syllables);}catch{this.fallbackWeb();}
      return;
    }
    const blocked=(error)=>{
      if(!this.active||this.suspended||sequence!==this.sequence)return;
      if(this.video.error||error?.name==='NotSupportedError'){this.finish();return;}
      // pause/load/seek can abort an otherwise permitted mobile play request.
      if(error?.name==='AbortError'&&this.webRetries++<2){
        this.clearTimer();this.timer=this.scope.setTimeout(()=>{if(sequence===this.sequence)this.play();},80);return;
      }
      this.clearTimer();this.playButton.hidden=false;
      this.status.textContent='Tippe auf „Video starten“ oder lies gleich weiter.';
      this.playButton.focus({preventScroll:true});
    };
    try {const result=this.video.play();if(result?.catch)void result.catch(blocked);}catch(error){blocked(error);}
  }
  suspend(){
    if(!this.active)return;
    this.suspended=true;this.sequence++;this.clearTimer();this.video.pause();
    if(this.nativeActive){try{this.nativePlayer.pause(this.nativeToken);}catch{/* Lifecycle also pauses the Android player. */}}
  }
  resume(){
    if(!this.active||!this.suspended)return;
    this.suspended=false;
    if(this.nativeActive){
      if(this.nativeEnded)this.finish();else this.play();
      return;
    }
    if(this.video.ended)this.finish();else this.play();
  }
  cancel(){
    this.active=false;this.suspended=false;this.sequence++;this.clearTimer();
    if(this.nativeActive){try{this.nativePlayer.stop(this.nativeToken);}catch{/* Already stopped. */}}
    this.nativeActive=false;this.nativeEnded=false;
    this.video.pause();
    if(this.dialog.open)this.dialog.close();
  }
  finish(){
    if(!this.active)return;
    this.cancel();this.onFinish();
  }
}
