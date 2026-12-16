// SPDX-License-Identifier: GPL-3.0-only
import { clamp, mix, smooth } from '../core/math.mjs';
import { camera, project } from './camera.mjs';
import { visibleTrail } from './figures.mjs';
import { present } from './framing.mjs';
import { measureInk, performances } from './ink.mjs';

// A scene change can hide the pens for several bars. Re-enter from
// behind the reading plane, on the SAME two paths, even after a seek.
const handoffArcs=new WeakMap();
const entryMarks=new WeakMap();
function entryDistances(score,arcs,start,offset,w,h){
  // The chase camera may be a full lyric ahead of the predicted pose.
  // Locate the actual crop once at the cut, never chase a moving edge.
  start=Math.round(start*1e6)/1e6;
  offset=Math.round(offset*1000)/1000;
  const key=[start,offset,w,h].join('/');
  const saved=entryMarks.get(score);
  if(saved?.key===key)return saved.distances;
  const anchor=present(score,camera(score,start,w,h,offset),start,null,w,h,offset);
  const distances=arcs.map((arc,j)=>{
    const last=arc.distance(j?anchor.echo:anchor.head);
    let d=Math.min(last,arc.distance(anchor.u)-.38*w);
    for(let n=0;n<160;n++,d-=16){
      const p=project(anchor,visibleTrail(score.cues,arc.index(d),!!j));
      if(Math.abs(p.x)>w*.5+46||Math.abs(p.y)>h*.515+46)break;
    }
    return d;
  });
  entryMarks.set(score,{key,distances});
  return distances;
}
function inkHandoff(score,cam,move,w,h){
  if(!move||score.modes.gesture!=='rhythm')return cam;
  const {start,age,span,exit,offset}=move;
  if(age<0||age>=span||!span)return cam;
  let arcs=performances.get(score)?.arcs||handoffArcs.get(score);
  if(!arcs){
    arcs=[measureInk(score.cues,false),measureInk(score.cues,true)];
    handoffArcs.set(score,arcs);
  }
  const drive=score.rhythm?.drive(start-offset);
  const pace=drive?.pace??.5;
  const beat=score.rhythm?.at(start-offset);
  const force=.55*pace+.45*(beat?.kick??.35);
  const view={...cam};
  const behind=exit?null:entryDistances(score,arcs,start,offset,w,h);
  for(const [j,name] of ['head','echo'].entries()){
    const arc=arcs[j],d=arc.distance(cam[name]);
    const phase=age/span,lag=j*(.16-.07*pace);
    if(exit){
      // Carry momentum through the outgoing dissolve, including the
      // quieter grey offbeat. No stretching of already written ink.
      const q=smooth((phase-lag)/(.9-lag));
      view[name]=arc.index(d+q*Math.min(w*.45,235)*(.6+.55*force)*(j?.79:1));
    }else{
      const q=clamp((phase-lag)/(1-lag));
      const advance=smooth(q+force*.65*q*(1-q));
      view[name]=arc.index(mix(Math.min(behind[j],d),d,advance));
    }
  }
  return view;
}

export { inkHandoff };
