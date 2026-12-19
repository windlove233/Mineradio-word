// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, mix, sin, smooth } from '../core/math.mjs';
import { scenes } from '../scenes/catalog.mjs';
import { energy } from '../engine/audio.mjs';
import { project } from '../engine/camera.mjs';
import { danceBeat } from '../engine/rhythm.mjs';

function createPlates(stage,drawUnits,lettering) {
  const {ctx,pi}=stage;
  // Ink studies. World coordinates and seeded details are functions
  // of song time only, so scrubbing and offline renders use the same drawing.
  const turn=2*pi,red='#b54834',slate='#233e48';
  const fract=n=>n-floor(n);
  const seed=n=>fract(sin(47.13*n+9.26)*7317.1);
  function pen(color,a,size){
    ctx.strokeStyle=color;ctx.lineWidth=size;ctx.globalAlpha=clamp(a);ctx.stroke();
  }
  function line(x,y,u,v,color=slate,a=.6,size=.4){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);pen(color,a,size);
  }
  function oval(x,y,r,h,color,a=1,size=0,tilt=0){
    if(r<=0||h<=0)return;
    ctx.beginPath();ctx.ellipse(x,y,r,h,tilt,0,turn);
    if(size)pen(color,a,size);
    else{ctx.fillStyle=color;ctx.globalAlpha=clamp(a);ctx.fill();}
  }
  function pool(x,y,r,color,amount){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color+'00');
    ctx.globalAlpha=clamp(amount);ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const tools={ctx,pi,turn,slate,red,pool,oval,line,pen,fract,seed};
  function drawPlate(name,cue,t,raw,bins,beats,rate,score){
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
    ctx.drawImage(stage.paper,0,0);
    const w=stage.width/stage.scale,h=stage.height/stage.scale;
    ctx.setTransform(stage.scale,0,0,stage.scale,stage.width/2,stage.height/2);
    ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
    const beat=danceBeat(beats,raw),pulse=(.5+.5*cos(turn*beat))**4;
    const level=energy(bins),move=stage.look.camera/100;
    const sky=ctx.createLinearGradient(0,-h/2,0,h/2);
    const {palette,paint,group,anchorX=0,textWidth=.74}=scenes[name];
    palette.forEach((c,i)=>sky.addColorStop(i/2,c));
    ctx.fillStyle=sky;ctx.globalAlpha=.78;ctx.fillRect(-w/2,-h/2,w,h);
    const art={w,h,time:raw,beat,pulse,level,move};
    paint(tools,art);
    // Offset registration specks and paper fibres, fixed on the negative.
    ctx.globalAlpha=.27*stage.look.grain/100;ctx.globalCompositeOperation='multiply';
    ctx.drawImage(stage.paper,-w/2,-h/2,w,h);
    ctx.globalCompositeOperation='source-over';
    for(let j=0;j<124;j++){
      const x=(seed(j+89)-.5)*w+move*3*sin(.34*raw+j);
      const y=(fract(seed(j-12)-raw*(.003+.005*seed(j)))-.5)*h;
      oval(x,y,.18+seed(j)*.55,.36,j%5?slate:'#fff',(.08+.09*sin(j+raw))*stage.look.grain/100);
    }
    if(group==='verse'&&cue.unit){
      ctx.save();ctx.translate(anchorX*w,-h*.154);
      drawUnits(score,t);
      ctx.restore();
    }else if(group==='verse'&&(!cue.cover||cue.solo)){
      const age=t-cue.t;
      const y=-h*.154;
      const x=anchorX*w+move*4*sin(raw*.38);
      const zoom=Math.min(1.15,w*textWidth/cue.extent,h*.27/(cue.block+5))*(1-.036*move*cos(raw*.58));
      ctx.translate(x,y+move*2*sin(raw*.67));ctx.scale(zoom,zoom);
      const release=1-smooth(1-(cue.span-age)/Math.min(.46*100/stage.look.switchSpeed,cue.span*.24));
      ctx.fillStyle=slate;
      lettering(cue,age,release,0,5);
    }
    ctx.restore();
  }
  const cutColors=[
    ['#2439c6','#fffbdc'],['#ffce48','#161725'],['#572491','#fff6cf'],
    ['#ff9678','#20102b'],['#093f3b','#cfff98'],['#d5c4ff','#26163c'],
    ['#7c1641','#fff0cf'],['#a4ebd7','#082c38']
  ];
  function colorPage(cue,index,approach){
    const [paper,ink]=cutColors[index]||['#fffaf1','#202125'];
    const translation=stage.look.translation&&(cue.phrase?.translation||cue.translation);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=1;
    if(!approach){ctx.fillStyle=paper;ctx.fillRect(0,0,stage.width,stage.height);}
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=approach?'#202125':ink;
    const size=Math.min(stage.height,stage.width*.8);
    const title=cue.text.trim(),face=stage.look.font==='auto'?'"Segoe UI","Microsoft YaHei",sans-serif':cue.style[0];
    ctx.font=Math.max(700,stage.look.weight)+' 100px '+face;
    ctx.letterSpacing='-2px';
    const measure=s=>ctx.measureText(s).width;
    let rows=[title];
    if(measure(title)>860){
      let best=Infinity;
      for(const token of title.matchAll(/\s+|(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu)){
        const a=title.slice(0,token.index).trim(),b=title.slice(token.index).trim();
        if(!a||!b||/^[，。！？、；：]/.test(b))continue;
        const span=Math.max(measure(a),measure(b));
        if(span<best){rows=[a,b];best=span;}
      }
    }
    const px=Math.min(size*(cue.unit?.196:.145)*stage.look.size/100,stage.width*82/Math.max(1,...rows.map(measure)),stage.height*.34/rows.length);
    const y=stage.height*.5-(translation?size*.046:0);
    if(approach){
      const {cam,lock}=approach,p=project(cam,cue);
      const zoom=mix(Math.min(1,stage.scale*p.k*(cue.main.glyphs[0]?.font||20)/px),1,lock);
      ctx.translate(stage.width*.5+(1-lock)*p.x*stage.scale,mix(stage.height*.485+p.y*stage.scale,y,lock));
      ctx.scale(zoom,zoom);
      ctx.globalAlpha=smooth((lock-.065)/.13);
    }else ctx.translate(stage.width*.5,y);
    ctx.save();ctx.scale(px/100,px/100);
    rows.forEach((row,j)=>ctx.fillText(row,0,(j-(rows.length-1)/2)*113));
    ctx.restore();
    if(translation){
      ctx.font='500 '+size*.037+'px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.letterSpacing=size*.003+'px';
      ctx.fillText(translation,0,px*rows.length*.56+size*.048,stage.width*.78);
    }
    ctx.restore();
  }
  return {drawPlate,cutColors,colorPage};
}

export { createPlates };
