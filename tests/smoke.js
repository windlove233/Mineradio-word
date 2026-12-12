(async()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const report={steps:[]};
 const check=(value,label)=>{if(!value)throw Error(label);report.steps.push(label)};
 const stage=document.getElementById('flowlyrics-stage');
 const tick=async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)};
 try{
   await wait(850);
   check(!!stage&&typeof parseYrcText==='function'&&typeof getAdjustedLyricPlaybackTime==='function','MR scripts');
   // Local silent WAV. No external music services, accounts or personal media.
   const buffer=new ArrayBuffer(44+8000*2*20),v=new DataView(buffer);
   const str=(n,s)=>[...s].forEach((ch,i)=>v.setUint8(n+i,ch.charCodeAt(0)));
   str(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
   [1,1].forEach((n,i)=>v.setUint16(20+2*i,n,true));v.setUint32(24,8000,true);v.setUint32(28,16000,true);
   v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,buffer.byteLength-44,true);
   dismissSplash({instant:true});
   const [song,second]=['River','Cloud'].map(name=>
     localSongFromAudioFile(new File([buffer],name+'.wav',{type:'audio/wav'})));
   check(importLocalAudioSongs([song,second]),'MR local import');
   for(let i=0;i<80&&(!window.audio||audio.paused||!audio.currentTime);i++)await wait(60);
   const a=window.audio;
   await tick();
   check(!!a&&!a.paused&&a.currentTime>0&&!stage.hidden,'native autoplay');
   window.lyricsLines=parseLyricResponseToOriginalState(song,{
     yrc:'[0,4200](0,850,0)A (850,1000,0)quiet (1850,2350,0)river\n[4200,3600](4200,1800,0)Under (6000,1800,0)stars',
     tlyric:'[00:00.00]静静的河流\n[00:04.20]星光之下'
   }).lines;
   check(lyricsLines[0].words.length===3&&!!lyricsLines[0].translation,'word times and translation');
   await tick();
   check(!stage.hidden&&stage.style.display==='block'&&a.currentTime>0,'auto start');
   a.pause();a.currentTime=3;await tick();
   const first=stage.toDataURL();report.png=first;
   await tick();check(first===stage.toDataURL(),'pause');
   a.currentTime=6;await tick();check(first!==stage.toDataURL(),'seek forward');
   a.currentTime=3;await tick();check(first===stage.toDataURL(),'seek back');
   await playQueueAt(1,{manual:true});await wait(320);await tick();
   check(currentIdx===1&&!audio.paused,'MR next track');
   audio.pause();audio.currentTime=2;await tick();
   const empty=stage.toDataURL();check(empty!==first&&!stage.hidden,'new track without lyrics');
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
   document.querySelector('#flowlyrics-toggle').click();await tick();check(stage.hidden,'disable');
   document.querySelector('#flowlyrics-toggle').click();await tick();check(!stage.hidden,'enable');
   window.currentIdx=-1;await tick();check(stage.hidden,'idle');
   report.pass=true;
 }catch(e){report.error=String(e.stack);report.body=document.body.className}
 await fetch('/result',{method:'POST',body:JSON.stringify(report)});
})();
