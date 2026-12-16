// SPDX-License-Identifier: GPL-3.0-only
import { chars, faces, layout, memoryFaces, paperFaces } from '../core/layout.mjs';
import { clamp, cos, mix, sin, smooth } from '../core/math.mjs';
import { defaults } from '../core/preferences.mjs';
import { arrange, scoreInk } from './arrange.mjs';
import { bars, leadIn, slotFor, stops } from './depth.mjs';
import { followSteps, inkSteps, timeUnit, timedRows } from './lyrics.mjs';
import { wordRail } from './path.mjs';

function inkPlan(lines,title,artist,duration,modes,beats){
  const source=plan(timedRows(lines),title,artist,duration,{...modes,depth:false,follow:'line'},beats);
  if(source.cues[0].solo)return source;
  const cues=source.cues.flatMap((v,line)=>v.cover?[{...v,line}]:
    inkSteps(v,modes).map(unit=>({...unit,line,style:v.style,weight:v.weight,memory:v.memory})));
  for(const [i,v] of cues.entries()){
    const prev=cues[i-1];
    if(v.unit){
      v.span=Math.max(.001,(cues[i+1]?.t??(v.phrase.t+v.phrase.span))-v.t);
      v.main=layout(v.text,[],v.t,v.span,false,v.style,modes);
      v.sub=layout('',[],v.t,v.span,true,v.style,modes);
      timeUnit(v,modes);
      v.extent=Math.max(1,...v.main.glyphs.map(g=>2*Math.abs(g.x)+g.font*g.w));
      v.height=v.block=v.main.height;
    }
    v.dir=1;
    const step=prev?.unit&&v.unit?Math.max(clamp(prev.span*112,25,180),(prev.extent+v.extent)*.5+12):180;
    v.x=prev?prev.x+step:0;
  }
  const rhythm=scoreInk(cues,beats,modes),rail=wordRail(cues,beats,modes,rhythm);
  return {cues,rail,rhythm,position:t=>rail.index(rail.distance(t)),duration,frames:[],modes,scopes:cues.filter(v=>v.scope)};
}
function plan(lines,title,artist,duration,options={},beats=[]) {
  const modes={...defaults,...options};
  if(modes.follow==='char')modes.follow='word';
  if(modes.follow==='word'&&modes.lines&&!modes.depth)
    return inkPlan(lines,title,artist,duration,modes,beats);
  const sharedWords=modes.follow==='word'&&modes.gesture==='rhythm';
  if(sharedWords)lines=timedRows(lines);
  const custom={sans:['"Segoe UI","Microsoft YaHei",sans-serif',faces[1]],serif:faces,mono:paperFaces}[modes.font];
  function typeset(v,style){
    v.style=custom||style;v.weight=modes.weight;
    v.main=layout(v.text,v.words,v.t,v.span,false,v.style,modes);
    v.sub=layout(v.translation,[],v.t,v.span,true,v.style,modes);
    if(v.unit)timeUnit(v,modes);
  }
  const sorted=(lines||[]).filter(v=>v && !v.fallback && Number.isFinite(v.t) &&
    v.t>=0 && typeof v.text==='string' && v.text.trim()).slice().sort((a,b)=>a.t-b.t);
  if(sorted.length===1&&/^(纯音乐|纯音乐请欣赏|暂无歌词|instrumental|no lyrics)$/i.test(
    sorted[0].text.replace(/[\s，。,.！!~～]/g,'')))sorted.length=0;
  const linesByTime=[];
  for(const v of sorted) {
    const last=linesByTime.at(-1),text=v.text.trim();
    if(last && v.t-last.t<.05) {
      if(text!==last.text && !last.translation) last.translation=text;
      continue;
    }
    linesByTime.push({t:v.t,text,lineDuration:v.source==='yrc-line'?Number(v.duration)||0:0,translation:String(v.translation||'').trim(),
      words:(v.words||[]).filter(w=>Number.isFinite(w.t)&&w.c1>w.c0)});
  }
  let cues=[];
  const record=t=>({t,text:title||'♪',translation:artist==='本地文件'?'':artist||'',
    words:[],cover:true,solo:!linesByTime.length});
  if(!linesByTime.length||linesByTime[0].t>3.2)cues.push(record(0));
  for(const [i,line] of linesByTime.entries()){
    cues.push(line);
    const next=linesByTime[i+1]?.t??duration;
    // Keep timed syllables through their actual end. Plain LRC has no end
    // timestamp, so allow extra reading time before assuming an interlude.
    const end=line.words.reduce((t,w)=>Math.max(t,w.t+(Number(w.d)||0)),line.t+line.lineDuration);
    const release=end>line.t?Math.max(line.t+3,end+1.6)
      :line.t+clamp(4.8+chars(line.text).length*.095,5.6,8);
    if(next-release>=5){
      const gap=record(release);
      gap.scope=!!linesByTime[i+1];
      cues.push(gap);
    }
  }
  // Establish scene boundaries on whole lines first. Extra stops must not
  // make a verse count as dozens of scenes or manufacture instrumental gaps.
  const split=modes.follow!=='line'&&(modes.lines||modes.depth||modes.tide||modes.cut);
  const original=split?plan(lines,title,artist,duration,{...modes,follow:'line'},beats):null;
  if(original){
    for(const f of original.frames)for(const v of f.group)v.chapter=f.start;
    cues=original.cues.flatMap((v,i)=>{
      if(v.cover)return [{...v}];
      const units=sharedWords?inkSteps(v,modes):followSteps(v,modes);
      return units.map(unit=>({...unit,line:i}));
    });
  }
  for(const v of cues){
    if(!v.cover){
      if(!modes.translation)v.translation='';
      v.plain=!modes.lines&&!modes.depth;
    }else{
      v.scope=modes.scope&&(!modes.record||v.solo||!!v.scope);
      v.plain=!modes.scope&&!modes.record;
    }
  }
  const count=cues.length;
  let direction=1,baseline=0;
  cues.forEach((v,i)=>{
    const span=Math.max(v.unit ? .001 : .05,(cues[i+1]?.t || (duration>v.t?duration:v.t+6))-v.t);
    v.span=span;
    const phase=(v.line??i)%12,prev=cues[i-1];
    v.memory=modes.lines&&!v.cover&&phase>=3&&phase<=6;
    typeset(v,v.plain?faces:v.memory?memoryFaces:phase>=7&&phase<=10?faces:paperFaces);
    v.thread=modes.lines&&!!v.translation&&!v.cover&&!v.memory&&(i%3===0||phase===2);
    v.gap=v.thread?13:1;
    if(v.thread){
      v.run=Math.max(...[v.main,v.sub].map(row=>row.glyphs.reduce((n,g)=>Math.max(n,Math.abs(g.x)+g.font*g.w/2),0)))+4;
    }
    v.height=v.main.height+(v.translation ? v.sub.height+v.gap : 0);
    if(v.scope&&!v.solo)v.height=0;
    else if(v.cover){
      v.discSpace=v.solo&&v.height<69?108:72;
      v.height+=v.discSpace;
      v.progressTime=v.solo?duration:span;
    }
    // The path folds onto a new row. Its parameter always increases, even
    // while the camera and both pen tips travel back across the screen.
    if(phase===7&&prev&&(!v.unit||prev.line!==v.line)){direction*=-1;baseline=prev.y+152;}
    v.dir=direction;
    const pair=v.memory&&prev?.memory;
    v.x=i?prev.x+direction*(pair?84:phase===7?220:258):0;
    v.y=pair?prev.y+Math.max(62,(prev.height+v.height)*.5+21):
      baseline+64*sin(i*1.94)+25*sin(i*.733);
    v.z=v.memory?500+14*cos(i*1.73):490+65*cos(i*1.73);
    if(v.unit){
      // Dense runs share a travelling shot. Positions are fixed once, in
      // world units, including the depth of the incoming and receding words.
      v.extent=Math.max(1,...v.main.glyphs.map(g=>2*Math.abs(g.x)+g.font*g.w));
      const step=prev?.unit?clamp(20+prev.span*125,30,190):155;
      const advance=prev?.unit?Math.max(step,(prev.extent+v.extent)*.5+18):step;
      v.x=prev?prev.x+direction*advance:0;
      v.y=baseline+25*sin(v.t*.86)+12*sin(v.t*1.52);
      v.z=500+42*cos(v.t*.93);
    }
    // Scale only the handoff around each cue, never the lyric clock.
    const enter=Math.min(.32,span*.19);
    const leave=Math.min(v.words.length?1.35:1.85,span*(v.memory?.51:.49));
    const stretch=v.cover?1:Math.min(100/modes.switchSpeed,.86*span/(enter+leave));
    v.arrive=v.t+enter*stretch;
    v.depart=v.t+span-leave*stretch;
  });
  // Each segment has an approach and a glide. Bounded tangents prevent overshoot.
  const keys=[];
  cues.forEach((v,i)=>{
    if(v.unit){
      // A single uninterrupted spline through the faster stops, with
      // a little extra travel time on either side of a held syllable.
      if(v.span<.72&&cues[i+1]?.unit&&cues[i+1].line===v.line)keys.push([v.t,i]);
      else keys.push([v.t,i],[v.depart,i+.24]);
      return;
    }
    const enter=v.memory&&cues[i-1]?.memory ? .26:.065;
    const leave=v.memory&&cues[i+1]?.memory ? .27:i===count-1?.045:.093;
    keys.push([v.arrive,i-enter],[v.depart,i+leave]);
  });
  const slopes=keys.slice(1).map(([t,u],i)=>(u-keys[i][1])/(t-keys[i][0]));
  keys.forEach((k,i)=>{
    const a=slopes[i-1]||0,b=slopes[i]||0;
    k.push(a*b ? 2*a*b/(a+b) : 0);
  });
  function position(t) {
    let lo=0, hi=keys.length-1;
    if(t<=keys[0][0])return keys[0][1];
    if(t>=keys[hi][0])return keys[hi][1];
    while(hi-lo>1) {
      const mid=(lo+hi)>>1;
      if(keys[mid][0]<=t)lo=mid;else hi=mid;
    }
    const [a,u,m]=keys[lo],[b,v,n]=keys[hi],p=(t-a)/(b-a);
    return mix(u,v,smooth(p))+(b-a)*p*(1-p)*((1-p)*m-p*n);
  }
  // Shorter phrases can share a shot. Only the last five remain in the wide view.
  // Skip record cards and rapid fragments that would make the pan frantic.
  arrange(cues,beats,modes);
  const frames=[];
  // In mixed mode leave room for the approach and the final pull-back.
  if(original){
    for(let i=0;i<count;){
      const chapter=cues[i].phrase?.chapter;
      if(chapter==null){i++;continue;}
      let end=i+1;
      while(end<count&&cues[end].phrase?.chapter===chapter)end++;
      const group=cues.slice(i,end);
      addFrame(group);
      // Reuse the measured planes of the unsplit lyrics. A word is a camera
      // stop in the close-up, but never consumes a slot in the wide shot.
      const phrases=[...new Set(group.map(v=>v.phrase))].slice(-5);
      const last=phrases.at(-1),units=group.filter(v=>v.phrase===last);
      let index=0,offset=0;
      for(const g of last.main.glyphs){
        while(index+1<units.length&&offset>=units[index].end)index++;
        const unit=units[index];
        g.onset=unit.t-last.t+unit.onset;
        g.fade=Math.min(unit.span*.74,(last.span-g.onset)*.8);
        offset+=g.ch.length;
      }
      last.overview=true;
      frames.at(-1).overview={group:phrases,start:phrases[0].t,end:last.t+last.span,wide:true};
      i=end;
    }
  }
  const depthOnly=modes.depth&&!modes.lines;
  for(let start=depthOnly?0:Math.min(7,Math.max(0,count-6));!original&&modes.depth&&start<count;start++){
    if(cues[start].cover)continue;
    if(depthOnly){
      const group=[];
      while(group.length<8&&start+group.length<count&&!cues[start+group.length].cover)
        group.push(cues[start+group.length]);
      // Keep the final groups balanced within the eight available planes.
      let remaining=group.length;
      while(remaining<16&&cues[start+remaining]&&!cues[start+remaining].cover)remaining++;
      if(remaining>8&&remaining<16)group.length=Math.ceil(remaining/2);
      addFrame(group);
      start+=group.length-1;
      continue;
    }
    if(start+4>=count)break;
    if(modes.adaptive&&beats?.length){
      let peak=start;
      for(let i=start+1;i<=Math.min(start+4,count-5);i++){
        if(cues[i].drive>cues[peak].drive+.06&&cues.slice(i,i+5).every(v=>!v.cover&&v.span>=1.18))peak=i;
      }
      start=peak;
    }
    const group=cues.slice(start,start+5);
    while(group.length<8&&start+group.length<count-1&&
          group.at(-1).t+group.at(-1).span-group[0].t<17){
      const next=cues[start+group.length];
      if(next.cover||next.span<1.18)break;
      group.push(next);
    }
    if(group.some(v=>v.cover||v.span<1.18))continue;
    let left=start;
    while(left>0&&!cues[left-1].cover&&!cues[left-1].framed)left--;
    if(left<start&&group[0].t-cues[left].t<7)continue;
    let tail=start+group.length;
    while(tail<count&&!cues[tail].cover&&cues[tail].t-cues[start+group.length].t<7)tail++;
    if(tail>start+group.length&&(tail===count||cues[tail].cover)){
      const extra=cues.slice(start+group.length,tail);
      if(extra.at(-1).t+extra.at(-1).span-extra[0].t<7){
        if(extra.some(v=>v.span<1.18)||group.length+extra.length>8)continue;
        group.push(...extra);
      }
    }
    addFrame(group);
    start+=Math.max(group.length,modes.frequency)-1;
  }
  function addFrame(group){
    group.forEach(v=>{
      v.framed=true;
      typeset(v,memoryFaces);
      v.height=v.main.height+(v.translation?v.sub.height+v.gap:0);
    });
    frames.push({group,start:group[0].t,end:group.at(-1).t+group.at(-1).span});
  }
  // Fit before a cue is visible. These measurements stay fixed during playback.
  for(const v of cues){
    v.extent=Math.max(1,...[v.main,v.sub].map(row=>row.glyphs.reduce(
      (r,g)=>Math.max(r,2*Math.abs(g.x)+g.font*g.w),0)));
    v.block=v.main.height+(v.translation?v.sub.height+2:0);
  }
  for(const {group} of frames)group.forEach((v,j)=>{
    const slot=slotFor(j,group.length);
    v.fit=Math.min(slot===4?1.35:1.14,[305,134,192,276,231][slot]/v.extent,
      [73,80,52,55,53][slot]/v.block);
    const index=j-(group.length-5);
    // Back-project the final composition once. Every shot sees the same
    // world objects, including when the camera passes a nearby line.
    const z=index< -3?-422+54*(j%3):[-422,-360,-258,-171,-45,61,144,0][index+3];
    const unit=1+z/600;
    const [x,y]=index<0?leadIn[slot]:stops[slot];
    if(index<0)v.fit=Math.min(1.16,(slot===1?154:214)/v.extent,80/v.block);
    const pt=(a,b)=>({x:a*unit*.91,y:b*unit*.94,z});
    const bar=slot===4?null:bars[slot];
    const ends=bar?[pt(bar[0]+x-stops[slot][0],bar[1]+y-stops[slot][1]),
      pt(bar[2]+x-stops[slot][0],bar[3]+y-stops[slot][1])]:null;
    v.plane={...pt(x,y),size:v.fit*unit,slot,unit,ends};
  });
  return {cues,position,duration,frames,modes,rhythm:scoreInk(cues,beats,modes),scopes:cues.filter(v=>v.scope)};
}

export { inkPlan, plan };
