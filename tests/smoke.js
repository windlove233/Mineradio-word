(async()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const report={steps:[]};
 const check=(value,label)=>{if(!value)throw Error(label);report.steps.push(label)};
 const stage=document.getElementById('flowlyrics-stage');
 const tick=async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)};
 try{
   await wait(850);
   check(!!stage&&typeof parseYrcText==='function'&&typeof getAdjustedLyricPlaybackTime==='function','MR scripts');
   const preset=document.getElementById('flowlyrics-preset');
   const option=key=>document.querySelector('[data-flow="'+key+'"]');
   if(!sessionStorage.flowTest){
     preset.click();await tick();
     option('lines').click();
     sessionStorage.flowTest='restore';
     location.reload();return;
   }
   if(sessionStorage.flowTest==='restore'){
     check(preset.classList.contains('active')&&!option('lines').checked&&option('depth').checked,'restore preset and choices');
     option('lines').click();
     document.querySelector('#preset-grid .preset-card:not(#flowlyrics-preset)').click();
     sessionStorage.flowTest='native';
     location.reload();return;
   }
   check(!preset.classList.contains('active')&&!option('depth'),'native preset persists on reload');
   // Local synthetic WAV (browser muted). No external music services, accounts or personal media.
   const buffer=new ArrayBuffer(44+8000*2*20),v=new DataView(buffer);
   const str=(n,s)=>[...s].forEach((ch,i)=>v.setUint8(n+i,ch.charCodeAt(0)));
   str(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
   [1,1].forEach((n,i)=>v.setUint16(20+2*i,n,true));v.setUint32(24,8000,true);v.setUint32(28,16000,true);
   v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,buffer.byteLength-44,true);
   for(let i=0;i<160000;i++){
     const t=i/8000;
     v.setInt16(44+2*i,Math.round((8000+5200*Math.sin(6*t))*Math.sin(440*Math.PI*t)),true);
   }
   dismissSplash({instant:true});
   document.body.classList.add('desktop-shell');
   document.documentElement.classList.add('desktop-shell-root');
   const el=id=>document.getElementById(id);
   const reachable=node=>{
     const r=node.getBoundingClientRect();
     const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     const ok=r.width>0&&r.height>0&&getComputedStyle(node).visibility==='visible'&&node.contains(hit);
     if(!ok)report.miss={id:node.id,rect:r.toJSON(),hit:hit?.id||hit?.className,bar:el('bottom-bar').className,
       overflow:getComputedStyle(el('bottom-bar')).overflow,display:getComputedStyle(node).display};
     return ok;
   };
   const move=(x,y)=>(document.elementFromPoint(x,y)||document).dispatchEvent(
     new MouseEvent('mousemove',{bubbles:true,clientX:x,clientY:y}));
   const bottom=async()=>{
     move(innerWidth/2,innerHeight-5);await wait(540);await tick();
   };
   const hover=async node=>{
     const r=node.getBoundingClientRect();
     move(r.left+r.width/2,r.top+r.height/2);await wait(350);
     check(reachable(node),'hover '+(node.id||node.dataset.preset));
   };
   const mode=el('flowlyrics-preset'),grid=el('preset-grid');
   check(!el('flowlyrics-export'),'no export in native mode');
   const openLab=async()=>{
     move(innerWidth-50,innerHeight-50);await wait(420);
     const fab=el('fx-fab').getBoundingClientRect();
     move(fab.x+fab.width/2,fab.y+fab.height/2);await wait(620);
     check(el('fx-panel').classList.contains('peek')&&reachable(el('fx-panel')),'native visual console at right edge');
   };
   const leaveLab=async()=>{
     move(135,innerHeight*.48);await wait(700);
     check(!el('fx-panel').classList.contains('peek'),'visual console retracts');
   };
   const esc=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',
     {bubbles:true,cancelable:true,key:'Escape',code:'Escape'}));
   homeForcedOpen=true;updateEmptyHomeVisibility();await tick();
   const diyBefore=diyPlayerMode, presetBefore=fx.preset;
   mode.click();await tick();
   const home=el('empty-home');
   check(!stage.hidden&&document.body.classList.contains('flowlyrics-home')&&
     +getComputedStyle(stage).zIndex < +getComputedStyle(home).zIndex&&
     getComputedStyle(stage).pointerEvents==='none'&&reachable(home),'home artwork below interactive dashboard');
   const pixel=stage.getContext('2d').getImageData(4,4,1,1).data;
   check(pixel[0]>210&&pixel[0]>pixel[2]&&fx.preset===presetBefore&&diyPlayerMode===diyBefore,'warm background without changing native settings');
   grid.querySelector('.preset-card').click();await tick();
   check(stage.hidden&&!document.body.classList.contains('flowlyrics-home'),'restore original dashboard');
   homeForcedOpen=false;updateEmptyHomeVisibility();
   const [song,second]=['River','Cloud'].map(name=>
     localSongFromAudioFile(new File([buffer],name+'.wav',{type:'audio/wav'})));
   check(importLocalAudioSongs([song,second]),'MR local import');
   for(let i=0;i<80&&(!window.audio||audio.paused||!audio.currentTime);i++)await wait(60);
   const a=window.audio;
   await tick();
   check(!!a&&!a.paused&&a.currentTime>0&&stage.hidden,'native playback by default');
   check(stage.parentNode===el('canvas-container').parentNode,'desktop stacking context');
   await wait(800);
   el('local-beat-later-btn').click();
   check(!el('flowlyrics-mode')&&!el('flowlyrics-exit')&&!el('flowlyrics-toggle'),'no independent buttons');
   check(mode.parentNode===grid&&grid.children[1]===mode,'native preset grid');
   if(!diyPlayerMode){el('diy-mode-btn').click();await tick();}
   el('diy-mode-btn').click();await tick();
   check(!diyPlayerMode&&getComputedStyle(el('fx-fab')).display==='none','native simple layout');
   el('diy-mode-btn').click();await tick();
   check(diyPlayerMode&&getComputedStyle(el('fx-fab')).display!=='none','DIY restores visual console');
   await openLab();
   await hover(mode);
   mode.click();await tick();
   check(!stage.hidden&&mode.classList.contains('active')&&grid.querySelectorAll('.active').length===1,'select floating preset');
   check(el('flowlyrics-export')?.closest('[data-fx-page="system"]'),'export in system tab');
   const base=document.querySelector('[data-fx-page="motion"] .fx-console-group');
   check(getComputedStyle(base).display==='none'&&el('flowlyrics-motion').querySelectorAll('fieldset').length===2,'two scene groups replace native motion');
   check(getComputedStyle(el('lyric-source-seg')).display!=='none'&&getComputedStyle(el('lyric-display-mode-seg')).display==='none','source retained without native layout');
   await leaveLab();
   check(reachable(document.querySelector('[data-window-action="close"]')),'window controls');
   move(1,innerHeight/2);await wait(580);
   check(el('playlist-panel').classList.contains('peek')&&reachable(el('playlist-panel')),'native playlist at left edge');
   move(innerWidth*.6,innerHeight*.5);await wait(1550);
   check(!el('playlist-panel').classList.contains('peek'),'playlist retracts');
   setControlsHidden(true);await wait(400);
   await bottom();
   check(reachable(el('progress-bar'))&&reachable(el('play-btn')) ,'bottom edge restores playback controls');
   const before=a.currentTime;
   await openLab();
   const oldTab=fxPanelTab;
   setFxPanelTab('motion');await tick();
   check(reachable(option('lines'))&&reachable(option('scope')),'scene switches reachable');
   setFxPanelTab('lyrics');await tick();
   check(reachable(option('translation'))&&reachable(option('delay')),'lyric controls reachable');
   check(reachable(option('switchSpeed'))&&option('switchSpeed').value==='100','original lyric speed by default');
   el('fx-console-tab-system').click();await tick();
   check(reachable(el('flowlyrics-export').querySelector('button')),'export reachable in system');
   setFxPanelTab(oldTab);await tick();
   const original=grid.querySelector('.preset-card');
   await hover(original);
   original.click();await tick();
   check(stage.hidden&&!a.paused&&a.currentTime>=before&&original.classList.contains('active'),'native preset restores playback');
   check(!el('flowlyrics-export'),'export removed on preset change');
   check(!option('lines')&&getComputedStyle(base).display!=='none','restore native controls');
   mode.click();await tick();
   refreshPresetGrid();await tick();
   check(mode.classList.contains('active')&&grid.querySelectorAll('.active').length===1,'native highlight refresh');
   await leaveLab();
   esc();await tick();
   check(!stage.hidden&&mode.classList.contains('active'),'Esc leaves floating preset selected');
   window.lyricsLines=parseLyricResponseToOriginalState(song,{
     yrc:'[0,4200](0,850,0)A (850,1000,0)quiet (1850,2350,0)river\n[4200,3600](4200,1800,0)Under (6000,1800,0)stars',
     tlyric:'[00:00.00]静静的河流\n[00:04.20]星光之下'
   }).lines;
   check(lyricsLines[0].words.length===3&&!!lyricsLines[0].translation,'word times and translation');
   await tick();
   check(!stage.hidden&&stage.style.display==='block'&&a.currentTime>0,'auto start');
   a.pause();a.currentTime=3;await tick();
   const first=stage.toDataURL();report.png=first;
   homeForcedOpen=true;updateEmptyHomeVisibility();await tick();
   check(document.body.classList.contains('flowlyrics-home')&&stage.toDataURL()!==first,'dashboard hides lyrics');
   homeForcedOpen=false;updateEmptyHomeVisibility();await tick();
   check(document.body.classList.contains('flowlyrics-on')&&stage.toDataURL()===first,'return to paused lyrics');
   await tick();check(first===stage.toDataURL(),'pause');
   a.currentTime=6;await tick();check(first!==stage.toDataURL(),'seek forward');
   a.currentTime=3;await tick();check(first===stage.toDataURL(),'seek back');
   await playQueueAt(1,{manual:true});await wait(320);await tick();
   check(currentIdx===1&&!audio.paused&&!stage.hidden,'MR next track retains mode');
   await wait(800);
   if(el('local-beat-modal').classList.contains('show')){
     esc();await wait(650);await tick();
     check(!stage.hidden&&!el('local-beat-modal').classList.contains('show'),'Esc respects native dialog');
   }
   el('local-beat-later-btn').click();
   check(window.analyser&&window.timeDomainData.some(n=>n>132),'MR receives synthetic audio');
   audio.pause();audio.currentTime=1;await tick();
   audio.currentTime=2;await tick();
   const empty=stage.toDataURL();check(empty!==first&&!stage.hidden,'new track without lyrics');
   window.lyricsLines=[{t:0,text:'纯音乐，请欣赏'}];await tick();
   check(stage.toDataURL()===empty,'instrumental placeholder becomes scope');
   audio.currentTime=12;await tick();
   report.record=stage.toDataURL();
   check(report.record!==empty,'scope animates without lyrics');
   audio.currentTime=2;await tick();
   if(stage.toDataURL()!==empty){
     const img=new Image();img.src=empty;await img.decode();
     const reference=document.createElement('canvas');reference.width=stage.width;reference.height=stage.height;
     const ctx=reference.getContext('2d');ctx.drawImage(img,0,0);
     const left=ctx.getImageData(0,0,stage.width,stage.height).data;
     const right=stage.getContext('2d').getImageData(0,0,stage.width,stage.height).data;
     let max=0,count=0,sum=0;
     for(let i=0;i<left.length;i++){
       const d=Math.abs(left[i]-right[i]);if(d)count++;max=Math.max(max,d);sum+=d;
     }
     report.scopeDiff={max,count,mean:sum/left.length,time:audio.currentTime,paused:audio.paused};
   }
   check(stage.toDataURL()===empty,'scope returns after seek');
   document.getElementById('custom-lyric-input').value='[00:01.00]风吹向远方\n[00:06.00]灯火渐亮';
   saveCustomLyricForCurrent();await tick();
   const custom=stage.toDataURL();
   check(lyricsLines[0].text==='风吹向远方'&&custom!==empty,'MR custom LRC');
   setCurrentLyricTimingOffset(.5);await tick();
   check(stage.toDataURL()!==custom,'offset while paused');
   setCurrentLyricTimingOffset(0);await tick();
   check(stage.toDataURL()===custom,'offset reset');
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyL',shiftKey:true,altKey:true}));
   check(stage.hidden,'shortcut off');
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyL',shiftKey:true,altKey:true}));
   check(!stage.hidden,'shortcut on');
   grid.querySelector('.preset-card').click();await tick();
   await playQueueAt(0,{manual:true});await tick();
   check(stage.hidden&&currentIdx===0,'native mode survives track change');
   mode.click();await tick();
   buildPresetGrid();await tick();
   check(grid.querySelectorAll('#flowlyrics-preset').length===1&&mode.classList.contains('active'),'grid rebuild');
   grid.querySelector('.preset-card').click();await tick();check(stage.hidden,'disable');
   mode.click();await tick();check(!stage.hidden,'enable');
   audio.pause();
   window.lyricsLines=[
     {t:0,text:'A quiet river',translation:'静静的河流'},
     {t:3,text:'When the morning breaks over the distant mountains',translation:'晨光越过远山'},
     {t:6,text:'雨点落在窗前',translation:'Raindrops at my window'},
     {t:9,text:'Stay',translation:'停留'}
   ];
   audio.currentTime=1.5;await tick();
   for(const key of ['lines','depth','record','scope'])option(key).click();
   await tick();
   const white=stage.toDataURL();
   check(stage.getContext('2d').getImageData(1,1,1,1).data.join(',')==='255,255,255,255','white background');
   option('translation').click();await tick();
   check(!stage.hidden&&white!==stage.toDataURL(),'translation switch while paused');
   option('translation').click();option('depth').click();await tick();
   check(!stage.hidden&&white!==stage.toDataURL(),'short 3D-only song');
   for(const key of ['lines','record','scope'])option(key).click();
   const setFlow=(key,value)=>{
     const control=option(key);control.value=value;
     control.dispatchEvent(new Event('input',{bubbles:true}));
   };
   check(option('gesture').value==='rhythm','1.2 rhythm default');
   const strength=option('intensity');
   check(!option('chase').checked,'chase opt-in');
   check(!option('duet').checked,'duet opt-in');
   check(option('mood').value==='auto'&&option('mood').parentElement.style.display==='none','mood requires duet');
   check(option('symbols').checked,'lyric symbols default on');
   check(option('hearts').checked,'heart loops enabled independently by default');
   check(strength.value==='100'&&strength.parentElement.style.display!=='none','default ink intensity');
   setFlow('gesture','classic');await tick();
   check(strength.parentElement.style.display==='none','classic hides ink intensity');
   check(option('chase').parentElement.style.display==='none','classic hides chase');
   check(option('duet').parentElement.style.display==='none','classic hides duet');
   check(option('symbols').parentElement.style.display==='none','classic hides new ornaments');
   check(option('hearts').parentElement.style.display!=='none','heart loops available without duet');
   check(option('gesture').value==='classic','classic gesture selectable');
   setFlow('gesture','rhythm');await tick();
   check(option('gesture').value==='rhythm','rhythm gesture restored');
   const savedMap=window.currentBeatMap;
   const live=playQueue[currentIdx],savedUrl=live.localUrl;
   const clicks=buffer.slice(0),pcm=new Int16Array(clicks,44);
   for(let i=0;i<pcm.length;i++){
     const n=i%4000-800;
     pcm[i]=n<0?0:20000*Math.sin(n*.12)*Math.exp(-n/90);
   }
   const audioStatus=async expected=>{
     const node=document.querySelector('[data-beat-status]');
     for(let i=0;i<120&&!node.textContent.includes(expected);i++)await wait(50);
     check(node.textContent.includes(expected),'audio '+expected+' / '+node.textContent);
   };
   const wave=()=>URL.createObjectURL(new Blob([clicks],{type:'audio/wav'}));
   live.localUrl=wave();window.currentBeatMap={beats:[]};
   check(option('analysis').value==='auto','MR first by default');
   await audioStatus('40 个重音 · 已缓存');
   window.currentBeatMap={beats:[0,1,2]};await audioStatus('MR 拍点');
   URL.revokeObjectURL(live.localUrl);live.localUrl=wave();
   setFlow('analysis','local');await audioStatus('40 个重音 · 命中缓存');
   document.querySelector('[data-clear-beats]').click();await audioStatus('仅本次');
   setFlow('analysis','mr');await audioStatus('MR 拍点');
   URL.revokeObjectURL(live.localUrl);live.localUrl=savedUrl;
   window.currentBeatMap={beats:Array.from({length:48},(_,i)=>({time:i*.36,impact:.8,strength:.9,low:.7}))};
   audio.currentTime=1.5;await tick();
   const movingNib=stage.toDataURL();
   option('chase').click();await tick();
   check(stage.toDataURL()!==movingNib,'chase reframes paused ink');
   option('chase').click();await tick();
   check(stage.toDataURL()===movingNib,'restore original camera');
   option('duet').click();await tick();
   check(stage.toDataURL()!==movingNib,'duet changes paused ink');
   check(option('mood').parentElement.style.display!=='none'&&option('mood').options.length===6,'five moods and auto');
   option('duet').click();await tick();
   check(stage.toDataURL()===movingNib,'duet restores RC2');
   setFlow('intensity','160');await tick();
   check(strength.parentElement.querySelector('output').textContent==='160%'&&stage.toDataURL()!==movingNib,'ink intensity changes paused shot');
   strength.parentElement.querySelector('.fx-reset-one').click();await tick();
   check(strength.value==='100'&&option('lines').parentElement.classList.contains('on')===option('lines').checked,'MR slider reset and toggle indicator');
   check(stage.toDataURL()===movingNib,'restoring 100% restores ink');
   audio.currentTime=3.3;await tick();audio.currentTime=1.5;await tick();
   check(stage.toDataURL()===movingNib,'beat-driven ink returns to same frame');
   window.currentBeatMap=savedMap;await tick();
   check(stage.toDataURL()!==movingNib,'beat-driven reveal changes line rendering');
   const beforeStyle=stage.toDataURL();
   setFlow('switchSpeed','150');await tick();
   check(stage.toDataURL()!==beforeStyle&&option('switchSpeed').parentElement.querySelector('output').textContent==='150%','switch speed in paused preview');
   setFlow('switchSpeed','100');await tick();
   check(stage.toDataURL()===beforeStyle,'original lyric speed restored');
   setFlow('follow','word');await tick();
   const wordShot=stage.toDataURL();
   check(!stage.hidden&&wordShot!==beforeStyle&&option('popSpeed').parentElement.style.display!=='none','follow word');
   check([...option('follow').options].map(o=>o.value).join(',')==='line,word','only line and word');
   setFlow('popSpeed','155');await tick();
   check(stage.toDataURL()!==wordShot,'word timing control');
   audio.currentTime=3.3;await tick();audio.currentTime=1.5;await tick();
   setFlow('popSpeed','100');await tick();
   check(stage.toDataURL()===wordShot,'follow word after seek');
   option('lines').click();await tick();
   check(!stage.hidden&&stage.toDataURL()!==wordShot,'word tracking in depth');
   option('lines').click();option('tide').click();await tick();
   check(!stage.hidden&&stage.toDataURL()!==wordShot,'word tracking in tide');
   option('tide').click();setFlow('follow','line');await tick();
   check(stage.toDataURL()===beforeStyle,'restore original sentence');
   el('flow-remember').click();setFlow('theme','midnight');setFlow('size','120');await tick();
   option('duet').click();await tick();
   setFlow('mood','airy');option('symbols').click();await tick();
   option('chase').click();await tick();
   check(stage.toDataURL()!==beforeStyle&&stage.getContext('2d').getImageData(10,10,1,1).data[0]<90,'song theme');
   option('gpu').click();await tick();
   check(!stage.hidden&&stage.getContext('2d').getImageData(10,10,1,1).data[0]<90,'GPU or fallback orientation and color');
   report.post=stage.dataset.post;
   option('gpu').click();
   const originalIndex=currentIdx;
   window.currentIdx=originalIndex?0:1;await tick();
   check(option('theme').value==='origin'&&!el('flow-remember').checked,'isolated song settings');
   check(!option('duet').checked,'duet isolated');
   check(option('mood').value==='auto'&&option('symbols').checked,'mood and symbols isolated');
   check(!option('chase').checked,'chase isolated');
   window.currentIdx=originalIndex;await tick();
   check(option('theme').value==='midnight'&&el('flow-remember').checked,'song preferences restored');
   check(option('duet').checked,'duet song preference restored');
   check(option('mood').value==='airy'&&!option('symbols').checked,'mood and symbols restored');
   check(option('chase').checked,'chase song preference restored');
   if(window.studioFixture){
     const picker=el('flow-score-file'),choose=el('flow-score-load');
     const oldClick=HTMLAnchorElement.prototype.click,oldUrl=URL.createObjectURL,oldConfirm=window.confirm;
     let blob;
     async function save(){
       try{
         HTMLAnchorElement.prototype.click=()=>{};
         URL.createObjectURL=data=>{blob=data;return oldUrl.call(URL,data);};
         el('flow-score-save').click();
         return JSON.parse(await blob.text());
       }finally{HTMLAnchorElement.prototype.click=oldClick;URL.createObjectURL=oldUrl;}
     }
     async function load(show,accept){
       const data=new DataTransfer();
       data.items.add(new File([JSON.stringify(show)],'show.json',{type:'application/json'}));
       window.confirm=()=>accept;
       try{
         picker.click=()=>{};
         choose.click();picker.files=data.files;
         await picker.onchange();await tick();
       }finally{delete picker.click;window.confirm=oldConfirm;}
     }
     const original=await save(),fixture=window.studioFixture;
     async function editor(){
       el('flow-edit').click();
       for(let i=0;i<100;i++){
         await wait(40);
         const root=el('flow-editor')?.firstChild.shadowRoot;
         if(root&&!root.getElementById('apply').disabled)return root;
         if(!root)break;
       }
       throw Error('editor failed '+document.querySelector('#flowlyrics-motion [role=status]').textContent);
     }
     const group=el('flow-edit').closest('details'),head=group.querySelector('summary');
     check(getComputedStyle(head).display==='flex'&&getComputedStyle(el('flowlyrics-export').querySelector('summary')).display==='flex','MR fold headers visible');
     head.click();await tick();check(group.open,'open single song controls');
     const pos=audio.currentTime,desk=await editor();
     check(getComputedStyle(desk.getElementById('toggle')).getPropertyValue('--fc-accent').trim()===getComputedStyle(document.documentElement).getPropertyValue('--fc-accent').trim(),'editor inherits MR accent');
     check(desk.getElementById('screen').clientWidth>200&&!desk.getElementById('music'),'embedded editor visible');
     check(desk.getElementById('rows').children.length===lyricsLines.length,'MR lyrics in editor');
     check(desk.getElementById('tune-theme').value==='midnight','MR song profile in editor');
     const ratio=desk.getElementById('frame'),screen=desk.getElementById('screen');
     ratio.value='tall';ratio.dispatchEvent(new Event('change'));await tick();
     check(screen.width===720&&screen.height===1280&&screen.clientHeight>screen.clientWidth,'portrait preview');
     check(el('flow-frame').value==='wide','preview orientation isolated');
     const seek=desk.getElementById('seek');
     seek.value=2.25;seek.dispatchEvent(new Event('input'));
     desk.querySelector('[data-scene="tide"]').click();desk.getElementById('insert').click();
     check(JSON.stringify(await save())===JSON.stringify(original),'draft isolated');
     desk.getElementById('apply').click();await tick();
     check(el('flow-frame').value==='tall'&&localStorage.getItem('flowlyrics.export.orientation')==='tall','editor applies portrait export');
     check(!el('flow-editor')&&audio.paused&&audio.currentTime===pos,'MR position preserved');
     check((await save()).points.some(p=>p.time===2.25&&p.scene==='tide'),'editor applied');
     await audio.play();
     const preview=await editor();
     check(audio.paused,'editor pauses playing MR');
     check(preview.getElementById('frame').value==='tall','editor reopens in portrait');
     preview.getElementById('frame').value='wide';preview.getElementById('frame').dispatchEvent(new Event('change'));
     preview.getElementById('toggle').click();await wait(250);
     check(+preview.getElementById('seek').value>audio.currentTime&&audio.paused,'independent preview clock');
     preview.querySelector('[data-scene="orbit"]').click();preview.getElementById('insert').click();
     try{
       window.confirm=()=>false;preview.getElementById('back').click();
       check(el('flow-editor')?.open,'protect dirty draft');
       window.confirm=()=>true;preview.getElementById('back').click();
     }finally{window.confirm=oldConfirm;}
     await tick();
     check(el('flow-frame').value==='tall','discard preview keeps portrait');
     check(!audio.paused&&!(await save()).points.some(p=>p.scene==='orbit'),'resume MR and discard draft');
     audio.pause();audio.currentTime=pos;
     const again=await editor();
     window.currentIdx=originalIndex?0:1;await tick();
     again.getElementById('apply').click();
     check(again.getElementById('status').textContent.includes('歌曲已切换')&&!el('flow-remember').checked,'stale editor blocked');
     again.getElementById('back').click();window.currentIdx=originalIndex;await tick();
     await load(original,true);
     await load(fixture,false);
     check(option('theme').value==='midnight','cancel studio import without changes');
     await load(fixture,true);
     check(option('tide').checked&&el('flow-remember').checked&&
       document.querySelector('#flowlyrics-motion li').textContent.includes('归潮'),'studio file applied');
     check(JSON.stringify(await save())===JSON.stringify(fixture),'studio to MR round trip');
     window.currentIdx=originalIndex?0:1;await tick();
     check(!option('tide').checked&&!el('flow-remember').checked,'studio import limited to one track');
     window.currentIdx=originalIndex;await tick();
     await load({...fixture,points:[{scene:'out',time:999}]},true);
     check(JSON.stringify(await save())===JSON.stringify(fixture),'invalid show refused');
     await load(original,true);
     check(option('theme').value==='midnight','original single-song show restored');
   }
   el('flow-remember').click();
   const timeline=el('flowlyrics-motion');
   const framesSeen=new Set();
   for(const key of ['tide','orbit','cut']){
     check(!option(key).checked,key+' off on upgrade');
     if(key==='cut')window.currentBeatMap={beats:[1,2,3,4,5]};
     option(key).click();
     timeline.querySelector('.flow-time input').value='0:00';
     timeline.querySelector('.flow-time select').value=key;
     timeline.querySelectorAll('.flow-time button')[1].click();await tick();
     const still=stage.toDataURL();
     audio.currentTime=2.7;await tick();
     check(!stage.hidden&&stage.toDataURL()!==still,key+' moves');
     audio.currentTime=1.5;await tick();
     check(!framesSeen.has(still)&&stage.toDataURL()===still,key+' deterministic on seek');
     framesSeen.add(still);
     if(key==='cut'){
       timeline.querySelector('.flow-time input').value='0:02';
       timeline.querySelector('.flow-time select').value='lines';
       timeline.querySelectorAll('.flow-time button')[1].click();
       audio.currentTime=2.43;await tick();
       const reentry=stage.toDataURL();
       audio.currentTime=3.15;await tick();
       check(stage.toDataURL()!==reentry,'line entrance resolves after color cut');
       audio.currentTime=2.43;await tick();
       check(stage.toDataURL()===reentry,'replay cut to lines at identical ink position');
       timeline.querySelector('li:last-child button:last-child').click();
       audio.currentTime=1.5;await tick();
     }
     timeline.querySelector('li button:last-child').click();
     if(key==='cut')window.currentBeatMap=savedMap;
     option(key).click();await tick();
     check(stage.toDataURL()===beforeStyle,key+' restores original scene');
   }
   timeline.querySelector('.flow-time input').value='0:01';
   timeline.querySelector('.flow-time select').value='plain';
   timeline.querySelectorAll('.flow-time button')[1].click();await tick();
   check(stage.toDataURL()===white,'manual plain scene on playback clock');
   timeline.querySelector('li button:last-child').click();await tick();
   check(stage.toDataURL()===beforeStyle,'remove scene restores automatic direction');
   const profileText=localStorage.getItem('flowlyrics.preferences.v2');
   const importFile=el('flow-profile-file');
   const importTest=async text=>{
     const files=new DataTransfer();
     files.items.add(new File([text],'profile.json',{type:'application/json'}));
     importFile.files=files.files;
     const oldConfirm=window.confirm;window.confirm=()=>true;
     try{await importFile.onchange();await tick();}finally{window.confirm=oldConfirm;}
   };
   setFlow('theme','mist');
   await importTest('{"version":19}');
   check(option('theme').value==='mist','invalid configuration keeps old values');
   await importTest(profileText);
   check(option('theme').value==='origin'&&stage.toDataURL()===beforeStyle,'JSON restore');
   for(const name of ['paper','memory','cinema','mist','midnight']){
     setFlow('theme',name);await tick();
     check(!stage.hidden&&stage.toDataURL()!==beforeStyle,'color '+name);
   }
   setFlow('theme','origin');
   const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
   sheet.width=1200;sheet.height=5*Math.round(400*stage.height/stage.width);
   const times=[.32,1.6,2.4,2.7,3.15,4.8,5.6,6.2,7.4,8.7,9.6,10.6,14.7,16.5,18.7];
   for(const [i,time] of times.entries()){
     audio.currentTime=time;await tick();
     g.drawImage(stage,i%3*400,Math.floor(i/3)*sheet.height/5,400,sheet.height/5);
   }
   const tail=stage.toDataURL();
   audio.currentTime=16.5;await tick();
   check(stage.toDataURL()!==tail,'instrumental motion');
   audio.currentTime=18.7;await tick();
   check(stage.toDataURL()===tail,'instrumental seek returns same frame');
   report.sheet=sheet.toDataURL();
   window.lyricsLines=[{t:0,text:'A'},{t:15,text:'Back'}];
   for(let mask=0;mask<16;mask++){
     ['lines','depth','record','scope'].forEach((key,i)=>{
       if(option(key).checked!==!!(mask&(1<<i)))option(key).click();
     });
     for(const t of [2,5.4,10,14.8,16]){
       audio.currentTime=t;await tick();
       if(stage.hidden)throw Error('scene '+mask+' at '+t);
       const corner=stage.getContext('2d').getImageData(0,0,1,1).data;
       if(t===2&&!(mask&3)||t===10&&!(mask&12))
         check(corner.join(',')==='255,255,255,255','plain group '+mask+' at '+t);
     }
   }
   check(!stage.hidden,'all 16 scene combinations');
   audio.currentTime=10;await tick();
   const interlude=stage.toDataURL();
   const corner=()=>{
     const data=stage.getContext('2d').getImageData(8,8,48,48).data;
     let sum=0;
     for(let i=0;i<data.length;i+=4)sum+=data[i];
     return sum/(48*48);
   };
   const dark=corner();
   const stock=stage.getContext('2d').getImageData(stage.width/2,stage.height*.32,24,24).data;
   const channel=k=>stock.reduce((sum,v,i)=>sum+(i%4===k?v:0),0)/(24*24);
   check(dark<90&&channel(0)>195&&channel(0)-channel(2)>30,'warm yellow stock and dark gate');
   for(const [start,span,sign] of [[4.82,1.53,-1],[13.09,1.53,1]]){
     const values=[];
     for(let i=0;i<=8;i++){
       audio.currentTime=start+span*i/8;await tick();
       values.push(corner());
     }
     check((values[8]-values[0])*sign>110&&values.slice(1).every((v,i)=>
       (v-values[i])*sign> -6&&Math.abs(v-values[i])<58),'smooth film exposure '+sign);
   }
   audio.currentTime=11;await tick();
   check(stage.toDataURL()!==interlude,'three traces move even without beat data');
   window.currentBeatMap={beats:[9.5,10,10.5,11]};
   audio.currentTime=10.24;await tick();
   const pulse=stage.toDataURL();
   window.currentBeatMap=null;
   audio.currentTime=11;await tick();
   audio.currentTime=10.24;await tick();
   check(stage.toDataURL()!==pulse,'traces respond to beats during the interlude');
   audio.currentTime=16.5;await tick();
   check(!stage.hidden&&stage.toDataURL()!==interlude,'return from long instrumental break');
   audio.currentTime=10;await tick();
   check(stage.toDataURL()===interlude,'seek back into break');
   // Force the multi-scene scheduler: the first rest is orbit, the second
   // must still morph both ways, even when every word is a separate cue.
   option('orbit').click();setFlow('follow','word');
   window.lyricsLines=[{t:4,text:'Go now'},{t:19,text:'Back again'}];
   await tick();
   for(const [start,sign] of [[8.82,-1],[17.09,1]]){
     const values=[];
     for(let i=0;i<=8;i++){
       audio.currentTime=start+1.53*i/8;await tick();
       values.push(corner());
     }
     check((values[8]-values[0])*sign>110&&values.slice(1).every((v,i)=>
       (v-values[i])*sign> -6&&Math.abs(v-values[i])<58),'scheduled word film exposure '+sign);
   }
   option('orbit').click();setFlow('follow','line');await tick();
   window.lyricsLines=['All these years','We were young','The road ahead','A quiet Sunday','A letter in my hand','I hear you calling','Take me home','To the river','We meet again','Before dawn','Where we began','Goodnight'].map((text,i)=>({
     t:i*1.66,text,translation:['那些年','我们还年轻','前方的路','安静的星期天','手中的信','我听见你的呼唤','带我回家','去河边','我们再相逢','天亮之前','故事开始的地方','晚安'][i]
   }));
   const samples=[1,4.5,5.9,6.98,8.25,9.55,10.8,12.6,14.2,15.8,16.88,17.91,18.8,19.42,19.999];
   let memoryFrame,wideFrame,nearFrame;
   for(const [i,time] of samples.entries()){
     audio.currentTime=time;await tick();
     g.drawImage(stage,i%3*400,Math.floor(i/3)*sheet.height/5,400,sheet.height/5);
     check(!stage.hidden,'active scene '+i);
     if(i===7)nearFrame=stage.toDataURL();
     if(i===5)memoryFrame=stage.toDataURL();
     if(i===13){
       wideFrame=stage.toDataURL();
       const c=stage.getContext('2d'),k=Math.min(stage.width/640,stage.height/448);
       // The dolly keeps receding even once all four bars come into focus.
       const travel=16*(time-.1-20+(20-11*1.66)*.44+.16);
       for(const [x,y,z] of [[0,-166,-171],[273,0,-45],[0,162,61],[-264,0,144]]){
         const projection=k*(600+z)/(600+z+travel);
         const data=c.getImageData(Math.round(stage.width/2+x*.91*projection)-2,Math.round(stage.height*.485+y*.94*projection)-2,5,5).data;
         check(data.some((n,i)=>i%4===0&&n<145),'frame edge '+x+','+y);
       }
     }
   }
   report.scenes=sheet.toDataURL();
   check(stage.getContext('2d').getImageData(4,4,1,1).data[0]<3,'fade to black');
   audio.currentTime=samples[5];await tick();
   check(stage.toDataURL()===memoryFrame,'exact memory scene on seek');
   audio.currentTime=samples[13];await tick();
   check(stage.toDataURL()===wideFrame,'return to full five-line composition');
   audio.currentTime=samples[7];await tick();
   check(!stage.hidden&&stage.toDataURL()===nearFrame,'spatial projection restored on seek');
   const previousLines=window.lyricsLines;
   option('lines').click();option('orbit').click();
   window.lyricsLines=Array.from({length:5},(_,i)=>({t:i*2,text:'Moon '+i}));
   audio.currentTime=14.2;await tick();
   const overlap=stage.toDataURL();
   audio.currentTime=15.6;await tick();
   check(stage.toDataURL()!==overlap,'depth resolves into orbit');
   audio.currentTime=14.2;await tick();
   check(stage.toDataURL()===overlap,'seek into depth to orbit dissolve');
   option('lines').click();option('orbit').click();
   window.lyricsLines=previousLines;await tick();
   const button=el('flowlyrics-export').querySelector('button');
   const quality=el('flowlyrics-export').querySelector('select');
   const meter=el('flowlyrics-export').querySelector('progress');
   const orientation=el('flow-frame');
   orientation.value='tall';orientation.dispatchEvent(new Event('change'));
   check(el('flowlyrics-export').querySelector('[role=status]').textContent.includes('1080 × 1920'),'portrait dimensions');
   check(quality.options.length===4&&quality.selectedIndex===1,'web defaults to 1080p without native module');
   const status=el('flowlyrics-export').querySelector('[role=status]');
   document.documentElement.dataset.flowlyricsNvenc='1';await tick();
   const sizeInput=k=>el('flowlyrics-export').querySelector('[name="'+k+'"]');
   check(quality.selectedIndex===4&&sizeInput('width').value==='1440'&&sizeInput('height').value==='2560'&&sizeInput('height').checkValidity(),'native portrait 1440x2560');
   orientation.value='wide';orientation.dispatchEvent(new Event('change'));
   check(sizeInput('width').value==='2560'&&sizeInput('height').value==='1440','native landscape restored');
   orientation.value='tall';orientation.dispatchEvent(new Event('change'));
   delete document.documentElement.dataset.flowlyricsNvenc;await tick();
   check(quality.selectedIndex===1&&orientation.value==='tall','portrait retained on encoder fallback');
   button.click();button.click();await wait(250);
   check(status.textContent.includes('已取消'),'cancel export');
   const short=clicks.slice(0,44+16000*2+8000),header=new DataView(short);
   header.setUint32(4,short.byteLength-8,true);header.setUint32(40,short.byteLength-44,true);
   const songNow=playQueue[currentIdx],originalUrl=songNow.localUrl;
   songNow.localUrl=URL.createObjectURL(new Blob([short],{type:'audio/wav'}));
   if(!option('duet').checked)option('duet').click();
   if(!option('chase').checked)option('chase').click();
   setFlow('analysis','local');await audioStatus('5 个重音');
   const capture=new Promise(resolve=>document.addEventListener('click',function intercept(e){
     if(!e.target.download)return;
     e.preventDefault();document.removeEventListener('click',intercept,true);
     resolve(fetch(e.target.href).then(r=>r.blob()));
   },true));
   const timeBefore=audio.currentTime;
   el('flowlyrics-export').querySelector('[name=start]').value='0.5';
   el('flowlyrics-export').querySelector('[name=end]').value='2';
   button.click();
   check(orientation.disabled&&quality.disabled&&!meter.hidden,'render progress visible and profile locked');
   const blob=await Promise.race([capture,wait(65000).then(()=>{throw Error(status.textContent)})]);
   URL.revokeObjectURL(songNow.localUrl);songNow.localUrl=originalUrl;
   check(blob.size>20000&&audio.paused&&timeBefore===audio.currentTime,'offline export with unchanged playback');
   const video=document.createElement('video');
   video.src=URL.createObjectURL(blob);
   await new Promise((resolve,reject)=>{video.onloadedmetadata=resolve;video.onerror=()=>reject(Error('cannot decode output'))});
   check(video.videoWidth===1080&&video.videoHeight===1920,'encoded portrait dimensions');
   check(Math.abs(video.duration-1.5)<.1,'clip duration');
   URL.revokeObjectURL(video.src);
   check(!quality.disabled&&meter.hidden,'export controls reset');
   report.movie=await new Promise(resolve=>{
     const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);
   });
   window.currentIdx=-1;await tick();check(stage.hidden,'idle');
   report.pass=true;
 }catch(e){report.error=String(e.stack);report.body=document.body.className}
 await fetch('/result',{method:'POST',body:JSON.stringify(report)});
})();
