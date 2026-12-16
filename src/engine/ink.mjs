// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor, mix, sin, smooth } from '../core/math.mjs';
import { camera } from './camera.mjs';
import { heartSpans, penFigures, penScores, penTime, visibleTrail } from './figures.mjs';
import { duets } from './path.mjs';

// Measure both existing curves in world units. Equal increments in lyric
// index can be a tight turn or a long straight across an entire screen.
function measureInk(cues,grey){
  const loops=!grey&&heartSpans(cues),figures=penFigures(cues);
  const regular=cues[0].rail?8:36,lengths=[0],starts=[],knots=[-2];
  let a=visibleTrail(cues,-2,grey);
  for(let i=-2;i<cues.length+2;i++){
    starts.push(lengths.length-1);
    const steps=loops&&loops.has(i)||figures?.has(i)?144:regular;
    for(let j=1;j<=steps;j++){
      const u=i+j/steps,b=visibleTrail(cues,u,grey);
      knots.push(u);
      lengths.push(lengths.at(-1)+Math.max(.001,Math.hypot(b.x-a.x,b.y-a.y)));
      a=b;
    }
  }
  starts.push(lengths.length-1);
  function distance(u){
    const seg=clamp(floor(u)+2,0,starts.length-2);
    const x=mix(starts[seg],starts[seg+1],u+2-seg),j=clamp(floor(x),0,lengths.length-2);
    return mix(lengths[j],lengths[j+1],x-j);
  }
  function index(d){
    let l=0,r=lengths.length-1;
    while(r-l>1){
      const m=(l+r)>>>1;
      if(lengths[m]<=d)l=m;else r=m;
    }
    return mix(knots[l],knots[r],(d-lengths[l])/(lengths[r]-lengths[l]));
  }
  return {distance,index};
}
const scopeLead=1.36;
const performances=new WeakMap();
// Interpolate travelled distance with shared, monotone tangents. At 120 Hz
// the nib now changes speed continuously between the 40 Hz music samples.
function inkDistance(values,k,f){
  const a=values[k],b=values[k+1],d=b-a;
  const tangent=x=>x*d>0?2*x*d/(x+d):0;
  const left=k?tangent(a-values[k-1]):d,right=tangent(values[k+2]-b);
  return mix(a,b,smooth(f))+f*(1-f)*((1-f)*left-f*right);
}
function performInk(score,view,i,t,w,h,offset){
  const {cues,rhythm}=score,shift=Math.round(offset*1000)/1000;
  let performance=performances.get(score);
  if(!performance||performance.w!==w||performance.h!==h||performance.shift!==shift){
    const arcs=performance?.arcs||[measureInk(cues,false),measureInk(cues,true)];
    performance={w,h,shift,arcs,runs:new Map()};
    performances.set(score,performance);
  }
  let run=performance.runs.get(i);
  if(!run){
    let first=i,end=i+1;
    while(first&&!cues[first-1].cover)first--;
    while(end<cues.length&&!cues[end].cover)end++;
    const start=first?cues[first].t:0;
    const stop=cues[end]?cues[end].t-(cues[end].scope?scopeLead:0):Infinity;
    // Match the untouched interlude at both boundaries. In the lyric
    // section neither the viewport nor the predicted nib limits travel.
    const entry=first?camera(score,start,w,h,shift):null;
    const exit=cues[end]?camera(score,stop,w,h,shift):null;
    const pens=performance.arcs.map((arc,j)=>{
      const name=j?'echo':'head';
      const from=arc.distance(entry?entry[name]:first-(j?.66:.46));
      const to=exit?arc.distance(exit[name]):Infinity;
      return {name,arc,from,to,values:[from],speed:42};
    });
    run={first,end,start,stop,pens,cursor:first,energy:0,surge:0};
    for(let n=first;n<end;n++)performance.runs.set(n,run);
  }
  const {pens,start,stop,end}=run,gain=score.modes.intensity/100,duet=duets.get(cues);
  if(t>=stop||stop<=start){Object.assign(view,camera(score,t,w,h,shift));return;}
  const hz=40,frame=Math.max(0,t-start)*hz,k=floor(frame);
  // Integrate on audio time, never animation frames. The lead survives
  // line breaks. Slow passages still move, even after the pen leaves view.
  while(pens[0].values.length<=k+2){
    const time=start+pens[0].values.length/hz;
    while(run.cursor+1<end&&time>=cues[run.cursor+1].t)run.cursor++;
    const v=cues[run.cursor],f=clamp((time-v.t)/v.span);
    const beat=rhythm.at(time-shift),drive=rhythm.drive(time-shift);
    const accent=Math.max(beat.kick,beat.echo*.8);
    const power=.46*beat.bass+.54*beat.hit*smooth(1-beat.age/1.1);
    run.energy+=.055*(power-run.energy);
    const attack=Math.max(drive.rise,smooth((accent-run.energy-.21)/.54));
    run.surge=rhythm.local?Math.max(drive.rise,run.surge*.935):Math.max(attack,run.surge*.973);
    const pair=duet?.(time-shift);
    for(const [j,pen] of pens.entries()){
      const {arc,values,from,to}=pen,prev=values.at(-1);
      const base=mix(arc.distance(run.cursor),arc.distance(run.cursor+1),f);
      const stride=(arc.distance(run.cursor+1)-arc.distance(run.cursor))/v.span;
      const swing=(duet?(pair?.hand||0):sin(drive.count*Math.PI/5+.6))*(j?-1:1);
      const pulse=j?beat.echo:beat.kick;
      const energy=smooth((run.energy-.23)/.42);
      // On sustained lines the camera has less distance to catch up.
      // Scale the burst to the available travel, never clamp a tip to the frame.
      const travel=clamp(stride/135);
      const lead=rhythm.local?(score.rail?-112:-247)+119*swing+energy*37+drive.pace*16
        +run.surge*(j?420:600)*(.72+.28*swing)*gain*(.22+.78*travel)
        :(score.rail?-93:-201)+123*swing+energy*60+drive.pace*25
        +run.surge*(j?440:620)*(.72+.28*swing)*gain;
      const cruise=Math.min(265,stride)*(.62+.4*drive.pace);
      const glide=(16+7*drive.pace+5*(1+swing)+17*pulse)*(rhythm.local?.55+.45*travel:1);
      const push=duet?(.55+.45*(j?beat.air:beat.bass))*(1+.32*swing):1;
      const speed=Math.max(glide,cruise+1.35*(base+lead-prev)+pulse*140*gain*push);
      pen.speed+=(speed-pen.speed)*(speed>pen.speed?.155:.083);
      let d=prev+pen.speed/hz;
      if(Number.isFinite(to)){
        const remaining=Math.max(0,stop-time);
        const reserve=Math.min(24,(to-from)/(stop-start)*.55);
        const ceiling=to-reserve*remaining;
        const weight=smooth(1-remaining/Math.min(2.1,stop-start));
        d=mix(Math.min(d,ceiling),ceiling,weight*.075);
        if(remaining<.32)d=mix(d,ceiling,smooth(1-remaining/.32));
      }
      values.push(d);
    }
  }
  const state=penScores.get(cues);
  for(const {name,arc,values} of pens){
    const sample=clamp((penTime(state,t,name==='echo',start,stop,shift)-start)*hz,0,frame);
    const j=floor(sample);
    view[name]=arc.index(inkDistance(values,j,sample-j));
  }
}
// Pressure is a travelling envelope over fixed arc length. No part
// of the path is recomputed from a live analyser or the current crop.
function inkWaves(score,t,raw,grey){
  const {rhythm,cues}=score;
  const v=cues.findLast(c=>c.t<=t);
  if(!rhythm||!v||v.cover)return [];
  const events=rhythm.accents,clock=raw-(grey?.115:0),gain=Math.sqrt(score.modes.intensity/100);
  let lo=0,hi=events.length;
  while(lo<hi){
    const m=(lo+hi)>>>1;
    if(events[m].t<=clock)lo=m+1;else hi=m;
  }
  const waves=[];
  for(let i=lo-1;i>=0&&clock-events[i].t<.84;i--){
    const note=events[i],attack=.64*note.hit+.36*(grey?note.air:note.bass);
    const pace=rhythm.drive(note.t).pace;
    const q=(clock-note.t)/(.82-.26*pace);
    if(q>=1||attack<=.05)continue;
    const anchor=score.position(note.t+Math.round((t-raw)*1000)/1000);
    const power=smooth((attack-.25)/.62);
    waves.push({anchor,travel:-192+(292+85*power)*(q+.23*q*(1-q)),
      reach:38+52*power,weight:gain*(.65+2.45*power)*(grey?.72:1),
      alpha:(.23+.77*attack)*sin(Math.PI*q)**1.4,
      split:score.modes.duet?smooth((attack-.58)/.31)*sin(Math.PI*q):0});
  }
  {
    const word=v.words?.reduce((best,w)=>!best||w.d>best.d?w:best,null);
    const timed=word?.d>.95;
    const duration=timed?word.d:v.span;
    const q=(t-(timed?word.t:v.t))/duration;
    if(duration>((v.unit||timed) ? .95 : 2.75)&&q>0&&q<1){
      const swell=sin(Math.PI*q)**2;
      waves.push({anchor:score.position(timed?word.t:v.t),travel:-150+230*q,reach:55+118*swell,
        weight:gain*(grey?1.35:2.1),alpha:.64*swell,split:0});
    }
  }
  return waves;
}

export { inkDistance, inkWaves, measureInk, performInk, performances, scopeLead };
