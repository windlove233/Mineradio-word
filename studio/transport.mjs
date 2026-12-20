// SPDX-License-Identifier: GPL-3.0-only
import { demo, demoPcm } from './song.mjs';

export function example(){
  const buffer=new AudioBuffer({length:demo.rate*demo.duration,numberOfChannels:1,sampleRate:demo.rate});
  buffer.copyToChannel(demoPcm(),0);
  return {...demo,buffer,example:true};
}

async function onsets(pcm,rate){
  const url=URL.createObjectURL(new Blob([ANALYSIS_WORKER],{type:'text/javascript'}));
  let worker;
  try{
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=()=>reject(Error('无法分析节拍'));
      worker.postMessage({pcm,rate},[pcm.buffer]);
    });
  }finally{worker?.terminate();URL.revokeObjectURL(url);}
}

export async function decode(file){
  if(file.size>64*1024*1024)throw Error('音频文件超过 64 MB');
  const rate=24000;
  let buffer;
  try{
    buffer=await new OfflineAudioContext(2,1,rate).decodeAudioData(await file.arrayBuffer());
  }catch{throw Error('浏览器不能解码该音频，请尝试 MP3 或 WAV');}
  if(buffer.duration<.5||buffer.duration>900)throw Error('支持 0.5 秒至 15 分钟的音频');
  const pcm=buffer.getChannelData(0).slice();
  if(buffer.numberOfChannels>1){
    const right=buffer.getChannelData(1);
    for(let i=0;i<pcm.length;i++)pcm[i]=(pcm[i]+right[i])*.5;
  }
  const beats=await onsets(pcm,rate);
  return {title:file.name.replace(/\.[^.]+$/,''),duration:buffer.duration,rate,buffer,beats};
}

// One clock for sound and pictures. A seek or speed change restarts the
// buffer at the same absolute sample, including after the user switches tabs.
export function transport(onFrame,volume=1){
  let ctx,gain,source,origin=0,when=0,speed=1,buffer,raf,range,pending=0;
  function time(){
    if(!source)return origin;
    const t=origin+(ctx.currentTime-when)*speed;
    if(range&&t>=range.end)return range.start+(t-range.start)%(range.end-range.start);
    return Math.min(buffer.duration,t);
  }
  function stop(){
    pending++;
    if(source){origin=time();source.onended=null;source.stop();source.disconnect();source=null;}
    cancelAnimationFrame(raf);
  }
  function tick(){
    if(!source)return;
    onFrame(time(),true);
    raf=requestAnimationFrame(tick);
  }
  function start(){
    source=ctx.createBufferSource();
    source.buffer=buffer;source.playbackRate.value=speed;
    if(range){source.loop=true;source.loopStart=range.start;source.loopEnd=range.end;}
    source.connect(gain);
    when=ctx.currentTime;
    source.onended=()=>{stop();origin=buffer.duration;onFrame(origin,false);};
    source.start(when,origin);
    tick();
  }
  return {
    load(b,t=0){stop();buffer=b;origin=t;range=null;},
    dispose(){stop();buffer=null;ctx?.close();},
    time,
    get playing(){return !!source;},
    pause(){stop();onFrame(origin,false);},
    async play(loop){
      if(!ctx){
        ctx=new AudioContext();gain=ctx.createGain();
        gain.gain.value=volume;gain.connect(ctx.destination);
      }
      const token=++pending;
      await ctx.resume();
      if(token!==pending||source)return;
      if(origin>=buffer.duration)origin=0;
      range=loop;
      if(loop&&(origin<loop.start||origin>=loop.end))origin=loop.start;
      start();
    },
    seek(t,loop,rate=speed){
      const playing=!!source;
      stop();speed=rate;range=loop;
      origin=Math.max(0,Math.min(buffer.duration,t));
      if(playing&&origin<buffer.duration)start();
      else onFrame(origin,false);
    }
  };
}

export function wave(canvas,song){
  const w=canvas.width=Math.max(2,Math.round(canvas.clientWidth*2)),h=canvas.height=94;
  const ctx=canvas.getContext('2d'),samples=song.buffer.getChannelData(0);
  ctx.fillStyle=getComputedStyle(canvas).color;
  for(let x=0;x<w;x+=4){
    const start=Math.floor(x/w*samples.length),end=Math.floor((x+4)/w*samples.length);
    const step=Math.max(1,Math.floor((end-start)/256));
    let peak=0;
    for(let i=start;i<Math.min(end,samples.length);i+=step)peak=Math.max(peak,Math.abs(samples[i]));
    const y=1+Math.min(.95,Math.sqrt(peak)*1.28)*h/2;
    ctx.fillRect(x,h/2-y,2.7,2*y);
  }
}
