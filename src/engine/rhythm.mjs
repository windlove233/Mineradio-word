// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor, smooth } from '../core/math.mjs';

// Share the onset envelope between arrangements until the track is released.
const envelopes=new WeakMap();
function rhythmMap(beats,modes){
  if(!modes.lines||!modes.adaptive||modes.gesture!=='rhythm'||!beats?.length)return null;
  const cached=envelopes.get(beats);
  if(cached?.count===beats.length)return cached;
  const pulses=[];
  const read=(n,fallback)=>Number.isFinite(n)?clamp(n):fallback;
  for(const b of beats){
    const t=b?.time??b;
    if(!Number.isFinite(t)||t<0||t<=(pulses.at(-1)?.t??-1))continue;
    const power=read(b.strength,.55),hit=read(b.impact,power);
    pulses.push({t,hit:.42*power+.58*hit,bass:read(b.low,power),air:read(b.snap,hit)});
  }
  if(pulses.length<2)return null;
  function at(t){
    let lo=0,hi=pulses.length;
    while(lo<hi){
      const m=(lo+hi)>>>1;
      if(pulses[m].t<=t)lo=m+1;else hi=m;
    }
    let kick=0,echo=0,bass=0,air=0;
    for(let j=Math.max(0,lo-5);j<Math.min(lo+3,pulses.length);j++){
      const p=pulses[j],d=t-p.t;
      const accent=(x,r)=>smooth(1-Math.abs(x)/r);
      kick=Math.max(kick,p.hit*accent(d+.045,.185));
      echo=Math.max(echo,(p.air*.6+p.hit*.4)*accent(d-.095,.225));
      bass=Math.max(bass,p.bass*accent(d,.95));
      air=Math.max(air,p.air*accent(d,.64));
    }
    const last=pulses[lo-1];
    return {kick,echo,bass,air,age:last?t-last.t:Infinity,hit:last?.hit||0};
  }
  // Compare successive beat periods, not absolute BPM alone. A sudden
  // double-time section and a steady fast verse should feel different.
  const times=pulses.map(p=>p.t);
  // Local onsets include fills and vocal consonants. A single short gap
  // accents the nib but must not launch a multi-second acceleration.
  const local=beats[0]?.onset===true;
  const periods=local&&times.slice(1).map((t,i)=>t-times[i]);
  const tempo=local&&periods.map((gap,j)=>{
    const recent=periods.slice(j,j+4).sort((a,b)=>a-b);
    const period=recent[recent.length>>1];
    const past=periods.slice(Math.max(0,j-8),j).sort((a,b)=>a-b);
    const baseline=past.length>=5?past[(past.length-1)>>1]:period;
    const rise=recent.length===4?smooth((baseline/period-1.18)/.65):0;
    return {period,rise};
  });
  function drive(t){
    const count=danceBeat(times,t),j=clamp(floor(count),0,times.length-2);
    if(local){
      const {period,rise}=tempo[j];
      const active=smooth((t-times[0]+.24)/.24)*smooth((times.at(-1)+.85-t)/.85);
      return {count,rise:rise*active,pace:active*smooth((.88-period)/.56)};
    }
    const period=times[j+1]-times[j],i=Math.max(0,j-6);
    const baseline=j>i?(times[j]-times[i])/(j-i):period;
    const rise=smooth((baseline/period-1.03)/.55);
    // A regular downbeat is an accent, not a new acceleration every bar.
    const previous=Math.max(pulses[j-1]?.hit||0,pulses[j-4]?.hit||0);
    const gain=j>0?smooth((pulses[j].hit-previous-.15)/.52):0;
    const active=smooth((t-times[0]+.24)/.24)*smooth((times.at(-1)+.85-t)/.85);
    return {count,rise:Math.max(rise,gain*.84)*active,pace:active*smooth((.88-period)/.56)};
  }
  // Keep the strongest note in a tight cluster. The complete beat map
  // still drives playback, pen speed, the camera and the colour clock.
  const accents=[];
  for(const p of pulses){
    const last=accents.at(-1);
    if(last&&p.t-last.t<.27){
      if(p.hit>last.hit)accents[accents.length-1]=p;
    }else accents.push(p);
  }
  const map={count:beats.length,at,drive,local,accents};
  envelopes.set(beats,map);
  return map;
}
// Interpolate the beat clock with matching velocities on each side of a beat.
function danceBeat(beats,time){
  if(!(beats?.length>1))return time/.6;
  const at=i=>typeof beats[i]==='number'?beats[i]:beats[i]?.time;
  let lo=0,hi=beats.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(at(mid)<=time)lo=mid;else hi=mid;
  }
  const span=at(hi)-at(lo);
  if(!(span>0))return time/.6;
  const p=(time-at(lo))/span;
  if(p<=0||p>=1)return lo+p;
  const m=lo?2*span/(at(hi)-at(lo-1)):1;
  const n=hi<beats.length-1?2*span/(at(hi+1)-at(lo)):1;
  return lo+smooth(p)+p*(1-p)*((1-p)*m-p*n);
}
function nearestBeat(beats,target,offset=0){
  if(!beats?.length)return target;
  const at=i=>(typeof beats[i]==='number'?beats[i]:beats[i]?.time)+offset;
  let lo=0,hi=beats.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(at(mid)<target)lo=mid+1;else hi=mid;
  }
  const a=at(lo-1),b=at(lo);
  const near=lo===0?b:lo===beats.length||target-a<b-target?a:b;
  return Math.abs(near-target)<.125?near:target;
}

export { danceBeat, nearestBeat, rhythmMap };
