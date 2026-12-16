// SPDX-License-Identifier: GPL-3.0-only
import { markers, restPrints, versePrints } from '../core/preferences.mjs';
import { heartTracks, penScores } from './figures.mjs';
import { inkPlan, plan } from './plan.mjs';
import { nearestBeat } from './rhythm.mjs';

// One timeline for the full composition. Never interrupt a depth group
// or put a sliver of another scene between its wide shot and the break.
function plates(score,beats){
  const {modes:m,cues,frames}=score,events=[];
  if(!m.cut&&!m.tide&&!m.orbit&&!frames.length)return events;
  const rest=['orbit','scope','record'].filter(k=>m[k]);
  const byFirst=new Map(frames.map(f=>[f.group[0],f]));
  let verse=0,pause=0;
  function add(time,scene,frame){
    events.push({time:events.length?time:0,scene,frame});
  }
  for(let i=0;i<cues.length;){
    const v=cues[i],frame=byFirst.get(v);
    if(v.cover){
      if(!m.orbit)add(v.t,v.scope?'scope':m.record?'record':'plain');
      else{
        let at=v.t;
        add(at,rest[pause++%rest.length]);
        while(rest.length>1&&at+25<=v.t+v.span){
          const beat=nearestBeat(beats,at+14);
          at=beat>=at+13&&beat<=at+15?beat:at+14;
          add(at,rest[pause++%rest.length]);
        }
      }
      i++;
    }else if(frame){
      const coast=m.tide&&!m.lines&&verse++%2===0;
      add(v.t,coast?'tide':'depth',coast?null:frame);
      i+=frame.group.length;
    }else{
      let end=i+1;
      while(end<cues.length&&!cues[end].cover&&!cues[end].framed)end++;
      const until=cues[end-1].t+cues[end-1].span;
      do{
        const coast=m.tide&&(!m.lines||verse++%2===0);
        const start=cues[i].t;
        add(start,coast?'tide':m.lines?'lines':'plain');
        if(!m.tide||!m.lines){i=end;break;}
        do{i++;}while(i<end&&((cues[i].unit&&cues[i].line===cues[i-1].line)||cues[i].t-start<14||until-cues[i].t<10));
      }while(i<end);
    }
  }
  if(m.cut){
    // Keep whole phrases, depth groups and instrumental transitions intact.
    const inserts=[];
    for(const [i,event] of events.entries()){
      if(event.scene==='plain'&&!m.lines&&!(cues.findLast(c=>c.t<=event.time)||cues[0]).cover){
        event.scene='cut';continue;
      }
      if(event.scene!=='lines'&&event.scene!=='tide')continue;
      const end=events[i+1]?.time??score.duration;
      const rows=cues.filter((c,j)=>!c.cover&&c.t>=event.time&&c.t<end&&(!c.unit||c.line!==cues[j-1]?.line));
      let cursor=rows[0]?.t;
      while(cursor<end-9){
        const first=rows.find(c=>c.t>=cursor+4);
        if(!first||end-first.t<5)break;
        const back=rows.find(c=>c.t>=first.t+6);
        if((!back||end-back.t<4)&&events[i+1]?.scene==='scope')break;
        inserts.push({time:first.t,scene:'cut'});
        if(!back||end-back.t<4)break;
        inserts.push({time:back.t,scene:event.scene});
        cursor=back.t+9;
      }
    }
    events.push(...inserts);events.sort((a,b)=>a.time-b.time);
  }
  for(const [i,event] of events.entries()){
    const before=events[i-1],after=events[i+1];
    event.fromLines=event.scene==='scope'&&before?.scene==='lines';
    event.toLines=event.scene==='scope'&&after?.scene==='lines';
    event.toScope=event.scene==='lines'&&after?.scene==='scope';
    event.fromScope=event.scene==='lines'&&before?.scene==='scope';
  }
  return events;
}
// Beats use audio time. Word attacks follow the calibrated lyric clock.
function colorClock(score,beats,kicks){
  const word=score.modes.follow==='word';
  const events=word?score.cues.filter(c=>c.unit&&!c.cover).map(c=>c.t+(c.onset||0)):
    !score.modes.adaptive?[]:kicks?.length?kicks:
    beats.filter(b=>b?.onset?b.impact>=.42&&(b.low>=.55||b.snap>=.48):
      typeof b==='number'||(b?.low??0)>=.55||(b?.impact??b?.strength??1)>=.52).map(b=>b?.time??b);
  const times=[...new Set(events.filter(Number.isFinite))].sort((a,b)=>a-b);
  let lastOffset,lastStart,keys,colors;
  return (raw,t,start)=>{
    const offset=word?Math.round((t-raw)*1000)/1000:0;
    start=Math.round(start*1e6)/1e6;
    if(offset!==lastOffset||lastStart!==start){
      lastStart=start;lastOffset=offset;
      const time=start+(score.modes.lines?.78:0);
      keys=[];colors=[];
      let contrast=-Infinity;
      for(const event of times){
        const x=event-offset;
        if(x<time-1e-7)continue;
        const dense=x-contrast<.42-1e-7;
        if(dense&&!word)continue;
        // Each word gets a different hue. Keep the same luminance family
        // between closely spaced words instead of flashing dark/light.
        colors.push(colors.length?(colors.at(-1)+(dense?2:1))%8:0);
        if(!dense)contrast=x;
        keys.push(event);
      }
    }
    const index=keys.findLastIndex(x=>x<=(word?t:raw));
    return {first:(keys[0]??Infinity)-offset,index,color:colors[index]};
  };
}
function schedule(lines,title,artist,duration,options,points=[],beats=[],kicks){
  const saved=new Map(),base=plan(lines,title,artist,duration,options,beats);
  const list=markers(points).filter(p=>base.modes[p.scene]!==false);
  const automatic=plates(base,beats);
  if(base.modes.cut)base.colorClock=colorClock(base,beats,kicks);
  if(base.modes.lines&&base.modes.depth&&base.modes.follow==='word'){
    base.ink=inkPlan(lines,title,artist,duration,{...base.modes,depth:false},beats);
  }
  if(!list.length&&!automatic.length)return base;
  base.at=(time,clock=time)=>{
    let mark=list.findLast(p=>p.time<=time);
    const auto=automatic.findLast(p=>p.time<=clock);
    if(auto&&(!mark||mark.scene==='auto')){
      const {scene,frame}=auto;
      const start=auto.time>0?time+(auto.time-clock):0;
      const boundary=Math.max(start,mark?.time||0);
      const info={scene,time:boundary,automatic:true};
      if(scene==='orbit'||versePrints.includes(scene))return {score:base,mark:info,plate:scene};
      if(frame)return {score:base,mark:info,frame};
      if(scene==='record'&&base.modes.scope&&base.modes.orbit){
        if(!saved.has('autoRecord'))saved.set('autoRecord',plan(lines,title,artist,duration,{...options,scope:false},beats));
        return {score:saved.get('autoRecord'),mark:info,part:auto};
      }
      return {score:base,mark:info,part:auto};
    }
    const name=mark?.scene;
    if(!name||name==='auto')return {score:base,mark};
    if(name==='out'){
      return {...base.at(mark.time-.001,clock+(mark.time-time)-.001),mark};
    }
    if(versePrints.includes(name)||restPrints.includes(name))return {score:base,mark,plate:name};
    if(!saved.has(name)){
      const instrumental=name==='record'||name==='scope';
      const modes={...options,lines:name==='lines',depth:name==='depth',tide:false,
        record:instrumental?name==='record':name!=='plain'&&options.record,
        scope:instrumental?name==='scope':name!=='plain'&&options.scope};
      saved.set(name,plan(instrumental?[]:lines,title,artist,duration,modes,beats));
      if(name==='lines')bindVisibility(saved.get(name));
    }
    const score=saved.get(name);
    if(name==='depth'){
      const frame=score.frames.find(f=>clock>=f.start&&clock<f.end);
      const cue=score.cues.findLast(v=>v.t<=clock)||score.cues[0];
      const start=frame?.start??cue.t;
      const boundary=start>0?time+(start-clock):0;
      const local={...mark,time:Math.max(mark.time,boundary)};
      if(frame)return {score,frame,mark:local};
      if(cue.cover)return {score,mark:local,part:{scene:cue.scope?'scope':cue.plain?'plain':'record'}};
    }
    return {score,mark};
  };
  // A hidden loop must not consume the next visible verse's cooldown.
  const ink=base.ink||base;
  const shown=time=>{
    const part=base.at(time);
    return !part.plate&&!part.frame&&(!part.mark||['lines','auto'].includes(part.mark.scene));
  };
  function bindVisibility(score){
    if(heartTracks.has(score.cues))heartTracks.set(score.cues,shown);
    if(penScores.has(score.cues))penScores.get(score.cues).shown=shown;
  }
  bindVisibility(ink);
  return base;
}

export { schedule };
