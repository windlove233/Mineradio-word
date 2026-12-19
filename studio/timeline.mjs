// SPDX-License-Identifier: GPL-3.0-only
import { markers } from '../src/core/preferences.mjs';

export function parseLrc(text){
  const rows=new Map();
  const offset=Number(text.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]||0)/1000;
  for(const line of text.split(/\r?\n/)){
    const tags=[...line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
    if(!tags.length)continue;
    const lyric=line.slice(tags.at(-1).index+tags.at(-1)[0].length).trim();
    if(!lyric)continue;
    if(lyric.length>500)throw Error('单句超过 500 字，请检查歌词格式');
    for(const [,m,s,f] of tags){
      const t=Math.max(0,Math.round((Number(m)*60+Number(s)+Number('0.'+(f||0))-offset)*1000)/1000);
      const prior=rows.get(t);
      if(!prior)rows.set(t,{t,text:lyric});
      else if(prior.text!==lyric&&!prior.translation)prior.translation=lyric;
      if(rows.size>1500)throw Error('歌词超过 1500 行');
    }
  }
  if(!rows.size)throw Error('没有找到带时间戳的 LRC 歌词');
  return [...rows.values()].sort((a,b)=>a.t-b.t);
}

export function pointAt(time,duration){
  return Math.max(0,Math.min(Math.round(time*100),Math.ceil(duration*100)-1))/100;
}
export function place(points,scene,time,duration){
  const t=pointAt(time,duration);
  if(points.length>=500&&!points.some(p=>p.time===t))throw Error('最多写入 500 个时间点');
  return markers([...points,{scene,time:t}]);
}
export function segment(points,t,duration){
  const i=points.findLastIndex(p=>p.time<=t);
  return {index:i,start:points[i]?.time??0,end:points[i+1]?.time??duration,scene:points[i]?.scene??'auto'};
}
export function clock(t){
  const cs=Math.max(0,Math.round(t*100)),pad=n=>String(n).padStart(2,'0');
  return pad(Math.floor(cs/6000))+':'+pad(Math.floor(cs/100)%60)+'.'+pad(cs%100);
}
