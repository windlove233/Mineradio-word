'use strict';
const assert=require('node:assert/strict');
const {plan,camera,schedule,trail,sanitize,frameShot}=require('../flowlyrics.js');
const lines=Array.from({length:36},(_,i)=>({t:i*2,text:'Watch the moon '+i,translation:'月光落在窗台'}));
const beats=Array.from({length:144},(_,i)=>({time:i*.5,strength:.76,impact:i%4?.3:1,low:.8,snap:.6}));
const make=(options={},map=beats)=>plan(lines,'','',72,{depth:false,...options},map);
const classic=make({gesture:'classic'}),modern=make(),fresh=make();
assert.equal(sanitize({}).gesture,'rhythm');
assert.equal(sanitize({gesture:'classic'}).gesture,'classic');
assert.equal(modern.rhythm,fresh.rhythm);
assert.equal(classic.rhythm,null);
assert.ok(modern.rhythm.at(1.955).kick>modern.rhythm.at(1.7).kick);
assert.ok(modern.rhythm.at(2.095).echo>modern.rhythm.at(2).echo);
for(const alternate of [make({},[]),make({},[NaN,null,0]),make({adaptive:false})]){
  assert.equal(alternate.rhythm,null);
}
const quiet=make({},beats.map(b=>({...b,impact:0,strength:0,low:0,snap:0})));
assert.notDeepEqual(trail(quiet.cues,1.45),trail(modern.cues,1.45));
assert.notEqual(camera(quiet,1).head,camera(modern,1).head);
const fixed=trail(modern.cues,3.38,true);
for(const [w,h] of [[551,310],[310,551],[820,310]]){
  let prev={head:0,echo:0};
  for(let i=0;i<=72*120;i++){
    const c=camera(modern,i/120,w,h,.075);
    assert.ok(c.head>=prev.head&&c.echo>=prev.echo&&Number.isFinite(c.x+c.y+c.z));
    assert.equal(c.roll,0);
    prev=c;
  }
  for(const t of [47.12,1.5,66.435,3.221,40]){
    assert.deepEqual(camera(modern,t,w,h,.075),camera(fresh,t,w,h,.075));
    assert.deepEqual(camera(modern,t,w,h,-.13),camera(make(),t,w,h,-.13));
    assert.deepEqual(camera(make({},[]),t,w,h),camera(make({gesture:'classic'},[]),t,w,h));
  }
}
assert.deepEqual(fixed,trail(modern.cues,3.38,true));
const held=plan([{t:0,text:'I watch the moon',words:[{t:0,d:2,c0:0,c1:1},{t:3,d:1,c0:12,c1:16}]}],'','',4,{follow:'word',depth:false},beats);
assert.equal(held.cues[1].t,2);
assert.equal(held.cues[3].t,3);
assert.ok(held.cues[2].t>2&&held.cues[2].t<3);
for(const follow of ['line','word']){
 const s=schedule(lines,'','',72,{frequency:12,follow},[],beats);
 const f=s.frames.find(x=>x.end<70&&s.at(x.end).mark.scene==='lines');
 assert.ok(f);
 const shot=frameShot(s,f.end+.3,551,310,beats,0,f);
 const view=shot.layers.at(-1);
 assert.ok(view.pull>.98&&(view.group||shot.group).at(-2).plane.ends);
}
console.log('PASS rhythm, late echo, seek equivalence, immutable paths, hold anchors and 3D handoff');
const {present,scopeAt,project}=require('../flowlyrics.js');
for(const follow of ['line','word']){
 const s=make({follow});
 let prev=null,ahead=0,behind=0,swaps=0,outruns=0;
 for(let f=0;f<3600;f++){
   const t=f/60,cam=camera(s,t),snapshot={...cam},view=present(s,cam,t);
   assert.deepEqual(cam,snapshot);
   // RC2 used the predicted nib as a hard limit. Strong phrases may now
   // outrun it, without modifying the prediction or reversing either tip.
   assert.ok(Number.isFinite(view.head+view.echo));
   if(view.head>cam.head||view.echo>cam.echo)outruns++;
   if(prev){
     assert.ok(view.head>=prev.head-1e-9&&view.echo>=prev.echo-1e-9,'continuous forward reveal');
     if((view.head-view.echo)*(prev.head-prev.echo)<0)swaps++;
   }
   if(view.head>view.u+.07)ahead++;
   if(view.head<view.u-.07)behind++;
   prev=view;
 }
 assert.ok(ahead>300&&behind>300&&swaps>5,follow+' must overtake and fall behind');
 assert.ok(outruns>0,follow+' can run beyond prediction');
}
const scoped=plan([{t:0,text:'Moon'},{t:19,text:'Back'},{t:22,text:'Stay'}],'','',25,{depth:false,scope:true,record:false},beats);
// Framing must release before the scope starts preparing its traces.
const boundary=scoped.scopes[0].t-1.36;
for(const hz of [30,60,120]){
 const positions=[-1,0,1].map(n=>{
   const t=boundary+n/hz,cam=camera(scoped,t);
   const view=present(scoped,cam,t,scopeAt(scoped,t));
   if(n===0)for(const axis of ['x','y','u'])assert.equal(view[axis],cam[axis]);
   return view;
 });
 for(const axis of ['x','y','z']){
   const [a,b,c]=positions.map(p=>p[axis]);
   assert.ok(Math.abs((c-b)-(b-a))<.5,'scope camera velocity discontinuity '+axis+' at '+hz);
 }
}
let last;
for(let f=0;f<1500;f++){
 const t=f/60,cam=camera(scoped,t),scope=scopeAt(scoped,t),view=present(scoped,cam,t,scope);
 if(scope)assert.equal(view,cam);
 if(last)assert.ok(view.head>=last.head-1e-9&&view.echo>=last.echo-1e-9);
 last=view;
}
const fixedCam=camera(classic,9);
assert.equal(present(classic,fixedCam,9),fixedCam);
let oldError=0,newError=0;
for(let f=0;f<3600;f++){
 const t=f/60,c=camera(modern,t),view=present(modern,c,t),cue=modern.cues[Math.floor(t/2)];
 const error=cam=>{const p=project(cam,cue);return Math.hypot(p.x,p.y)};
 oldError+=error(c);newError+=error(view);
}
assert.ok(newError<oldError*.85);
console.log('PASS visible pen exchange, original scope, immutable prediction, lyric centering',newError/oldError);

