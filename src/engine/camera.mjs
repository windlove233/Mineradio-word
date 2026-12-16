// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, mix, sin, smooth } from '../core/math.mjs';
import { scenes } from './lyrics.mjs';
import { point, trail } from './path.mjs';

function pose(score,t) {
  let u=score.position(t);
  // A short symmetric shutter softens abrupt changes in camera velocity.
  // Text timing and the location of each word stay on the original clock.
  if(score.rhythm&&!score.rail){
    const radius=.21*score.modes.camera/100;
    u=.6*u+.2*(score.position(t-radius)+score.position(t+radius));
  }
  const p=point(score.cues,u);
  if(score.rail){
    const v=score.cues.findLast(v=>v.t<=t)||score.cues[0];
    const phrase=v.phrase||v;
    const phase=v.line+clamp((t-phrase.t)/phrase.span);
    const palette=scenes(phase);
    const motion=score.modes.camera/100;
    p.z-=465+motion*9*cos(t*.61);
    p.y+=motion*3*sin(t*.53);
    return {...p,u,roll:0,palette,album:palette.memory};
  }
  const solo=score.cues[0].solo;
  const here=score.cues[clamp(floor(u),0,score.cues.length-1)];
  const phase=here.unit?here.line+clamp((t-here.phrase.t)/here.phrase.span):u;
  const palette=scenes(solo?t/4:phase);
  const album=solo?0:palette.memory;
  const dir=score.cues[clamp(Math.round(u),0,score.cues.length-1)].dir;
  // Ease the horizontal offset back to zero before reversing direction.
  const bias=album*(1-smooth((phase%12-5.4)/.6));
  p.x-=dir*42*bias;
  const k=clamp(u,0,score.cues.length-1),a=floor(k);
  const motion=mix(score.cues[a].motion,(score.cues[a+1]||score.cues[a]).motion,smooth(k-a));
  p.z-=mix(438+12*motion*cos(phase*2.1+t*.32),528,album);
  p.y+=mix(motion*(2.4*sin(t*.42)+3*sin(phase*Math.PI*2)),-46,album);
  if(solo)p.x+=7*sin(t*.17);
  if(score.duration>0)p.x+=score.cues.at(-1).dir*32*smooth(1-(score.duration-t)/2.2);
  p.roll=0;
  p.u=u;p.palette=palette;p.album=album;
  return p;
}
// Integrate on a fixed playback clock, so a seek always reconstructs the
// same tips. The viewport controls speed, never the already drawn path.
function tipRate(x,y,w,h){
  const edge=Math.max(Math.abs(x)/(w*.5),Math.abs(y)/(h*.5));
  return mix(1.68,.24,smooth((edge-.64)/.57));
}
function camera(score,t,w=496,h=310,offset=0){
  const cam=pose(score,t),hz=40;
  if(score.rail){
    cam.head=score.rail.tip(t,offset,w,false);
    cam.echo=score.rail.tip(t,offset,w,true);
    return cam;
  }
  const frame=clamp(t,0,score.cues.at(-1).t+12)*hz;
  let cache=score.tips;
  const shift=score.rhythm?Math.round(offset*1000)/1000:0;
  if(!cache||cache.w!==w||cache.h!==h||cache.shift!==shift)
    cache=score.tips={w,h,shift,values:[[.05,.21]],speed:[.78,.55]};
  const {values,speed}=cache;
  while(values.length<=floor(frame)+1){
    const time=(values.length-1)/hz,c=pose(score,time);
    const beat=score.rhythm?.at(time-shift);
    const prev=values.at(-1),next=[];
    for(let j=0;j<2;j++){
      const p=project(c,trail(score.cues,prev[j],!!j));
      const pace=tipRate(p.x,p.y,w,h);
      const phase=sin(time*1.85+c.u*.6);
      const accent=beat?(j?beat.echo:beat.kick):0;
      const pulse=(1+(j?-.48:.48)*phase)*(1+1.85*accent)/(1+.56*(beat?.bass||0));
      const lead=prev[j]-c.u;
      // Preserve some runway for the next attack. The echo sits closer
      // during sustained notes, then catches up on the offbeat.
      const edge=Math.max(Math.abs(p.x)*2/w,Math.abs(p.y)*2/h);
      const runway=beat?(1-smooth((edge-.63)/.5))*(1-smooth((lead-(j?.51:.63))/.86))
        :1-smooth((lead-1.04)/.88);
      const target=pace*pulse*runway+Math.max(0,(beat&&j?.39:.54)-lead)*5;
      speed[j]+= .16*(target-speed[j]);
      const advance=prev[j]+speed[j]/hz;
      next.push(score.modes.follow==='line'?advance:Math.max(advance,c.u+(j?.76:1.1)));
    }
    values.push(next);
  }
  const k=floor(frame);
  cam.head=mix(values[k][0],values[k+1][0],frame-k);
  cam.echo=mix(values[k][1],values[k+1][1],frame-k);
  return cam;
}

function project(cam,p) {
  const k=(cam.lens??420)/(p.z-cam.z);
  return {x:(p.x-cam.x)*k+(cam.shiftX||0),y:(p.y-cam.y)*k,k};
}
function rearLimit(cues,cam,w,h){
  // A reversed shot can leave by either side or above the frame.
  let u=cam.u-3.8-w/258;
  while(u>-2*w/258-3){
    if([false,true].every(grey=>{
      const p=project(cam,trail(cues,u,grey));
      return Math.abs(p.x)>w/2+90||Math.abs(p.y)>h*.515+90;
    }))break;
    u-=1;
  }
  return u;
}

export { camera, pose, project, rearLimit, tipRate };
