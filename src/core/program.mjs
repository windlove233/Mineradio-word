// SPDX-License-Identifier: GPL-3.0-only
import { defaults, markers, sanitize } from './preferences.mjs';
import { scenes } from '../scenes/catalog.mjs';

// A show is portable between different track IDs and devices. Never carry
// file paths, audio, lyrics, device choices or global preferences across.
const portable=Object.keys(defaults).filter(k=>!['gpu','performance','analysis'].includes(k));
export function writeProgram(settings,points){
  const safe=sanitize(settings);
  return JSON.stringify({format:'FlowLyrics-show',version:1,
    options:Object.fromEntries(portable.map(k=>[k,safe[k]])),points:markers(points)},null,2);
}
export function readProgram(text,current={},duration=Infinity){
  let show;
  try{show=JSON.parse(text);}catch{throw Error('文件不是有效的 JSON');}
  if(show?.format!=='FlowLyrics-show'||show.version!==1||!Array.isArray(show.points)||
     !show.options||typeof show.options!=='object'||Array.isArray(show.options))
    throw Error('请选择单曲编排文件，不能使用全局配置');
  const options=sanitize(current),validated=sanitize(show.options);
  for(const key of portable){
    if(!Object.hasOwn(show.options,key))continue;
    if(validated[key]!==show.options[key])throw Error('编排参数无效：'+key);
    options[key]=validated[key];
  }
  const points=markers(show.points);
  if(show.points.length>500||points.length!==show.points.length||
    show.points.some(p=>!Object.hasOwn(scenes,p.scene)))throw Error('场景时间点重复、无效或超过 500 个');
  if(Number.isFinite(duration)&&duration>0&&points.some(p=>p.time>=duration))
    throw Error('时间点超出当前歌曲时长，请核对音源');
  return {options,points};
}
