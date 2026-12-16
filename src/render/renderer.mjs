// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor, mix, sin, smooth } from '../core/math.mjs';
import { defaults } from '../core/preferences.mjs';
import { newSurface } from '../core/surface.mjs';
import { energy } from '../engine/audio.mjs';
import { camera } from '../engine/camera.mjs';
import { frameShot } from '../engine/depth.mjs';
import { present } from '../engine/framing.mjs';
import { inkHandoff } from '../engine/handoff.mjs';
import { words } from '../engine/lyrics.mjs';
import { bottomWave, sceneScope, scopeCamera } from '../engine/scope.mjs';
import { createDepth } from './depth.mjs';
import { makeGrade } from './grade.mjs';
import { createLines } from './lines.mjs';
import { createPlates } from './plates.mjs';
import { createScope } from './scope.mjs';
import { createType } from './type.mjs';

// Playback and offline encoding have independent texture caches and surfaces.
function createRenderer(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)return;
  const ink='#1e3036';
  const pi=Math.PI;
  let width,height,scale,paper,look=defaults,gpuGrade;
  const diffusion=newSurface();
  const soft=diffusion.getContext('2d');
  const channels=newSurface();
  const rgb=channels.getContext('2d');
  const fog=newSurface();
  fog.width=96;fog.height=64;
  const grain=fog.getContext('2d');
  // A fixed, low-resolution texture gives the frame scene a cloudy paper edge.
  for(let y=0;y<64;y++)for(let x=0;x<96;x++){
    const n=sin(x*127.1+y*311.7)*43758.5453;
    grain.fillStyle='rgba(106,79,94,'+((n-floor(n))*.13)+')';
    grain.fillRect(x,y,1,1);
  }
  function resize(fixedWidth,fixedHeight,quality=defaults.performance) {
    const cap={eco:1920,balanced:1920,high:2560,ultra:3840};
    const ratio=fixedWidth?1:Math.min(devicePixelRatio||1,cap[quality]/Math.max(1,innerWidth,innerHeight*16/9));
    const w=fixedWidth||Math.max(1,Math.round(innerWidth*ratio)),h=fixedHeight||Math.max(1,Math.round(innerHeight*ratio));
    if(w===width && h===height)return false;
    canvas.width=width=w;canvas.height=height=h;
    scale=Math.min(w,h)/310;
    channels.width=Math.min(w,1440);
    channels.height=Math.max(1,Math.round(h*channels.width/w));
    diffusion.width=Math.max(1,Math.round(w/Math.max(3,scale*2.8)));
    diffusion.height=Math.max(1,Math.round(h/Math.max(3,scale*2.8)));
    paper=newSurface();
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
  const stage={canvas,ctx,pi,ink,
    get width(){return width},get height(){return height},get scale(){return scale},
    get look(){return look},get paper(){return paper}
  };
  const {stroke,drawTrail}=createLines(stage);
  const {fixedStock,film,filmGate,drawScope,resetTrace}=createScope(stage,stroke);
  const {drawUnits,drawCue,lettering,plainPage}=createType(stage);
  const {textures,drawFrame,framePaper,transition}=createDepth(stage,stroke,lettering,diffusion,soft,channels,rgb,fog);
  const {drawPlate,cutColors,colorPage}=createPlates(stage,drawUnits,lettering);
  let dissolveLayer;
  function draw(base,t,bins,rawTime,beats,rate=48000) {
    const selected=base.at?.(rawTime,t)||{score:base};
    const mark=selected.mark,age=rawTime-mark?.time;
    const amount=base.modes.dissolve/100;
    const prior=mark?.time>0&&mark.scene!=='out'&&age<1.1*amount
      ?base.at(mark.time-.001,t-age-.001):null;
    const span=(prior?.frame ? 1.1 : mark?.scene==='plain' ? .44 : selected.plate||prior?.plate ? 1.1 :
      selected.frame ? .78 : .44)*amount;
    const continuous=prior?.score===selected.score&&
      ((prior?.part?.toScope&&selected.part?.fromLines)||(prior?.part?.toLines&&selected.part?.fromScope));
    const leavingCut=prior?.plate==='cut'&&selected.plate!=='cut';
    const lineScene=(s,time)=>s?.score.modes.lines&&!s.frame&&!s.plate&&
      (s.part?.scene==='lines'||(!s.part&&!s.score.cues.findLast(v=>v.t<=time)?.cover));
    const moving=prior&&!continuous&&base.modes.gesture==='rhythm'&&amount>0;
    const start=t-age,offset=t-rawTime;
    const wasInk=moving&&lineScene(prior,start-.001),isInk=moving&&lineScene(selected,start);
    const liveExit=wasInk&&!isInk;
    const returning=isInk&&!wasInk&&
      (!leavingCut||base.colorClock(mark.time-.001,start-.001,prior.mark.time).index>=0);
    const entrySpan=prior?.frame?span:Math.max(span,.82*amount);
    const overlap=prior&&!continuous&&!leavingCut&&age<span&&selected.plate!=='cut';
    if(overlap){
      // Lock the outgoing group, not its clock. Both cameras keep moving.
      paint(prior,prior.frame||liveExit?t:Math.max(0,start-.001),bins,rawTime,beats,rate,
        liveExit?{start,age,span,offset,exit:true}:null);
      if(!dissolveLayer||dissolveLayer.width!==width||dissolveLayer.height!==height){
        dissolveLayer=newSurface();dissolveLayer.width=width;dissolveLayer.height=height;
      }
      dissolveLayer.getContext('2d').drawImage(canvas,0,0);
    }
    paint(selected,t,bins,rawTime,beats,rate,returning&&age<entrySpan?
      {start,age,span:entrySpan,offset,exit:false}:null);
    if(leavingCut&&age<.18*amount){
      // Only the paper carries over. Never superimpose two different lyrics.
      const {index,color}=base.colorClock(mark.time-.001,t-age-.001,prior.mark.time);
      if(index>=0){
        ctx.save();ctx.setTransform(1,0,0,1,0,0);
        ctx.globalAlpha=.82*(1-smooth(age/(.18*amount)));
        ctx.fillStyle=cutColors[color][0];
        ctx.fillRect(0,0,width,height);ctx.restore();
      }
    }
    if(overlap){
      ctx.save();ctx.setTransform(1,0,0,1,0,0);
      const u=clamp(age/span);
      ctx.globalAlpha=1-(prior.frame?u*u*u*(10+u*(6*u-15)):smooth(u));
      ctx.drawImage(dissolveLayer,0,0);ctx.restore();
    }
  }
  // One typeset translation per source phrase, independent of word focus.
  const captions=new WeakMap();
  function inkCaption(v,t){
    const age=t-v.t;
    if(age<=0||age>=v.span)return;
    const enter=smooth(age/Math.min(.32,v.span*.24));
    const leave=smooth((v.span-age)/Math.min(.25,v.span*.21));
    const text=v.translation,wide=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);
    const face=look.font==='auto'?'"Segoe UI","Microsoft YaHei",sans-serif':v.style[1];
    const size=(wide?10.3:11)*look.size/100;
    const limit=Math.min(width*.77,scale*346);
    ctx.save();
    ctx.font=v.weight+' 100px '+face;
    ctx.letterSpacing=((wide?14:3)+look.spacing)+'px';
    ctx.textAlign='center';ctx.textBaseline='middle';
    let block=captions.get(v);
    if(!block||block.width!==width||block.height!==height){
      const measure=line=>ctx.measureText(line).width;
      const full=measure(text),max=limit*100/(scale*size);
      let lines=[text],span=full;
      if(full>max){
        // Balance the two rows at a word boundary, preferring punctuation.
        const parts=words?words.segment(text):text.matchAll(/\S+/gu);
        let best=Infinity;
        for(const {index} of parts){
          if(!index||index<text.length*.18||index>text.length*.82)continue;
          const a=text.slice(0,index).trim(),b=text.slice(index).trim();
          if(!a||!b||/^[，。！？、；：…,.!?;:’”）]/u.test(b)||/[“‘（]$/u.test(a))continue;
          const largest=Math.max(measure(a),measure(b));
          const cost=largest-(/[，。！？、；：,.!?;:]$/u.test(a)?full*.05:0);
          if(cost<best){best=cost;lines=[a,b];span=largest;}
        }
      }
      const px=Math.min(size*scale,limit*100/Math.max(1,span),height*(lines.length===1?.043:.032));
      block={width,height,lines,px};captions.set(v,block);
    }
    const {lines,px}=block;
    ctx.setTransform(px/100,0,0,px/100,width*.5,height*.742+px*.19*(1-enter));
    ctx.globalAlpha=.83*enter*leave;
    ctx.fillStyle='#33464a';
    lines.forEach((line,i)=>ctx.fillText(line,0,(i-(lines.length-1)*.5)*142));
    ctx.restore();
  }
  function paint({score,mark,plate,frame,part},t,bins,rawTime,beats,rate,move){
    if(score.ink&&!frame&&!plate&&(!part||part.scene==='lines'||part.scene==='scope'))score=score.ink;
    look=score.modes;
    let caption=1;
    const cue=score.cues.findLast(v=>v.t<=t)||score.cues[0];
    let solid=false;
    if(plate==='cut'){
      const {first,index,color}=score.colorClock(rawTime,t,mark.time);
      if(cue.cover||t<cue.t){
        render(score,t,bins,rawTime,beats,rate,null);
      }else if(index<0&&look.lines&&first-rawTime>1.5){
        render(score.ink||score,t,bins,rawTime,beats,rate,{scene:'lines'});
        if(cue.unit&&cue.phrase?.translation)inkCaption(cue.phrase,t);
      }else if(index<0&&look.lines){
        // Ease the display clock to a stop, keeping the beat clock live.
        const remain=first-rawTime,lock=smooth(1-(remain-.13)/(Math.min(1.5,first-mark.time)-.13));
        const freeze=Math.max(0,.25-remain);
        const delay=freeze<.12?freeze*freeze/.24:freeze-.06;
        const inkScore=score.ink||score;
        const target=inkScore.cues.findLastIndex(v=>v.t<=t+remain-.19);
        render(inkScore,t-delay,bins,rawTime-delay,beats,rate,{scene:'lines',lock,target});
        const unit=inkScore.cues.findLast(v=>v.t<=t-delay);
        if(unit?.rail&&unit.phrase?.translation&&lock<.08)inkCaption(unit.phrase,t-delay);
      }else{
        const active=cue.unit&&t<cue.t+cue.onset?
          score.cues.findLast(v=>v.unit&&v.t+v.onset<=t):cue;
        colorPage(active||cue,color);solid=true;
      }
    }else if(plate)drawPlate(plate,cue,t,rawTime,bins,beats,rate,score);
    else if(frame){
      const shot=frameShot(score,t,width/scale,height/scale,beats,t-rawTime,frame);
      caption=1-shot.resolve;
      ctx.save();ctx.setTransform(1,0,0,1,0,0);
      framePaper(shot,t);
      ctx.setTransform(scale,0,0,scale,width/2,height*.485);
      ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
      drawFrame(shot);
      transition(shot,{album:0,palette:{blue:0,paper:1}});
      ctx.restore();
    }else render(score,t,bins,rawTime,beats,rate,part,move);
    if(move?.exit)caption=0;
    if(cue.rail&&cue.unit&&cue.phrase.translation&&!plate&&!frame){
      if(!move?.exit||cue.phrase.t<move.start)inkCaption(cue.phrase,t);
    }
    else if(cue.unit&&cue.phrase.translation&&(plate==='tide'||!plate&&!cue.plain)&&(!frame||t<frame.end)){
      const v=cue.phrase,age=t-v.t;
      ctx.save();ctx.setTransform(scale,0,0,scale,width/2,height*.84);
      const fit=Math.min(1,width/scale*.78/v.extent);
      ctx.scale(fit,fit);ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.globalAlpha=caption*.78*smooth(age/.24)*smooth((v.span-age)/.26);
      ctx.fillStyle=ink;ctx.strokeStyle='#fff9ed';ctx.lineWidth=1.8;
      for(const g of v.sub.glyphs){
        ctx.font=v.weight+' '+g.font+'px '+v.style[1];
        const y=g.y+g.font*.55-v.sub.height/2;
        ctx.strokeText(g.ch,g.x,y);ctx.fillText(g.ch,g.x,y);
      }
      ctx.restore();
    }
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
    if(frame||plate||!cue.plain){
      if(!solid)grade(rawTime);
      fadeOut(score,rawTime);
    }
    if(mark?.scene==='out'){
      ctx.globalAlpha=smooth((rawTime-mark.time)/1.5);
      ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
    }
    ctx.restore();
  }
  function grade(time){
    const tint={paper:'#ffffff',memory:'#ffdbe3',cinema:'#ffdd8a',mist:'#badcf5',midnight:'#172d4c'}[look.theme];
    const shade=(look.light-100)/100;
    if(look.gpu){
      try{
        if(gpuGrade===undefined)gpuGrade=makeGrade();
        if(gpuGrade?.(canvas,ctx,tint,look,time)){
          if(canvas.dataset)canvas.dataset.post='webgl2';
          return;
        }
      }catch(error){console.warn('FlowLyrics WebGL2',error);}
      gpuGrade=null;
    }
    if(canvas.dataset&&canvas.dataset.post!=='canvas')canvas.dataset.post='canvas';
    if(tint){
      if(look.theme==='midnight'){
        ctx.globalCompositeOperation='difference';ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
        ctx.globalCompositeOperation='screen';
      }else ctx.globalCompositeOperation=look.theme==='paper'?'screen':'multiply';
      ctx.fillStyle=tint;ctx.globalAlpha=look.theme==='paper'?.18:.54;ctx.fillRect(0,0,width,height);
    }
    ctx.globalCompositeOperation='source-over';
    if(shade){
      const glow=ctx.createRadialGradient(width*.5,height*.45,0,width*.5,height*.45,Math.hypot(width,height)*.56);
      glow.addColorStop(0,'transparent');glow.addColorStop(1,shade>0?'#171725':'#fff');
      ctx.globalAlpha=Math.abs(shade)*.5;ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
    }
    if(look.theme==='cinema'){
      ctx.globalAlpha=.28*look.grain/100;
      ctx.drawImage(fog,-width*.1*(floor(time*25)%3),0,width*1.3,height);
    }
  }
  function render(score,t,bins,rawTime,beats,rate,part,move){
    const scope=sceneScope(score,t,part);
    if(scope?.mix===1){
      // No camera, projected trails or lyric backgrounds in the sustained shot.
      fixedStock(rawTime);
      ctx.setTransform(scale,0,0,scale,width/2,height*.485);
      ctx.lineCap=ctx.lineJoin='round';
      drawScope(scope,rawTime,bins,beats,1,rate,score,null);
      filmGate(1);
      return;
    }
    const current=score.cues.findLast(v=>v.t<=t)||score.cues[0];
    const lines=score.modes.lines&&!current?.plain;
    if(!lines){
      const shot=!part&&score.modes.depth?frameShot(score,t,width/scale,height/scale,beats,t-rawTime):null;
      plainPage(current.framed||current.scope||t<current.t?null:current,t,bins);
      if(shot)framePaper(shot,t);
      ctx.setTransform(scale,0,0,scale,width/2,height*.485);
      ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
      if(shot){
        drawFrame(shot);
        transition(shot,{album:0,palette:{blue:0,paper:1}});
      }
      if(scope){
        film(rawTime,scope.mix,scope.cue.dir*(scope.entering?1:-1));
        drawScope(scope,rawTime,bins,beats,1,rate,score,null);
        filmGate(scope.mix);
      }else resetTrace();
      return;
    }
    const predicted=camera(score,t,width/scale,height/scale,t-rawTime);
    let cam=scopeCamera(present(score,predicted,t,scope,width/scale,height/scale,t-rawTime),scope,width/scale);
    if(!scope&&move)cam=inkHandoff(score,cam,move,width/scale,height/scale);
    if(part?.lock){
      const k=part.lock,target=score.cues[part.target]||current;
      cam={...cam,x:mix(cam.x,target.x,k),y:mix(cam.y,target.y,k),
        u:mix(cam.u,Math.max(0,part.target),k)};
    }
    ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
    const {memory,blue}=cam.palette;
    const wash=ctx.createLinearGradient(0,0,0,height);
    wash.addColorStop(0,'#cfeef9');wash.addColorStop(.54,'#fbffff');wash.addColorStop(1,'#e8e3e2');
    ctx.globalAlpha=.85*blue;
    ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);
    if(memory>0){
      const x=width*(.49+.13*sin(cam.x*.005));
      const haze=ctx.createRadialGradient(x,height*.45,0,x,height*.45,Math.hypot(width,height)*.66);
      haze.addColorStop(0,'#fffefe');haze.addColorStop(.54,'#f1dfe4');haze.addColorStop(1,'#b3b2b8');
      ctx.globalAlpha=memory*(.87+.009*sin(15*t)+.005*sin(26*t));
      ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);
      ctx.fillStyle='#554651';ctx.globalAlpha=.034*memory;
      for(let y=sin(13*t)*.72;y<height;y+=4)ctx.fillRect(0,y,width,1);
    }
    const shot=part?null:frameShot(score,t,width/scale,height/scale,beats,t-rawTime);
    if(shot)framePaper(shot,t);
    ctx.setTransform(scale,0,0,scale,width/2,height*.485);
    ctx.strokeStyle=ctx.fillStyle=ink;ctx.lineCap=ctx.lineJoin='round';
    ctx.textAlign='center';ctx.textBaseline='middle';

    const open=1-(shot?.opacity||0);
    const flow=open*(1-(scope?.mix||0));
    if(scope){
      film(rawTime,scope.mix,scope.cue.dir*(scope.entering?1:-1));
      drawScope(scope,rawTime,bins,beats,open,rate,score,cam);
    }
    else resetTrace();
    if(flow>0){
      ctx.save();
      const lock=part?.lock||0;
      if(!scope)drawTrail(score,cam,flow*(1-.76*lock),rawTime,t);
      const i=score.rail?score.cues.indexOf(current):floor(cam.u),level=energy(bins);
      for(let j=Math.max(0,i-3);j<=Math.min(score.cues.length-1,i+2);j++){
        const cue=score.cues[j];
        if(move?.exit&&cue.t>=move.start-1e-6)continue;
        const opacity=1-smooth(lock/(cue===current ? .08 : .58));
        if(opacity&&!cue.framed&&!cue.scope&&!cue.plain)drawCue(cue,j,cam,t,level,flow*opacity);
      }
      ctx.restore();
      if(lock)colorPage(current,0,{cam,lock});
    }
    if(shot)drawFrame(shot);
    if(flow>0&&!scope){
      const wave=bottomWave(bins,height/scale);
      const taper=ctx.createLinearGradient(wave[0].x,0,wave.at(-1).x,0);
      taper.addColorStop(0,ink+'00');taper.addColorStop(.07,ink);
      taper.addColorStop(.93,ink);taper.addColorStop(1,ink+'00');
      ctx.strokeStyle=taper;
      stroke(wave,.86*flow,.79);
    }
    if(scope)filmGate(scope.mix);
    else transition(shot,cam);
  }
  function fadeOut(score,rawTime){
    const last=score.cues.at(-1);
    const span=Math.min(1.5,score.duration*.08,last.framed?last.span*.32:1.5);
    const fade=span>0?smooth(1-(score.duration-rawTime)/span):0;
    if(fade>0){
      ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=fade;
      ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
    }
  }

  // The dashboard owns all foreground content. Cache the paper and ink until resize.
  function home(lines){
    ctx.setTransform(1,0,0,1,0,0);
    if(!lines){
      plainPage(null);
      return;
    }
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
  }
  return {resize,draw,textures,home};
}

export { createRenderer };
