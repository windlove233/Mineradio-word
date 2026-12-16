const assert=require('node:assert/strict');
const {inkMood,penTime,penFigures,symbolFor,plan,schedule,project,camera,present,visibleTrail,sanitize}=require('../flowlyrics');
const lines=Array.from({length:16},(_,i)=>({t:i*3,text:'Here we go'}));
const beats=Array.from({length:96},(_,i)=>({time:i*.5,strength:.92,low:.78,snap:.62}));
const make=(mood,follow='line')=>plan(lines,'','',48,{duet:true,depth:false,mood,follow},beats);
const moods=['blue','tender','bright','bold','airy'];
assert.equal(sanitize({mood:'invalid'}).mood,'auto');
assert.equal(sanitize({symbols:false}).hearts,true);
const variants=new Set();
for(const mood of moods){
 const s=make(mood),figures=penFigures(s.cues);
 assert.deepEqual([...new Set([...figures.values()].map(v=>v.kind))],['sweep','orbit','spiral','exchange']);
 const [k]=figures.keys();
 variants.add(visibleTrail(s.cues,k+.34).y);
 const a=visibleTrail(s.cues,2.5),b=visibleTrail(s.cues,2.5,true);
 assert.ok(Math.abs(a.y-b.y)>100,'broad arc');
 for(const [i] of figures)for(const grey of [true,false]){
  let prev=visibleTrail(s.cues,i-.0001,grey);
  for(let n=0;n<=1001;n++){
   const p=visibleTrail(s.cues,i+n/1000,grey);
   assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<5,'continuous '+mood+' '+i+' '+n);
   prev=p;
  }
 }
 for(const hz of [30,60,120])for(const quiet of [true,false]){
  const keys={mood,pauses:[{t:4,quiet}]};
  let last,stops=0,fast=0;
  for(let n=hz*3;n<=hz*5;n++){
   const t=n/hz,clock=penTime(keys,t,false,0,12,0);
   assert.ok(clock<=t+1e-10&&(last==null||clock>=last-1e-10));
   if(clock===last)stops++;
   if((clock-last)*hz>1.25)fast++;
   last=clock;
  }
  assert.ok(stops>0&&fast>0&&last===5,'hold and release '+hz+' '+mood);
 }
}
assert.equal(variants.size,5);
const music=(period,strength,low,snap)=>Array.from({length:12},(_,i)=>({time:i*period,strength,low,snap}));
for(const [text,map,name] of [
 ['I am falling, I have lost it all',beats,'blue'],['Love',music(.62,.55,.42,.45),'tender'],
 ['Happy dance',music(.35,.58,.3,.94),'bright'],['Fire',beats,'bold'],
 ['Clouds in the sky',music(1.2,.28,.18,.46),'airy']]){
 const s=plan([{t:0,text},{t:4,text:'Here'}],'','',8,{depth:false,duet:true},map);
 assert.equal(inkMood(s.cues,s.rhythm,'auto'),name);
}
for(const [text,cn,kind] of [['Moon','月亮','moon'],['Star','星光','star'],['Infinity','无限','infinity'],
 ['Goodbye','再见','part'],['Together','一起','join'],['Rain','下雨','rain'],['Heartbeat','心跳','pulse']]){
 assert.equal(symbolFor(text),kind);assert.equal(symbolFor(cn),kind);
 const sample=[{t:0,text},{t:4,text:'Again'}];
 const on=plan(sample,'','',8,{depth:false,hearts:false}),off=plan(sample,'','',8,{depth:false,symbols:false});
 assert.equal(penFigures(on.cues).get(0).kind,kind);
 assert.equal(penFigures(off.cues),null);
 let prev=visibleTrail(on.cues,0),max=0;
 for(let n=1;n<=1000;n++){
  const p=visibleTrail(on.cues,n/1000),q=visibleTrail(off.cues,n/1000);
  assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y)<5,kind+' remains connected');
  max=Math.max(max,Math.hypot(q.x-p.x,q.y-p.y));prev=p;
 }
 if(kind!=='rain')assert.ok(max>5);
}
assert.equal(symbolFor('I started training'),undefined);
const repeated=lines.map(v=>({...v,text:'Moon'}));
const gated=schedule(repeated,'','',48,{depth:false,cut:true},[{time:0,scene:'cut'},{time:6,scene:'lines'}],[]);
assert.deepEqual([...penFigures(gated.cues).keys()],[2,10]);
assert.deepEqual([...penFigures(gated.at(7).score.cues).keys()],[2,10]);
const plain=plan(repeated,'','',48,{depth:false});
assert.deepEqual([...penFigures(plain.cues).keys()],[0,8]);
for(const follow of ['line','word']){
 const s=make('bold',follow);
 const view=(v,t)=>present(v,camera(v,t),t);
 let last;
 for(let n=0;n<2400;n++){
  const t=n/120,c=view(s,t);
  if(last)assert.ok(c.head>=last.head-1e-8&&c.echo>=last.echo-1e-8,'no backwards motion');
  assert.ok(Number.isFinite(project(c,visibleTrail(s.cues,c.head)).x));
  last=c;
 }
 for(const t of [15.03,3.45,9,3.45])assert.deepEqual(view(s,t),view(make('bold',follow),t));
}
console.log('PASS five moods, large arcs, monotone pauses, independent symbols, hidden scenes and seeks');
