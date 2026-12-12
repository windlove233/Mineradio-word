// SPDX-License-Identifier: GPL-3.0-only
// FlowLyrics for Mineradio 2.2.0. World units are independent of display pixels.
(function () {
  'use strict';
  const clamp = (x, lo=0, hi=1) => Math.min(hi, Math.max(lo,x));
  const smooth = x => (x=clamp(x), x*x*(3-2*x));
  const mix = (a,b,p) => a+(b-a)*p;
  const {sin, cos, floor} = Math;
  const codepoints = s => Array.from(String(s || ''));
  const graphemes = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;
  const chars = s => graphemes ? Array.from(graphemes.segment(s),g=>g.segment) : codepoints(s);
  const unit = ch => /[^\x00-\xff]/.test(ch) ? 1 : .596;
  function layout(text, native, start, span, translation=false) {
    const letters=chars(text);
    const widths=letters.map(unit);
    const width=widths.reduce((a,b)=>a+b,0);
    const size=Math.min(translation?13:18, 234/Math.max(width,1));
    const rows=Math.min(4,Math.max(1,Math.ceil(width*(translation?10:12)/234)));
    const rowSize=Math.max(size,Math.min(translation?13:18,226*rows/(width+1)));
    let pos=0, index=0;
    const groups=Array.from({length:rows},()=>[]);
    for(let j=0;j<letters.length;j++) {
      const w=widths[j], word=native.find(v=>index>=v.c0 && index<v.c1);
      const progress=pos/Math.max(1,width);
      const onset=word ? clamp(word.t-start,0,span*.96)
        : progress*Math.min(1.45,span*.48);
      const hold=word ? Math.min(Number(word.d)||0,span-onset) : 0;
      groups[Math.min(rows-1,floor((pos+w/2)*rows/width))].push({
        ch: letters[j],w, onset,hold, progress
      });
      pos+=w;
      index+=letters[j].length;
    }
    groups.forEach((row,r)=>{
      const length=row.reduce((a,v)=>a+v.w,0);
      const font=Math.min(rowSize,238/Math.max(1,length));
      let x=-length*font/2;
      for(const v of row) {
        v.x=x+v.w*font/2;
        v.y=r*rowSize*1.2;
        v.font=font;
        x+=v.w*font;
      }
    });
    return {glyphs:groups.flat(), height:rowSize*1.2*rows};
  }
  function plan(lines,title,artist,duration) {
    const sorted=(lines||[]).filter(v=>v && !v.fallback && Number.isFinite(v.t) &&
      v.t>=0 && typeof v.text==='string' && v.text.trim()).slice().sort((a,b)=>a.t-b.t);
    const cues=[];
    for(const v of sorted) {
      const last=cues.at(-1),text=v.text.trim();
      if(last && v.t-last.t<.05) {
        if(text!==last.text && !last.translation) last.translation=text;
        continue;
      }
      cues.push({t:v.t,text,translation:String(v.translation||'').trim(),
        words:(v.words||[]).filter(w=>Number.isFinite(w.t)&&w.c1>w.c0)});
    }
    if(!cues.length || cues[0].t>3.2)
      cues.unshift({t:0,text:title||'♪',translation:artist||'',words:[],cover:true});
    const count=cues.length;
    cues.forEach((v,i)=>{
      const span=Math.max(.05,(cues[i+1]?.t || (duration>v.t?duration:v.t+6))-v.t);
      v.span=span;
      v.main=layout(v.text,v.words,v.t,span);
      v.sub=layout(v.translation,[],v.t,span,true);
      v.height=v.main.height+(v.translation ? v.sub.height+4 : 0);
      v.x=i*258;
      v.y=64*sin(i*1.94)+25*sin(i*.733);
      v.z=490+65*cos(i*1.73);
      v.arrive=v.t+Math.min(.18,span*.15);
      v.depart=v.t+span-Math.min(1.35,span*.41);
    });
    // Each segment has an approach and a glide. Bounded tangents prevent overshoot.
    const keys=[];
    cues.forEach((v,i)=>{
      keys.push([v.arrive,i-.065],[v.depart,i+(i===count-1?.045:.093)]);
    });
    const slopes=keys.slice(1).map(([t,u],i)=>(u-keys[i][1])/(t-keys[i][0]));
    keys.forEach((k,i)=>{
      const a=slopes[i-1]||0,b=slopes[i]||0;
      k.push(a*b ? 2*a*b/(a+b) : 0);
    });
    function position(t) {
      let lo=0, hi=keys.length-1;
      if(t<=keys[0][0])return keys[0][1];
      if(t>=keys[hi][0])return keys[hi][1];
      while(hi-lo>1) {
        const mid=(lo+hi)>>1;
        if(keys[mid][0]<=t)lo=mid;else hi=mid;
      }
      const [a,u,m]=keys[lo],[b,v,n]=keys[hi],p=(t-a)/(b-a);
      return mix(u,v,smooth(p))+(b-a)*p*(1-p)*((1-p)*m-p*n);
    }
    return {cues,position};
  }
  function point(cues,u) {
    const i=clamp(floor(u),0,cues.length-1), a=cues[i], b=cues[i+1]||a;
    const p=smooth(u-i);
    return {x:u*258,y:mix(a.y,b.y,p),z:mix(a.z,b.z,p)};
  }
  // This function never reads the clock. Once traced, the line is fixed in world space.
  function trail(cues,u) {
    const p=point(cues,u);
    const i=clamp(floor(u),0,cues.length-1),a=cues[i],b=cues[i+1]||a;
    p.y+=mix(a.height,b.height,smooth(u-i))*.5+29+8*sin(u*4.35)+5*cos(u*6.2);
    p.z+=12;
    return p;
  }
  function camera(score,t) {
    const u=score.position(t),p=point(score.cues,u);
    p.z-=421+27*cos(u*3.5+t*.56);
    p.y+=6*sin(t*.64)+10*sin(u*Math.PI*2);
    p.roll=.018*sin(u*3.5)+.013*sin(t*.48);
    p.u=u;
    // Independent, strictly ordered lead. Side-to-side distance changes with phrasing.
    p.head=mix(u,score.position(t+.34),.65)+.24+.075*sin(3.7*u)+.06*smooth(t/8);
    return p;
  }
  function project(cam,p) {
    const k=420/(p.z-cam.z);
    return {x:(p.x-cam.x)*k,y:(p.y-cam.y)*k,k};
  }
  if(typeof module==='object' && module.exports && typeof document==='undefined'){
    module.exports={plan,point,trail,camera,project};return;
  }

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
  const ctx=canvas.getContext('2d',{alpha:false});
  const ink='#223f44';
  const pi=Math.PI;
  let width,height,scale,paper;
  function resize() {
    const ratio=Math.min(devicePixelRatio||1,2,2560/Math.max(1,innerWidth));
    const w=Math.max(1,Math.round(innerWidth*ratio)),h=Math.max(1,Math.round(innerHeight*ratio));
    if(w===width && h===height)return false;
    canvas.width=width=w;canvas.height=height=h;
    scale=Math.min(w,h)/310;
    paper=document.createElement('canvas');
    paper.width=w;paper.height=h;
    const c=paper.getContext('2d');
    const g=c.createRadialGradient(w*.46,h*.41,0,w*.46,h*.41,Math.hypot(w,h)*.62);
    g.addColorStop(0,'#fffaf0');g.addColorStop(.54,'#f7efde');g.addColorStop(1,'#dfcdb9');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    const data=c.getImageData(0,0,w,h);
    let seed=207;
    for(let i=0;i<data.data.length;i+=4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const delta=(seed>>>29)-3;
      for(let j=0;j<3;j++) data.data[i+j]+=delta;
    }
    c.putImageData(data,0,0);return true;
  }
  function stroke(points,alpha,weight){
    ctx.beginPath();
    points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.globalAlpha=clamp(alpha);ctx.lineWidth=weight;ctx.stroke();
  }
  function drawTrail(cues,cam) {
    // Fixed sampling grid and an interpolated last point keep the ink stable on seeks.
    const grid=96;
    const rear=floor((cam.u-(width/scale+220)/258)*grid);
    const points=[];
    for(let j=rear;j<cam.head*grid;j++)points.push(project(cam,trail(cues,j/grid)));
    points.push(project(cam,trail(cues,cam.head)));
    stroke(points,.79,.83);
  }
  function drawCue(v,i,cam,t) {
    const p=project(cam,v), age=t-v.t, offset=Math.abs(i-cam.u);
    const alpha=(1-smooth((offset-.25)/.97))*smooth((age+1.15)/.95);
    if(alpha<.003)return;
    ctx.save();
    ctx.translate(p.x,p.y);ctx.scale(p.k,p.k);
    const anchor=sin(i*1.41)*65;
    if(i%3!==1){
      const rise=smooth((age+.38)/.59),leave=smooth((age-Math.min(2.4,v.span*.53))/.7);
      const cut=v.height*.5+10, reach=height/scale+90;
      for(const sign of [-1,1])stroke([
        {x:anchor,y:sign*mix(reach,cut,rise)},
        {x:anchor,y:sign*mix(reach+8,cut,leave)}
      ],alpha*.86*(1-leave),1.05);
    }
    const ringStart=v.words.length ? v.words.reduce((a,b)=>b.d>a.d?b:a).t-v.t : Math.min(1.28,v.span*.31);
    for(const delay of [0,.38]){
      const q=(age-ringStart-delay)/1.85;
      if(q<=0||q>=1)continue;
      ctx.globalAlpha=alpha*(1-smooth(q))*.56;
      ctx.lineWidth=.65+3*Math.exp(-18*q);ctx.beginPath();
      ctx.arc(anchor,4,1+96*(1-(1-q)**2),0,pi*2);ctx.stroke();
    }
    for(const [row,sub] of [[v.main,false],[v.sub,true]]){
      let font='';
      for(const glyph of row.glyphs) {
        const d=age-glyph.onset-(sub?.085:0);
        const a=smooth((d+.22)/.37);
        const breathe=glyph.hold>.46?smooth(d/glyph.hold):0;
        ctx.globalAlpha=alpha*(.15*smooth((d+.86)/.62)+.85*a)*(sub?.83:1);
        const face=glyph.font+'px '+(sub?'"DengXian Light","Microsoft YaHei",sans-serif':'"Courier New","DengXian Light",monospace');
        if(font!==face)ctx.font=font=face;
        const y=glyph.y-v.height/2+glyph.font*.56+(sub?v.main.height+4:0);
        ctx.fillText(glyph.ch,glyph.x*(1+.014*breathe),y+4*(1-a)-breathe*.55);
      }
    }
    ctx.restore();
  }
  function draw(score,t,bins) {
    const cam=camera(score,t);
    ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
    ctx.setTransform(scale,0,0,scale,width/2,height*.466);
    ctx.strokeStyle=ctx.fillStyle=ink;ctx.lineCap=ctx.lineJoin='round';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.save();ctx.rotate(cam.roll);
    drawTrail(score.cues,cam);
    const i=floor(cam.u);
    for(let j=Math.max(0,i-1);j<=Math.min(score.cues.length-1,i+2);j++)
      drawCue(score.cues[j],j,cam,t);
    ctx.restore();
    const wave=[];
    for(let j=0;j<=32;j++){
      const amp=bins?.length?Math.abs(bins[floor(j*(bins.length-1)/32)]-128):0;
      wave.push({x:(j-16)*4.62,y:height*.333/scale+(j%2?1:-1)*Math.min(24,.6+amp*.25)});
    }
    stroke(wave,.9,1.13);
  }

  // Only a deliberate selection enters this mode. Carry it across songs, not launches.
  let enabled=false,score,source,track,media,token,length,duration,previous,failed=false;
  const button=document.createElement('button');
  button.type='button';button.id='flowlyrics-toggle';button.className='fx-mini-btn';
  button.style.cssText='width:100%;min-height:34px;margin:6px 0 12px;cursor:pointer';
  const group=document.querySelector('#lyric-display-mode-seg');
  group?.before(button);
  const mode=document.createElement('button');
  mode.type='button';mode.id='flowlyrics-mode';
  mode.setAttribute('aria-keyshortcuts','Alt+Shift+L');
  mode.innerHTML='<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 8h5m3 0h6M2 12h9m3 0h4M2 16h5M13 2v3m-1.5-1.5h3"/></svg><span></span>';
  bar.append(mode);
  const exit=document.createElement('button');
  exit.type='button';exit.id='flowlyrics-exit';
  exit.innerHTML='<span aria-hidden="true">←</span> 退出悬浮歌词 <kbd>Esc</kbd>';
  exit.title='返回原版画面，音乐继续播放';
  exit.setAttribute('aria-keyshortcuts','Escape');
  exit.hidden=true;
  canvas.after(exit);
  const style=document.createElement('style');
  style.textContent=`
    #flowlyrics-toggle[aria-pressed=true]{color:#233f43;background:#f5ebd8}
    #flowlyrics-mode,#flowlyrics-exit{
      display:inline-flex;align-items:center;gap:7px;box-sizing:border-box;
      padding:0 13px;height:33px;border-radius:18px;white-space:nowrap;
      font:500 13px/1 "Microsoft YaHei UI",sans-serif;color:#fff;
      background:rgba(25,36,40,.84);border:1px solid #ffffff38;
      box-shadow:0 2px 10px #15222114;cursor:pointer;-webkit-app-region:no-drag;
    }
    #bottom-bar #flowlyrics-mode{position:absolute;left:50%;top:-39px;transform:translateX(-50%)}
    #bottom-bar:not(.visible) #flowlyrics-mode,#bottom-bar.soft-hidden #flowlyrics-mode,
    #flowlyrics-exit[hidden]{display:none}
    #flowlyrics-exit{position:fixed;left:50%;transform:translateX(-50%);top:clamp(74px,10vh,94px);
      z-index:5;color:#234045;background:#fffaf0e8;border-color:#243a4033}
    #flowlyrics-exit kbd{font:11px/16px monospace;border:1px solid #25434740;border-radius:4px;padding:0 4px}
    #flowlyrics-mode:hover,#flowlyrics-exit:hover{background:#213e42;color:white}
    #flowlyrics-mode:focus-visible,#flowlyrics-exit:focus-visible{outline:2px solid #429a94;outline-offset:3px}
    body.flowlyrics-on #bottom-bar.visible:not(.soft-hidden),body.flowlyrics-on #top-right .icon-btn,
    body.flowlyrics-on #bottom-handle,body.flowlyrics-on .desktop-window-controls button,
    body.flowlyrics-on #playlist-panel.peek{background-color:rgba(32,46,48,.82)!important}
    body.flowlyrics-on #canvas-container{opacity:0!important}
  `;
  document.head.append(style);
  function label(){
    button.textContent='悬浮歌词  ·  '+(enabled?'已开启':'已关闭')+'    Alt + Shift + L';
    button.setAttribute('aria-pressed',String(enabled));
    mode.querySelector('span').textContent=enabled?'返回原版':'悬浮歌词';
    mode.title=(enabled?'返回原版画面':'切换到悬浮歌词')+'  ·  Alt + Shift + L';
    mode.setAttribute('aria-pressed',String(enabled));
  }
  function visible(show){
    if(canvas.hidden===!show && canvas.style.display===(show?'block':'none'))return;
    canvas.hidden=!show;
    exit.hidden=!show;
    canvas.style.display=show?'block':'none';
    document.body.classList.toggle('flowlyrics-on',show);
    previous=undefined;
  }
  function selectMode(on){
    enabled=on;failed=false;
    label();refresh();
    window.holdBottomControlsVisible?.(1800);
  }
  for(const el of [button,mode,exit]){
    el.addEventListener('click',e=>{
      e.stopPropagation();
      selectMode(el!==exit&&!enabled);
    });
  }
  // Let MR own the edge detection and panel timers. Only help when the bar is
  // completely hidden and its usual narrow hover target cannot be reached.
  window.addEventListener('mousemove',e=>{
    if(e.clientY<innerHeight-22||!window.audio||!window.playQueue?.[window.currentIdx]||
      document.body.matches('.splash-active,.empty-home-active,.home-wallpaper-preview')||
      document.querySelector('#playlist-panel.peek,#fx-panel.peek')||
      window.isBottomControlsSuppressedForShelf?.())return;
    if(!bar.classList.contains('visible')||bar.classList.contains('soft-hidden'))
      window.revealBottomControls?.(900);
  },{passive:true});
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||window.isTypingTarget?.(e.target)||
        document.querySelector('[role="dialog"][aria-modal="true"]:not([aria-hidden=true]).show, [id$="-modal"].show,dialog[open]'))return;
    const shortcut=e.altKey&&e.shiftKey&&e.code==='KeyL'&&!e.ctrlKey&&!e.metaKey;
    const escape=!canvas.hidden&&(e.key==='Escape'||e.code==='Escape')&&
      !e.altKey&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey;
    if(!shortcut&&!escape)return;
    if(escape&&(window.miniQueueOpen||document.querySelector('#fx-panel.show,#playlist-panel.show,#search-results.show')))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)selectMode(!enabled);
  },true);
  function refresh(){
    if(!enabled||failed||document.hidden||!window.audio||
       document.body.matches('.splash-active,.empty-home-active,.home-wallpaper-preview')||
       window.shelfPinnedOpen||window.shelfManager?.hasOpenContent?.()){
      visible(false);return;
    }
    const a=window.audio;
    const song=window.playQueue?.[window.currentIdx];
    if(!song||!(a.currentSrc||a.src||a.srcObject)||a.error){visible(false);return;}
    const lyrics=window.lyricsLines||[];
    const seconds=Number.isFinite(a.duration)?a.duration:0;
    if(source!==lyrics||length!==lyrics.length||track!==song||media!==a||
        token!==window.trackSwitchToken||duration!==seconds){
      const usable=lyrics.filter(v=>v && !window.isNoLyricText?.(v.text));
      score=plan(usable,song.name||song.title,song.artist,seconds);
      source=lyrics;length=lyrics.length;track=song;media=a;
      token=window.trackSwitchToken;duration=seconds;previous=undefined;
    }
    visible(true);
    const time=window.getAdjustedLyricPlaybackTime?.(a.currentTime)??a.currentTime;
    if(!resize() && previous===time)return;
    draw(score,time,window.analyser?window.timeDomainData:null);
    previous=time;
  }
  function frame(){
    try{refresh();}catch(error){
      failed=true;visible(false);console.error('FlowLyrics',error);
    }
    requestAnimationFrame(frame);
  }
  label();frame();
})();
