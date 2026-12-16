// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, mix, sin, smooth } from '../core/math.mjs';
import { newSurface } from '../core/surface.mjs';
import { danceBeat } from '../engine/rhythm.mjs';
import { scopeBands, scopePoint, scopeSweep, sourceTrace } from '../engine/scope.mjs';

function createScope(stage,stroke) {
  const {ctx,pi,canvas}=stage;
  let trace,filmGrain,gate,stock,stockFrame;
  function fixedStock(t){
    // At 120 fps each 25 Hz film exposure spans four or five wave frames.
    if(stock&&(stock.width!==stage.width||stock.height!==stage.height||stock.grain!==stage.look.grain)){
      stock=undefined;stockFrame=undefined;
    }
    const frame=floor(t*25);
    if(!stock||stockFrame!==frame){
      film(t,1);
      if(!stock){stock=newSurface();stock.width=stage.width;stock.height=stage.height;stock.grain=stage.look.grain;}
      stock.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
      stockFrame=frame;
    }else{
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=1;
      ctx.drawImage(stock,0,0);
    }
  }
  function film(t,alpha,direction=1){
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    // Light passes through aged yellow stock while the camera travels.
    // The image gate stays locked to the screen after the move.
    const center=stage.width*(.5+direction*(1-alpha)*.31);
    const wash=ctx.createRadialGradient(center,stage.height*.45,0,center,stage.height*.45,Math.hypot(stage.width,stage.height)*.66);
    wash.addColorStop(0,'#fff4c8');wash.addColorStop(.58,'#f4e2a7');wash.addColorStop(1,'#c6a36a');
    ctx.globalAlpha=alpha;ctx.fillStyle=wash;ctx.fillRect(0,0,stage.width,stage.height);
    if(!filmGrain){
      const tile=newSurface();tile.width=tile.height=256;
      const c=tile.getContext('2d'),pixels=c.createImageData(256,256);
      let seed=1729;
      for(let i=0;i<pixels.data.length;i+=4){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=seed>>>24;
        pixels.data[i+3]=255;
      }
      c.putImageData(pixels,0,0);filmGrain=ctx.createPattern(tile,'repeat');
    }
    const frame=floor(t*25),dx=frame*73%256,dy=frame*137%256;
    // Coarse moving emulsion over a fine grain layer at 25 film frames/s.
    ctx.fillStyle=filmGrain;
    for(const [size,amount] of [[1,.043],[Math.max(2,stage.scale),.103]]){
      ctx.save();ctx.scale(size,size);ctx.translate(-dx,-dy);
      ctx.globalAlpha=amount*alpha*stage.look.grain/100;
      ctx.fillRect(dx,dy,stage.width/size+1,stage.height/size+1);
      ctx.restore();
    }
    // Dust clumps last two exposures. Longer curved hairs persist briefly.
    const noise=(seed,i)=>{const k=sin((seed*137+i)*78.233)*43758.5453;return k-floor(k);};
    const rand=i=>noise(floor(frame/2),i);
    const density=smooth(alpha);
    // Fine parallel abrasions drift by a fraction of a pixel. A few deeper
    // cuts persist for several exposures with occasional breaks in the emulsion.
    ctx.lineCap='round';ctx.strokeStyle='#21160c';
    for(let i=0;i<15;i++){
      const deep=i<4;
      const reel=floor((frame+11*i)/(deep?19:64));
      const anchor=noise(reel,501+i);
      const x=(deep?(.07+anchor*.86):(.13+anchor*.27))*stage.width
        +stage.scale*(.26*sin(t*3+i)+.14*rand(240+i));
      const drift=stage.scale*(noise(reel,601+i)-.5)*2;
      ctx.lineWidth=stage.scale*(deep?.33+.28*noise(reel,710+i):.21);
      ctx.globalAlpha=density*(deep?.23+.21*rand(301+i):.065+.06*rand(301+i));
      ctx.beginPath();
      for(let j=0;j<=48;j++){
        const u=j/48;
        const px=x+drift*u+stage.scale*.12*sin(u*9+i);
        if(j===0||noise(frame+i,820+j)<.055)ctx.moveTo(px,stage.height*u);
        else ctx.lineTo(px,stage.height*u);
      }
      ctx.stroke();
    }
    for(let i=0;i<32;i++){
      const a=rand(i)*stage.width,b=rand(i+32)*stage.height,r=stage.scale*(.14+.63*rand(i+64)**3);
      ctx.fillStyle=rand(i+96)<.93?'#130e09':'#fffbea';
      ctx.globalAlpha=density*(.24+.52*rand(i+128));
      ctx.beginPath();ctx.ellipse(a,b,r*1.45,r,rand(i+160)*pi,0,2*pi);ctx.fill();
      if(i%7===0)for(let j=1;j<5;j++){
        ctx.beginPath();ctx.arc(a+j*r,b+rand(i*4+j)*4*r,r*.65,0,2*pi);ctx.fill();
      }
    }
    const hair=i=>noise(floor(frame/5),i+350);
    if(hair(0)<.58){
      const a=stage.width*hair(1)+frame%5*stage.scale*.3,b=stage.height*hair(2);
      const dx=(hair(3)-.5)*stage.width*.43,dy=(hair(4)-.5)*stage.height*.62;
      ctx.strokeStyle=hair(5)<.92?'#180f09':'#ffdeb1';
      ctx.lineWidth=stage.scale*.32;ctx.globalAlpha=.31*density;
      ctx.beginPath();ctx.moveTo(a,b);
      ctx.bezierCurveTo(a+dx*.52,b+dy*.04,a+dx*.62,b+dy*1.18,a+dx,b+dy);
      ctx.stroke();
    }
    if(rand(203)>.78){
      ctx.globalAlpha=.19*density;ctx.fillStyle='#ffedc4';
      ctx.fillRect(stage.width*rand(204),stage.height*(rand(205)-.35),Math.max(1,.24*stage.scale),stage.height*.73);
    }
    ctx.restore();
  }
  function filmGate(alpha){
    if(!gate){
      gate=newSurface();gate.width=560;gate.height=320;
      const painter=gate.getContext('2d'),image=painter.createImageData(560,320);
      for(let y=0;y<320;y++)for(let x=0;x<560;x++){
        const u=Math.abs((x+.5)/280-1),v=Math.abs((y+.5)/160-1);
        const radius=(u**6+v**6)**(1/6);
        const i=(y*560+x)*4;
        image.data[i]=13;image.data[i+1]=10;image.data[i+2]=6;
        image.data[i+3]=255*clamp(.39*radius**3+.62*radius**11);
      }
      painter.putImageData(image,0,0);
    }
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=alpha;ctx.drawImage(gate,0,0,stage.width,stage.height);ctx.restore();
  }
  function drawScope(part,t,bins,beats,open,rate,score,cam){
    const beat=danceBeat(beats,t),dt=t-trace?.time;
    const bands=scopeBands(bins,rate).map((samples,b)=>scopeSweep(samples,b,t));
    const fresh=!trace||trace.cue!==part.cue||!bins||!(dt>0&&dt<.2);
    if(fresh)trace={cue:part.cue,bands};
    else bands.forEach(({out,level},b)=>{
      const old=trace.bands[b],a=1-Math.exp(-dt*[10,14,18][b]);
      old.level=mix(old.level,level,1-Math.exp(-dt*(level>old.level?18:5)));
      for(let j=0;j<out.length;j++)old.out[j]=mix(old.out[j],out[j],a);
    });
    trace.time=t;
    const w=stage.width/stage.scale,h=stage.height/stage.scale;
    const [bass,mid]=trace.bands;
    const pulse=(.5+.5*cos(2*pi*beat))**3;
    const swell=1+.13*pulse+.28*bass.level;
    const f=part.mix;
    const colors=[[149,65,22],[33,28,24],[26,93,93]];
    const inkColors=[[30,48,54],[32,33,37],[121,124,128]];
    ctx.save();
    for(const b of [2,0,1]){
      const source=f<1&&score.modes.lines?sourceTrace(b,score.cues,cam,w,h,bins,part.cue.dir,part.ready):null;
      const {level,out}=trace.bands[b],points=[];
      for(let j=0;j<out.length;j++){
        const u=j/(out.length-1);
        const arch=sin(2*pi*u-beat*pi/4)*19;
        const shared=arch-32*bass.out[j]*bass.level-11*mid.out[j]*mid.level;
        // The outer voices meet and trade sides every four beats.
        const spread=32*cos(beat*pi/4+1.8*(u-.5));
        const own=out[j]*[76,59,37][b]*(.35+level);
        const y=shared+spread*(1-b)-own+sin(4*pi*u-b*1.7-beat*pi/2)*(6+level*5);
        points.push(scopePoint(source?.[j],f,w,h,u,112*Math.tanh(y*swell/112)));
      }
      const opacity=open*(score.modes.lines?1:f)*mix([.86,.8,.6][b],.79+.15*level+.06*pulse,f);
      const weight=mix([.79,.84,.64][b],[1.07,.89,.66][b],f);
      const rgb=colors[b].map((v,i)=>Math.round(mix(inkColors[b][i],v,smooth((f-.44)/.32))));
      ctx.strokeStyle='rgb('+rgb.join(',')+')';
      ctx.globalCompositeOperation='multiply';
      const glow=opacity*smooth((f-.72)/.28);
      stroke(points,glow*.042,9);
      stroke(points,glow*.11,3.2);
      ctx.globalCompositeOperation='source-over';
      if(!source)stroke(points,opacity,weight);
      else{
        const outline=4*f*(1-f)*.15;
        const color=ctx.strokeStyle;
        // Keep the lyric pen taper until both endpoints have left the frame.
        let start=0;
        for(let i=1;i<points.length;i++){
          if(i===480||Math.abs(points[i].alpha-points[start].alpha)>.055){
            const segment=points.slice(start,i+1);
            const a=opacity*(points[i].alpha+points[start].alpha)*.5;
            ctx.strokeStyle='#211815';
            stroke(segment,a*outline,weight+1.2);
            ctx.strokeStyle=color;
            stroke(segment,a,weight);
            start=i;
          }
        }
      }
    }
    ctx.restore();
  }
  return {fixedStock,film,filmGate,drawScope,resetTrace:()=>{trace=null}};
}

export { createScope };
