// SPDX-License-Identifier: GPL-3.0-only
import { validPulses, wantsAnalysis } from '../engine/audio.mjs';

function createAnalysis(scriptUrl){
  // IndexedDB stores only versioned content digests, timestamps and onset
  // descriptors. A failed or disabled store never prevents playback/export.
  function pulseStore(action,key,beats){
    return new Promise(resolve=>{
      let db,settled=false;
      const finish=result=>{settled=true;clearTimeout(timer);db?.close();resolve(result)};
      const timer=setTimeout(()=>finish(null),2500);
      let open;
      try{open=indexedDB.open('FlowLyrics-Pulses',1)}catch{return finish(null)}
      open.onupgradeneeded=()=>open.result.createObjectStore('tracks',{keyPath:'key'}).createIndex('created','created');
      open.onerror=open.onblocked=()=>finish(null);
      open.onsuccess=()=>{
        db=open.result;
        if(settled){db.close();return}
        try{
          const tx=db.transaction('tracks',action==='get'?'readonly':'readwrite');
          const tracks=tx.objectStore('tracks');
          let result=true;
          tx.oncomplete=()=>finish(result);
          tx.onabort=()=>finish(null);
          if(action==='get'){
            const request=tracks.get(key);
            request.onsuccess=()=>{result=validPulses(request.result?.beats)?request.result.beats:null};
          }else if(action==='clear')tracks.clear();
          else{
            tracks.put({key,beats,created:Date.now()});
            const keys=tracks.index('created').getAllKeys();
            keys.onsuccess=()=>{for(const id of keys.result.slice(0,-100))tracks.delete(id)};
          }
        }catch{finish(null)}
      };
    });
  }
  function pulseWorker(pcm,rate,signal){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(scriptUrl,{name:'FlowLyrics local audio'});
      const finish=(data,error)=>{
        clearTimeout(timer);signal.removeEventListener('abort',cancel);worker.terminate();
        if(error)reject(error);else resolve(data);
      };
      const cancel=()=>finish(null,signal.reason);
      const timer=setTimeout(()=>finish(null,Error('Audio analysis timeout')),30000);
      signal.addEventListener('abort',cancel,{once:true});
      worker.onerror=()=>finish(null,Error('Audio worker unavailable'));
      worker.onmessage=({data})=>{
        if(data.error)finish(null,Error(data.error));
        else if(data.pulses)finish(data.pulses);
      };
      worker.postMessage({analyse:pcm,rate},[pcm.buffer]);
    });
  }
  let cacheEpoch=0;
  async function localPulses(bytes,signal){
    signal.throwIfAborted();
    if(!bytes.byteLength||bytes.byteLength>64*1024*1024)throw Error('Audio size');
    const epoch=cacheEpoch;
    const digest=await crypto.subtle?.digest('SHA-256',bytes).catch(()=>null);
    const key=digest&&'2:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    const cached=key&&await pulseStore('get',key);
    signal.throwIfAborted();
    if(cached)return {beats:cached,cache:'命中缓存'};
    const audio=await new OfflineAudioContext(1,1,12000).decodeAudioData(bytes);
    signal.throwIfAborted();
    if(audio.duration>900)throw Error('Long audio');
    const pcm=audio.getChannelData(0).slice();
    if(audio.numberOfChannels>1){
      const other=audio.getChannelData(1);
      for(let i=0;i<pcm.length;i++)pcm[i]=(pcm[i]+other[i])*.5;
    }
    const beats=await pulseWorker(pcm,audio.sampleRate,signal);
    signal.throwIfAborted();
    if(!validPulses(beats))throw Error('Invalid analysis');
    const stored=key&&epoch===cacheEpoch&&await pulseStore('put',key,beats);
    return {beats,cache:stored?'已缓存':'仅本次'};
  }
  let analysisTask;
  function stopAnalysis(){
    analysisTask?.controller.abort();analysisTask=null;
  }
  function resolvePulses(song,a,beats,settings,message){
    const url=song.localUrl||a.currentSrc||a.src;
    const wants=wantsAnalysis(settings,song,url,beats);
    const fallback=beats?.length>=2?'MR 拍点':'歌词计时';
    if(!wants||a.duration>900){
      if(analysisTask)stopAnalysis();
      message(wants?'长音频 · '+fallback:settings.analysis==='local'?'非本地音源 · '+fallback:fallback);
      return beats;
    }
    if(analysisTask?.song!==song||analysisTask.url!==url){
      stopAnalysis();
      const controller=new AbortController(),signal=controller.signal;
      const task=analysisTask={song,url,controller};
      task.promise=(async()=>{
        const response=await fetch(url,{signal});
        if(!response.ok||Number(response.headers.get('Content-Length'))>64*1024*1024)throw Error('Audio unavailable');
        return localPulses(await response.arrayBuffer(),signal);
      })().then(result=>{
        if(task===analysisTask)task.result=result;
        return result;
      }).catch(()=>{if(task===analysisTask)task.failed=true;return null});
    }
    const {result,failed}=analysisTask;
    message(failed?'分析不可用 · '+fallback:!result?'正在本机分析…':result.beats.length?
      '本机 · '+result.beats.length+' 个重音 · '+result.cache:'未检测到连续重音 · '+fallback);
    return result?.beats.length?result.beats:beats;
  }
  async function clear(){
    cacheEpoch++;
    const ok=await pulseStore('clear');
    if(analysisTask?.result)analysisTask.result.cache='仅本次';
    return ok;
  }
  return {localPulses,stopAnalysis,resolvePulses,clear,get task(){return analysisTask}};
}

export { createAnalysis };
