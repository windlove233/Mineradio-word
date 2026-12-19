const assert=require('node:assert/strict');
(async()=>{
  const {readProgram,writeProgram}=await import('../src/core/program.mjs');
  const {parseLrc,place,segment,clock}=await import('../studio/timeline.mjs');
  const {groups,sceneDefaults,scenes}=await import('../src/scenes/catalog.mjs');
  const {defaults}=await import('../src/core/preferences.mjs');
  assert.deepEqual(parseLrc('[offset:+50]\n[00:02.1][00:00.10]Moon\n[00:00.100]月亮'),
    [{t:.05,text:'Moon',translation:'月亮'},{t:2.05,text:'Moon'}]);
  assert.throws(()=>parseLrc('untimed'));
  assert.equal(clock(59.999),'01:00.00');
  for(const name of [...groups.verse,...groups.rest]){
    assert.equal(defaults[name],sceneDefaults[name]);
    assert.equal(typeof scenes[name].enabled,'boolean');
  }
  const points=place(place([],'lines',2,4),'depth',2,4);
  assert.deepEqual(points,[{time:2,scene:'depth'}]);
  assert.equal(segment(points,1,4).scene,'auto');
  assert.equal(segment(points,2,4).scene,'depth');
  assert.equal(place(points,'plain',4,4)[1].time,3.99);
  const local={gpu:true,analysis:'mr',performance:'high'};
  const json=writeProgram({...local,camera:135},points);
  const show=JSON.parse(json);
  for(const key of Object.keys(local))assert.ok(!Object.hasOwn(show.options,key));
  const result=readProgram(json,local,4);
  assert.deepEqual(result.options,{...defaults,...local,camera:135});
  assert.equal(writeProgram(result.options,result.points),json);
  for(const input of ['invalid','{}',JSON.stringify({version:2,global:defaults}),
    JSON.stringify({...show,points:points.concat(points)}),
    JSON.stringify({...show,points:[{time:1,scene:'unknown'}]}),
    JSON.stringify({...show,options:{camera:999}})])
    assert.throws(()=>readProgram(input));
  assert.throws(()=>readProgram(json,local,2));
  console.log('PASS bilingual LRC, scene defaults, timeline bounds and portable show round trip');
})().catch(e=>{console.error(e);process.exitCode=1});
