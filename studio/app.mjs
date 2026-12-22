// SPDX-License-Identifier: GPL-3.0-only
import { choices, defaults, ranges } from '../src/core/preferences.mjs';
import { groups, sceneNames, sceneDefaults } from '../src/scenes/catalog.mjs';
import { readProgram, writeProgram } from '../src/core/program.mjs';
import { schedule } from '../src/engine/schedule.mjs';
import { lyricTime } from '../src/engine/lyrics.mjs';
import { createRenderer } from '../src/render/renderer.mjs';
import { clock, parseLrc, place, pointAt, segment } from './timeline.mjs';
import { decode, example, transport, wave } from './transport.mjs';

export function mountEditor(root,host){
const $=id=>root.getElementById(id);
const color={lines:'#366c67',depth:'#515c85',tide:'#945b47',cut:'#9a4e64',record:'#66547c',
  scope:'#806433',orbit:'#466782',plain:'#555e65',auto:'#37515a',out:'#424347'};
const icons={
  lines:'M2 15C9 15 8 5 15 5M3 20C14 20 11 9 22 9M12 20C17 20 17 15 22 15',
  depth:'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
  tide:'M3 14h18M6 14a6 6 0 0 1 12 0M4 17h8m2 0h6M8 20h9',
  cut:'M4 4h7v7H4zM14 5h6v6h-6zM4 14h7v6H4zM14 14h7v7h-7z',
  record:'M12 2a10 10 0 1 0 .1 0M12 9a3 3 0 1 0 .1 0M5 12a7 7 0 0 1 7-7M19 12a7 7 0 0 1-7 7',
  scope:'M1 12h4l2-6 3 13 3-16 3 17 2-10 2 2h3',
  orbit:'M12 4a8 8 0 1 0 .1 0M5 12C-8 25 33 8 20 8M13 9a2 2 0 1 0 .1 0'
};
const renderer=createRenderer($('screen'));
const frame=$('frame'),originalFrame=host?.frame?.direction||'wide';
frame.value=originalFrame;
frame.disabled=!!host?.frame?.locked;
function resizePreview(){
  const tall=frame.value==='tall';
  let [w,h]=host?.frame?.dimensions(frame.value)||[];
  if(!w||!h)[w,h]=tall?[720,1280]:[1280,720];
  const ratio=1280/Math.max(w,h);
  const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
  $('stage').style.aspectRatio=width+' / '+height;
  if(Math.min(w,h)*16!==Math.max(w,h)*9){
    frame.options[0].textContent='横屏 自定义';frame.options[1].textContent='竖屏 自定义';
  }
  frame.title=w+' × '+h;
  renderer.resize(width,height);
}
resizePreview();
frame.onchange=()=>{resizePreview();draw(player.time(),player.playing);};
const player=transport(draw,host?.volume);
const bins=new Uint8Array(2048);
let song,settings,points,score,audition=null,review=null,looping=false,busy=false,dirty=false;
let history=[],future=[],controls={},dragging=false,lastRow,lastClip,lastMode;
let frames=0,measure=0,elapsed=0;
const allScenes=Object.fromEntries(Object.keys(sceneDefaults).map(k=>[k,true]));
const demoSettings=()=>({...defaults,...allScenes,chase:true,duet:true});
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
function note(value,error=false){text('status',value);$('status').classList.toggle('error',error);}
function snapshot(){return {settings:{...settings},points:points.slice()};}
function checkpoint(){
  history.push(snapshot());if(history.length>60)history.shift();
  future=[];dirty=true;
}
function travel(from,to){
  if(!from.length)return;
  clearReview();
  to.push(snapshot());
  ({settings,points}=from.pop());
  dirty=true;audition=null;syncControls();refresh();
}
function current(){return segment(points,player.time(),song.duration);}
function clearReview(){
  review=null;
  $('strip').classList.remove('review');
}
function loopAt(t){
  if(review)return review;
  if(!looping)return null;
  const part=segment(points,t,song.duration);
  return part.end-part.start>.02?part:null;
}
function seek(t,preserve=false){
  if(!preserve)clearReview();
  t=Math.max(0,Math.min(song.duration,t));
  if(review&&(t<review.start||t>=review.end))t=review.start;
  player.seek(t,loopAt(t),Number($('speed').value));
}
function compile(){
  const modes={...settings};
  let timeline=points;
  if(audition){
    if(Object.hasOwn(sceneDefaults,audition))modes[audition]=true;
    timeline=audition==='auto'?[]:[{scene:audition,time:0}];
    if(audition==='out'){
      const time=Math.min(player.time(),Math.max(0,song.duration-1.5));
      timeline=[...points.filter(p=>p.time<time),{scene:'out',time}];
    }
  }
  renderer.textures.clear();
  score=schedule(song.lines,song.title,song.example?'FlowLyrics Studio':song.artist||'',song.duration,{...modes,art:song.art},timeline,song.beats,modes.follow==='line'?song.kicks:undefined);
}
function refresh(){
  compile();drawClips();seek(player.time(),true);
}
function draw(t,playing){
  const before=performance.now();
  const time=lyricTime(t,song.offset,settings.delay);
  const offset=Math.floor(t*song.rate),left=song.buffer.getChannelData(0);
  const right=song.buffer.numberOfChannels>1?song.buffer.getChannelData(1):left;
  for(let i=0;i<bins.length;i++)bins[i]=Math.min(255,Math.max(0,128+64*((left[offset+i]||0)+(right[offset+i]||0))));
  renderer.draw(score,time,bins,t,song.beats,song.rate);
  elapsed+=performance.now()-before;frames++;
  if(!playing||before-measure>650){
    const hz=playing&&measure?Math.round(frames*1000/(before-measure))+' fps · ':'';
    text('perf',hz+(elapsed/frames).toFixed(1)+' ms/帧');
    measure=playing?before:0;frames=elapsed=0;
  }
  if($('toggle').dataset.playing!==String(playing)){
    $('toggle').dataset.playing=playing;
    $('toggle').querySelector('path').setAttribute('d',playing?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 4v16l13-8z');
  }
  $('toggle').setAttribute('aria-label',playing?'暂停':'播放');
  $('seek').value=t;
  $('needle').style.left=(t/song.duration*100)+'%';
  text('now',clock(t));
  const part=segment(points,t,song.duration);
  const clip=part.index;
  const mode=audition||part.scene;
  if(clip!==lastClip||mode!==lastMode){
    lastClip=clip;lastMode=mode;
    for(const block of $('clips').children)block.classList.toggle('active',Number(block.dataset.index)===clip);
    for(const button of $('choices').querySelectorAll('button'))button.setAttribute('aria-pressed',button.dataset.scene===mode);
    text('region',sceneNames[part.scene]+'  '+clock(part.start).slice(0,5)+' – '+clock(part.end).slice(0,5));
    $('remove').disabled=clip<0;
    $('followTrack').disabled=!audition;
    text('mode',(audition?'试播 · ':'时间轴 · ')+sceneNames[mode]+(!audition&&settings[mode]===false?'（已停用）':''));
  }
  $('move').disabled=clip<0||pointAt(t,song.duration)<=part.start||pointAt(t,song.duration)>=part.end;
  text('insert',audition?'写入「'+sceneNames[mode]+'」 · '+clock(t):review?'结束回看 · '+clock(review.time):'回看转场 · '+clock(part.start));
  const row=song.lines.findLastIndex(v=>v.t<=time);
  if(lastRow!==row){
    $('rows').children[lastRow]?.classList.remove('active');
    $('rows').children[row]?.classList.add('active');lastRow=row;
  }
}
function drawClips(){
  $('undo').disabled=!history.length;$('redo').disabled=!future.length;
  text('count',points.length+' 个切换点');
  const parts=points[0]?.time===0?points:[{time:0,scene:'auto'},...points];
  $('clips').replaceChildren(...parts.map((p,i)=>{
    const block=document.createElement('div'),width=100*((parts[i+1]?.time??song.duration)-p.time)/song.duration;
    block.className=settings[p.scene]===false?'clip muted':'clip';
    block.dataset.index=i+points.length-parts.length;
    block.style.left=(p.time*100/song.duration)+'%';block.style.width=width+'%';
    block.style.background=color[p.scene]||color.auto;
    if(width>5)block.textContent=sceneNames[p.scene];
    return block;
  }));
  lastClip=lastMode=undefined;
}
function initSong(){
  $('seek').max=song.duration;text('total',' / '+clock(song.duration));
  text('title',song.title);text('origin',host?'MR · 当前歌曲':song.example?'示例曲':'本地音频');
  $('ruler').replaceChildren(...Array.from({length:7},(_,i)=>{
    const span=document.createElement('span');span.textContent=clock(song.duration*i/6).slice(0,5);return span;
  }));
  $('rows').replaceChildren(...song.lines.map(v=>{
    const button=document.createElement('button'),tag=document.createElement('time');
    tag.textContent=clock(v.t);button.append(tag,v.text);
    button.onclick=()=>seek(v.t-(song.offset||0)+settings.delay/1000+.08);
    return button;
  }));
  if(!song.lines.length)text('rows','尚未载入歌词。纯音乐可直接预览间奏场景。');
  lastRow=undefined;
  wave($('signal'),song);syncControls();refresh();
}
function loadExample(){
  if(dirty&&!confirm('重载示例会清除当前改动，继续吗？'))return;
  song=example();settings=demoSettings();points=song.points.slice();history=[];future=[];
  dirty=false;audition=null;looping=false;clearReview();
  $('repeat').setAttribute('aria-pressed','false');
  player.load(song.buffer,23.7);initSong();
  note('可直接播放示例，也可拖入音乐和 LRC。点击右侧场景试播。');
}
function syncControls(){
  for(const input of $('enabled').children)input.firstChild.checked=settings[input.firstChild.value];
  for(const [key,control] of Object.entries(controls)){
    control.value=settings[key];
    const output=control.nextElementSibling;
    if(output)output.textContent=settings[key]+(key==='delay'?'ms':'%');
  }
}
function buildControls(){
  for(const [group,ids] of Object.entries(groups)){
    if(group!=='control'){
      const title=document.createElement('p');
      title.textContent=group==='verse'?'歌词场景':'间奏场景';$('choices').append(title);
    }
    const cards=document.createElement('div');cards.className='cards '+group;
    for(const id of ids){
      const button=document.createElement('button');
      button.dataset.scene=id;
      if(icons[id])button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';
      button.append(sceneNames[id]);
      button.onclick=()=>{
        clearReview();
        audition=id;
        if(id==='cut')note('跳色包含快速颜色变化。整句随重音切换，逐词随词变色。');
        else if(!song.lines.length&&group==='verse')note('当前没有歌词，请先在播放器中载入歌词。');
        else note('正在试播「'+sceneNames[id]+'」。写入后才会改变编排。');
        refresh();
      };
      cards.append(button);
      if(group!=='control'){
        const label=document.createElement('label'),box=document.createElement('input');
        box.type='checkbox';box.value=id;
        box.onchange=()=>{
          checkpoint();settings[id]=box.checked;audition=null;refresh();
        };
        label.append(box,sceneNames[id]);$('enabled').append(label);
      }
    }
    $('choices').append(cards);
  }
  for(const [key,name] of Object.entries({theme:'色调',follow:'跟随',camera:'运镜幅度',dissolve:'转场强度',
      intensity:'线条律动',size:'歌词大小',delay:'歌词延迟',grain:'胶片颗粒'})){
    const label=document.createElement('label');label.className='param';label.append(name);
    const control=controls[key]=document.createElement(choices[key]?'select':'input');
    control.id='tune-'+key;label.append(control);
    if(choices[key]){
      for(const [value,title] of Object.entries(choices[key]))control.add(new Option(title,value));
    }else{
      control.type='range';[control.min,control.max,control.step]=ranges[key];label.append(document.createElement('output'));
    }
    let editing=false;
    control.oninput=()=>{
      if(!editing)checkpoint();
      editing=true;settings[key]=choices[key]?control.value:Number(control.value);
      syncControls();queueRebuild();
    };
    control.onchange=control.onblur=()=>{editing=false;};
    $('tuning').append(label);
  }
}
let queued;
function queueRebuild(){
  if(queued)return;
  queued=requestAnimationFrame(()=>{queued=null;refresh();});
}
function change(next){
  clearReview();checkpoint();points=next;audition=null;refresh();
}
$('insert').onclick=()=>{
  if(!audition){
    if(review){
      const t=review.time;
      player.pause();seek(t);note('已回到切换点');return;
    }
    const {start:time,end}=current();
    const start=Math.max(0,time-1.6);
    review={start,end:Math.min(song.duration,time+Math.max(.5,Math.min(2.5,end-time))),time};
    looping=false;$('repeat').setAttribute('aria-pressed','false');
    $('strip').classList.add('review');
    $('strip').style.setProperty('--from',100*start/song.duration+'%');
    $('strip').style.setProperty('--span',100*(review.end-start)/song.duration+'%');
    seek(start,true);
    if(!player.playing)toggle();
    note('正在循环回看入场，可实时调整转场强度。');return;
  }
  try{
    const t=pointAt(player.time(),song.duration);
    const next=place(points,audition,t,song.duration);
    checkpoint();
    if(Object.hasOwn(sceneDefaults,audition))settings[audition]=true;
    points=next;note('已写入 '+clock(t)+' · '+sceneNames[audition]);
    audition=null;syncControls();compile();drawClips();seek(t);
  }catch(e){note(e.message,true);}
};
$('followTrack').onclick=()=>{audition=null;refresh();note('已回到时间轴');};
$('remove').onclick=()=>{
  const {index}=current();
  if(index>=0)change(points.filter((_,i)=>i!==index));
};
$('move').onclick=()=>{
  const {index,scene}=current(),t=pointAt(player.time(),song.duration);
  if(index<0||$('move').disabled)return;
  change(place(points.filter((_,i)=>i!==index),scene,t,song.duration));seek(t);
};
$('undo').onclick=()=>travel(history,future);
$('redo').onclick=()=>travel(future,history);
$('reset').onclick=()=>{checkpoint();for(const k of Object.keys(controls))settings[k]=defaults[k];syncControls();refresh();};
$('repeat').onclick=()=>{looping=!looping;$('repeat').setAttribute('aria-pressed',looping);seek(player.time());};
$('speed').onchange=()=>seek(player.time(),true);
$('now').onclick=()=>{
  $('targetTime').value=clock(player.time());$('jump').returnValue='';
  $('jump').showModal();$('targetTime').select();
};
$('jump').onclose=()=>{
  if($('jump').returnValue!=='seek')return;
  const value=$('targetTime').value;
  const match=/^(?:(\d+):)?(\d+(?:\.\d{1,3})?)$/.exec(value.trim());
  const t=match?Number(match[1]||0)*60+Number(match[2]):NaN;
  if(!Number.isFinite(t)||t>song.duration||match[1]&&match[2]>=60)return note('请输入歌曲范围内的时间',true);
  seek(t);
};
$('previous').onclick=()=>{const part=current();seek(player.time()-part.start>.6?part.start:points[part.index-1]?.time||0);};
$('forward').onclick=()=>seek(current().end);
$('seek').onpointerdown=()=>{dragging=player.playing;if(dragging)player.pause();};
$('seek').oninput=e=>seek(+e.target.value);
$('seek').onlostpointercapture=()=>{if(dragging&&!player.playing)toggle();dragging=false;};
function toggle(){
  if(player.playing)player.pause();
  else player.play(loopAt(player.time()>=song.duration?0:player.time())).catch(()=>note('无法启动音频播放，请检查浏览器权限',true));
}
$('toggle').onclick=$('screen').onclick=toggle;
$('fullscreen').onclick=async()=>{
  try{if(root.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen();}
  catch{note('当前浏览器不支持全屏',true);}
};
root.addEventListener('keydown',e=>{
  if(host)e.stopPropagation();
  if(busy||$('guide').open||e.target.matches('input,select,textarea')||e.altKey)return;
  if(e.ctrlKey||e.metaKey){
    if(['z','y'].includes(e.key.toLowerCase())){e.preventDefault();$(e.shiftKey||e.key==='y'?'redo':'undo').click();}
    return;
  }
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle();}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();seek(player.time()+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1/60:.5));
  }
  if(e.code==='KeyF')$('fullscreen').click();
});
for(const name of ['lyrics','scenes'])$(name+'Tab').onclick=()=>{
  for(const k of ['lyrics','scenes']){
    $(k+'Tab').setAttribute('aria-pressed',name===k);$(k+'Panel').hidden=name!==k;
  }
  root.querySelector('aside').scrollTop=0;
};
if(!host)$('demo').onclick=loadExample;
$('help').onclick=()=>$('guide').showModal();
$('closeGuide').onclick=()=>$('guide').close();
function download(name,blob){
  if(!blob)return note('文件生成失败',true);
  const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
$('snapshot').onclick=()=>{
  const time=clock(player.time()).replace(':','-');
  $('screen').toBlob(blob=>download('FlowLyrics-'+time+'.png',blob));
};
buildControls();
const observer=new ResizeObserver(()=>wave($('signal'),song));
if(typeof MR_EMBEDDED==='undefined'?host:MR_EMBEDDED){
  song=host.song;settings={...host.settings};points=host.points.slice();
  player.load(song.buffer,host.position);
  initSong();
  observer.observe($('strip'));
  note('试播后点击写入，再应用到本曲。返回会保留 MR 原播放位置。');
  return {
    get direction(){return frame.value;},
    get dirty(){return dirty||frame.value!==originalFrame;},
    pause(){player.pause();},
    snapshot,
    stop(){cancelAnimationFrame(queued);observer.disconnect();player.dispose();renderer.textures.clear();}
  };
}
$('saveShow').onclick=()=>{
  const data=writeProgram(settings,points);
  download('FlowLyrics-show.json',new Blob([data],{type:'application/json'}));
  dirty=false;note('已导出时间轴上的 '+points.length+' 个时间点。未写入的试播不包含在内。');
};

async function loadFiles(files){
  if(busy||!files.length)return;
  const audio=files.find(f=>f.type.startsWith('audio/')||/\.(mp3|wav|flac|m4a|ogg|aac|opus)$/i.test(f.name));
  const lyrics=files.find(f=>/\.(lrc|txt)$/i.test(f.name));
  const file=files.find(f=>/\.json$/i.test(f.name));
  if(!audio&&!lyrics&&!file)return note('请选择音频、LRC 或单曲编排 JSON',true);
  const replaceTrack=audio||lyrics&&(song.example||song.lyricsOnly);
  const keep=replaceTrack&&!file&&(song.lyricsOnly||song.pendingShow);
  if(dirty&&(file||replaceTrack&&!keep)&&!confirm('将替换当前编排，继续吗？'))return;
  busy=true;player.pause();
  $('demo').disabled=true;document.querySelector('main').inert=true;
  try{
    if(lyrics?.size>1048576||file?.size>262144)throw Error('歌词或编排文件过大');
    note('正在读取本地文件…');
    const rows=lyrics?parseLrc(await lyrics.text()):null;
    let next=song;
    if(audio){
      note('正在解码音乐并分析拍点…');
      next=await decode(audio);
      next.lines=rows||(!song.example&&song.lyricsOnly?song.lines:[]);
    }else if(rows){
      if(song.example||song.lyricsOnly){
        const duration=rows.at(-1).t+6;
        if(duration>900)throw Error('歌词超出 15 分钟');
        const buffer=new AudioBuffer({length:Math.ceil(duration*24000),numberOfChannels:1,sampleRate:24000});
        next={title:lyrics.name,duration:buffer.duration,buffer,beats:[],rate:24000,lyricsOnly:true,lines:rows};
      }else next={...song,lines:rows};
    }
    if(next.lines.length&&!next.lines.some(v=>v.t<next.duration))throw Error('歌词时间全部超出音乐时长');
    const show=file?readProgram(await file.text(),settings,next.duration):null;
    if(keep&&points.some(p=>p.time>=next.duration))throw Error('新素材短于已有编排，请先调整时间点或重载示例');
    if(replaceTrack){
      history=[];future=[];looping=false;
      if(!keep){points=[];settings={...defaults};dirty=false;}
      $('repeat').setAttribute('aria-pressed','false');
    }
    if(show){
      checkpoint();settings=show.options;points=show.points;dirty=false;
      if(next.example)next={...next,pendingShow:true};
    }
    const t=replaceTrack?0:player.time();
    song=next;audition=null;clearReview();
    player.load(song.buffer,t);initSong();
    if(song.lyricsOnly)text('origin','无声歌词');
    note((show?'编排已载入 · ':'')+song.lines.length+' 行歌词 · '+song.beats.length+' 个重音'+(!song.lines.length?' · 可继续载入 LRC':''));
  }catch(e){note(e.message,true);}
  finally{busy=false;$('demo').disabled=false;document.querySelector('main').inert=false;}
}
for(const [id,name] of [['music','musicFile'],['lrc','lrcFile'],['load','showFile']]){
  $(id).onclick=()=>$(name).click();
  $(name).onchange=e=>{loadFiles(Array.from(e.target.files));e.target.value='';};
}
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{e.preventDefault();loadFiles(Array.from(e.dataTransfer.files));});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
loadExample();
observer.observe($('strip'));
}
