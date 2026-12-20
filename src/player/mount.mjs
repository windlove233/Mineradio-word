// SPDX-License-Identifier: GPL-3.0-only
import { preferences } from '../core/preferences.mjs';
import { lyricTime } from '../engine/lyrics.mjs';
import { schedule } from '../engine/schedule.mjs';
import { createAnalysis } from './analysis.mjs';
import { createConsole } from './console.mjs';
import { createExportPanel } from './export-panel.mjs';
import { guardFallbackNotices, kickTimes, playbackBeats, playbackMap, timingOffset } from './mineradio.mjs';
import { createRenderer } from '../render/renderer.mjs';

function mount(){
  guardFallbackNotices(window);
  const scriptUrl=document.currentScript?.src;
  if(document.getElementById('flowlyrics-stage'))return;
  const canvas=document.createElement('canvas');
  canvas.id='flowlyrics-stage';
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;display:none';
  // The desktop shell is transformed and therefore creates its own stacking context.
  // Mount next to the native stage so the shell's controls stay above the artwork.
  const nativeStage=document.getElementById('canvas-container');
  const bar=document.getElementById('bottom-bar');
  if(!nativeStage||!bar)return;
  nativeStage.after(canvas);
  const preview=createRenderer(canvas);
  if(!preview){canvas.remove();return;}
  const {resize,draw,textures,home}=preview;
  // Store the overlay separately from MR's numeric shader preset.
  const storageKey='flowlyrics.preferences.v2';
  let saved=preferences();
  try{saved=preferences(JSON.parse(localStorage.getItem(storageKey)||localStorage.getItem('flowlyrics.preferences.v1')));}catch{}
  const state={saved,settings:saved.global,points:[],selectedSong:null,enabled:false};
  function persist(){
    state.saved.enabled=state.enabled;
    try{localStorage.setItem(storageKey,JSON.stringify(state.saved));return true;}
    catch{window.showToast?.('悬浮歌词设置未能保存');return false;}
  }
  let score,track,media,token,length,duration,failed=false;
  const grid=document.getElementById('preset-grid');
  if(!grid){canvas.remove();return;}
  const card=document.createElement('div');
  card.id='flowlyrics-preset';
  card.className='preset-card';
  card.dataset.preset='flowlyrics';
  card.tabIndex=0;
  card.setAttribute('role','button');
  card.setAttribute('aria-keyshortcuts','Alt+Shift+L');
  card.title='悬浮歌词 · Alt + Shift + L 切换';
  card.innerHTML=`
    <div class="pc-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
      <path d="M2 18C10 18 10 6 22 6M3 7h5M3 10h3M16 15h5M14 18h7"/></svg></div>
    <div class="pc-name">悬浮歌词 <span class="pc-name-en">FLOW LYRICS</span></div>
    <div class="pc-desc">空间运镜 · 曲线引导</div>`;
  const style=document.createElement('style');
  style.textContent=`
    #flowlyrics-preset:focus-visible{outline:2px solid var(--fc-accent);outline-offset:2px}
    body.flowlyrics-on #bottom-bar.visible:not(.soft-hidden),body.flowlyrics-on #top-right .icon-btn,
    body.flowlyrics-on #bottom-handle,body.flowlyrics-on .desktop-window-controls button,
    body.flowlyrics-on #fx-fab,body.flowlyrics-on #playlist-panel.peek{background-color:rgba(0,0,0,.65)!important}
    body.flowlyrics-home #flowlyrics-stage{z-index:1!important}
    body.flowlyrics-home #canvas-container,body.flowlyrics-on #canvas-container{opacity:0!important}
  `;
  document.head.append(style);
  const analysis=createAnalysis(scriptUrl);
  const {resolvePulses,stopAnalysis}=analysis;
  const panel=createExportPanel({style,state,scriptUrl,analysis});
  const {syncProfile,syncConsole,status}=createConsole({state,style,analysis,persist,update,...panel});
  // MR reserves numeric IDs for its shaders. Keep the underlying preset intact
  // so an exit restores its exact settings without saving an invalid shader ID.
  function syncGrid(){
    if(card.parentNode!==grid)grid.insertBefore(card,grid.children[1]||null);
    card.setAttribute('aria-pressed',String(state.enabled));
    for(const el of grid.querySelectorAll('.preset-card')){
      const active=el===card?state.enabled:!state.enabled&&Number(el.dataset.preset)===window.fx?.preset;
      if(el.classList.contains('active')!==active)el.classList.toggle('active',active);
    }
  }
  new MutationObserver(syncGrid).observe(grid,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  grid.addEventListener('click',event=>{
    const selected=event.target.closest('.preset-card');
    if(!selected)return;
    if(selected===card){
      selectMode(true);
      window.toggleFxPanel?.(false);
    }
    else if(state.enabled)selectMode(false);
  },true);
  card.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)card.click();
    }
  });
  let view='initial';
  function visible(next){
    if(view===next)return;
    view=next;
    canvas.hidden=!next;
    canvas.style.display=next?'block':'none';
    document.body.classList.toggle('flowlyrics-on',next==='player');
    document.body.classList.toggle('flowlyrics-home',next==='home');
    state.previous=undefined;
  }
  function selectMode(on){
    if(on&&pending===undefined)pending=requestAnimationFrame(frame);
    if(!on)stopAnalysis();
    state.enabled=on;failed=false;
    persist();syncConsole();
    syncGrid();update();
  }
  // Let MR own the edge detection and panel timers. Only help when the bar is
  // completely hidden and its usual narrow hover target cannot be reached.
  window.addEventListener('mousemove',e=>{
    if(view!=='player'||e.clientY<innerHeight-22||!window.audio||!window.playQueue?.[window.currentIdx]||
      document.body.matches('.splash-active,.empty-home-active,.home-wallpaper-preview')||
      document.querySelector('#playlist-panel.peek,#fx-panel.peek')||
      window.isBottomControlsSuppressedForShelf?.())return;
    if(!bar.classList.contains('visible')||bar.classList.contains('soft-hidden'))
      window.revealBottomControls?.(900);
  },{passive:true});
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyL'||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||
        e.defaultPrevented||e.isComposing||window.isTypingTarget?.(e.target)||
        document.querySelector('[role="dialog"][aria-modal="true"]:not([aria-hidden=true]).show, [id$="-modal"].show,dialog[open]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)selectMode(!state.enabled);
  },true);
  function refresh(){
    if(!state.enabled||failed||document.hidden||document.body.matches('.splash-active')){
      visible(false);return;
    }
    const song=window.playQueue?.[window.currentIdx];
    if(state.selectedSong!==song)syncProfile(song);
    if(document.body.matches('.empty-home-active,.home-wallpaper-preview')){
      visible('home');
      if(resize(undefined,undefined,state.settings.performance)||state.previous!=='home')home(state.settings.lines);
      state.previous='home';return;
    }
    if(window.shelfPinnedOpen||window.shelfManager?.hasOpenContent?.()){
      visible(false);return;
    }
    const a=window.audio;
    if(!a){visible(false);return;}
    // On a failed switch MR can still expose the previous audio URL.
    const stale=Number.isFinite(a.__mineradioTrackSwitchToken)&&Number.isFinite(window.trackSwitchToken)&&
      a.__mineradioTrackSwitchToken!==window.trackSwitchToken;
    if(stale||!song||!(a.currentSrc||a.src||a.srcObject)||a.error){stopAnalysis();visible(false);return;}
    const lyrics=window.lyricsLines||[];
    const seconds=Number.isFinite(a.duration)?a.duration:0;
    const mr=playbackBeats(),beats=resolvePulses(song,a,mr,state.settings,status);
    const kicks=state.settings.cut&&state.settings.follow==='line'&&beats===mr?playbackMap()?.kicks:undefined;
    if(state.source!==lyrics||length!==lyrics.length||track!==song||media!==a||
        token!==window.trackSwitchToken||duration!==seconds||score?.beatSource!==beats||score?.kickSource!==kicks){
      const usable=lyrics.filter(v=>v && !window.isNoLyricText?.(v.text));
      textures.clear();
      score=schedule(usable,song.name||song.title,song.artist,seconds,{...state.settings,art:state.artwork},state.points,beats,kickTimes(kicks));
      score.kickSource=kicks;
      score.beatSource=beats;
      state.source=lyrics;length=lyrics.length;track=song;media=a;
      token=window.trackSwitchToken;duration=seconds;state.previous=undefined;
    }
    visible('player');
    const time=lyricTime(a.currentTime,timingOffset(),state.settings.delay);
    if(!resize(undefined,undefined,state.settings.performance) && state.previous===time)return;
    draw(score,time,!a.paused&&window.analyser?window.timeDomainData:null,a.currentTime,beats,window.analyser?.context?.sampleRate||48000);
    state.previous=time;
  }
  function update(){
    try{refresh();}catch(error){
      failed=true;state.enabled=false;visible(false);syncConsole();syncGrid();console.error('FlowLyrics',error);
      window.showToast?.('悬浮歌词暂不可用，已恢复原版画面');
    }
  }
  let pending,lastPaint=-Infinity;
  function frame(){
    pending=undefined;
    if(!state.enabled||failed)return;
    const fps={eco:30,balanced:60,high:120,ultra:60}[state.settings.performance];
    const interval=1000/fps,now=performance.now();
    if(now-lastPaint>=interval-.45||window.audio?.paused||document.hidden){
      update();
      lastPaint=now-lastPaint>interval*2||window.audio?.paused?now:lastPaint+interval;
    }
    if(failed)return;
    // Keep a separate clock for high refresh displays when Chromium groups
    // animation callbacks into bursts. Draw only on new media timestamps.
    if(fps===120&&!document.hidden&&!window.audio?.paused&&view==='player'){
      pending=setTimeout(frame,Math.max(1,lastPaint+interval-performance.now()-.35));
    }else pending=requestAnimationFrame(frame);
  }
  syncGrid();visible(false);
  if(state.saved.enabled===true)selectMode(true);
}

export { mount };