// Slow verse, double-time lift, then release. The same clock must be
// reconstructed after a seek, changing the preview size or a timing edit.
const phrases=Array.from({length:12},(_,i)=>({t:i*3,text:'We watch the moon'}));
const change=[];
for(let t=0;t<36;){
 const fast=t>=12&&t<21;
 change.push({time:t,strength:fast?.9:.18,low:fast?.8:.2});
 t+=fast?.32:.8;
}
for(const follow of ['line','word']){
 const compile=()=>plan(phrases,'','',36,{depth:false,follow},change);
 const s=compile();
 const show=(score,t,w=496,offset=0)=>present(score,camera(score,t,w,310,offset),t,null,w,310,offset);
 let prev,quiet=0,lift=0,left=false,returned=false;
 for(let n=0;n<=36*120;n++){
   const t=n/120,cam=show(s,t),p=trail(s.cues,cam.head);
   const q=project(cam,p);
   if(prev){
     const distance=Math.hypot(p.x-prev.x,p.y-prev.y);
     assert.ok(distance>0,'visible ink must keep moving through a long hold');
     if(t>10&&t<=12)quiet+=distance;
     if(t>12&&t<=14)lift+=distance;
   }
   if(t>12&&t<21&&Math.abs(q.x)>248)left=true;
   if(left&&Math.abs(q.x)<130)returned=true;
   prev=p;
 }
 assert.ok(lift>quiet*2,follow+' must accelerate on a tempo lift');
 assert.ok(left&&returned,follow+' can leave and re-enter the shot');
 for(const t of [34.6,13.9,3.7,16.15]){
   const before=show(s,t);
   assert.deepEqual(show(s,t,880,.19),show(compile(),t,880,.19));
   assert.deepEqual(show(s,t),before);
 }
}
console.log('PASS continuous musical clock, acceleration, offscreen travel, return and deterministic replay');

// RC4: intact words, timing and translation across line/3D edits.
const {beatSource,preferences}=require('../flowlyrics.js');
const padded=[{t:0,text:'  I watch the moon  ',translation:'我注视月亮',words:[
 {t:3,d:.9,c0:14,c1:18},{t:0,d:2,c0:2,c1:3}]},
 {t:4,text:'“Hello,” 月亮 🌙',translation:'你好，月亮'},
 {t:6,text:'风吹过长街，灯火慢慢亮起'},
 {t:8,text:'Stay',words:[{c0:0,c1:4,t:9.86,d:.14}]},
 {t:10,text:'Hold on',translation:'等一等'},
 {t:12,text:'Do not let go',translation:'别松开'}];
const raw=structuredClone(padded);
for(const popSpeed of [50,100,200]){
 const opts={follow:'word',popSpeed};
 const ink=plan(padded,'','',14,{...opts,depth:false},beats);
 const space=plan(padded,'','',14,{...opts,lines:false},beats);
 const both=schedule(padded,'','',14,opts,[],beats);
 const stamps=s=>s.cues.map(v=>[v.text,v.t+v.onset,v.phrase.translation]);
 for(const stage of [space,both,both.ink])assert.deepEqual(stamps(ink),stamps(stage));
 assert.equal(space.cues[1].t,2);
 assert.equal(space.cues[3].t,3);
 assert.deepEqual(space.frames[0].overview.group.map(v=>v.text),padded.slice(-5).map(v=>v.text));
 const late=space.cues.find(v=>v.text==='Stay');
 assert.ok(late.main.glyphs[0].fade<.14);
}
assert.deepEqual(padded,raw);
assert.equal(sanitize({intensity:0}).intensity,40);
assert.equal(sanitize({intensity:999}).intensity,160);
assert.equal(preferences({global:{}}).global.intensity,100);
assert.equal(preferences({songs:{s0123456789abcdef:{options:{intensity:145}}}}).songs.s0123456789abcdef.options.intensity,145);
assert.equal(beatSource({cameraBeats:[],beats}),beats);
assert.equal(beatSource({cameraBeats:[],beats:[],kicks:beats}),beats);
assert.equal(beatSource({cameraBeats:change,beats}),change);
assert.equal(beatSource(null),undefined);
const nib=(gain,map=change,gesture='rhythm')=>{
 const s=plan(phrases,'','',36,{depth:false,intensity:gain,gesture},map);
 return present(s,camera(s,13.6),13.6);
};
const light=nib(40),strong=nib(160);
assert.ok(strong.head>light.head);
for(const k of ['x','y','z','u','roll'])assert.equal(light[k],strong[k]);
assert.deepEqual(nib(40,[]),nib(160,[]));
assert.deepEqual(nib(40,beats,'classic'),nib(160,beats,'classic'));
console.log('PASS shared word clock, short fades, profile range, music intensity and batch beat selection');
