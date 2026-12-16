// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, mix, sin, smooth } from '../core/math.mjs';
import { versePrints } from '../core/preferences.mjs';
import { energy } from '../engine/audio.mjs';
import { project } from '../engine/camera.mjs';
import { danceBeat } from '../engine/rhythm.mjs';

function createPlates(stage,drawUnits,lettering) {
  const {ctx,pi}=stage;
  // Ink studies. World coordinates and seeded details are functions
  // of song time only, so scrubbing and offline renders use the same drawing.
  const turn=2*pi,red='#b54834',slate='#233e48';
  const fract=n=>n-floor(n);
  const seed=n=>fract(sin(47.13*n+9.26)*7317.1);
  function pen(color,a,size){
    ctx.strokeStyle=color;ctx.lineWidth=size;ctx.globalAlpha=clamp(a);ctx.stroke();
  }
  function line(x,y,u,v,color=slate,a=.6,size=.4){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);pen(color,a,size);
  }
  function oval(x,y,r,h,color,a=1,size=0,tilt=0){
    if(r<=0||h<=0)return;
    ctx.beginPath();ctx.ellipse(x,y,r,h,tilt,0,turn);
    if(size)pen(color,a,size);
    else{ctx.fillStyle=color;ctx.globalAlpha=clamp(a);ctx.fill();}
  }
  function pool(x,y,r,color,amount){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color+'00');
    ctx.globalAlpha=clamp(amount);ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function drawPlate(name,cue,t,raw,bins,beats,rate,score){
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
    ctx.drawImage(stage.paper,0,0);
    const w=stage.width/stage.scale,h=stage.height/stage.scale;
    ctx.setTransform(stage.scale,0,0,stage.scale,stage.width/2,stage.height/2);
    ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
    const beat=danceBeat(beats,raw),pulse=(.5+.5*cos(turn*beat))**4;
    const level=energy(bins),move=stage.look.camera/100;
    const sky=ctx.createLinearGradient(0,-h/2,0,h/2);
    const palette={tide:['#f2bfad','#fff3d8','#d9aa96'],
      orbit:['#b5b5b9','#fdf6e6','#d6c8bc']}[name];
    palette.forEach((c,i)=>sky.addColorStop(i/2,c));
    ctx.fillStyle=sky;ctx.globalAlpha=.78;ctx.fillRect(-w/2,-h/2,w,h);
    const art={w,h,time:raw,beat,pulse,level,move};
    if(name==='tide')tide(art);
    if(name==='orbit')orbit(art);
    // Offset registration specks and paper fibres, fixed on the negative.
    ctx.globalAlpha=.27*stage.look.grain/100;ctx.globalCompositeOperation='multiply';
    ctx.drawImage(stage.paper,-w/2,-h/2,w,h);
    ctx.globalCompositeOperation='source-over';
    for(let j=0;j<124;j++){
      const x=(seed(j+89)-.5)*w+move*3*sin(.34*raw+j);
      const y=(fract(seed(j-12)-raw*(.003+.005*seed(j)))-.5)*h;
      oval(x,y,.18+seed(j)*.55,.36,j%5?slate:'#fff',(.08+.09*sin(j+raw))*stage.look.grain/100);
    }
    if(name==='tide'&&cue.unit){
      ctx.save();ctx.translate(-.105*w,-h*.154);
      drawUnits(score,t);
      ctx.restore();
    }else if(versePrints.includes(name)&&(!cue.cover||cue.solo)){
      const age=t-cue.t;
      const y=-h*.154;
      const x=(name==='tide'?-.105*w:0)+move*4*sin(raw*.38);
      const zoom=Math.min(1.15,w*(name==='tide'?.51:.74)/cue.extent,h*.27/(cue.block+5))*(1-.036*move*cos(raw*.58));
      ctx.translate(x,y+move*2*sin(raw*.67));ctx.scale(zoom,zoom);
      const release=1-smooth(1-(cue.span-age)/Math.min(.46*100/stage.look.switchSpeed,cue.span*.24));
      ctx.fillStyle=slate;
      lettering(cue,age,release,0,5);
    }
    ctx.restore();
  }
  function tide({w,h,time,beat,move,level}){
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
  function orbit({w,h,time,beat,pulse,level,move}){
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
  const cutColors=[
    ['#2439c6','#fffbdc'],['#ffce48','#161725'],['#572491','#fff6cf'],
    ['#ff9678','#20102b'],['#093f3b','#cfff98'],['#d5c4ff','#26163c'],
    ['#7c1641','#fff0cf'],['#a4ebd7','#082c38']
  ];
  function colorPage(cue,index,approach){
    const [paper,ink]=cutColors[index]||['#fffaf1','#202125'];
    const translation=stage.look.translation&&(cue.phrase?.translation||cue.translation);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=1;
    if(!approach){ctx.fillStyle=paper;ctx.fillRect(0,0,stage.width,stage.height);}
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=approach?'#202125':ink;
    const size=Math.min(stage.height,stage.width*.8);
    const title=cue.text.trim(),face=stage.look.font==='auto'?'"Segoe UI","Microsoft YaHei",sans-serif':cue.style[0];
    ctx.font=Math.max(700,stage.look.weight)+' 100px '+face;
    ctx.letterSpacing='-2px';
    const measure=s=>ctx.measureText(s).width;
    let rows=[title];
    if(measure(title)>860){
      let best=Infinity;
      for(const token of title.matchAll(/\s+|(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu)){
        const a=title.slice(0,token.index).trim(),b=title.slice(token.index).trim();
        if(!a||!b||/^[，。！？、；：]/.test(b))continue;
        const span=Math.max(measure(a),measure(b));
        if(span<best){rows=[a,b];best=span;}
      }
    }
    const px=Math.min(size*(cue.unit?.196:.145)*stage.look.size/100,stage.width*82/Math.max(1,...rows.map(measure)),stage.height*.34/rows.length);
    const y=stage.height*.5-(translation?size*.046:0);
    if(approach){
      const {cam,lock}=approach,p=project(cam,cue);
      const zoom=mix(Math.min(1,stage.scale*p.k*(cue.main.glyphs[0]?.font||20)/px),1,lock);
      ctx.translate(stage.width*.5+(1-lock)*p.x*stage.scale,mix(stage.height*.485+p.y*stage.scale,y,lock));
      ctx.scale(zoom,zoom);
      ctx.globalAlpha=smooth((lock-.065)/.13);
    }else ctx.translate(stage.width*.5,y);
    ctx.save();ctx.scale(px/100,px/100);
    rows.forEach((row,j)=>ctx.fillText(row,0,(j-(rows.length-1)/2)*113));
    ctx.restore();
    if(translation){
      ctx.font='500 '+size*.037+'px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.letterSpacing=size*.003+'px';
      ctx.fillText(translation,0,px*rows.length*.56+size*.048,stage.width*.78);
    }
    ctx.restore();
  }
  return {drawPlate,cutColors,colorPage};
}

export { createPlates };
