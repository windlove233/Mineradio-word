// SPDX-License-Identifier: GPL-3.0-only
import { clamp } from './math.mjs';

const defaults={lines:true,depth:true,record:true,scope:true,tide:false,orbit:false,cut:false,translation:true,delay:100,
  theme:'origin',font:'auto',weight:400,size:100,spacing:0,reveal:true,switchSpeed:100,follow:'line',popSpeed:100,camera:100,
  dissolve:100,frequency:24,adaptive:true,duet:false,mood:"auto",symbols:true,hearts:true,chase:false,analysis:'auto',gesture:'rhythm',intensity:100,grain:100,light:100,performance:'balanced',gpu:false};
const choices={
  mood:{auto:'自动 · 随歌曲',blue:'忧郁',tender:'浪漫',bright:'欢快',bold:'激昂',airy:'空灵'},
  analysis:{auto:'自动 · MR 优先',local:'本地文件优先',mr:'仅 MR'},
  gesture:{rhythm:'律动 · 1.2',classic:'经典 · 1.1'},
  follow:{line:'整句 · 原版',word:'逐词跟随'},
  theme:{origin:'初始',paper:'纸白',memory:'回忆',cinema:'胶片',midnight:'午夜',mist:'雾'},
  font:{auto:'场景字体',sans:'黑体',serif:'宋体',mono:'等宽'},
  performance:{eco:'节能 · 1080p30',balanced:'均衡 · 1080p60',high:'高画质 · 1440p120',ultra:'极致 · 2160p60'}
};
const ranges={delay:[-1000,1000,50],switchSpeed:[50,200,5],weight:[300,800,100],size:[70,135,5],spacing:[-5,25,1],
  popSpeed:[50,200,5],intensity:[40,160,5],camera:[0,150,5],dissolve:[0,150,5],frequency:[8,40,2],grain:[0,150,5],light:[0,150,5]};
const sceneNames={auto:'自动',lines:'线条歌词',depth:'3D 歌词',tide:'归潮',cut:'跳色',record:'黑胶唱片',scope:'示波器',orbit:'星仪',plain:'纯白',out:'淡出'};
const versePrints=['tide','cut'],restPrints=['orbit'];
function sanitize(input){
  const result={...defaults};
  for(const key of Object.keys(defaults)){
    const value=key==='follow'&&input?.follow==='char'?'word':input?.[key];
    if(ranges[key]){
      if(Number.isFinite(value))result[key]=clamp(Math.round(value),...ranges[key]);
    }else if(choices[key]){
      if(typeof value==='string'&&Object.hasOwn(choices[key],value))result[key]=value;
    }else if(typeof value==='boolean')result[key]=value;
  }
  return result;
}
function markers(rows){
  const points=new Map();
  if(Array.isArray(rows))for(const row of rows.slice(0,500)){
    if(Number.isFinite(row?.time)&&row.time>=0&&row.time<86400&&
       typeof row.scene==='string'&&Object.hasOwn(sceneNames,row.scene))
      points.set(Math.round(row.time*100)/100,row.scene);
  }
  return Array.from(points,([time,scene])=>({time,scene})).sort((a,b)=>a.time-b.time);
}
function preferences(data){
  if(data?.version!=null&&![1,2].includes(data.version))throw Error('不支持此版本的配置');
  const songs=Object.create(null);
  for(const [key,v] of Object.entries(data?.songs||{})){
    if(!/^s[0-9a-f]{16}$/.test(key)||!v)continue;
    songs[key]={options:v.options?sanitize(v.options):null,points:markers(v.points)};
  }
  return {version:2,enabled:data?.enabled===true,global:sanitize(data?.global||data),songs};
}
// Do not copy local paths, titles or provider IDs into exported profiles.
function songKey(song){
  if(!song)return '';
  const id=globalThis.beatMapSongKey?.(song)||JSON.stringify([song.localKey,song.id,song.name||song.title,song.artist,song.duration]);
  let hash=14695981039346656037n;
  for(let i=0;i<id.length;i++)hash=BigInt.asUintN(64,(hash^BigInt(id.charCodeAt(i)))*1099511628211n);
  return 's'+hash.toString(16).padStart(16,'0');
}

export { choices, defaults, markers, preferences, ranges, restPrints, sanitize, sceneNames, songKey, versePrints };
