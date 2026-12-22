// SPDX-License-Identifier: GPL-3.0-only
import { mountEditor } from '../../studio/app.mjs';
import { playbackBeats, playbackMap, kickTimes, timingOffset } from './mineradio.mjs';
import { readProgram, writeProgram } from '../core/program.mjs';

export async function openEditor(state,analysis,apply){
  const track=state.selectedSong,a=window.audio,token=window.trackSwitchToken;
  const url=track?.localUrl||a?.currentSrc||a?.src;
  const current=()=>track===window.playQueue?.[window.currentIdx]&&state.selectedSong===track&&
    token===window.trackSwitchToken&&a===window.audio&&state.enabled&&url===(track.localUrl||a.currentSrc||a.src);
  if(!track||!a||!url||!current()||!Number.isFinite(a.duration)||a.duration<=0)
    throw Error('请等待当前歌曲加载完成');
  if(a.duration>900)throw Error('编排器支持 15 分钟以内的歌曲');
  const abort=new AbortController(),signal=abort.signal;
  const dialog=document.createElement('dialog');
  dialog.id='flow-editor';
  dialog.setAttribute('aria-label','单曲 MV 编排');
  dialog.style.cssText='width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:auto;cursor:auto;-webkit-app-region:no-drag';
  const container=document.createElement('div'),root=container.attachShadow({mode:'open'});
  dialog.append(container);
  root.innerHTML=MR_EDITOR_HTML;
  const $=id=>root.getElementById(id);
  root.querySelector('h1').textContent='单曲 MV 编排';
  root.querySelector('header small').textContent='MINERADIO VISUALS　·　FLOW LYRICS';
  root.querySelector('nav').innerHTML='<button id="back">返回 MR</button><button id="apply" class="primary" disabled>应用到本曲</button>';
  $('demo').remove();
  $('sourceHelp').textContent='直接使用当前歌曲、歌词与校准。试听、拖动和循环不会改变播放器进度。';
  $('saveHelp').textContent='应用后会保存本曲的视觉设置与时间轴。回到视觉控制台的「系统」即可导出 MV。';
  $('fileHelp').remove();
  const main=root.querySelector('main');
  main.hidden=true;
  dialog.tabIndex=-1;
  $('status').textContent='正在读取当前歌曲和节拍…';
  let editor,resume=false,finish;
  const closed=new Promise(resolve=>{finish=resolve;});
  function close(){
    if(signal.aborted)return;
    abort.abort();editor?.stop();dialog.close();dialog.remove();
    if(resume&&current())a.play().catch(()=>{});
    finish();
  }
  $('back').onclick=()=>{
    if(!editor?.dirty||window.confirm('放弃还未应用的编排并返回 MR？'))close();
  };
  dialog.oncancel=e=>{e.preventDefault();$('back').click();};
  document.body.append(dialog);
  dialog.showModal();dialog.focus();
  try{
    const response=await fetch(url,{signal});
    if(!response.ok||Number(response.headers.get('Content-Length'))>64*1024*1024)
      throw Error('无法读取音源，请使用 64 MB 以内的本地音乐');
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength>64*1024*1024)throw Error('音源超过 64 MB');
    const rate=24000,buffer=await new OfflineAudioContext(2,1,rate).decodeAudioData(bytes);
    signal.throwIfAborted();
    if(!current())throw Error('歌曲已切换，请重新打开编排');
    const task=analysis.task;
    if(task?.song===track&&task.url===url)await task.promise;
    signal.throwIfAborted();
    if(!current())throw Error('歌曲已切换，请重新打开编排');
    const mr=playbackBeats();
    const beats=analysis.resolvePulses(track,a,mr,state.settings,()=>{});
    const song={title:track.name||track.title||'未命名',artist:track.artist,
      lines:(window.lyricsLines||[]).filter(v=>v&&!window.isNoLyricText?.(v.text)),
      beats,kicks:beats===mr?kickTimes(playbackMap()?.kicks):[],art:state.artwork,
      offset:timingOffset(),buffer,duration:buffer.duration,rate};
    // Preview has an independent clock so seeking never advances MR's queue.
    resume=!a.paused;a.pause();
    main.hidden=false;
    editor=mountEditor(root,{song,frame:state.exportFrame,settings:state.settings,points:state.points,
      position:Math.min(a.currentTime,buffer.duration),volume:a.muted?0:a.volume});
    a.addEventListener('play',()=>{resume=false;editor.pause();},{signal});
    $('apply').disabled=false;
    $('apply').onclick=()=>{
      try{
        if(!current())throw Error('歌曲已切换，无法覆盖其他歌曲。请返回 MR。');
        const {settings,points}=editor.snapshot();
        apply(readProgram(writeProgram(settings,points),state.settings,a.duration));
        if(editor.direction!==state.exportFrame.direction)state.exportFrame.setOrientation(editor.direction);
        close();
      }catch(error){$('status').textContent=error.message;}
    };
    await closed;
  }catch(error){
    if(signal.aborted)return;
    close();throw error;
  }
}
