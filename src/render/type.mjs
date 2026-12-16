// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, sin, smooth } from '../core/math.mjs';
import { energy } from '../engine/audio.mjs';
import { pose, project } from '../engine/camera.mjs';
import { wordLife } from '../engine/lyrics.mjs';

function createType(stage) {
  const {ctx,ink,pi}=stage;
  function drawRecord(v,age,alpha,level){
    // A time-driven miniature record works with local music, without artwork requests.
    ctx.save();
    ctx.translate(0,-v.height/2+v.discSpace*.44);
    const open=smooth((age+.14)/.68);
    const size=(.72+.28*open)*v.discSpace/72;
    ctx.scale(size,size);
    if(v.progressTime>0){
      const end=-pi/2+2*pi*clamp(age/v.progressTime);
      ctx.globalAlpha=alpha*open*.24;ctx.lineWidth=.42;
      ctx.beginPath();ctx.arc(0,0,32,0,2*pi);ctx.stroke();
      ctx.globalAlpha=alpha*open*.84;ctx.lineWidth=.75;
      ctx.beginPath();ctx.arc(0,0,32,-pi/2,end);ctx.stroke();
      ctx.beginPath();ctx.arc(32*cos(end),32*sin(end),1.55,0,pi*2);ctx.fill();
    }
    if(level>.01){
      ctx.globalAlpha=alpha*open*level*.54;ctx.lineWidth=.55;
      ctx.beginPath();ctx.arc(0,0,33+level*6,0,2*pi);ctx.stroke();
    }
    ctx.globalAlpha=alpha*open;
    ctx.beginPath();ctx.arc(0,0,28,0,2*pi);ctx.fill();
    if(ctx.createConicGradient){
      const sheen=ctx.createConicGradient(.28+.09*sin(age),0,0);
      for(const t of [0,.5,1])sheen.addColorStop(t,'#ffffff00');
      for(const t of [.12,.62]){
        sheen.addColorStop(t-.08,'#ffffff00');sheen.addColorStop(t,'#b5d5ec58');
        sheen.addColorStop(t+.06,'#ffffff00');
      }
      ctx.fillStyle=sheen;ctx.fill();
    }
    ctx.rotate(age*.94);
    ctx.strokeStyle='#deeff0';ctx.lineWidth=.46;
    for(let r=12;r<27;r+=2){
      ctx.globalAlpha=alpha*open*.23;
      ctx.beginPath();ctx.arc(0,0,r,0,2*pi);ctx.stroke();
      ctx.globalAlpha=alpha*open*.67;
      ctx.beginPath();ctx.arc(0,0,r,-.42,.21);ctx.stroke();
    }
    ctx.globalAlpha=alpha*open;ctx.fillStyle='#e6c69e';
    ctx.beginPath();ctx.arc(0,0,10,0,2*pi);ctx.fill();
    if(stage.look.art){
      ctx.save();ctx.clip();
      const {width:w,height:h}=stage.look.art,d=Math.min(w,h);
      ctx.drawImage(stage.look.art,(w-d)/2,(h-d)/2,d,d,-10,-10,20,20);ctx.restore();
    }
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(0,0,1.7,0,2*pi);ctx.fill();
    ctx.beginPath();ctx.arc(0,-6,1,0,2*pi);ctx.fill();
    ctx.restore();
    ctx.translate(0,v.discSpace);
  }
  function drawUnits(score,t){
    const cam=pose(score,t),i=floor(cam.u);
    for(let j=Math.max(0,i-3);j<=Math.min(score.cues.length-1,i+1);j++){
      const v=score.cues[j];
      if(v.unit)drawCue(v,j,cam,t,0,1);
    }
  }
  function drawCue(v,i,cam,t,level,flow) {
    const p=project(cam,v), age=t-v.t, offset=Math.abs(i-cam.u);
    const past=cam.u-i;
    const echo=v.memory&&past>0?cam.album*(1-smooth((past-2.25)/1.12)):0;
    const focalOffset=Math.abs(i-(cam.focusU??cam.u));
    const defocus=smooth((focalOffset-.09)/.65)*(1-echo);
    const flash=smooth((cam.u%12-5.64)/.66)*(1-smooth((cam.u%12-6.3)/.54));
    const normal=(1-.81*defocus)*(1-smooth((offset-.64)/.29));
    const held=echo*clamp(1-.34*past+.43*flash*smooth(past-1));
    if(v.unit){
      if(age<v.onset||(v.rail?age>v.span+.85:past>2.8))return;
      const focus=smooth((age-v.span)/Math.min(.34,v.span*.65))*smooth(offset/1.25);
      const fade=(1-.7*focus)*(v.rail?wordLife(v,t):1-smooth((past-1.65)/1.15));
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.k,p.k);
      ctx.fillStyle=ink;
      const rack=cam.focusU==null?0:.46*smooth((focalOffset-.58)/1.12);
      lettering(v,age,flow*fade,Math.max(focus,rack),0);
      ctx.restore();return;
    }
    const speed=v.cover?1:stage.look.switchSpeed/100;
    const alpha=flow*Math.max(normal,held)*smooth((age*speed+.46)/.48);
    if(alpha<.003)return;
    ctx.save();
    ctx.translate(p.x,p.y);ctx.scale(p.k,p.k);
    const wrap=stage.look.duet&&stage.look.gesture==='rhythm'&&v.main.height>28;
    if(wrap||!v.thread&&(v.memory||v.main.height>28||v.sub.height>20)){
      // Soften ink at the sides of wrapped lines without moving the underlying path.
      const radius=wrap?Math.max(.65,v.extent/205):v.memory?Math.min(1,.14+v.main.glyphs.reduce((n,g)=>n+g.w*g.font,0)/255):1;
      ctx.save();ctx.scale(radius,(v.height+(wrap?48:24))/290);
      const veil=ctx.createRadialGradient(0,0,60,0,0,155);
      const tint=v.memory?'#faeff1':'#f7faf9';
      veil.addColorStop(0,tint);veil.addColorStop(.63,tint);veil.addColorStop(1,tint+'00');
      ctx.fillStyle=veil;ctx.globalAlpha=.9*alpha;ctx.fillRect(-156,-156,312,312);
      ctx.restore();
    }
    if(v.memory){
      ctx.fillStyle='#36383d';
      const last=v.main.glyphs.at(-1);
      const wait=age-last.onset-.25;
      if(wait>0&&past<.85){
        for(let j=0;j<3;j++){
          const dot=smooth((wait-j*.16)/.15);
          ctx.globalAlpha=alpha*dot*(1-smooth((past-.3)/.55))*(.63+.24*sin(wait*5-j));
          ctx.beginPath();ctx.arc(last.x+last.font*.68+j*6,
            last.y-v.height/2+last.font*.79,1.58,0,pi*2);ctx.fill();
        }
      }
    }
    const anchor=sin(i*1.41)*65;
    const ringStart=v.words.length ? v.words.reduce((a,b)=>b.d>a.d?b:a).t-v.t : Math.min(1.28,v.span*.31);
    if(v.cover)drawRecord(v,age,alpha,level);
    else if(!v.memory&&i%4===2){
      for(let n=0;n<4;n++){
        const a=smooth((age-n*Math.min(.27,v.span*.12))/.24);
        ctx.globalAlpha=alpha*a*.82;ctx.beginPath();
        ctx.arc((n-1.5)*12,-v.height/2-13,2.1*a,0,pi*2);ctx.fill();
      }
    }
    if(!v.memory&&!v.cover&&i%4===0)for(const delay of [0,.38]){
      const q=(age-ringStart-delay)/1.85;
      if(q<=0||q>=1)continue;
      ctx.globalAlpha=alpha*(1-smooth(q))*.38;
      ctx.lineWidth=.65+3*Math.exp(-18*q);ctx.beginPath();
      ctx.arc(anchor,4,1+96*(1-(1-q)**2),0,pi*2);ctx.stroke();
    }
    if(v.cover)ctx.translate(0,-v.discSpace/2);
    lettering(v,age,alpha,defocus,v.gap);
    ctx.restore();
  }
  function lettering(v,age,alpha,defocus,gap,depthBlur=0,paint=ctx){
    const block=v.main.height+(v.translation?v.sub.height+gap:0);
    const speed=v.cover?1:stage.look.switchSpeed/100;
    for(const [row,sub] of [[v.main,false],[v.sub,true]]){
      let font='';
      for(const glyph of row.glyphs) {
        const d=age-glyph.onset-(sub?.065:0);
        const soft=v.unit||v.overview;
        const a=soft?smooth(d/Math.max(.001,Math.min(.31*100/stage.look.popSpeed,glyph.fade??v.span*.74))):
          v.memory?smooth((d*speed+.035)/.105):smooth((d*speed+.18)/Math.min(.42,v.span*.36));
        if(!a)continue;
        const breathe=(!soft||v.unit)&&glyph.hold>.46?smooth(d/glyph.hold):0;
        paint.globalAlpha=alpha*a*(sub?.88:1);
        const face=v.weight+' '+glyph.font+'px '+v.style[+sub];
        if(font!==face)paint.font=font=face;
        const blur=stage.scale*(depthBlur+(soft?defocus*1.65+(1-a)*1.75:v.memory?0:defocus*1.65+(1-a)*1.45));
        const filter=blur>.45?'blur('+Math.round(blur*2)/2+'px)':'none';
        if(paint.filter!==filter)paint.filter=filter;
        const y=glyph.y-block/2+glyph.font*.56+(sub?v.main.height+gap:0);
        const x=glyph.x*(1+.018*breathe),baseline=soft?y:y+2*(1-a)-breathe*.55;
        if(paint===ctx&&!depthBlur&&!defocus&&(soft||a===1)&&glyph.ch.trim()){
          paint.strokeStyle='#f7f9f5';paint.lineWidth=1.55;paint.strokeText(glyph.ch,x,baseline);
        }
        paint.fillText(glyph.ch,x,baseline);
      }
    }
  }


  function plainPage(cue,t,bins){
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalAlpha=1;ctx.fillStyle='#fff';ctx.fillRect(0,0,stage.width,stage.height);
    if(!cue)return;
    ctx.save();
    const disc=cue.cover&&!cue.plain&&!cue.scope;
    const fit=Math.min(stage.scale*1.25,stage.width*.84/cue.extent,stage.height*.78/(disc?cue.height:cue.block));
    ctx.setTransform(fit,0,0,fit,stage.width/2,stage.height/2);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=ctx.strokeStyle=ink;
    if(disc){
      drawRecord(cue,t-cue.t,1,energy(bins));
      ctx.translate(0,-cue.discSpace/2);
    }
    // Use the same measured line breaks, but show the whole sentence at once.
    let top=-cue.block/2;
    for(const [i,row] of [cue.main,cue.sub].entries()){
      ctx.globalAlpha=i?.66:1;
      for(const g of row.glyphs){
        ctx.font=cue.weight+' '+g.font+'px '+cue.style[i];
        ctx.fillText(g.ch,g.x,top+g.y+g.font*.56);
      }
      top+=row.height+2;
    }
    ctx.restore();
  }
  return {drawUnits,drawCue,lettering,plainPage};
}

export { createType };
