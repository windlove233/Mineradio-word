const assert=require('node:assert/strict');
const {energy,plan,trail,camera,project}=require('../flowlyrics.js');
const rows=[.24,1.43,2,3,4.2,4.32,9,17,25,40].map((t,i)=>({t,text:i%2?'天色很美':'A quiet evening',translation:'译文'}));
rows[0].words=[{t:.24,d:.88,c0:0,c1:1}];
const score=plan(rows,'Song','Artist',45);
assert.equal(score.cues[0].main.glyphs[0].hold,.88);
assert.equal(plan([], 'Instrumental','Artist',32).cues[0].text,'Instrumental');
assert.equal(plan([{t:0,text:'a'},{t:0,text:'b'}]).cues[0].translation,'b');
assert.equal(plan([{t:0,text:'Only',fallback:true}],'Title').cues[0].text,'Title');
assert.equal(plan([{t:12,text:'Start'}],'Intro').cues[0].cover,true);
const solo=plan([{t:0,text:'纯音乐，请欣赏'}],'Music','Artist',240);
assert.ok(solo.cues[0].solo&&solo.cues[0].progressTime===240);
assert.ok(plan([],'Music','',240).cues[0].solo);
assert.equal(energy(null),0);
assert.equal(energy([128,128]),0);
assert.ok(energy([98,158])>energy([118,138]));
const gap=plan([{t:6,text:'Stay',words:[{t:6,d:11,c0:0,c1:4}]},{t:27,text:'Here'}],'Song','Artist',48);
assert.deepEqual(gap.cues.map(v=>v.text),['Song','Stay','Song','Here','Song']);
assert.ok(gap.cues[1].depart>17,'hold the last syllable until it ends');
assert.ok(gap.cues[2].depart<27,'leave before the next vocal');
assert.ok(gap.cues[1].main.glyphs[2].onset>gap.cues[1].main.glyphs[0].onset);
assert.equal(plan([{t:0,text:'No gap'},{t:9,text:'Still singing'}],'Song','',13).cues.length,2);
assert.equal(plan([{t:0,text:'Stay',words:[{t:0,d:14,c0:0,c1:4}]}],'Song','',16).cues.length,1);
assert.equal(plan([{t:0,text:'Hold',source:'yrc-line',duration:11}],'Song','',15).cues.length,1);
assert.ok(Math.abs(camera(gap,22).u-2)<.1);
for(const ratio of [9/16,1,16/9,32/9]){
 let head=-Infinity;
 for(let frame=0;frame<2700;frame++){
   const c=camera(score,frame/60);
   assert.equal(c.roll,0,'camera stays level');
   assert.ok(c.head>=head);head=c.head;
   const width=310*Math.max(1,ratio);
   const rear=project(c,trail(score.cues,Math.floor((c.u-(width+220)/258)*96)/96));
   assert.ok(rear.x*Math.cos(c.roll)-rear.y*Math.sin(c.roll)<-width/2);
   assert.ok(Number.isFinite(project(c,trail(score.cues,head)).y));
 }
}
const frozen=trail(score.cues,1.73);
const pose=camera(score,2.6);
camera(score,24);
assert.deepEqual(camera(score,2.6),pose);
assert.deepEqual(trail(score.cues,1.73),frozen);
console.log('PASS: 10800 camera frames, seeks, rear clipping, English, Chinese, translations, word timing, sustained vocals, interludes and fallback');
