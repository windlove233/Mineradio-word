(async()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const report={steps:[],requests:[],stale:0,maxGap:0};
 const check=(ok,label)=>{if(!ok)throw Error(label);report.steps.push(label)};
 try{
   await wait(900);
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

   const preset=document.getElementById('flowlyrics-preset');
   if(preset)preset.click();
   const local=localSongFromAudioFile(new File([buffer],'Local.wav',{type:'audio/wav'}));
   importLocalAudioSongs([local]);
   for(let i=0;i<100&&(!window.audio||audio.paused||!audio.currentTime);i++)await wait(50);
   check(audio&&!audio.paused,'local playback');
   const stage=document.getElementById('flowlyrics-stage');
   let last=performance.now(),monitor=true,previousToken;
   function frame(t){
     report.maxGap=Math.max(report.maxGap,Math.round(t-last));last=t;
     // RAF callbacks may observe the switch before the plugin's first frame.
     if(stage&&document.body.classList.contains("flowlyrics-on")&&audio?.src&&previousToken===trackSwitchToken&&
       audio.__mineradioTrackSwitchToken!==trackSwitchToken)report.stale++;
     previousToken=trackSwitchToken;
     if(monitor)requestAnimationFrame(frame);
   }
   requestAnimationFrame(frame);
   apiJson=async path=>{
     if(!path.includes('/song/url?'))return {};
     report.requests.push(currentIdx);
     await wait(155);
     return {url:null,restriction:{category:'copyright_unavailable'}};
   };
   alternatePlaybackProviders=()=>[];
   const tracks=Array.from({length:8},(_,i)=>({id:900+i,mid:'fixture'+i,name:'Unavailable '+i,artist:'Test',source:['netease','qq','qishui'][i%3]}));
   playQueue.push(...tracks);
   for(let round=0;round<2;round++){
     const start=1+round*3;
     const result=await playQueueAt(start,{manual:true});
     await wait(350);
     check(!result&&currentIdx===start+2&&audio.paused&&!playToggleBusy&&!activeSourceFallbackRecovery,'bounded recovery '+round);
     check(!document.body.classList.contains('flowlyrics-on'),'no stale track after failure');
     await playQueueAt(0,{manual:true});
     await wait(400);
     check(currentIdx===0&&!audio.paused&&audio.currentTime>0&&(!stage||!stage.hidden),'manual playback after failure '+round);
   }
   check(report.requests.join(',')==='1,2,3,4,5,6','each failed item requested once');
   monitor=false;
   for(let i=0;i<20;i++)showSourceFallbackNotice('Test '+i,'');
   const stack=document.getElementById('source-fallback-stack');
   check(stack.childElementCount===4&&stack.firstChild.textContent.includes('Test 19'),'newest four notices retained');
   stack.firstChild.querySelector('button').click();
   await wait(400);
   check(stack.childElementCount===3,'normal dismiss still fades');
   check(report.stale===0,'no stale audio during fallback');
   report.pass=true;
 }catch(e){report.error=String(e.stack)}
 fetch('/result',{method:'POST',body:JSON.stringify(report)});
})();