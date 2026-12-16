// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, mix, sin, smooth } from '../core/math.mjs';
import { project } from './camera.mjs';
import { nearestBeat } from './rhythm.mjs';

// Follow sung phrases, including any lead-in before the final five.
const order=[1,0,2,3]; // left, top, right, bottom
const slotFor=(j,count)=>j===count-1?4:order[j%4];
const bars=[[-298,-166,166,-166],[-264,-192,-264,79],[273,-113,273,200],[-204,162,303,162]];
const leadIn=[[60,-71],[-38,-47],[86,33],[-41,82]];
const stops=[[43,-114],[-177,-35],[148,-8],[-55,122],[21,50]];
function frameShot(score,t,w,h,beats,offset=0,locked=null){
  const scene=locked||score.frames.find(f=>t>=f.start-.68&&t<f.end);
  if(!scene)return null;
  const {group,start,end}=scene,last=group.at(-1);
  const enter=start===0?1:smooth((t-start+.68)/.66);
  const exit=last===score.cues.at(-1)?0:smooth(1-(end-t)/Math.min(.68,last.span*.26));
  const opacity=locked?1:enter*(1-exit);
  const finalLine=scene.overview?.group.at(-1);
  const resolve=finalLine?smooth((t-finalLine.t)/Math.min(.85,finalLine.span*.42)):0;
  if(resolve===1){
    const wide=frameShot(score,t,w,h,beats,offset,scene.overview);
    return {...wide,opacity,resolve};
  }
  // Keep both cameras travelling throughout the overlap.
  const layers=[];
  let focus=0;
  for(let j=scene.wide?group.length-1:0;j<group.length;j++){
    const v=group[j],slot=v.plane.slot;
    const beat=v.unit||scene.wide?v.t:nearestBeat(beats,v.t,offset);
    const next=group[j+1]?(v.unit?group[j+1].t:nearestBeat(beats,group[j+1].t,offset)):end;
    const ramp=(at,span)=>v.unit?smooth((t-at)/Math.min(.46,span*.86)+.45):
      smooth(((t-at)*(score.modes.switchSpeed/100)+.47)/.72);
    const weight=scene.wide?1:(j?ramp(beat,Math.min(v.span,group[j-1].span)):1)*
      (j===group.length-1?1:1-ramp(next,Math.min(v.span,group[j+1].span)));
    if(weight<=0)continue;
    const clock=t;
    const duration=next-beat;
    const phase=clamp((t-beat+.47)/(duration+.72));
    // Mild easing with nonzero entry and exit velocity.
    const q=mix(phase,smooth(phase),.28);
    const wide=Math.min(w/640,h/448);
    const settle=locked?Math.min(.95,duration*.44):0;
    const pull=slot===4?smooth((t-beat+.47)/Math.max(.25,duration+.47-settle)):0;
    const dir=j%2?-1:1;
    const plane=v.plane;
    const travel=clamp(duration/1.6,.96,1)*v.motion;
    const reveal=clamp(v.span/1.9,.78,1)*Math.min(1.2,v.motion);
    const approach=clamp(1.05/v.fit,1,1.38);
    const zoom=slot===4?wide*Math.pow(1.86,reveal*(1-pull)):
      [1.22,1.18,1.23,1.20][slot]*approach*Math.pow(1.24,dir*travel*(q-.5));
    // Fixed lens throughout a shot. Dolly in Z instead of resizing text.
    const lens=wide*600;
    // Carry the dolly through the wide shot and into the dissolve. Integrate
    // a velocity ramp so the camera is already moving when focus settles.
    const elapsed=t-next+settle+.32;
    const glide=slot===4&&locked&&elapsed>0
      ?(elapsed<.32?elapsed*elapsed/.64:elapsed-.16)*v.motion:0;
    let distance=lens*plane.unit/zoom+16*glide;
    // A shared lateral arc carries motion through the zoom reversals.
    const arc=(t-start)*.57;
    let x=slot===4?8*(1-pull):plane.x*.9+v.motion*(9*sin(arc)+dir*(q-.5)*6);
    let y=slot===4?13*(1-pull):plane.y*.92+v.motion*(5*cos(arc)+(q-.5)*4);
    const layer={j,slot,lens,pull,clock,weight};
    if(score.modes.chase&&score.modes.gesture==='rhythm'&&slot!==4&&v.motion){
      // Off-axis horizontal arc: shift the lens to keep the reading
      // plane framed. Nearer planes get more parallax. No camera roll.
      const pace=clamp(duration/1.4),motion=Math.min(v.motion,1.35)*(.42+.58*pace);
      const angle=.14*motion*sin((t-start)*.94);
      const radius=distance*Math.exp(-dir*motion*(q-.5)*.14);
      distance=radius*cos(angle);
      const sweep=radius*sin(angle);
      x+=sweep+dir*motion*(q-.5)*8;
      layer.shiftX=lens*sweep/distance;
      const settleFocus=1-smooth((t-beat+.09)/Math.min(.48,Math.max(.14,duration*.38)));
      layer.focusDistance=distance*(1+motion*.15*settleFocus);
    }
    layers.push({...layer,x,y,z:plane.z-distance,distance,zoom:lens*plane.unit/distance});
    focus=Math.max(focus,4*weight*(1-weight));
  }
  if(resolve>0){
    const wide=frameShot(score,t,w,h,beats,offset,scene.overview);
    for(const layer of layers)layer.weight*=1-resolve;
    layers.push({...wide.layers[0],group:wide.group,weight:resolve});
    focus*=1-resolve;
  }
  const center=key=>layers.reduce((n,a)=>n+a[key]*a.weight,0);
  return {group,layers,time:t,x:center('x'),y:center('y'),zoom:center('zoom'),pull:center('pull'),opacity,focus,resolve};
}
function projectPlane(cam,plane){
  const depth=plane.z-cam.z;
  if(depth<=20)return null;
  const p=project(cam,plane);
  // Circle of confusion is proportional to the difference in inverse depth.
  // Stop down for the final wide view so the whole arrangement is sharp.
  const coc=cam.lens*Math.abs(1/depth-1/(cam.focusDistance??cam.distance))*(1-cam.pull);
  return {...p,depth,size:p.k*plane.size,blur:Math.min(5,coc*3.8),
    visibility:smooth((depth-20)/55)};
}

export { bars, frameShot, leadIn, projectPlane, slotFor, stops };
