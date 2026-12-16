// SPDX-License-Identifier: GPL-3.0-only
import { clamp, cos, floor, mix, sin, smooth } from '../core/math.mjs';
import { duetTrail } from './path.mjs';

// A small loop belongs to the stroke itself. Reserve space once, after
// typesetting. Only the solid pen spends extra arc length drawing it.
const hearts=new WeakMap(),heartTracks=new WeakMap();
function heartSpans(cues){
  const onScreen=heartTracks.get(cues);
  if(!onScreen)return null;
  if(hearts.has(cues))return hearts.get(cues);
  const spans=new Map();
  let previous=-Infinity;
  for(let i=0;i<cues.length-1&&spans.size<3;i++){
    const a=cues[i],b=cues[i+1];
    if(a.cover||b.cover||a.t-previous<32||a.span<(a.rail?.65:1.6))continue;
    if(!/\blove\b|[爱愛]/iu.test(a.text+' '+(a.translation||''))||!onScreen(a.t+a.span*.5))continue;
    const size=a.rail?12:18;
    for(const f of [.51,.43,.59,.34,.66]){
      const center=i+f,p=duetTrail(cues,center);
      const l=duetTrail(cues,center-.2),r=duetTrail(cues,center+.2);
      if(Math.abs(r.x-l.x)<size*2.7||Math.abs(r.y-l.y)>Math.abs(r.x-l.x)*.89)continue;
      const crowded=cues.slice(Math.max(0,i-2),i+4).some(v=>
        Math.abs(p.x-v.x)<v.extent*.5+size*1.4+7&&
        Math.abs(p.y-size-v.y)<v.height*.5+size+9);
      if(crowded)continue;
      spans.set(i,{center,p,size,dir:Math.sign(r.x-l.x)});
      previous=a.t;break;
    }
  }
  hearts.set(cues,spans);
  return spans;
}
const heartCurve=[
  [0,0,.46,-.28,1.12,-.82,.98,-1.36],
  [.98,-1.36,.84,-1.95,.17,-1.9,-.04,-1.28],
  [-.04,-1.28,-.24,-1.93,-1.04,-1.87,-1.03,-1.24],
  [-1.03,-1.24,-1.02,-.64,-.38,-.32,0,0]
];
// The score owns these decisions. Playback, seek and export only sample
// the resulting curves. Neither the camera nor the analyser redraws them.
const penScores=new WeakMap();
const temperaments={
  blue:{lift:62,cycles:1,drop:28,hold:.48,rest:.135,release:.51},
  tender:{lift:54,cycles:1,drop:0,hold:.38,rest:.08,release:.42},
  bright:{lift:41,cycles:2,drop:-7,hold:.24,rest:.045,release:.28},
  bold:{lift:87,cycles:1,drop:-14,hold:.46,rest:.09,release:.25},
  airy:{lift:74,cycles:1,drop:-24,hold:.55,rest:.12,release:.62}
};
function inkMood(cues,map,requested){
  if(Object.hasOwn(temperaments,requested))return requested;
  const words=cues.filter(v=>!v.cover).map(v=>v.text+' '+(v.translation||'')).join(' ');
  const a=map.accents;
  let bass=0,hit=0,air=0;
  for(const p of a){bass+=p.bass;hit+=p.hit;air+=p.air}
  const n=a.length||1;
  const pace=clamp((n-1)/Math.max(1,a.at(-1).t-a[0].t)/2.7);
  const has=re=>re.test(words)?1:0;
  const sorrow=has(/\b(?:cry|tears?|lonely|alone|goodbye|hurt|falling|fading|broken)\b|泪|孤独|难过|心碎|再见|悲伤/i);
  const love=has(/\b(?:love|kiss|darling|together|baby)\b|爱|愛|亲吻|相拥/i);
  const sky=has(/\b(?:sky|dreams?|moon|stars?|clouds?|breathe)\b|月亮|星空|梦|云端/i);
  const strength=(hit*.64+bass*.36)/n;
  const grief=has(/\b(?:drowning|lost it all|in tears|heartbreak|grief)\b|失去一切|悲痛|泪流/i);
  const scores={blue:.45*(1-pace)+.45*(1-strength)+.69*sorrow+.52*grief,
    tender:.42+.12*(1-Math.abs(.52-strength)*2)+.59*love,
    bright:.58*pace+.38*air/n+.31*has(/\b(?:dance|happy|smile|laugh)\b|欢笑|快乐|跳舞/i),
    bold:.46*pace+.63*strength+.29*has(/\b(?:fight|fire|burn|roar)\b|燃烧|奔跑/i),
    airy:.48*(1-pace)+.5*(1-bass/n)+.47*sky};
  return Object.keys(scores).reduce((a,b)=>scores[b]>scores[a]?b:a);
}
function symbolFor(text){
  for(const [name,re] of [
    ['pulse',/\b(?:heart[ -]?beats?|beating heart)\b|心跳|心搏/i],
    ['infinity',/\b(?:infinity|infinite|forever|eternity)\b|无限|無限|永恒|永遠|永远/i],
    ['moon',/\b(?:moon|moonlight|lunar)\b|月亮|月光|明月|弯月|彎月/i],
    ['star',/\bstars?\b|\bstarlight\b|星星|星光|星空|繁星/i],
    ['rain',/\brain(?:s|ing|y|drops?)?\b|雨/i],
    ['part',/\b(?:good[ -]?bye|farewell)\b|再见|再見|离别|告别/i],
    ['join',/\b(?:together|reunite)\b|一起|重逢|相聚|并肩/i]
  ])if(re.test(text))return name;
}
function composePens(cues,map,modes){
  const active=!!(modes.duet&&map);
  const mood=active?inkMood(cues,map,modes.mood):null;
  const pauses=[];
  if(active)for(const [i,p] of map.accents.entries()){
    const next=map.accents[i+1];
    if(next&&next.t-p.t>1.65&&p.t+.72-(pauses.at(-1)?.t??-Infinity)>1.8){
      pauses.push({t:p.t+.72,quiet:true});continue;
    }
    if(p.t-(pauses.at(-1)?.t??-Infinity)<3.1||p.hit<.56&&map.drive(p.t).rise<.45)continue;
    pauses.push({t:p.t,quiet:false});
  }
  penScores.set(cues,{mood,pauses,modes,shown:()=>true});
}
// Integrate a smooth brake, a held nib and an accelerating catch-up.
// Match both position and speed at the ends. Never borrow future ink.
function penTime(pens,time,grey,start,stop,shift){
  if(!pens?.mood)return time;
  const style=temperaments[pens.mood],list=pens.pauses;
  let l=0,r=list.length;
  while(l<r){
    const mid=(l+r)>>>1;
    if(list[mid].t+shift+(grey?.115:0)+(list[mid].quiet?.66:style.release)<=time)l=mid+1;else r=mid;
  }
  if(l===list.length)return time;
  const {hold,rest,release}=list[l].quiet?{hold:.34,rest:.22,release:.66}:style;
  const beat=list[l].t+shift+(grey?.115:0),begin=beat-rest-hold;
  if(begin<start||beat+release>stop-.35||time<=begin)return time;
  if(time<beat-rest){
    const x=(time-begin)/hold;
    return begin+hold*(x-x*x*x*(1-x*.5));
  }
  const held=begin+hold*.5;
  if(time<=beat)return held;
  const q=(time-beat)/release;
  return held+release*q*q*(2-q)+(beat-held)*smooth(q);
}
function penFigures(cues){
  const state=penScores.get(cues);
  if(!state)return null;
  if(state.figures)return state.figures;
  const figures=state.figures=new Map(),hearts=heartSpans(cues);
  let last=-Infinity,lastTurn=-Infinity,turn=0;
  const recent=new Map();
  for(let i=0;i<cues.length-1;i++){
    const a=cues[i],b=cues[i+1];
    if(a.cover||b.cover||a.framed||hearts?.has(i)||!state.shown(a.t+a.span*.5))continue;
    const nextWord=a.unit&&b.line===a.line?b.text:'';
    const pair=nextWord&&(/^(beating|heart)$/i.test(a.text)||/^[心星月再一永無无]$/.test(a.text))
      ?a.text+(/^[a-z]/i.test(a.text)?' ':'')+nextWord:'';
    const translation=a.unit&&a.line!==cues[i-1]?.line?a.phrase?.translation:a.translation;
    const text=[a.text,pair,translation].filter(Boolean).join(' ');
    const kind=state.modes.symbols&&symbolFor(text);
    if(kind&&a.t-last>=6&&a.t-(recent.get(kind)??-Infinity)>=22&&a.span>=(a.rail?.24:1)){
      const p=duetTrail(cues,i+.5),dir=Math.sign(b.x-a.x)||1;
      const size=a.rail?13:20;
      const side=p.y>=a.y?1:-1;
      figures.set(i,{kind,p,dir,size,side});
      last=a.t;recent.set(kind,a.t);continue;
    }
    if(!state.mood||a.span<(a.rail?.75:1.45)||a.t-lastTurn<4.8||
        Math.abs(b.x-a.x)<(a.rail?72:145)||/\blove\b|爱|愛/i.test(text))continue;
    const kindTurn=['sweep','orbit','spiral','exchange'][turn++%4];
    const accent=state.pauses.find(p=>!p.quiet&&p.t>a.t+.25&&p.t<b.t-.15);
    figures.set(i,{kind:kindTurn,dir:Math.sign(b.x-a.x),side:a.y<=b.y?-1:1,
      style:temperaments[state.mood],mood:state.mood,
      accent:accent?(accent.t-a.t)/a.span:null});
    lastTurn=a.t;
  }
  return figures;
}
function figurePoint(cues,u,grey,p,fig){
  const i=floor(u),f=u-i,{kind,dir,side,style}=fig;
  const a=cues[i],wave=Math.sin(Math.PI*f)**2;
  const sign=grey?-1:1;
  if(style){
    const lift=style.lift*(a.rail?.72:1);
    if(kind==='orbit'||kind==='spiral'){
      const spin=kind==='spiral',q=clamp((f-.19)/.63);
      const angle=Math.PI*(spin?2.12:1)*(q-.5);
      const radius=spin?(.8+.36*q):1;
      const rx=Math.min(157,Math.max(72,(a.extent||95)*.53+27));
      const blend=smooth(f/.26)*smooth((1-f)/.24);
      const above=side*sign;
      const ry=Math.max(lift+22,a.height*.66+39);
      p.x=mix(p.x,a.x+dir*rx*radius*sin(angle)+(spin?dir*68*(q-.5):0),blend);
      p.y=mix(p.y,a.y+above*ry*radius*cos(angle)+style.drop*wave*.48,blend);
      p.z+=sign*wave*42*sin(angle);
    }else{
      const bend=sin(2*Math.PI*style.cycles*f);
      const exchange=kind==='exchange'?cos(3*Math.PI*f):bend;
      p.y+=wave*(style.drop+side*sign*lift*exchange);
      p.x+=dir*wave*(kind==='exchange'?sign*38:28)*cos(2*Math.PI*f);
      p.z+=sign*wave*33*exchange;
    }
    if(fig.accent!==null){
      const coil=(f-fig.accent)/.17;
      if(Math.abs(coil)<1){
        const k=wave*(1-coil*coil)**2;
        p.x-=dir*17*k*sin(Math.PI*coil);
        p.y+=side*sign*11*k*cos(Math.PI*coil);
      }
    }
    return p;
  }
  if(kind==='part'||kind==='join'){
    const other=duetTrail(cues,u,!grey);
    const close=kind==='join'?smooth(f/.48)*(1-smooth((f-.78)/.22)):0;
    p.y+=sign*wave*(kind==='part'?56:26*(1-close));
    if(close){
      const mid=(p.y+other.y-sign*wave*26*(1-close))*.5;
      p.y=mix(p.y,mid+sign*3,close);
      p.x=mix(p.x,(p.x+other.x)/2,close);
      p.z=mix(p.z,(p.z+other.z)/2,close);
    }
    return p;
  }
  if(grey||kind==='rain')return p;
  const d=(f-.5)/.25;
  if(Math.abs(d)>=1)return p;
  const {size}=fig;
  if(kind==='pulse'){
    const knots=[0,0,.27,-.36,1.42,-.8,.22,0,0],s=(d+1)*4,k=floor(s);
    p.y-=size*mix(knots[k],knots[k+1],s-k);return p;
  }
  const origin=fig.p,base=side*size*.4;
  const q=clamp((d+.6)/1.2),angle=2*Math.PI*q;
  let x,y;
  if(kind==='infinity'){x=1.44*sin(angle);y=.72*sin(angle*2)}
  else if(kind==='star'){
    x=1.16*sin(angle)**3;y=1.16*(1-cos(angle)**3);
  }else{
    const inner=q>.5,t=inner?2-2*q:2*q;
    x=(inner?-.44:-1.23)*sin(Math.PI*t)+.68*t;
    y=1-cos(Math.PI*t)+(inner?.12:0)*sin(2*Math.PI*t);
  }
  const k=smooth((1-Math.abs(d))/.4);
  p.x=mix(p.x,origin.x+dir*x*size,k);
  p.y=mix(p.y,origin.y+base+side*y*size,k);
  p.z=mix(p.z,origin.z,k);
  return p;
}
function visibleTrail(cues,u,grey=false){
  const loop=!grey&&heartSpans(cues)?.get(floor(u));
  if(!loop||Math.abs(u-loop.center)>=.22){
    const p=duetTrail(cues,u,grey),fig=penFigures(cues)?.get(floor(u));
    return fig?figurePoint(cues,u,grey,p,fig):p;
  }
  const {center,p,size,dir}=loop,d=u-center;
  if(Math.abs(d)>.115){
    const f=(Math.abs(d)-.115)/.105;
    const offset=.105*f+.115*smooth(f);
    const q=duetTrail(cues,center+Math.sign(d)*offset);
    // Round the approach and departure into the crossing at the point.
    q.y=mix(p.y+size*.95*f,q.y,smooth(f));
    return q;
  }
  const phase=clamp((d+.115)/.23)*4,j=Math.min(3,floor(phase));
  const a=heartCurve[j],t=phase-j,s=1-t;
  const bez=k=>s*s*s*a[k]+3*s*s*t*a[k+2]+3*s*t*t*a[k+4]+t*t*t*a[k+6];
  const x=bez(0),y=bez(1);
  return {x:p.x+dir*size*(x-.18*y),y:p.y+size*(y+.18*x),z:p.z};
}

export { composePens, heartSpans, heartTracks, inkMood, penFigures, penScores, penTime, symbolFor, visibleTrail };
