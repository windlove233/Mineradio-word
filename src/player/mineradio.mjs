// SPDX-License-Identifier: GPL-3.0-only
import { beatSource } from '../engine/audio.mjs';

const timingOffset=()=>window.getActiveLyricTimingOffsetSeconds?.()??
  ((window.getAdjustedLyricPlaybackTime?.(60)??60)-60);
const playbackMap=()=>window.djMode?.active&&window.currentDjBeatMap||window.currentBeatMap;
const playbackBeats=()=>beatSource(playbackMap());
const kickTimes=rows=>Array.from(rows||[],b=>b?.time??b).filter(Number.isFinite);
async function coverBitmap(song){
  try{
    if(!song||typeof createImageBitmap!=='function')return null;
    const url=window.songCoverSrc?.(song,320)||song.cover;
    if(!url)return null;
    const response=await fetch(url,{signal:AbortSignal.timeout(4500)});
    if(!response.ok)return null;
    const blob=await response.blob();
    if(blob.size>12000000||!blob.type.startsWith('image/'))return null;
    return await createImageBitmap(blob,{resizeWidth:320});
  }catch{return null;}
}

export { coverBitmap, kickTimes, playbackBeats, playbackMap, timingOffset };

// MR 2.2 waits for a 260 ms fade inside a synchronous overflow loop.
// Trim before insertion only on builds with that exact loop. Fixed hosts
// and normal close/expiry animations are left alone.
export function guardFallbackNotices(host){
  const show=host.showSourceFallbackNotice;
  if(typeof show!=='function'||!String(show).includes('while (stack.children.length > 4) removeSourceFallbackCard(stack.lastElementChild);'))return;
  host.showSourceFallbackNotice=function(...args){
    const stack=host.document.getElementById('source-fallback-stack');
    if(stack)while(stack.childElementCount>=4)stack.lastElementChild.remove();
    return show.apply(this,args);
  };
}
