// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, mix, sin, smooth } from '../core/math.mjs';
import { scenes } from './lyrics.mjs';
import { danceBeat } from './rhythm.mjs';

// Keep the interaction separate from the camera's prediction path.
// Choose a handoff on a phrase boundary or an accent, skipping subdivisions.
const duets=new WeakMap();
function composeDuet(cues,beats,map){
  const keys=[];
  let i=0;
  for(const b of beats){
    const t=b?.time??b;
    if(!Number.isFinite(t)||t<0)continue;
    while(i+1<cues.length&&cues[i+1].t<=t)i++;
    const cue=cues[i],last=keys.at(-1);
    if(cue.cover)continue;
    const hit=map.at(t),gap=t-(last?.t??-Infinity);
    const phrase=t-cue.t<.32&&(!cue.unit||cues[i-1]?.line!==cue.line);
    if(gap<1.15||gap<2.65&&!phrase&&hit.hit<.68)continue;
    keys.push({t,sign:keys.length%2?-1:1,hit:hit.hit,air:hit.air,bass:hit.bass,
      weave:hit.hit>.63&&gap<2.65});
  }
  function sample(t){
    let lo=0,hi=keys.length;
    while(lo<hi){
      const m=(lo+hi)>>>1;
      if(keys[m].t<=t)lo=m+1;else hi=m;
    }
    if(!lo)return null;
    const key=keys[lo-1],next=keys[lo],age=t-key.t;
    const ease=smooth(age/.68),phase=clamp(age/Math.min(3,next?next.t-key.t:3));
    const fade=1-smooth((age-1.6)/1.5);
    const previous=keys[lo-2];
    const prior=previous?previous.sign*(1-smooth((key.t-previous.t-1.6)/1.5))*(.36+.64*previous.hit):0;
    const hand=mix(prior,key.sign*(.36+.64*key.hit),ease)*fade;
    const arc=sin(Math.PI*phase)**2*key.sign;
    return {hand,arc,key};
  }
  return sample;
}
function railPoint(x){
  return {x,y:21*sin(x*.005)+8*sin(x*.009),z:500+32*cos(x*.0055)};
}
// Round velocity changes with the integral of smoothstep. Symmetric
// support keeps the shot seekable without accumulating playback state.
function wordRail(cues,beats,modes,rhythm){
  const knots=[];
  for(const [i,v] of cues.entries()){
    const time=v.t+(v.onset||0);
    v.rail=true;Object.assign(v,railPoint(v.x));
    knots.push({time,x:v.x});
    if(!cues[i+1])knots.push({time:v.t+v.span,x:v.x+Math.min(95,v.span*65)});
  }
  const radius=.58;
  let previous=0;
  for(let i=0;i<knots.length;i++){
    const a=knots[i],b=knots[i+1];
    a.incoming=previous;
    previous=b?(b.x-a.x)/Math.max(.001,b.time-a.time):0;
    a.change=previous-a.incoming;
  }
  function distance(t){
    let lo=0,hi=knots.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(knots[mid].time<t-radius)lo=mid+1;else hi=mid;
    }
    const start=knots[lo];
    if(!start)return knots.at(-1).x;
    let x=start.x+(t-start.time)*start.incoming;
    for(let i=lo;i<knots.length;i++){
      const a=knots[i],q=(t-a.time+radius)/(2*radius);
      if(q<=0)break;
      x+=a.change*radius*q*q*q*(2-q);
    }
    return x;
  }
  function index(x){
    let lo=0,hi=cues.length-1;
    if(x>=cues[hi].x)return hi+(x-cues[hi].x)/258;
    if(x<0)return x/258;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(cues[mid].x<=x)lo=mid;else hi=mid;
    }
    return lo+(x-cues[lo].x)/(cues[hi].x-cues[lo].x);
  }
  // Warp time inside each beat, keeping both endpoints fixed. Velocity
  // peaks on the downbeat and never reverses, even across tempo changes.
  function tip(t,offset,w,grey){
    const clock=t-offset;
    let warp=0;
    if(modes.adaptive&&beats?.length>1){
      const i=clamp(floor(danceBeat(beats,clock)),0,beats.length-2);
      const at=j=>beats[j].time??beats[j];
      const period=at(i+1)-at(i);
      const accent=rhythm?.at(at(i));
      const gain=accent?1+(grey?accent.air:accent.kick)*.95:1;
      if(period>0&&(!rhythm||clock>=at(i)&&clock<=at(i+1)&&period<2))
        warp=Math.min(period,1.2)*(grey?.043:.067)*gain*sin(2*Math.PI*(clock-at(i))/period);
    }
    const lead=Math.min(w,620)*(grey?.135:.21);
    return index(distance(t+(grey?.19:.34)+warp)+lead);
  }
  return {distance,index,tip};
}
function point(cues,u) {
  if(cues[0].rail){
    const i=clamp(floor(u),0,cues.length-1),a=cues[i];
    const x=a.x+(u-i)*(u<0||!cues[i+1]?258:cues[i+1].x-a.x);
    return railPoint(x);
  }
  const last=cues.length-1;
  if(u<0||u>=last){
    const i=u<0?0:last,a=cues[i];
    return {x:a.x+(u-i)*258*a.dir,y:a.y,z:a.z};
  }
  const i=floor(u),a=cues[i],b=cues[i+1],p=u-i;
  const d=b.x-a.x;
  const tangent=x=>d*x>0?2*d*x/(d+x):0;
  const m=i?tangent(a.x-cues[i-1].x):a.unit?d:258;
  const n=i+1===last?(b.unit?d:258*b.dir):tangent(cues[i+2].x-b.x);
  const dy=a.unit?0:p*(1-p)*((1-p)*(a.memory?60:0)-p*(b.memory&&i+1<last?60:0));
  return {x:mix(a.x,b.x,smooth(p))+p*(1-p)*((1-p)*m-p*n),
    y:mix(a.y,b.y,smooth(p))+dy,z:mix(a.z,b.z,smooth(p))};
}
// The two strands are samples of fixed paths, independent of frame history.
function trail(cues,u,grey=false) {
  const p=point(cues,u);
  const i=clamp(floor(u),0,cues.length-1),a=cues[i],b=cues[i+1]||a;
  const f=smooth(u-i);
  const bass=a.colour?mix(a.colour.bass,b.colour.bass,f):0;
  const air=a.colour?mix(a.colour.air,b.colour.air,f):0;
  if(a.rail||(a.unit&&b.unit)){
    // Parameterise the waves by distance so a flurry of tiny stops does
    // not compress a whole sentence's worth of curves under every letter.
    const q=p.x*.025;
    p.y+=35+9*sin(q)+5*cos(q*1.63)+(grey?13*sin(q*1.31+.2):0);
    p.y+=bass*12*sin(q*.62)+(grey?air*9*sin(q*1.64):0);
    p.z+=grey?21:12;
    return p;
  }
  const blend=smooth((u-i-.16)/.68);
  const phase=u%12;
  const album=u<0?0:scenes(u).memory;
  const bend=phase>4&&phase<7?smooth((phase-4)/2)*smooth(7-phase):0;
  const old=mix(a.y+a.height*.5,b.y+b.height*.5,blend)+26+8*sin(u*4.35)+5*cos(u*6.2)
    +19*sin(Math.PI*u)**2*sin(u*3.2);
  const ledge=p.y+mix(a.height,b.height,smooth(u-i))*.5+44+7*sin(u*3.2);
  p.y=mix(old,ledge,album);
  const bendY=bass*24*sin(u*3.8+.6)+(grey?air*24*cos(u*7.3):0);
  p.y+=bendY<0?bendY*.58:bendY;
  if(u>=0&&u<cues.length-1){
    const dir=cues[i-i%12].dir;
    p.x+=dir*smooth(cues.length-1-u)*(-74*album*(1-smooth((phase-4)/2))+55*bend);
  }
  if(grey){
    p.y+=sin(u*5.6+.2)*(15+9*cos(u*2.6));
    p.x+=album*18*sin(u*3.6);
  }
  p.z+=grey?21:12;
  // Keep the dark strand coplanar with the text across its whole width.
  // Ease back to the original curve only beyond the letter margins.
  if(!grey){
    for(const index of [floor(u),floor(u)+1]){
      const cue=cues[index];
      if(!cue?.thread)continue;
      const x=p.x-cue.x;
      const lock=(1-smooth((Math.abs(x)-cue.run)/134))*(1-smooth((Math.abs(u-index)-.81)/.19));
      const center=cue.y+(cue.main.height-cue.sub.height)*.5;
      p.y=mix(p.y,center+2.45*sin(x*.023),lock);
      p.z=mix(p.z,cue.z,lock);
    }
  }
  return p;
}
// Sample by world position, never the current frame. The taper at both
// ends of a verse leaves the existing interlude and its tail intact.
function duetTrail(cues,u,grey=false){
  const p=trail(cues,u,grey),sample=duets.get(cues);
  if(!sample||u<0||u>=cues.length-1)return p;
  const i=floor(u),a=cues[i],b=cues[i+1],f=u-i;
  if(a.cover||b.cover)return p;
  const hold=a.span>3.6&&!a.rail;
  const state=sample(mix(a.t,b.t,hold?.5:f));
  if(!state)return p;
  const {arc,key}=state;
  let space=1;
  for(const v of [a,b]){
    const dx=Math.abs(p.x-v.x);
    const width=v.run??(v.extent||0)*.5;
    const margin=Math.max(dx-width,Math.abs(p.y-v.y)-(v.height||0)*.5);
    const influence=1-smooth((Math.abs(u-(v===a?i:i+1))-.7)/.3);
    space=Math.min(space,mix(1,smooth((margin-5)/40),influence));
  }
  if(i===0||cues[i-1].cover)space*=smooth(f);
  if(!cues[i+2]||cues[i+2].cover)space*=smooth(1-f);
  // Keep a single arc across fast words, without rippling at each token.
  const envelope=a.rail?1:smooth(Math.min(f,1-f)/.22);
  const wave=hold?key.sign*sin(Math.PI*f)**2:arc*envelope;
  const bend=wave*space*(a.rail?12:22);
  if(grey){
    const close=space*envelope*(hold?1:Math.abs(arc))*(key.weave?.74:.58*(1-key.hit));
    p.y=mix(p.y,trail(cues,u,false).y,close);
  }
  p.y+=bend*(grey?-(.42+.75*key.air):.5+.65*key.bass)*(key.weave?1:.5);
  return p;
}

export { composeDuet, duetTrail, duets, point, trail, wordRail };
