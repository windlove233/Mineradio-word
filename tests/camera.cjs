const assert=require('node:assert/strict');
const {plan,camera,present,scopeAt,frameShot,projectPlane,project,visibleTrail,sanitize}=require('../flowlyrics');
const lines=Array.from({length:25},(_,i)=>({t:i*4,text:'I love you so'}));
const beats=Array.from({length:200},(_,i)=>({time:i*.5,strength:.9,low:.8,snap:.6}));
const make=options=>plan(lines,'','',100,{depth:false,...options},beats);
const at=(s,t)=>present(s,camera(s,t),t,scopeAt(s,t));
assert.equal(sanitize({}).chase,false);
for(const modes of [{camera:0},{gesture:'classic'}]){
 const a=make(modes),b=make({...modes,chase:true});
 for(const t of [2,4,4.5,12.1])assert.deepEqual(at(a,t),at(b,t));
}
for(const follow of ['line','word']){
 const a=make({follow}),b=make({follow,chase:true});
 assert.equal(!!b.rail,follow==='word');
 assert.deepEqual(a.cues.map(v=>v.t),b.cues.map(v=>v.t));
 let last,lag=0,travel=0;
 for(let n=0;n<2400;n++){
  const t=n/120;
  assert.deepEqual(camera(a,t),camera(b,t));
  const old=at(a,t),now=at(b,t);
  assert.equal(now.roll,0);
  const cue=b.cues[Math.round(now.u)],p=project(now,cue);
  assert.ok(Math.abs(p.x)+p.k*cue.extent/2<275,'reading area at '+t);
  for(const pen of ['head','echo']){
   assert.equal(old[pen],now[pen]);
   assert.deepEqual(visibleTrail(a.cues,old[pen]),visibleTrail(b.cues,now[pen]));
  }
  if(now.focusU<now.u-.01)lag++;
  if(last){
   assert.ok(now.u>=last.u-1e-6,'forward motion at '+t);
   const shift=Math.hypot(now.x-last.x,now.y-last.y,now.z-last.z);
   assert.ok(shift<10,'smooth '+follow+' at '+t);
   travel+=shift;
  }
  last=now;
 }
 assert.ok(lag>20&&travel>500);
 const fresh=make({follow,chase:true});
 for(const t of [16.7,3.4,7.6,3.4])assert.deepEqual(at(b,t),at(fresh,t));
 if(follow==='line'){
  const leads=b.cues.slice(1,-1).map((v,i)=>at(b,v.t).u-i-.5);
  assert.ok(Math.min(...leads)<-.05&&Math.max(...leads)>.05);
  assert.ok(at(b,3).z>at(b,1).z);
 }
}
const gap=chase=>plan([{t:6,text:'Stay',words:[{t:6,d:11,c0:0,c1:4}]},{t:27,text:'Here'}],'Song','Artist',48,{chase});
const original=gap(false),tracked=gap(true);
assert.deepEqual(at(original,22),at(tracked,22));
for(const fps of [30,60,120]){
 for(const edge of [tracked.scopes[0].t-1.36,27]){
  for(const t of [edge-1/fps,edge,edge+1/fps]){
   if(scopeAt(tracked,t)||t===edge)assert.deepEqual(at(original,t),at(tracked,t));
   const x=at(tracked,t),y=at(tracked,t+1e-6);
   assert.ok(Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z)<.01);
  }
 }
}
const base=make({depth:true}),arc=make({depth:true,chase:true});
const frame=arc.frames[0],shot=(s,t)=>frameShot(s,t,496,310);
let shifted=0,focused=0;
const previous=new Map();
for(let t=frame.start;t<frame.end;t+=1/60){
 for(const layer of shot(arc,t).layers){
  const old=shot(base,t).layers.find(l=>l.j===layer.j);
  if(layer.slot===4){assert.deepEqual(layer,old);continue}
  const plane=frame.group[layer.j].plane,p=projectPlane(layer,plane);
  assert.equal(p.x,project(layer,plane).x);
  const last=previous.get(layer.j);
  if(last)assert.ok(Math.hypot(p.x-last.x,p.y-last.y)<2,'steady 3D projection');
  previous.set(layer.j,p);
  if(Math.abs(layer.shiftX)>1&&old.x!==layer.x)shifted++;
  if(layer.focusDistance>layer.distance&&p.blur>0)focused++;
 }
}
assert.ok(shifted>60&&focused>0);
assert.deepEqual(shot(arc,frame.end-.001),shot(base,frame.end-.001));
console.log('Independent camera, focus, scope handoff and wide view passed');
