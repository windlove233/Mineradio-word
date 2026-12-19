// SPDX-License-Identifier: GPL-3.0-only
import { sin, cos, clamp, smooth } from '../core/math.mjs';

export function tide({ctx,pi,slate,pool,oval,line,pen,fract,seed},{w,h,time,beat,move,level}){
  const horizon=.102*h,xSun=w*.232+move*7*sin(time*.28),ySun=horizon-44-6*sin(time*.31);
  pool(xSun,ySun,118,'#ffaf75',.74);
  oval(xSun,ySun,36,36,'#d65b40',.94);
  for(let i=0;i<6;i++){
    const y=ySun+8+i*4;
    const x=xSun+19*sin(time*.4+i);
    line(x-44,y,x+25,y,'#fff2db',.4,.55+.3*i);
  }
  for(let j=0;j<4;j++){
    const side=j%2?1:-1;
    ctx.beginPath();ctx.moveTo(-w*.55,horizon);
    for(let i=0;i<=240;i++){
      const u=i/240-.5,x=u*w*1.1;
      const p=x+move*(10+j*4)*sin(time*.21+j*.8);
      const ridge=(.52+.48*sin(p*.041+3*j))*9+4*sin(.13*p+j)+1.8*sin(.28*p)+.68*cos(.83*p);
      const v=clamp(u*side+.28);
      const y=horizon-v*v*(65+j*11)-v*ridge+2*j;
      ctx.lineTo(x,y);
    }
    ctx.lineTo(w*.55,horizon+9);ctx.lineTo(-w*.55,horizon+9);ctx.closePath();
    ctx.globalAlpha=.64;ctx.fillStyle=['#c79c91','#b39289','#7b8581','#506668'][j];ctx.fill();
  }
  ctx.globalAlpha=1;ctx.fillStyle='#f3e3cb';ctx.fillRect(-w/2,horizon,w,h*.5);
  for(let j=0;j<49;j++){
    const d=fract(j/49+time*.022),y=horizon+d*d*h*.48;
    ctx.beginPath();
    for(let i=0;i<=142;i++){
      const u=i/142-.5,x=u*w*1.08;
      const wind=sin(.039*x+time*1.3-d*8)+.4*sin(.104*x-time+d*18);
      ctx.lineTo(x,y+(1.1+7*d*d)*wind+1.6*d*sin(beat*pi/2+x*.02));
    }
    pen(j%6?'#395960':'#bb5338',(.14+.55*d)*(1-smooth((d-.9)*10))*smooth(d*16),.29+.66*d);
    const r=(1-d)*30*seed(j+50)+2;
    const x=xSun+sin(120*j+time)*(d*16+5);
    line(x-r,y,x+r,y,'#fffcdd',.94*smooth(d*16)*(1-smooth((d-.88)*8)),1+level);
  }
  // Fine strokes of the flock separate in depth on the slow pan.
  for(let j=0;j<6;j++){
    const x=w*(fract(.5+time*.023-.033*j)-.5)*1.35;
    const y=-h*.286-8*sin(time*.8+j*.39)+12*sin(j*4);
    const r=3.3+seed(j)*3,a=sin(time*4.3+.85*j)*.54;
    ctx.beginPath();ctx.moveTo(x-r,y-r*a);
    ctx.quadraticCurveTo(x-r*.28,y-2,x,y+1);
    ctx.quadraticCurveTo(x+r*.36,y-2,x+r,y-r*a);
    pen(slate,.85,.72);
  }
}
