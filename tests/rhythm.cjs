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
