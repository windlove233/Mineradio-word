// SPDX-License-Identifier: GPL-3.0-only
import { chars, graphemes } from '../core/layout.mjs';
import { clamp, smooth } from '../core/math.mjs';

const words=graphemes?new Intl.Segmenter(undefined,{granularity:'word'}):null;
// Group laid-out graphemes, keeping MR's UTF-16 offsets for timed lyrics.
function followSteps(v,modes){
  const steps=[],byWord=modes.follow==='word';
  const boundaries=new Set();
  if(byWord){
    const parts=words?words.segment(v.text):v.text.matchAll(/[a-z0-9']+|[^\s]/gi);
    for(const part of parts)if(part.isWordLike!==false)boundaries.add(part.index);
  }
  let index=0;
  for(const g of v.main.glyphs){
    const start=index;index+=g.ch.length;
    if(!g.ch.trim())continue;
    const last=steps.at(-1);
    if(!last||!byWord||boundaries.has(start)){
      steps.push({start});
    }
    const step=steps.at(-1);
    step.end=index;
  }
  const rate=modes.popSpeed/100;
  const window=v.span*Math.min(.85,.72/rate);
  // Split a sung word across its letters, without moving the next word's beat.
  const anchors=[];
  for(const word of v.words){
    const i=steps.findIndex(s=>s.end>word.c0&&s.start<word.c1);
    if(i<0||i<=anchors.at(-1)?.i)continue;
    const time=clamp(word.t-v.t,anchors.at(-1)?.time||0,v.span*.98);
    anchors.push({i,time,d:Math.max(0,Number(word.d)||0)});
  }
  if(!anchors.length||anchors[0].i>0)anchors.unshift({i:0,time:0,d:0});
  for(const [n,a] of anchors.entries()){
    const next=anchors[n+1],end=next?.i??steps.length;
    const available=(next?.time??v.span)-a.time;
    const spread=Math.min(available*.96,a.d?a.d*Math.min(1,1/rate):next?available:window);
    for(let i=a.i;i<end;i++){
      steps[i].time=a.time+spread*(i-a.i)/(end-a.i);
    }
  }
  // Each stop is a separate lyric cue. Keep coincident syllables together
  // and leave the song's actual line and instrumental boundaries untouched.
  const units=[];
  for(const step of steps){
    const text=v.text.slice(step.start,step.end);
    const last=units.at(-1),t=v.t+step.time;
    if(last&&(t-last.t<.025||v.span-step.time<.025)){
      last.text+=v.text.slice(last.end,step.end);last.end=step.end;
    }else{
      units.push({t:units.length?t:v.t,text,end:step.end,unit:true,
        onset:units.length?0:step.time,translation:'',words:[],phrase:v});
    }
  }
  return units;
}
function inkSteps(v,modes){
  // Offset ranges stay in UTF-16, including emoji and combining marks.
  const steps=[];
  const parts=words?words.segment(v.text):v.text.matchAll(/[\p{L}\p{N}']+|[^\s]/gu);
  let prefix;
  for(const part of parts){
    const text=part.segment??part[0],start=part.index,end=start+text.length;
    if(!text.trim())continue;
    if(part.isWordLike===false&&!/\p{Extended_Pictographic}/u.test(text)){
      if(!steps.length||/^[“‘「『（(【《]$/u.test(text))prefix??=start;
      else if(prefix==null)steps.at(-1).end=end;
      continue;
    }
    steps.push({start:prefix??start,end});
    prefix=undefined;
  }
  if(!steps.length)steps.push({start:0,end:v.text.length});
  steps.at(-1).end=v.text.length;
  // Multiple syllables of a lexical word share its first sung onset.
  // A single timestamp covering several words is subdivided only locally.
  const anchors=[];
  for(const word of v.words){
    const i=steps.findIndex(s=>s.end>word.c0&&s.start<word.c1);
    if(i<0||i<=anchors.at(-1)?.i||word.t>=v.t+v.span)continue;
    const time=clamp(word.t-v.t,anchors.at(-1)?.time||0,v.span);
    anchors.push({i,time,d:Math.max(0,Number(word.d)||0),until:word.c1});
  }
  if(!anchors.length||anchors[0].i>0)anchors.unshift({i:0,time:0,d:0});
  for(const [n,a] of anchors.entries()){
    const next=anchors[n+1],end=next?.i??steps.length;
    const available=(next?.time??(v.lineDuration>0?Math.min(v.span,v.lineDuration):v.span))-a.time;
    const covered=a.until>=steps[end-1].end;
    const span=Math.max(0,Math.min(available,covered&&a.d?a.d:available));
    // A timed, held word followed by untimed text reserves its sung
    // duration. Share the remaining time without moving the next anchor.
    const hold=modes.gesture==='rhythm'&&a.d>.46&&!covered&&end>a.i+1
      &&a.until>=steps[a.i].end&&a.until<=steps[a.i+1].start
      ?Math.min(a.d,span*.85):0;
    const weights=steps.slice(a.i,end).map(s=>Math.sqrt(Math.min(8,chars(v.text.slice(s.start,s.end)).length)));
    const total=weights.reduce((x,y)=>x+y,0);
    let elapsed=0;
    for(let i=a.i;i<end;i++){
      // Change the timing curve, never the source sentence boundaries.
      const start=hold&&i>a.i?hold:0;
      const ratio=start?(elapsed-weights[0])/(total-weights[0]):elapsed/total;
      steps[i].time=a.time+start+(span-start)*Math.pow(ratio,Math.sqrt(modes.popSpeed/100));
      elapsed+=weights[i-a.i];
    }
  }
  // Each stop is a separate lyric cue. Keep coincident syllables together
  // and leave the song's actual line and instrumental boundaries untouched.
  const units=[];
  for(const step of steps){
    const text=v.text.slice(step.start,step.end);
    const last=units.at(-1),t=v.t+Math.min(step.time,v.span-.001);
    if(last&&(t-last.t-last.onset<.025||v.span-step.time<.025)){
      last.text+=v.text.slice(last.end,step.end);last.end=step.end;
    }else{
      units.push({t:units.length?t:v.t,text,end:step.end,unit:true,
        onset:units.length?0:t-v.t,translation:'',words:[],phrase:v});
    }
  }
  return units;
}
// Both cameras need the same UTF-16 reference when MR supplies padded text.
function timedRows(lines){
  return (lines||[]).map(v=>{
    if(!v?.words?.length||typeof v.text!=='string')return v;
    const leading=v.text.length-v.text.trimStart().length,text=v.text.trim();
    const words=v.words.filter(w=>Number.isFinite(w?.t)).map(w=>({...w,c0:Math.max(0,w.c0-leading),c1:Math.min(text.length,w.c1-leading)}))
      .filter(w=>w.c1>w.c0&&text.slice(w.c0,w.c1).trim()).sort((a,b)=>a.c0-b.c0||a.t-b.t);
    return {...v,text,words};
  });
}
function timeUnit(v,modes){
  const remaining=Math.max(.001,v.span-v.onset);
  for(const glyph of v.main.glyphs){
    glyph.onset=v.onset;
    if(modes.gesture==='rhythm'){
      glyph.fade=remaining*.74;
      if(remaining>.75)glyph.hold=remaining;
    }
  }
}
function scenes(u){
  const phase=((u%12)+12)%12;
  const memory=smooth((phase-1.7)/1.9)*(1-smooth((phase-6)/1.55));
  const blue=smooth((phase-6)/1.55)*(1-smooth((phase-9.3)/2.6));
  return {memory,blue,paper:1-memory-blue};
}
function wordLife(v,t){
  const end=v.phrase.t+v.phrase.span;
  const release=1-smooth((t-v.t-v.span)/Math.min(.85,v.span*1.45));
  // A receding word must not read as part of the next translation.
  return release*smooth((end-t)/Math.min(.16,(end-v.t-v.onset)*.28));
}
const lyricTime=(raw,offset=0,delay=100)=>Math.max(0,raw+offset-delay/1000);

export { followSteps, inkSteps, lyricTime, scenes, timeUnit, timedRows, wordLife, words };
