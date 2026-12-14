const assert=require('node:assert/strict');
const {analysePCM,validPulses,wantsAnalysis}=require('../flowlyrics.js');
const rate=12000,pcm=new Float32Array(rate*15);
assert.deepEqual(analysePCM(pcm,rate),[]);
assert.deepEqual(analysePCM(pcm.map((_,i)=>Math.sin(2*Math.PI*440*i/rate)),rate),[]);
const times=[...Array.from({length:10},(_,i)=>.25+i*.5),...Array.from({length:18},(_,i)=>9+i*.32)];
times.forEach((t,i)=>{
  const hz=i%2?3500:80;
  for(let k=0;k<1500;k++)pcm[Math.round(t*rate)+k]=Math.sin(k*2*Math.PI*hz/rate)*Math.exp(-k/180);
});
const pulses=analysePCM(pcm,rate);
assert.equal(pulses.length,times.length);
pulses.forEach((p,i)=>assert.ok(Math.abs(p.time-times[i])<.025));
assert.ok(pulses[0].low>pulses[1].low&&pulses[1].snap>pulses[0].snap);
assert.deepEqual(analysePCM(pcm.map(x=>x*.1),rate).map(p=>p.time),pulses.map(p=>p.time));
assert.ok(validPulses(pulses));
assert.ok(!validPulses([...pulses,pulses[0]]));
assert.ok(!validPulses([{...pulses[0],low:NaN}]));
const opts={adaptive:true,gesture:'rhythm',analysis:'auto'};
const wants=(cfg,beats=[],url='blob:example')=>wantsAnalysis({...opts,...cfg},{},url,beats);
assert.ok(wants({})&&!wants({},pulses)&&wants({analysis:'local'},pulses));
assert.ok(!wants({analysis:'mr'})&&!wants({adaptive:false})&&!wants({gesture:'classic'}));
assert.ok(!wants({},[],'https://example.org/music')&&!wants({},[],{}));
console.log('Local audio timing, bands, silence, validation and source selection passed');
const {plan,camera,present,project,trail}=require('../flowlyrics.js');
const lines=Array.from({length:16},(_,i)=>({t:i*3,text:'Under the moon'}));
const hits=[];
for(let t=0;t<48;){
  hits.push({...pulses[0],time:t});
  t+=t>=24&&t<30?.25:hits.length%2?.5:.25;
}
const build=()=>plan(lines,'','',48,{depth:false,lines:true},hits);
const score=build();
const read=(s,t)=>present(s,camera(s,t),t);
let last,away=0,longest=0,swaps=0;
for(let i=0;i<24*40;i++){
  const t=i/40,c=read(score,t);
  assert.equal(score.rhythm.drive(t).rise,0,'an isolated subdivision must not trigger a tempo change');
  if(last){
    assert.ok(c.head>=last.head&&c.echo>=last.echo);
    if((c.head-c.echo)*(last.head-last.echo)<0)swaps++;
  }
  last=c;
  const outside=[false,true].every(g=>{
    const p=project(c,trail(score.cues,g?c.echo:c.head,g));
    return Math.abs(p.x)>248||Math.abs(p.y)>155;
  });
  away=outside?away+1:0;longest=Math.max(longest,away);
}
assert.ok(longest<80&&swaps>=2,'tips must return and trade leads');
assert.deepEqual(read(score,7.15),read(build(),7.15));
const lift=plan(lines,'','',48,{depth:false,lines:true},Array.from({length:80},(_,i)=>({...pulses[0],time:i<30?i*.5:15+(i-30)*.25})));
assert.ok(lift.rhythm.drive(15).rise>.9,'sustained tempo lift still drives the pens');
console.log('Local onset subdivisions, handoff, burst and seeking passed');
