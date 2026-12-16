// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor, mix, sin, smooth } from '../core/math.mjs';
import { project, rearLimit } from './camera.mjs';
import { visibleTrail } from './figures.mjs';
import { scopeLead } from './ink.mjs';

// Keep the scope uninterrupted on instrumental tracks.
function scopeAt(score,t){
  const solo=score.cues[0];
  if(solo.solo)return solo.scope?{cue:solo,mix:1}:null;
  const cue=score.scopes.find(v=>t>v.t-scopeLead&&t<v.t+v.span);
  if(!cue)return null;
  const age=t-cue.t,left=cue.span-age;
  // Clear the lens before the travelling shot. Reverse the stages on exit.
  const entering=age<cue.span/2;
  const time=entering?(cue.t===0?2.01:age+scopeLead):
    (cue===score.cues.at(-1)?2.01:left);
  const ready=smooth(time/.48);
  // With no pen tips to prepare, dissolve directly into the incoming lyric.
  const travel=score.modes.lines?smooth((time-.48)/1.53):smooth(time/scopeLead);
  return {cue,age,ready,travel,entering,mix:travel};
}
// Only morph on the side of a break that actually borders the ink.
// A depth group or another interlude keeps its own direct dissolve.
function sceneScope(score,t,part){
  if(!part)return scopeAt(score,t);
  if(part.scene==='lines')return part.toScope?scopeAt(score,t):null;
  if(part.scene!=='scope')return null;
  const morph=scopeAt(score,t);
  if(morph&&(morph.entering?part.fromLines:part.toLines))return morph;
  return {cue:score.cues.findLast(v=>v.cover&&v.t<=t)||score.cues[0],mix:1};
}
function scopeCamera(cam,part,w){
  if(!part?.travel)return cam;
  const p=part.travel;
  const direction=part.cue.dir*(part.entering?1:-1);
  return {...cam,x:cam.x+direction*p*Math.min(w*.18,96),
    y:cam.y+16*p,z:cam.z+42*p};
}
function bottomWave(bins,h){
  const wave=[];
  for(let j=0;j<=96;j++){
    let peak=0;
    if(bins?.length){
      const end=Math.ceil((j+1)*bins.length/97);
      for(let b=floor(j*bins.length/97);b<end;b++){
        const value=bins[b]-128;
        if(Math.abs(value)>Math.abs(peak))peak=value;
      }
    }
    const envelope=sin(Math.PI*j/96)**.55;
    wave.push({x:(j-48)*1.39,y:h*.395+envelope*18*Math.tanh(peak/54)});
  }
  return wave;
}
// Sample the two projected pen paths and the same mini waveform used by
// the lyric view. Keep the densest samples near the camera, not the tail.
function sourceTrace(b,cues,cam,w,h,bins,direction,ready=0){
  if(b===0){
    const wave=bottomWave(bins,h);
    return Array.from({length:481},(_,j)=>{
      const i=Math.min(95,floor(j/5)),a=wave[i],z=wave[i+1],f=j/5-i;
      return {x:mix(a.x,z.x,f),y:mix(a.y,z.y,f),alpha:smooth(Math.min(j,480-j)/34)};
    });
  }
  const grey=b===2,tip=grey?cam.echo:cam.head;
  const rear=cues[0].rail?rearLimit(cues,cam,w,h):cam.u-3.8-w/258,points=[];
  for(let j=0;j<=480;j++){
    const q=(j-240)/240;
    const u=cam.u+(q<0?(cam.u-rear)*q*(.25+.75*q*q):(tip-cam.u)*q);
    const p=project(cam,visibleTrail(cues,u,grey));
    p.alpha=smooth((u-rear)/1.16);
    points.push(p);
  }
  // Continue only the leading segment beyond the crop. The existing stroke
  // keeps its projection, including when a lyric sits on a returning row.
  if(ready){
    const end=points[480],before=points[476];
    const length=Math.max(0,w*.5+78-direction*end.x)*ready;
    if(length>0){
      const slope=clamp((end.y-before.y)/Math.max(1,Math.abs(end.x-before.x)),-.8,.8);
      const extra=Math.ceil(length/3);
      for(let j=1;j<=extra;j++){
        const d=length*j/extra;
        points.push({x:end.x+direction*d,y:end.y+46*slope*(1-Math.exp(-d/46)),alpha:1});
      }
      const front=points.splice(240);
      for(let j=0;j<=240;j++){
        const k=j*(front.length-1)/240,i=Math.min(floor(k),front.length-2);
        points.push({x:mix(front[i].x,front[i+1].x,k-i),y:mix(front[i].y,front[i+1].y,k-i),alpha:1});
      }
    }
  }
  let distance=0;
  for(let i=480;i>=0&&distance<24;i--){
    const p=points[i];
    p.alpha*=smooth(distance/24);
    if(i)distance+=Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y);
  }
  return direction<0?points.reverse():points;
}
function scopePoint(source,f,w,h,u,y){
  const x=(w+64)*(u-.5),v=h*.015+y;
  if(!source)return {x,y:v,alpha:1};
  const edge=smooth(Math.min(u,1-u)*(w+64)/28);
  return {x:mix(source.x,x,f),y:mix(source.y,v,f),
    alpha:mix(source.alpha,edge,smooth((f-.65)/.32))};
}
// Forward/backward filters split the signal without shifting peaks in time.
// The three residuals sum back to the original waveform.
function scopeBands(bins,rate=48000){
  const input=Float32Array.from(bins||[],v=>v-128);
  function lowpass(hz){
    const a=1-Math.exp(-2*Math.PI*hz/rate);
    const y=input.slice();
    for(let i=1;i<y.length;i++)y[i]=mix(y[i-1],y[i],a);
    for(let i=y.length-2;i>=0;i--)y[i]=mix(y[i+1],y[i],a);
    return y;
  }
  const low=lowpass(180),body=lowpass(2100);
  return [low,body.map((v,i)=>v-low[i]),input.map((v,i)=>v-body[i])];
}
// Each trace has its own time base and rising-edge trigger. A little drift
// keeps the treble moving while the bass remains easy to follow.
function scopeSweep(samples,band,t){
  const n=480,out=new Float32Array(n+1),length=samples.length;
  if(length<4)return {out,level:0};
  let power=0;
  for(const x of samples)power+=x*x;
  const rms=Math.sqrt(power/length);
  const level=Math.tanh(rms/[22,15,6][band]);
  const span=Math.min(length*.79,[870,565,154][band]);
  const margin=length-span-1;
  let start=floor(margin*.12);
  for(let i=start+1;i<margin*.86;i++){
    if(samples[i-1]<=0&&samples[i]>0){start=i;break;}
  }
  start+=Math.min(margin*.08,6)*sin(t*1.42+band*2);
  for(let j=0;j<=n;j++){
    const x=clamp(start+span*j/n,0,length-1.001),i=floor(x);
    const v=mix(samples[i],samples[i+1],x-i);
    out[j]=Math.tanh(v/(1.7*rms+2));
  }
  return {out,level};
}

export { bottomWave, sceneScope, scopeAt, scopeBands, scopeCamera, scopePoint, scopeSweep, sourceTrace };
