// SPDX-License-Identifier: GPL-3.0-only
import { chars } from '../core/layout.mjs';
import { clamp } from '../core/math.mjs';
import { composePens, heartTracks } from './figures.mjs';
import { composeDuet, duets } from './path.mjs';
import { rhythmMap } from './rhythm.mjs';

// Bake spatial modulation once. Sampling a live analyser here would move
// old ink and make seeking change the shape of the line.
function scoreInk(cues,beats,modes){
  const map=rhythmMap(beats,modes);
  if(map)for(const v of cues){
    const mid=map.at(v.t+v.span*.5),edge=map.at(v.t);
    v.colour={bass:Math.sqrt((edge.bass+mid.bass)*.5),air:Math.sqrt((edge.air+mid.air)*.5)};
  }
  if(modes.lines&&modes.gesture==='rhythm'&&(modes.symbols||modes.duet))composePens(cues,map,modes);
  if(map&&modes.duet)duets.set(cues,composeDuet(cues,beats,map));
  if(modes.lines&&modes.hearts)heartTracks.set(cues,()=>true);
  return map;
}
function arrange(cues,beats,modes){
  const repeats=new Map(),pulses=beats||[];
  let index=0;
  for(const v of cues){
    const key=v.text.toLowerCase().trim();
    const repeated=repeats.has(key)&&v.t-repeats.get(key)>12;
    if(!v.cover&&!repeats.has(key))repeats.set(key,v.t);
    const energy=[];
    while(index<pulses.length){
      const b=pulses[index],time=b?.time??b;
      if(time>=v.t+v.span)break;
      index++;
      if(time<v.t)continue;
      const intensity=Number(b?.strength??.45),impact=Number(b?.impact??intensity);
      const spectrum=Number(b?.low||0)*.5+Number(b?.body||0)*.3+Number(b?.snap||0)*.2;
      energy.push(clamp(.48*intensity+.36*impact+.16*spectrum)||0);
    }
    const loud=energy.reduce((n,x)=>n+x,0)/Math.max(1,energy.length);
    const tempo=clamp(energy.length/v.span/3),density=clamp(chars(v.text).length/v.span/10);
    const drive=.55*loud+.18*tempo+.12*density+.15*Number(repeated);
    v.drive=modes.adaptive&&energy.length?drive:.5;
    v.motion=modes.camera/100*(1+.65*(v.drive-.5));
  }
}

export { arrange, scoreInk };
