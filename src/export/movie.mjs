// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor } from '../core/math.mjs';
import { newSurface, workerMode } from '../core/surface.mjs';
import { lyricTime } from '../engine/lyrics.mjs';
import { schedule } from '../engine/schedule.mjs';
import { createRenderer } from '../render/renderer.mjs';

// Stream to immutable Blob slices. Muxers may seek back to patch a header.
// Keep only the current write batch in JS memory, not a growable movie buffer.
function movieSink(media){
  let parts=[],size=0;
  const stream=new WritableStream({write({position,data}){
    const chunk=new Blob([data]);
    if(position===size)parts.push(chunk);
    else{
      const file=new Blob(parts);
      const gap=position>size?new Uint8Array(position-size):null;
      parts=[file.slice(0,position),...(gap?[gap]:[]),chunk,file.slice(position+data.byteLength)];
    }
    size=Math.max(size,position+data.byteLength);
  }});
  return {target:new media.StreamTarget(stream,{chunked:true,chunkSize:4*1024*1024}),
    file:ext=>new Blob(parts,{type:'video/'+ext})};
}
async function renderNative({title,artist,lines,offset,beats,kicks,pcm,port,options,points,profile,start:origin,total},progress){
  const [width,height,fps]=profile;
  const surface=new OffscreenCanvas(width,height),renderer=createRenderer(surface);
  const ctx=surface.getContext('2d');
  const samples=pcm[0].length,frames=Math.ceil(samples*fps/48000);
  const movie=schedule(lines,title,artist,total,options,points,beats,kicks);
  renderer.resize(width,height);
  function send(data,timeout=120000){
    return new Promise((resolve,reject)=>{
      const fail=message=>reject(Object.assign(Error(),{userMessage:message}));
      const timer=setTimeout(()=>fail('NVENC 模块无响应，请重启播放器'),timeout);
      port.onmessage=({data:reply})=>{
        clearTimeout(timer);
        if(reply.error)fail(reply.error);else resolve(reply);
      };
      if(data)port.postMessage(data,data instanceof ArrayBuffer?[data]:[]);
    });
  }
  await send(null,8000);
  await send({title,samples,channels:pcm.length,profile});
  for(let start=0;start<samples;start+=48000){
    const n=Math.min(48000,samples-start),data=new Float32Array(n*pcm.length);
    for(let j=0;j<n;j++)for(let c=0;c<pcm.length;c++)data[j*pcm.length+c]=pcm[c][start+j];
    await send(data.buffer);
  }
  const began=performance.now(),bins=new Uint8Array(1024);
  let last=began-300,pending=null;
  for(let i=0;i<frames;i++){
    const raw=origin+i/fps;
    fillWave(bins,pcm,Math.round(i*48000/fps));
    renderer.draw(movie,lyricTime(raw,offset,movie.modes.delay),bins,raw,beats,48000);
    const pixels=ctx.getImageData(0,0,width,height).data;
    // Draw the next frame while FFmpeg drains the last one. Never queue
    // a whole sequence of uncompressed 14 MiB frames in the player.
    if(pending)await pending;
    pending=send(pixels.buffer);
    const now=performance.now();
    if(now-last>250){
      progress({percent:floor(100*i/frames),remaining:now-began<1200?0:Math.ceil((frames-i-1)*(now-began)/(i+1)/1000),ext:'NVENC'});
      last=now;
    }
  }
  await pending;
  progress({percent:100,ext:'NVENC'});
  return send({end:true});
}
function fillWave(bins,pcm,start){
  for(let k=0;k<bins.length;k++){
    const l=pcm[0][start+k]||0,r=pcm.length===2?pcm[1][start+k]||0:l;
    bins[k]=clamp(128+64*(l+r),0,255);
  }
}
async function renderMovie(task,signal,progress){
  if(task.port)return renderNative(task,progress);
  const {title,artist,lines,offset,beats,pcm,sampleRate,profile}=task;
  const media=await import('./flowlyrics-media.js');
  signal.throwIfAborted();
  const [width,height,fps,mbps]=profile,bitrate=mbps*1000000;
  const numberOfChannels=pcm.length,seconds=pcm[0].length/sampleRate;
  const videoCodec=await media.getFirstEncodableVideoCodec(['avc','vp9','vp8'],{width,height,bitrate});
  const audioCodec=await media.getFirstEncodableAudioCodec(videoCodec==='avc'?['aac','opus']:['opus'],
    {numberOfChannels,sampleRate,bitrate:192000});
  if(!videoCodec||!audioCodec)throw Object.assign(Error(),{userMessage:'当前播放器缺少视频或音频编码器'});
  const mp4=videoCodec==='avc',ext=mp4?'mp4':'webm';
  const surface=newSurface(),renderer=createRenderer(surface);
  renderer.resize(width,height);
  const movie=schedule(lines,title,artist,task.total,task.options,task.points,beats,task.kicks);
  const sink=movieSink(media),target=sink.target;
  const output=new media.Output({target,format:mp4?new media.Mp4OutputFormat({fastStart:false}):new media.WebMOutputFormat()});
  const video=new media.CanvasSource(surface,{codec:videoCodec,bitrate});
  const sound=new media.AudioSampleSource({codec:audioCodec,bitrate:192000});
  output.addVideoTrack(video,{frameRate:fps});
  output.addAudioTrack(sound);
  const bins=new Uint8Array(1024),frames=Math.ceil(seconds*fps);
  try{
    await output.start();
    const began=performance.now();
    let last=began-300,yielded=began;
    for(let i=0;i<frames;i++){
      signal.throwIfAborted();
      const raw=i/fps,start=Math.round(raw*sampleRate);
      if(i%fps===0){
        const length=Math.min(sampleRate,pcm[0].length-start);
        const data=new Float32Array(numberOfChannels*length);
        pcm.forEach((channel,c)=>data.set(channel.subarray(start,start+length),c*length));
        const chunk=new media.AudioSample({data,numberOfChannels,sampleRate,format:'f32-planar',timestamp:raw});
        try{await sound.add(chunk);}finally{chunk.close();}
      }
      fillWave(bins,pcm,start);
      const clock=task.start+raw;
      renderer.draw(movie,lyricTime(clock,offset,movie.modes.delay),bins,clock,beats,sampleRate);
      await video.add(raw,Math.min(1/fps,seconds-raw));
      const now=performance.now();
      if(now-last>=250){
        const remaining=now-began<1200?0:Math.ceil((frames-i-1)*(now-began)/(i+1)/1000);
        progress({percent:floor(100*i/frames),remaining,ext});
        last=now;
      }
      if(!workerMode&&now-yielded>24){
        await new Promise(resolve=>setTimeout(resolve,0));
        yielded=performance.now();
      }
    }
    signal.throwIfAborted();
    video.close();sound.close();
    progress({percent:100,ext});
    await output.finalize();
    return {ext,blob:sink.file(ext)};
  }finally{
    if(output.state==='started')await output.cancel();
    surface.width=surface.height=1;
  }
}

export { renderMovie };
