const assert=require('node:assert/strict');
const {plan,camera,present,trail,visibleTrail,sanitize}=require('../flowlyrics');
const lines=Array.from({length:25},(_,i)=>({t:i*4,text:'Love'}));
const beats=Array.from({length:200},(_,i)=>({time:i*.5,strength:.9,low:.8,snap:.6}));
const make=(duet,follow='line',map=beats,hearts=true)=>plan(lines,'','',100,{duet,depth:false,follow,hearts},map);
assert.equal(sanitize({}).duet,false);
assert.equal(sanitize({duet:true}).duet,true);
assert.equal(sanitize({duet:false}).hearts,true);
const score=make(true),plain=make(false,'line',beats,false),silent=make(true,'line',[],false);
const independent=plan(lines,'','',100,{depth:false,adaptive:false},[]);
assert.notEqual(visibleTrail(independent.cues,.51).x,trail(independent.cues,.51).x);
const {schedule}=require('../flowlyrics');
const hidden=schedule(lines,'','',100,{depth:false,cut:true},[{time:0,scene:'cut'},{time:4,scene:'lines'}],[]);
assert.deepEqual(visibleTrail(hidden.cues,.51),trail(hidden.cues,.51));
assert.notEqual(visibleTrail(hidden.cues,1.51).x,trail(hidden.cues,1.51).x);
const loops=new Set();
for(let n=0;n<24000;n++){
  const u=n/1000;
  assert.deepEqual(visibleTrail(plain.cues,u),trail(plain.cues,u));
  assert.deepEqual(visibleTrail(silent.cues,u),trail(silent.cues,u));
  const p=visibleTrail(score.cues,u),prev=visibleTrail(score.cues,u-.001);
  assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<3,'continuous ink at '+u);
  if(Math.abs(p.x-trail(score.cues,u).x)>1)loops.add(Math.floor(u));
}
assert.deepEqual([...loops],[0,8,16]);
for(const follow of ['line','word']){
  const a=make(true,follow),b=make(false,follow);
  let last,swaps=0;
  const view=(s,t)=>present(s,camera(s,t),t);
  for(let n=0;n<2400;n++){
    const t=n/40;
    assert.deepEqual(camera(a,t),camera(b,t));
    const now=view(a,t);
    if(last){
      assert.ok(now.head>=last.head&&now.echo>=last.echo,'ink stays forward');
      swaps+=(last.head-last.echo)*(now.head-now.echo)<0;
    }
    last=now;
  }
  assert.ok(swaps>=3,'both pens lead');
  for(const t of [42,7.5,24.6])assert.deepEqual(view(a,t),view(make(true,follow),t));
}
console.log('PASS duet handoff, immutable camera, loop continuity, spacing, fallback and seek');
