// SPDX-License-Identifier: GPL-3.0-only
import { clamp, mix, sin, smooth } from '../core/math.mjs';
import { camera } from './camera.mjs';
import { performInk, scopeLead } from './ink.mjs';
import { point } from './path.mjs';

// Sample a separate camera path in audio time. Keys are fixed per score,
// so a seek, a dropped preview frame and a 120 fps export agree.
const chaseTracks=new WeakMap();
function chaseFraming(score,view,i,t,offset){
  const {modes,cues,rail,rhythm}=score;
  if(!modes.chase||!modes.camera)return view;
  const shift=Math.round(offset*1000)/1000;
  let track=chaseTracks.get(score);
  if(!track||track.shift!==shift){
    let begin=0,finish=Infinity;
    const keys=cues.map((v,j)=>{
      const prev=cues[j-1];
      if(!prev||prev.cover)begin=v.t;
      const time=v.t+(v.onset||0),beat=rhythm?.at(time-shift);
      const power=beat?clamp(.48*beat.bass+.32*beat.kick+.2*beat.hit):.45;
      const pickup=rhythm?rhythm.at(time-shift-.23).kick-rhythm.at(time-shift+.16).kick:0;
      const duration=Math.min(prev?.span??v.span,v.span);
      const radius=Math.min(duration*.34,(rail ? .24 : 1.03)*(1.18-.42*power)*100/modes.switchSpeed);
      // Reserve reading time for wide bilingual lines at either end.
      const room=rail?1:1-.57*smooth((Math.max(v.extent||0,prev?.extent||0)-100)/138);
      const lead=room*clamp(.36*sin(time*.91+.8)+.74*(power-.5)+.38*pickup,-.39,.44)*radius;
      return {begin,time,radius,lead,power};
    });
    for(let j=cues.length-1;j>=0;j--){
      if(cues[j].cover)finish=cues[j].t-(cues[j].scope?scopeLead:0);
      keys[j].finish=finish;
    }
    track={keys,shift};chaseTracks.set(score,track);
  }
  const {keys}=track,key=keys[i],v=cues[i];
  const gain=modes.camera/100;
  const gate=smooth((t-key.begin)/.78)*smooth((key.finish-t)/1.15);
  if(!gate)return view;
  const ease=x=>{x=clamp(x);return x*x*x*(10+x*(6*x-15))};
  // Smoothly trade the lead at phrase boundaries. Short words share
  // the rail's integrated velocity instead of stopping at every anchor.
  const f=ease((t-v.t)/v.span);
  const next=keys[i+1]||key;
  const power=mix(key.power,next.power,f);
  const drift=mix(key.lead,next.lead,f);
  const lag=rail ? .036+.031*(1-power) : .085+.085*(1-power);
  function read(clock,focus){
    if(rail)return rail.index(rail.distance(clock+drift-(focus?lag:0)));
    const cross=j=>{
      const k=keys[j];
      if(!k||!j||cues[j].cover||cues[j-1].cover)return 0;
      const r=Math.max(.001,k.radius);
      const delay=focus?Math.min(r*.32,lag):0;
      return ease(.5+(clock-k.time+k.lead-delay)/(2*r));
    };
    const arrival=i&&!cues[i-1].cover?cross(i)-1:0;
    return i+arrival+cross(i+1);
  }
  const u=read(t,false),p=point(cues,u);
  const focus=read(t,true);
  // Keep a little lateral travel even while a long vowel is held.
  // A single phase continues through the entire verse.
  const phase=t*.83+.37*sin(t*.47);
  const reach=rail?5:10;
  const blend=gate*Math.min(1,gain);
  view.x=mix(view.x,p.x+reach*gain*sin(phase),blend);
  view.y=mix(view.y,p.y+4*gain*sin(phase*.83+.3),blend);
  const hold=clamp((v.span-(rail ? .6 : 1.5))/(rail?1.5:2.6));
  const progress=clamp((t-v.t)/v.span);
  const push=hold*ease(progress/.78)*(1-ease((progress-.68)/.32));
  const distance=(rail?465:454)-gain*(11*sin(phase*.74)+(rail?12:27)*push);
  view.z=mix(view.z,p.z-distance,blend);
  view.u=mix(view.u,u,blend);
  view.focusU=mix(view.u,focus,blend);
  return view;
}
// Only the visible portion of each path changes here. The prediction
// clock, world coordinates and history used by camera() remain untouched.
function present(score,cam,t,scope,w=496,h=310,offset=0){
  if(score.modes.gesture!=='rhythm'||!score.modes.lines||scope)return cam;
  const {cues,rail}=score;
  const i=Math.max(0,cues.findLastIndex(v=>v.t<=t));
  const v=cues[i],next=cues[i+1];
  if(v.solo||v.cover)return cam;
  const view={...cam};
  if(!rail){
    // Keep the reading line near the optical centre through the last
    // syllable. Cross the gap on a gently rounded, shorter camera move.
    const prev=cues[i-1];
    const start=v.t,end=v.t+v.span;
    const window=(a,b)=>Math.min(1.56,.65*Math.min(a.span,b.span))*100/Math.max(80,score.modes.switchSpeed);
    let focus=i;
    if(prev&&!prev.cover&&t<start+window(prev,v)*.55)
      focus-=1-smooth((t-start)/window(prev,v)+.45);
    if(next&&!next.cover&&t>end-window(v,next)*.45)
      focus+=smooth((t-end)/window(v,next)+.45);
    const p=point(cues,focus);
    const easeIn=prev?.cover?smooth((t-start)/Math.min(.7,v.span*.3)):1;
    // Scope preparation owns the camera before the instrumental cue.
    // Reach zero framing offset and zero offset velocity at that handoff.
    const release=next?.scope?next.t-scopeLead:end;
    const easeOut=next?.cover?smooth((release-t)/Math.min(1.36,v.span*.5)):1;
    const strength=.68*easeIn*easeOut;
    view.x=mix(cam.x,p.x,strength);
    view.y=mix(cam.y,p.y,strength);
    view.u=mix(cam.u,focus,strength);
  }
  if(score.rhythm){
    performInk(score,view,i,t,w,h,offset);
    return chaseFraming(score,view,i,t,offset);
  }
  // Without beat analysis retain RC2 timing.
  if(rail){
    // Two strictly increasing reading clocks. The faster pen trades
    // places with the slower one without retracting an existing stroke.
    const phase=sin(t*1.63+.4);
    view.head=Math.min(cam.head,rail.index(rail.distance(t+.14+.49*phase)));
    view.echo=Math.min(cam.echo,rail.index(rail.distance(t+.08-.48*phase)));
  }else{
    const f=clamp((t-v.t)/v.span);
    const route=mix(f,smooth(f),.26);
    // The two tips reach each lyric at different fractions of its span.
    // Shared endpoint keys make the reveal continuous across a cut.
    const key=(n,grey)=>n-.29+(grey?-.24:.24)*sin(n*2.23+.8);
    const reveal=grey=>mix(key(i,grey),key(i+1,grey),route);
    view.head=Math.min(cam.head,reveal(false));
    view.echo=Math.min(cam.echo,reveal(true));
  }
  // Restore the unmodified scope entrance before its first frame.
  const upcoming=cues.find((c,j)=>j>i&&c.cover);
  const until=upcoming?upcoming.t-t-(upcoming.scope?scopeLead:0):Infinity;
  if(until<1.25){
    const k=smooth(1-until/1.25);
    for(const name of ['head','echo','x','y','u'])view[name]=mix(view[name],cam[name],k);
  }
  // Never erase ink already visible as the scope or record recedes.
  const previous=cues.findLastIndex((c,j)=>j<i&&c.cover);
  if(previous>=0){
    const edge=camera(score,cues[previous+1].t,w,h,offset);
    view.head=Math.max(view.head,edge.head);
    view.echo=Math.max(view.echo,edge.echo);
  }
  return chaseFraming(score,view,i,t,offset);
}

export { present };
