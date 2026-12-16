// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor, mix, smooth } from '../core/math.mjs';
import { newSurface } from '../core/surface.mjs';
import { project } from '../engine/camera.mjs';
import { projectPlane } from '../engine/depth.mjs';

function createDepth(stage,stroke,lettering,diffusion,soft,channels,rgb,fog) {
  const {ctx,pi,canvas}=stage;
  // Cache a small blur pyramid in object space. The current camera chooses
  // the two surrounding levels; no screen coordinates are stored here.
  const textures=new Map();
  function drawPast(v,p,alpha){
    const pad=14,density=2.5;
    let levels=textures.get(v);
    if(!levels){
      if(textures.size>=8)textures.delete(textures.keys().next().value);
      const base=newSurface();
      base.width=Math.ceil((v.extent+pad*2)*density);
      base.height=Math.ceil((v.block+pad*2)*density);
      const c=base.getContext('2d');
      c.setTransform(density,0,0,density,base.width/2,base.height/2);
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#34343c';
      lettering(v,v.span+1,1,0,2,0,c);
      levels=[base];textures.set(v,levels);
    }
    const sigma=clamp(p.blur/p.size,0,3.75);
    const level=Math.sqrt(sigma/.15),lo=floor(level);
    for(const n of [lo,lo+1]){
      const weight=1-Math.abs(level-n);
      if(weight<.001)continue;
      if(!levels[n]){
        const img=newSurface();
        img.width=levels[0].width;img.height=levels[0].height;
        const c=img.getContext('2d');
        c.filter='blur('+(n*n*.15*density)+'px)';
        c.drawImage(levels[0],0,0);
        levels[n]=img;
      }
      const img=levels[n],w=img.width/density,h=img.height/density;
      ctx.globalAlpha=weight*alpha;
      ctx.drawImage(img,-w/2,-h/2,w,h);
    }
  }
  function drawFrame(shot){
    for(const camera of shot.layers){
      const group=camera.group||shot.group;
      const objects=[];
      for(let j=Math.max(0,camera.j-7);j<=camera.j;j++){
        const v=group[j],p=projectPlane(camera,v.plane);
        if(!p)continue;
        // Intro lines recede before their slot is reused for the final five.
        const life=j<group.length-5?1-smooth((shot.time-v.t-v.span)/Math.min(2.1,v.span)) : 1;
        if(life>0)objects.push({j,v,p,life});
      }
      objects.sort((a,b)=>b.p.depth-a.p.depth);
      for(const {j,v,p,life} of objects){
        const opacity=shot.opacity*camera.weight*life*p.visibility;
        const {ends,slot}=v.plane;
        const active=j===camera.j;
        const age=shot.time-v.t;
        const light=active?1:mix(.55,.81,camera.pull);
        const blur=p.blur*stage.scale;
        ctx.save();
        if(ends){
          const a=project(camera,ends[0]),b=project(camera,ends[1]);
          const q=smooth((camera.clock-v.t+.44)/.78);
          ctx.lineCap='butt';ctx.strokeStyle='#222128';
          if(q>0){
            const pts=[a,{x:mix(a.x,b.x,q),y:mix(a.y,b.y,q)}];
            const width=[2.1,2.7,1.85,2.36][slot]*p.k*v.plane.unit;
            const strength=opacity*(active?.86:mix(.46,.88,camera.pull));
            if(blur<.5)stroke(pts,strength,width);
            else for(const r of [1,2.5,4.25]){
              const spread=width+r*p.blur;
              stroke(pts,strength*.4*width/spread,spread);
            }
          }
        }
        const {extent,block}=v;
        if(age>=-.32&&Math.abs(p.x)<stage.width/stage.scale*.5+p.size*(extent/2+30)&&
            Math.abs(p.y)<stage.height/stage.scale*.52+p.size*(block/2+30)){
          ctx.translate(p.x,p.y);ctx.scale(p.size,p.size);
          if(slot<4&&active&&age<v.span){
            const vertical=slot===0;
            const beat=v.span*.16;
            const away=1-smooth((age/v.span-.42)/.24);
            ctx.fillStyle='#151318';
            for(let n=0;n<4;n++){
              const onset=v.words[n]?v.words[n].t-v.t:n*beat;
              const amount=smooth((age+.29-Math.min(n*beat,onset))/.16);
              const dx=vertical?Math.min(extent/2+22,140):(n-1.5)*18;
              const dy=vertical?(n-1.5)*17:-block*.5-16;
              ctx.beginPath();ctx.globalAlpha=opacity*away*amount;
              ctx.arc(dx,dy,4.1*amount,0,pi*2);ctx.fill();
            }
          }
          ctx.fillStyle=slot===4?'#16171c':'#34343c';
          const alpha=opacity*light*(v.unit?1:smooth((age*(stage.look.switchSpeed/100)+.055)/.25));
          if(alpha>0){
            if(!active&&age>=v.span)drawPast(v,p,alpha);
            else lettering(v,age,alpha,0,2,p.blur);
          }
        }
        ctx.restore();
      }
    }
  }
  function framePaper(shot,t){
    const phase=smooth((t-shot.group[0].t)/Math.max(.1,(shot.group.at(-3)||shot.group.at(-1)).t-shot.group[0].t));
    const cx=stage.width*(.5-.013*shot.x/180),cy=stage.height*(.51-.012*shot.y/110);
    const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.hypot(stage.width,stage.height)*.62);
    glow.addColorStop(0,'#fffefe');
    glow.addColorStop(.51,'rgb('+Math.round(236+18*phase)+',230,'+Math.round(231+4*phase)+')');
    glow.addColorStop(1,'#a5a1a6');
    ctx.globalAlpha=shot.opacity;ctx.fillStyle=glow;ctx.fillRect(0,0,stage.width,stage.height);
    ctx.globalAlpha=shot.opacity*.37;
    ctx.drawImage(fog,-stage.width*.09-shot.x*stage.scale*.009,-stage.height*.09-shot.y*stage.scale*.009,stage.width*1.18,stage.height*1.18);
  }
  function transition(shot,cam){
    const blend=shot?4*shot.opacity*(1-shot.opacity):0;
    const memory=cam.album;
    const cross=4*memory*(1-memory)*(1-(shot?.opacity||0));
    const blue=cam.palette.blue;
    const paperEdge=cam.palette.paper*blue*4*(1-(shot?.opacity||0));
    const split=shot?.focus||0;
    const power=clamp(Math.max(blend*.7,split*.36,cross*.42,paperEdge*.37)*stage.look.dissolve/100);
    if(power<.015)return;
    // One small diffusion buffer for lettering and strokes together.
    soft.imageSmoothingQuality='high';
    soft.drawImage(canvas,0,0,diffusion.width,diffusion.height);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=power*.95;
    ctx.filter='blur('+Math.max(.5,power*stage.scale*1.42)+'px)';
    ctx.drawImage(diffusion,0,0,stage.width,stage.height);
    ctx.filter='none';
    if(split>.02){
      // A narrow red/cyan fringe on ink only. Keep the paper luminance intact.
      const d=Math.min(1.6,stage.scale*.54)*split;
      for(const sign of [-1,1]){
        rgb.drawImage(canvas,0,0,channels.width,channels.height);
        rgb.globalCompositeOperation='lighten';
        rgb.fillStyle=sign===1?'#ff0000':'#00ffff';
        rgb.fillRect(0,0,channels.width,channels.height);
        rgb.globalCompositeOperation='source-over';
        ctx.globalCompositeOperation='darken';ctx.globalAlpha=.38*split;
        ctx.drawImage(channels,sign*d,0,stage.width,stage.height);
      }
      ctx.globalCompositeOperation='source-over';
      ctx.globalAlpha=.13*split;ctx.drawImage(fog,0,0,stage.width,stage.height);
    }
    ctx.globalAlpha=Math.max(blend*.40,cross*.18,paperEdge*.16);
    ctx.fillStyle='#fffdfb';ctx.fillRect(0,0,stage.width,stage.height);
    ctx.restore();
  }
  return {textures,drawFrame,framePaper,transition};
}

export { createDepth };
