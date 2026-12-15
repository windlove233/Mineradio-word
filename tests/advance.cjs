const assert=require('node:assert/strict');
const {plan,present,camera,inkHandoff,inkDistance,visibleTrail,project}=require('../flowlyrics');
const values=[0,.03,3,5.2,5.2,5.5,8,9];
for(let k=0;k<values.length-2;k++){
 const at=f=>inkDistance(values,k,f);
 let last=at(0);
 assert.equal(last,values[k]);
 for(let j=1;j<=120;j++){
  const v=at(j/120);
  assert.ok(v>=last-1e-12&&v<=values[k+1]+1e-12);
  last=v;
 }
 if(k){
  const left=inkDistance(values,k-1,1-1e-6);
  assert.ok(Math.abs(at(1e-6)-2*at(0)+left)<1e-10,'shared speed');
 }
}
const lines=Array.from({length:30},(_,i)=>({t:i*2,text:'The light in your eyes'}));
const map=Array.from({length:140},(_,i)=>({time:i*.4,strength:.85,low:.58}));
for(const follow of ['word','line'])for(const beats of [map,[]]){
 const build=()=>plan(lines,'','',60,{follow,depth:false,chase:true},beats);
 const score=build(),offset=-.1,start=16;
 const paths=[false,true].map(g=>visibleTrail(score.cues,8.31,g));
 for(const exit of [true,false])for(const hz of [30,60,120]){
  const w=hz===30?350:551,h=310,span=exit?.78:1.1;
  const sample=(s,age)=>{
   const t=start+age;
   const cam=present(s,camera(s,t,w,h,offset),t,null,w,h,offset);
   const view=inkHandoff(s,cam,{start,age,span,exit,offset},w,h);
   for(const key of ['u','x','y','z','focusU'])assert.equal(view[key],cam[key]);
   for(const key of ['head','echo']){
    if(age>=span)assert.equal(view[key],cam[key]);
    else assert.ok(exit?view[key]>=cam[key]-1e-8:view[key]<=cam[key]+1e-8);
   }
   return view;
  };
  let last=sample(score,0);
  if(!exit)for(const [j,key] of ['head','echo'].entries()){
   const p=project(last,visibleTrail(score.cues,last[key],!!j));
   assert.ok(Math.abs(p.x)>w*.5||Math.abs(p.y)>h*.515,'start outside actual camera');
  }
  for(let n=1;n/hz<span;n++){
   const now=sample(score,n/hz);
   for(const key of ['head','echo'])assert.ok(now[key]>=last[key]-1e-8,'no retreat '+key+' '+follow+' '+n/hz);
   last=now;
  }
  const fresh=build();
  for(const age of [.49,.13,.62,.13,span])assert.deepEqual(sample(score,age),sample(fresh,age));
  if(!exit){
   for(const key of ['head','echo']){
    assert.ok(Math.abs(sample(score,span-1e-6)[key]-sample(score,span)[key])<.001);
   }
  }
 }
 assert.deepEqual(paths,[false,true].map(g=>visibleTrail(score.cues,8.31,g)));
}
console.log('PASS monotone music interpolation, exit and re-entry, 30/60/120 Hz, replay, no-beat fallback');

const {inkWaves}=require('../flowlyrics');
const cluster=[{time:1,strength:.28},{time:2,strength:.45},
 {time:2.08,strength:.93,low:1,snap:.72},{time:3.5,strength:.4}];
const compile=options=>plan(lines,'','',60,{depth:false,duet:true,...options},cluster);
const score=compile({});
const waves=(at,grey=false,s=score)=>inkWaves(s,at,at,grey);
assert.deepEqual(score.rhythm.accents.map(p=>p.t),[1,2.08,3.5]);
const light=waves(1.22)[0],strong=waves(2.30)[0];
assert.ok(strong.weight>light.weight*2&&strong.reach>light.reach&&strong.split>0);
assert.deepEqual(waves(2.15,true),[]);
assert.ok(waves(2.3,true)[0].travel<strong.travel,'grey response trails the downbeat');
assert.equal(waves(2.3,false,compile({duet:false}))[0].split,0);
for(const opts of [{adaptive:false},{gesture:'classic'}])assert.deepEqual(waves(2.3,false,compile(opts)),[]);
assert.ok(waves(2.3,false,compile({intensity:160}))[0].weight>strong.weight);
for(const hz of [30,60,120]){
 let previous=-Infinity;
 for(let i=0;i<hz*.5;i++){
  const at=2.08+i/hz;
  const [wave]=waves(at);
  assert.ok(wave.travel>previous&&wave.anchor===strong.anchor,'fixed origin and forward pressure');
  previous=wave.travel;
 }
}
const held=plan([{t:0,text:'O moon',words:[{t:0,d:.5,c0:0,c1:1},{t:.5,d:3,c0:2,c1:6}]},
 {t:4,text:'I remember'}],'','',8,{depth:false},cluster);
assert.ok(waves(2,false,held).at(-1).reach>165);
assert.ok(waves(3.45,false,held).at(-1).alpha<.01);
assert.deepEqual(waves(2.30,false,compile({})),waves(2.30));
console.log('PASS beat selection, delayed response, sustained word, duet gating and pressure replay');
