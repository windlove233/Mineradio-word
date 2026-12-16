// SPDX-License-Identifier: GPL-3.0-only
import { clamp, floor } from '../core/math.mjs';

// Local onset analysis. Keep the renderer clock independent of playback
// speed, analyser callbacks and seeks. All windows are in audio seconds.
function analysePCM(samples,rate){
  const hop=Math.round(rate*.01);
  if(!samples?.length||!Number.isFinite(rate)||hop<1)return [];
  const frames=[],slow=1-Math.exp(-2*Math.PI*175/rate),fast=1-Math.exp(-2*Math.PI*1850/rate);
  let low=0,body=0,peak=0;
  for(let i=0;i+hop<=samples.length;i+=hop){
    let l=0,m=0,h=0;
    for(let j=i;j<i+hop;j++){
      const x=samples[j]||0;
      low+=slow*(x-low);body+=fast*(x-body);
      l+=low*low;m+=(body-low)**2;h+=(x-body)**2;
    }
    const bands=[l,m,h].map(n=>Math.sqrt(n/hop));
    peak=Math.max(peak,...bands);
    frames.push(bands);
  }
  if(peak<.0001||frames.length<30)return [];
  const ref=peak*.015;
  const flux=frames.map((f,i)=>{
    const prev=frames[Math.max(0,i-3)];
    return f.reduce((sum,v,b)=>sum+Math.max(0,Math.log((v+ref)/(prev[b]+ref)))*[1.2,1,.85][b],0);
  });
  const prefix=values=>{
    let sum=0;
    const sums=[0];
    for(const x of values)sums.push(sum+=x);
    return (i,n)=>{
      const lo=Math.max(0,i-n),hi=Math.min(values.length,i+n+1);
      return (sums[hi]-sums[lo])/(hi-lo);
    };
  };
  const mean=prefix(flux),energy=prefix(frames.map(f=>Math.hypot(...f)));
  const peaks=[];
  for(let i=1;i<flux.length-1;i++){
    const x=flux[i];
    if(x<.32||x<mean(i,38)*2.1||x<=flux[i-1]||x<flux[i+1])continue;
    const last=peaks.at(-1);
    if(last&&i-last.i<19){
      if(x<=last.x)continue;
      peaks.pop();
    }
    peaks.push({i,x});
  }
  if(peaks.length<3)return [];
  const scale=peaks.map(p=>p.x).sort((a,b)=>a-b)[floor(peaks.length*.9)];
  const out=[];
  for(const {i,x} of peaks){
    if(x<scale*.14)continue;
    let start=i;
    while(start>0&&i-start<3&&flux[start-1]>x*.1)start--;
    const [low,body,snap]=frames[i].map(v=>clamp(Math.sqrt(v/peak)));
    const impact=clamp(x/scale),level=clamp(energy(i,85)/Math.max(ref,energy(i,500))* .55);
    out.push({onset:true,time:start*hop/rate,low,body,snap,impact,strength:clamp(.52*impact+.28*level+.2*low)});
  }
  return out.length>=3?out:[];
}
function wantsAnalysis(options,song,url,beats){
  if(!options.adaptive||options.gesture!=='rhythm'||options.analysis==='mr'||typeof url!=='string'||!url)return false;
  if(options.analysis!=='local'&&beats?.length>=2)return false;
  if(url.startsWith('blob:'))return true;
  if(!song?.localUrl||song.localUrl!==url||!(song.type==='local'||song.localKey||song.localFileId))return false;
  try{return new URL(url,location.href).origin===location.origin;}catch{return false;}
}
function validPulses(rows){
  return Array.isArray(rows)&&rows.length<=5000&&rows.every((b,i)=>Number.isFinite(b?.time)&&b.time>=0&&
    (!i||b.time>rows[i-1].time)&&['strength','impact','low','body','snap'].every(k=>Number.isFinite(b[k])&&b[k]>=0&&b[k]<=1));
}
function energy(bins){
  if(!bins?.length)return 0;
  let sum=0;
  for(const n of bins)sum+=(n-128)**2;
  return Math.tanh(Math.sqrt(sum/bins.length)/44);
}
function beatSource(map){
  return map?.cameraBeats?.length?map.cameraBeats:map?.beats?.length?map.beats:map?.kicks;
}

export { analysePCM, beatSource, energy, validPulses, wantsAnalysis };
