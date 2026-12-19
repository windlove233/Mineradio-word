// SPDX-License-Identifier: GPL-3.0-only
import { floor } from '../core/math.mjs';
import { songKey } from '../core/preferences.mjs';
import { beatSource, wantsAnalysis } from '../engine/audio.mjs';
import { renderMovie } from '../export/movie.mjs';
import { coverBitmap, kickTimes, playbackBeats, playbackMap, timingOffset } from './mineradio.mjs';

function createExportPanel({style,state,scriptUrl,analysis}){
  const exportBox=document.createElement('div');
  exportBox.id='flowlyrics-export';
  exportBox.innerHTML=`<button type="button" class="fx-mini-btn active">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
    <span>一键导出 MV</span></button>
    <select aria-label="MV 导出画质">
      <option>720p · 30 fps　快速预览</option>
      <option selected>1080p · 30 fps　高清</option>
      <option>1080p · 60 fps　流畅</option>
      <option>4K · 30 fps　超高清</option>
    </select>
    <details><summary>片段与编码设置</summary>
      <fieldset>
        <label>起点（秒）<input name="start" type="number" min="0" step=".01" value="0"></label>
        <label>终点（秒）<input name="end" type="number" min="0" step=".01" placeholder="到结尾"></label>
        <div class="flow-encoder" hidden>
          <strong>NVIDIA 显卡加速 · 可选</strong>
          <small aria-live="polite"></small>
          <button type="button" id="flow-ffmpeg">选择 ffmpeg.exe</button>
          <button type="button" id="flow-ffmpeg-off" hidden>停用加速</button>
        </div>
        <section hidden>
          <label>宽度<input name="width" type="number" min="320" max="3840" step="2" value="2560"></label>
          <label>高度<input name="height" type="number" min="240" max="2160" step="2" value="1440"></label>
          <label>帧率<select name="fps"><option>24</option><option>25</option><option>30</option><option>48</option><option>50</option><option>60</option><option>100</option><option selected>120</option></select></label>
          <label>目标码率 Mbps<input name="rate" type="number" min="2" max="200" value="48"></label>
          <label>视频编码<select name="codec"><option value="hevc">HEVC</option><option value="h264">H.264</option></select></label>
          <button type="button" id="flow-folder">选择保存目录</button>
          <button type="button" id="flow-default-folder">恢复下载目录</button>
          <small></small>
        </section>
        <button type="button" id="flow-batch">批量导出播放队列</button>
      </fieldset>
    </details>
    <progress hidden max="100" aria-label="导出进度"></progress>
    <button type="button" id="flow-open-folder" hidden>打开保存目录</button>
    <div class="fx-sub" role="status"></div>`;
  style.textContent+=`
    #flowlyrics-export{margin:4px 0 12px}
    #flowlyrics-export button{width:100%;height:38px;display:flex;gap:8px;align-items:center;justify-content:center;
      border-radius:11px;font-size:13px;background:linear-gradient(105deg,rgba(244,210,138,.16),rgba(244,210,138,.04))}
    #flowlyrics-export button:hover{background:rgba(244,210,138,.22)}
    #flowlyrics-export select{box-sizing:border-box;width:100%;margin-top:7px;padding:6px 9px;border:1px solid #ffffff24;
      border-radius:8px;color:#eee7d8;background:#ffffff0a;font:inherit;font-size:12px;cursor:pointer;color-scheme:dark}
    #flowlyrics-export option{background:#222629}
    #flowlyrics-export [hidden]{display:none!important}
    #flowlyrics-export details{margin-top:9px;font-size:12px}
    #flowlyrics-export summary{cursor:pointer;padding:6px 0}
    #flowlyrics-export fieldset{border:0;padding:0;min-width:0}
    #flowlyrics-export label{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:4px 0}
    #flowlyrics-export label :is(input,select){margin:0;width:47%;box-sizing:border-box;border:1px solid #ffffff24;
      border-radius:7px;color:inherit;background:#ffffff09;font:inherit;padding:5px}
    #flowlyrics-export small{display:block;overflow-wrap:anywhere;padding:5px 0}
    #flowlyrics-export .flow-encoder{margin:10px 0;padding:10px;border-radius:10px;background:#ffffff08}
    #flowlyrics-export .flow-encoder small{font-size:12px;line-height:1.5;opacity:.82}
    #flowlyrics-export button:not(:first-child),#flowlyrics-export fieldset button{margin-top:5px;color:inherit;cursor:pointer;border:1px solid #ffffff24}
    #flowlyrics-export progress{width:100%;height:6px;margin-top:7px;accent-color:#f4d28a}
    #flowlyrics-export .fx-sub{margin:6px 0 0;text-align:center;overflow-wrap:anywhere}`;
  const exportButton=exportBox.querySelector('button'),label=exportButton.querySelector('span');
  const status=exportBox.querySelector('[role=status]');
  const quality=exportBox.querySelector('select'),meter=exportBox.querySelector('progress');
  const advanced=exportBox.querySelector('fieldset'),custom=advanced.querySelector('section');
  const batch=advanced.querySelector('#flow-batch'),openFolder=exportBox.querySelector('#flow-open-folder');
  const field=name=>advanced.querySelector('[name="'+name+'"]');
  const folderLabel=()=>custom.querySelector('small').textContent=document.documentElement.dataset.flowlyricsFolder||'下载 / FlowLyrics';
  new MutationObserver(folderLabel).observe(document.documentElement,{attributes:true,attributeFilter:['data-flowlyrics-folder']});
  const profiles=[[1280,720,30,5],[1920,1080,30,12],[1920,1080,60,18],[3840,2160,30,38]];
  status.textContent='整首歌曲 · 保留原声';
  const encoder=advanced.querySelector('.flow-encoder');
  function syncEncoder(){
    const {flowlyricsNvenc,flowlyricsEncoder:mode,flowlyricsEncoderNote:note}=document.documentElement.dataset;
    const ready=flowlyricsNvenc==='1';
    encoder.hidden=!mode;
    encoder.querySelector('small').textContent=note||(ready?'已配置 FFmpeg，可选 2.5K · 120 fps 或自定义画质。':
      mode==='missing'?'原 FFmpeg 路径已失效。请重新选择，或继续使用通用编码。':
      '普通导出无需设置。使用 NVENC 请从可信来源选择 ffmpeg.exe。');
    encoder.querySelector('#flow-ffmpeg').textContent=ready?'更换 FFmpeg':'选择 ffmpeg.exe';
    encoder.querySelector('#flow-ffmpeg-off').hidden=!ready&&mode!=='missing';
    if(job)return;
    if(ready&&profiles.length===4){
      profiles.push([2560,1440,120,48,'hevc']);
      quality.add(new Option('2.5K · 120 fps　NVENC / 自定义'));
      quality.selectedIndex=4;
      custom.hidden=false;folderLabel();
      status.textContent='2560 × 1440 · HEVC · 约 360–600 MB/分钟';
    }else if(!ready&&profiles.length===5){
      const wasNative=quality.selectedIndex===4;
      profiles.pop();quality.remove(4);
      if(wasNative){quality.selectedIndex=1;custom.hidden=true;status.textContent='已切换到 1080p 通用编码';}
    }
  }
  quality.onchange=()=>{
    custom.hidden=quality.selectedIndex!==4;
    const [,,fps,mbps]=profiles[quality.selectedIndex];
    const seconds=window.audio?.duration;
    status.textContent=fps===120?field('width').value+' × '+field('height').value+' · '+field('fps').value+
      ' fps · '+field('codec').selectedOptions[0].textContent+' · '+field('rate').value+' Mbps':
      Number.isFinite(seconds)?'预计 '+Math.ceil(seconds*(mbps+.192)/8)+' MB · '+fps+' fps':'整首歌曲 · 保留原声';
  };
  custom.oninput=()=>quality.onchange();
  let batchLabel='';
  function showProgress({percent,remaining,ext}){
    meter.value=percent;
    const eta=remaining>0?' · 约剩 '+floor(remaining/60)+' 分 '+remaining%60+' 秒':'';
    status.textContent=batchLabel+(percent===100?'正在合并音画…':ext.toUpperCase()+' · '+percent+'%'+eta);
  }
  let job;
  syncEncoder();
  new MutationObserver(syncEncoder).observe(document.documentElement,{attributes:true,
    attributeFilter:['data-flowlyrics-nvenc','data-flowlyrics-encoder','data-flowlyrics-encoder-note']});
  function syncExport(){
    if(!state.enabled){
      job?.abort();
      exportBox.remove();
      return;
    }
    const page=document.querySelector('#fx-panel [data-fx-page="system"]');
    if(page&&exportBox.parentNode!==page)page.prepend(exportBox);
  }
  async function queuedLyrics(song){
    const custom=window.getCustomLyricEntry?.(song);
    if(custom?.text&&window.parseCustomLyricText)return window.parseCustomLyricText(custom.text);
    let payload=song.lyric?{lyric:song.lyric}:await window.readPersistentLyricCache?.(song);
    if(!payload&&song.hasLyric&&song.localFileId)
      payload=await window.desktopWindow?.readLocalMusicLyric?.(song.localFileId);
    if(!payload&&!song.localUrl&&window.lyricEndpointForSong&&window.apiJson)
      payload=await window.apiJson(window.lyricEndpointForSong(song),{timeoutMs:10000}).catch(()=>null);
    return window.parseLyricResponseToOriginalState?.(song,payload)?.lines||[];
  }
  batch.onclick=()=>startExport(true);
  exportButton.onclick=()=>startExport(false);
  async function startExport(all){
    if(job){job.abort();status.textContent='正在取消…';return;}
    if(!state.enabled)return;
    const song=window.playQueue?.[window.currentIdx],a=window.audio;
    const url=song?.localUrl||a?.currentSrc||a?.src;
    if(!song||!url||!Number.isFinite(a?.duration)||a.duration<=0){
      status.textContent='请先加载一首完整歌曲';return;
    }
    const queue=all?[...window.playQueue]:[song];
    if(all&&!window.confirm('按队列顺序导出 '+queue.length+' 首完整歌曲？不可读取的歌曲会跳过。'))return;
    const start=all?0:field('start').valueAsNumber||0;
    const end=all||!field('end').value?null:field('end').valueAsNumber;
    if(start<0||start>=a.duration||end!==null&&(!Number.isFinite(end)||end<=start)){
      status.textContent='请检查片段起止时间';return;
    }
    const native=quality.selectedIndex===4;
    const profile=native?[...['width','height','fps','rate'].map(k=>Number(field(k).value)),field('codec').value]:profiles[quality.selectedIndex];
    if(native&&Array.from(custom.querySelectorAll('input')).some(i=>!i.value||!i.reportValidity()))return;
    job=new AbortController();
    const {signal}=job;
    advanced.disabled=quality.disabled=true;meter.value=0;meter.hidden=false;openFolder.hidden=true;
    label.textContent='取消导出';
    status.textContent='正在读取音频…';
    try{
      const snapshot=structuredClone(state.saved),currentLines=structuredClone(window.lyricsLines||[]),currentOffset=timingOffset();
      const currentBeats=playbackBeats(),currentKicks=kickTimes(playbackMap()?.kicks),skips=[];
      for(const [index,item] of queue.entries()){
        signal.throwIfAborted();
        const title=item.name||item.title||'FlowLyrics';
        batchLabel=all?(index+1)+' / '+queue.length+' · '+title+' · ':'';
        status.textContent=batchLabel+'正在读取音频…';meter.value=0;
        let art;
        try{
          const local=snapshot.songs[songKey(item)];
          const options={...(local?.options||snapshot.global)};
          const input=item===song?url:item.localUrl||await window.fetchBeatPrefetchAudioUrl?.(item);
          if(!input)throw Error('Missing audio');
          const lyrics=item===song?currentLines:await queuedLyrics(item);
          const lines=lyrics.filter(v=>v&&!window.isNoLyricText?.(v.text));
          const offset=item===song?currentOffset:window.getLyricTimingOffsetForSong?.(item)||0;
          const cacheKey=item.localKey?window.localBeatDiskKey?.(item.localKey,'mr'):window.beatMapSongKey?.(item);
          const map=item===song?null:await window.readBeatDiskCache?.(cacheKey);
          const pulses=item===song?currentBeats:beatSource(map);
          if(options.record)art=await coverBitmap(item);
          signal.throwIfAborted();
          const result=await encodeSong(input,{title,artist:item.artist,lines,offset,options:{...options,art},
            points:local?.points,profile,start,end,kicks:item===song?currentKicks:kickTimes(map?.kicks),beats:Array.from(pulses||[],b=>{
              if(typeof b==='number')return b;
              const {time,strength,impact,low,body,snap}=b;
              return {time,strength,impact,low,body,snap};
            })},signal,item);
          signal.throwIfAborted();
          if(result.saved){
            openFolder.hidden=false;
            status.textContent='已保存 '+(result.size/1e6).toFixed(1)+' MB · '+result.saved;
            if(!all)window.showToast?.('MV 已保存');
            continue;
          }
          const link=document.createElement('a');
          link.download=title.replace(/[\\/:*?"<>|]/g,'_').slice(0,100)+' - FlowLyrics.'+result.ext;
          link.href=URL.createObjectURL(result.blob);
          document.body.append(link);
          link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(link.href),60000);
          status.textContent='已发起保存 · '+(result.blob.size/1e6).toFixed(1)+' MB · '+link.download;
          if(!all)window.showToast?.('MV 已生成，请查看下载或保存窗口');
        }catch(error){
          if(!all||signal.aborted)throw error;
          skips.push(title);
        }finally{art?.close();}
      }
      if(all)status.textContent=(native?'已保存 ':'已发起下载 ')+(queue.length-skips.length)+' / '+queue.length+
        (skips.length?' · 未完成 '+skips.join('、'):'');
    }catch(err){
      status.textContent=signal.aborted?'已取消导出':(err.userMessage||'导出失败，请尝试本地音频或检查编码支持');
      if(!signal.aborted)console.warn('FlowLyrics export',err.name);
    }finally{
      job=null;batchLabel='';advanced.disabled=quality.disabled=false;meter.hidden=true;label.textContent='一键导出 MV';
      syncEncoder();
    }
  };
  async function encodeSong(url,options,signal,item){
    const response=await fetch(url,{signal});
    if(!response.ok)throw Object.assign(Error(),{userMessage:'无法读取完整音源，请尝试本地文件'});
    const bytes=await response.arrayBuffer();
    signal.throwIfAborted();
    if(bytes.byteLength<=64*1024*1024&&wantsAnalysis(options.options,item,url,options.beats)){
      status.textContent='正在匹配整曲节奏…';
      try{
        const task=analysis.task;
        const running=task?.song===item&&task.url===url?await task.promise:null;
        const result=running||await analysis.localPulses(bytes.slice(0),signal);
        if(result?.beats.length){options.beats=result.beats;options.kicks=undefined;}
      }catch{signal.throwIfAborted()}
      signal.throwIfAborted();
    }
    status.textContent='正在解码音频…';
    const audio=await new OfflineAudioContext(2,1,48000).decodeAudioData(bytes);
    signal.throwIfAborted();
    const from=Math.round(options.start*audio.sampleRate);
    const to=options.end==null?audio.length:Math.min(audio.length,Math.round(options.end*audio.sampleRate));
    if(from>=to)throw Object.assign(Error(),{userMessage:'导出片段超出音频时长'});
    const pcm=Array.from({length:Math.min(2,audio.numberOfChannels)},(_,i)=>
      from||to<audio.length?audio.getChannelData(i).slice(from,to):audio.getChannelData(i));
    const task={...options,pcm,start:from/audio.sampleRate,total:audio.duration,sampleRate:audio.sampleRate};
    status.textContent='正在准备编码器…';
    if(scriptUrl&&typeof Worker==='function'&&typeof OffscreenCanvas==='function'){
      const result=await backgroundMovie(task,signal);
      if(result)return result;
    }
    signal.throwIfAborted();
    if(task.profile[4])throw Object.assign(Error(),{userMessage:'后台线程不可用，无法启动 NVENC'});
    return renderMovie(task,signal,showProgress);
  }
  function backgroundMovie(task,signal){
    return new Promise((resolve,reject)=>{
      let worker;
      try{worker=new Worker(scriptUrl,{name:'FlowLyrics export'});}
      catch{return resolve(null);}
      let started=false,channel;
      const native=!!task.profile[4];
      const tag='flowlyrics-nvenc-v1',id=native?crypto.randomUUID():null;
      const timeout=setTimeout(()=>finish(null),8000);
      const cancel=()=>finish(null,signal.reason);
      function finish(result,error){
        clearTimeout(timeout);
        signal.removeEventListener('abort',cancel);
        if(channel&&!result?.saved)window.postMessage({tag,id,cancel:true},location.origin);
        channel?.port1.close();
        worker.terminate();
        if(error)reject(error);else resolve(result);
      }
      signal.addEventListener('abort',cancel,{once:true});
      worker.onerror=e=>{
        e.preventDefault();
        finish(null,started?Error('Worker failed'):null);
      };
      worker.onmessageerror=()=>finish(null,Error('Worker message failed'));
      worker.onmessage=({data})=>{
        if('ready' in data){
          if(!data.ready||(!native&&!data.codecs))return finish(null);
          clearTimeout(timeout);
          try{
            const transfers=task.pcm.map(samples=>samples.buffer);
            if(native){
              channel=new MessageChannel();
              window.postMessage({tag,id},location.origin,[channel.port2]);
              task.port=channel.port1;transfers.push(task.port);
            }
            worker.postMessage(task,transfers);
            started=true;
          }catch{finish(null);}
        }else if(data.progress)showProgress(data.progress);
        else if(data.error)finish(null,Object.assign(Error(data.reason),{userMessage:data.error}));
        else finish(data.result);
      };
    });
  }
  return {syncExport,exportBox};
}

export { createExportPanel };
