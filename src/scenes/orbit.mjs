// SPDX-License-Identifier: GPL-3.0-only
import { sin, cos } from '../core/math.mjs';

export function orbit({ctx,pi,turn,slate,red,pool,oval,line,pen,fract,seed},{w,h,time,beat,pulse,level,move}){
  const ox=move*10*sin(time*.41),oy=move*6*cos(time*.47);
  ctx.save();ctx.translate(ox,oy);
  const k=1+move*.052*sin(time*.39);
  ctx.scale(k,k);
  const radius=42;
  pool(0,0,145,'#fffdf2',.97);
  // Etched dial with an interrupted outer circle and a moving index.
  for(let i=0;i<144;i++){
    const a=i*turn/144+time*.038,r=108;
    const long=i%12===0,size=long?7:i%3===0?3.4:1.4;
    line(r*cos(a),r*sin(a),(r+size)*cos(a),(r+size)*sin(a),long?red:slate,long?.72:.34,long?.64:.35);
  }
  for(let j=0;j<42;j++){
    const x=(seed(j)-.5)*w*1.13,y=(seed(j+145)-.5)*h;
    if(Math.hypot(x,y)<118)continue;
    const r=.8+1.25*(1+sin(j+beat*.8));
    line(x-r,y,x+r,y,slate,.66,.42);line(x,y-r,x,y+r,slate,.66,.42);
  }
  for(let j=0;j<3;j++){
    const r=96+j*6+level*2;
    ctx.beginPath();ctx.arc(0,0,r,1.4*j+time*.11,1.4*j+time*.11+pi*1.43);
    pen(j===1?red:slate,.56,j===1?.6:.31);
  }
  // Draw each tilted orbit twice. The moon occludes its far half.
  for(let pass=0;pass<2;pass++){
    if(pass===1){
      const shift=radius*(.85+.74*sin(time*.83));
      oval(0,0,radius+5,radius+5,red,.58,.51);
      oval(0,0,radius,radius,'#273d43');
      ctx.save();ctx.clip();
      oval(shift-7,-4,radius,radius,'#f1ae78');
      oval(shift,-4,radius,radius,'#fff2ca');
      for(let j=-56;j<59;j++){
        const x=j*1.15;
        line(x-32,-49,x+32,49,slate,.09+seed(j+50)*.22,.27);
      }
      for(let j=0;j<100;j++){
        const x=(seed(j)-.5)*88,y=(seed(j+133)-.5)*88,r=.2+seed(6*j)*1.35;
        oval(x,y,r,r,'#fffdea',seed(j+3)*.25);
      }
      ctx.restore();
    }
    for(let j=0;j<4;j++){
      const a=[-.38,.28,1.14,-.95][j]+.15*sin(time*.41+j);
      const r=[w*.73,169,86,74][j],b=[24,36,57,33][j]+7*sin(time*.66+j);
      const color=j===1?red:slate;
      ctx.save();ctx.rotate(a);
      const phase=turn*fract((j===1?1:-1)*beat/[12,8,16,24][j]+.27*j);
      ctx.beginPath();ctx.ellipse(0,0,r,b,0,pass?0:pi,pass?pi:turn);
      pen(color,j===3?.36:.83,j===1?.94:.58);
      if((phase<pi)===!!pass){
        const x=r*cos(phase),y=b*sin(phase),d=(j===1?4.8:2.8)+sin(phase)+pulse*.58;
        for(let i=1;i<=14;i++){
          const p=phase+(j===1?-1:1)*i*.024;
          oval(r*cos(p),b*sin(p),.78,.78,color,.68*(1-i/15));
        }
        oval(x,y,d+1,d+1,'#fff5e6');
        oval(x,y,d,d,color);
        if(j===1){
          const u=fract(beat/2);
          oval(x,y,d+22*u,d+22*u,red,.87*(1-u),.63);
        }
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
