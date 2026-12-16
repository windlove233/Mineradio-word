// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor, mix, sin, smooth } from '../core/math.mjs';
import { project, rearLimit } from '../engine/camera.mjs';
import { heartSpans, penFigures, visibleTrail } from '../engine/figures.mjs';
import { inkWaves, performances } from '../engine/ink.mjs';

function createLines(stage) {
  const {ctx,ink}=stage;
  function stroke(points,alpha,weight){
    ctx.beginPath();
    points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.globalAlpha=clamp(alpha);ctx.lineWidth=weight;ctx.stroke();
  }
  const paths=new WeakMap();
  function fillRibbon(edges){
    ctx.beginPath();
    for(const p of edges)ctx.lineTo(p[0],p[1]);
    for(let i=edges.length-1;i>=0;i--)ctx.lineTo(edges[i][2],edges[i][3]);
    ctx.closePath();ctx.fill();
  }
  // A single continuous nib silhouette. A linear gradient measured from
  // end to end used to erase both sides of a tight bend or a heart.
  function writeNib(points,alpha,weight,pulse){
    let k=points.length-1,d=0;
    const reach=36+16*pulse,edges=[];
    while(k>=0){
      const p=points[k],a=points[k-1]||p,b=points[k+1]||p;
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      if(len>1e-6){
        const pressure=1+(.45+.85*pulse)*smooth(d/14)*(1-smooth((d-14)/(reach-14)));
        const r=weight*.5*smooth(d/16)*pressure/len;
        edges.push([p.x-dy*r,p.y+dx*r,p.x+dy*r,p.y-dx*r]);
      }
      if(d>=reach||!k)break;
      d+=Math.hypot(p.x-a.x,p.y-a.y);k--;
    }
    if(k)stroke(points.slice(0,k+1),alpha,weight);
    if(edges.length<2)return;
    ctx.save();ctx.fillStyle=ctx.strokeStyle;ctx.globalAlpha=clamp(alpha);
    fillRibbon(edges);ctx.restore();
  }
  function drawTrail(score,cam,flow,rawTime,t){
    const {cues}=score,beat=score.rhythm?.at(rawTime);
    // Fade by distance along the stroke. A screen-space gradient would cut off
    // the returning branch at a U-turn. Keep the tail invisible on wide screens.
    const grid=72,rear=rearLimit(cues,cam,stage.width/stage.scale,stage.height/stage.scale);
    let cache=paths.get(cues);
    if(!cache){cache=[new Map(),new Map()];paths.set(cues,cache);}
    for(const grey of [true,false]){
      const tip=grey?cam.echo:cam.head;
      const alpha=flow*(grey?.6:.8);
      ctx.strokeStyle=grey?'#797c80':'#202125';
      const path=cache[+grey];
      const at=(u,n)=>{
        if(n===undefined)return project(cam,visibleTrail(cues,u,grey));
        if(!path.has(n)){
          if(path.size>=2048)path.delete(path.keys().next().value);
          path.set(n,visibleTrail(cues,u,grey));
        }
        return project(cam,path.get(n));
      };
      const loops=!grey&&heartSpans(cues),figures=penFigures(cues);
      let points=[at(rear)],last=0;
      for(let n=floor(rear*grid)+1;n<=Math.ceil(tip*grid);n++){
        const u=Math.min(tip,n/grid);
        const loop=loops&&loops.get(floor(u));
        if(figures?.has(floor(u-1e-9))||loop&&Math.abs(u-loop.center)<.24){
          for(let j=1;j<4;j++){
            const k=n-1+j/4;
            if(k/grid>rear&&k/grid<u)points.push(at(k/grid,k));
          }
        }
        const fade=smooth((cues[0].rail?u-rear:u-cam.u+3.8+stage.width/stage.scale/258)/1.16);
        const opacity=Math.round(fade*18)/18;
        points.push(at(u,u===tip?undefined:n));
        if(opacity!==last||u===tip){
          const weight=(grey?.64:.84)*(1+.32*(grey?beat?.echo||0:beat?.kick||0));
          // Taper only the last few projected pixels. A single continuous
          // gradient here avoids overlapping round caps at the moving tip.
          if(u===tip&&points.length>2&&score.modes.gesture==='rhythm'){
            const pulse=(grey?beat?.echo:beat?.kick)||0;
            writeNib(points,alpha*opacity,weight,pulse*Math.sqrt(score.modes.intensity/100));
          }else if(u===tip&&points.length>2){
            const end=points.at(-1);
            let k=points.length-2;
            while(k>0&&Math.hypot(points[k].x-end.x,points[k].y-end.y)<24)k--;
            const base=points[k];
            if(k)stroke(points.slice(0,k+1),alpha,weight);
            const brush=ctx.createLinearGradient(base.x,base.y,end.x,end.y);
            const color=grey?'#797c80':'#202125';
            brush.addColorStop(0,color);brush.addColorStop(.32,color+'ec');brush.addColorStop(1,color+'00');
            ctx.strokeStyle=brush;
            stroke(points.slice(k),alpha,weight);
          }else stroke(points,alpha*(last+opacity)/2,weight);
          points=[points.at(-1)];
        }
        last=opacity;
      }
      if(!grey&&figures?.size){
        for(let i=Math.max(0,floor(rear));i<=Math.min(cues.length-1,floor(tip));i++){
          if(figures.get(i)?.kind!=='rain')continue;
          for(let j=0;j<5;j++){
            const u=i+.12+j*.135;
            if(u>tip)break;
            const q=(tip-u)/.27;
            if(q<=0||q>=1)continue;
            const p=at(u),fade=smooth((tip-u)/.055)*sin(Math.PI*q);
            ctx.save();ctx.globalAlpha=alpha*fade;ctx.fillStyle='#32383e';
            ctx.beginPath();ctx.ellipse(p.x,p.y+q*q*63,1.46,2.1+q*2.7,0,0,2*Math.PI);ctx.fill();ctx.restore();
          }
        }
      }
      const arc=performances.get(score)?.arcs[+grey];
      if(!arc||!beat)continue;
      const end=arc.distance(tip),begin=arc.distance(rear);
      for(const wave of inkWaves(score,t,rawTime,grey)){
        const {travel,anchor,reach,weight,split}=wave;
        const center=arc.distance(anchor)+travel;
        const left=Math.max(begin,center-reach),right=Math.min(end,center+reach);
        if(right-left<2||wave.alpha<.005)continue;
        const count=Math.ceil((right-left)/2.6),edge=[],echo=[];
        let prev=at(arc.index(left-1)),p=at(arc.index(left));
        for(let i=0;i<=count;i++){
          const d=mix(left,right,i/count);
          const next=at(arc.index(d+(right-left)/count));
          const dx=next.x-prev.x,dy=next.y-prev.y,len=Math.hypot(dx,dy)||1;
          const f=smooth(1-Math.abs(d-center)/reach)*smooth((end-d)/18)*smooth((d-begin)/75);
          const r=weight*.5*f/len;
          edge.push([p.x-dy*r,p.y+dx*r,p.x+dy*r,p.y-dx*r]);
          if(split>.01){
            const lift=(grey?-1:1)*8*split*f/len;
            echo.push({x:p.x-dy*lift,y:p.y+dx*lift});
          }
          prev=p;p=next;
        }
        ctx.save();
        ctx.globalAlpha=clamp(alpha*wave.alpha);
        ctx.fillStyle=ctx.strokeStyle=grey?'#545a60':'#15171a';
        fillRibbon(edge);
        if(echo.length)stroke(echo,alpha*wave.alpha*split*.72,.54);
        ctx.restore();
      }
    }
    ctx.strokeStyle=ink;
  }
  return {stroke,drawTrail};
}

export { createLines };
