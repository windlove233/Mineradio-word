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
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx){canvas.remove();return;}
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
    #flowlyrics-preset .pc-icon{color:#e2be8e}
    #flowlyrics-preset:focus-visible{outline:2px solid #8ce3d8;outline-offset:2px}
    body.flowlyrics-on #bottom-bar.visible:not(.soft-hidden),body.flowlyrics-on #top-right .icon-btn,
    body.flowlyrics-on #bottom-handle,body.flowlyrics-on .desktop-window-controls button,
    body.flowlyrics-on #fx-fab,body.flowlyrics-on #playlist-panel.peek{background-color:rgba(32,46,48,.82)!important}
    body.flowlyrics-home #flowlyrics-stage{z-index:1!important}
    body.flowlyrics-home #canvas-container,body.flowlyrics-on #canvas-container{opacity:0!important}
  `;
  document.head.append(style);
  // MR reserves numeric IDs for its shaders. Keep the underlying preset intact
  // so an exit restores its exact settings without saving an invalid shader ID.
  function syncGrid(){
    if(card.parentNode!==grid)grid.insertBefore(card,grid.children[1]||null);
    card.setAttribute('aria-pressed',String(enabled));
    for(const el of grid.querySelectorAll('.preset-card')){
      const active=el===card?enabled:!enabled&&Number(el.dataset.preset)===window.fx?.preset;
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
    else if(enabled)selectMode(false);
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
    previous=undefined;
  }
  function selectMode(on){
    if(on&&pending===undefined)pending=requestAnimationFrame(frame);
    enabled=on;failed=false;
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
    if(!e.repeat)selectMode(!enabled);
  },true);
  // The dashboard owns all foreground content. Cache the paper and ink until resize.
  function home(){
    visible('home');
    if(!resize()&&previous==='home')return;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
    ctx.strokeStyle=ink;ctx.lineWidth=scale*.75;ctx.globalAlpha=.42;
    ctx.beginPath();
    ctx.moveTo(0,height*.29);
    ctx.bezierCurveTo(width*.22,-height*.32,width*.54,height*1.32,width*.79,height*.91);
    ctx.bezierCurveTo(width*.88,height*.78,width*.93,height*.8,width,height*.46);
    ctx.stroke();
    for(const r of [12,21,36]){
      ctx.beginPath();ctx.globalAlpha=4/r;ctx.lineWidth=scale*.55;
      ctx.arc(width*.79,height*.91,r*scale,0,pi*2);ctx.stroke();
    }
    previous='home';
  }
  function refresh(){
    if(!enabled||failed||document.hidden||document.body.matches('.splash-active')){
      visible(false);return;
    }
    if(document.body.matches('.empty-home-active,.home-wallpaper-preview'))return home();
    if(window.shelfPinnedOpen||window.shelfManager?.hasOpenContent?.()){
      visible(false);return;
    }
    const a=window.audio;
    if(!a){visible(false);return;}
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
    visible('player');
    const time=window.getAdjustedLyricPlaybackTime?.(a.currentTime)??a.currentTime;
    if(!resize() && previous===time)return;
    draw(score,time,window.analyser?window.timeDomainData:null);
    previous=time;
  }
  function update(){
    try{refresh();}catch(error){
      failed=true;visible(false);console.error('FlowLyrics',error);
    }
  }
  let pending;
  function frame(){
    pending=undefined;
    if(!enabled||failed)return;
    update();
    if(!failed)pending=requestAnimationFrame(frame);
  }
  syncGrid();visible(false);
})();
