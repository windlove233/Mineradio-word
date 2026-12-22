const assert=require('node:assert/strict');
const {validateProfile}=require('../flowlyrics-nvenc.cjs');
assert.equal(validateProfile().fps,120);
assert.equal(validateProfile([1920,1080,60,20,'h264']).codec,'h264');
for(const [w,h] of [[720,1280],[1080,1920],[1440,2560],[2160,3840]]){
  assert.deepEqual(validateProfile([w,h,120,48,'hevc']),{width:w,height:h,fps:120,rate:48,codec:'hevc'});
}
for(const invalid of [[2160,3842,60,20,'hevc'],[2560,2560,30,30,'hevc'],[719,1280,30,5,'hevc'],[321,240,30,30,'hevc'],[10000,720,60,20,'hevc'],[1920,1080,0,10,'hevc'],
  [1920,1080,60,1,'h264'],[1280,720,60,20,'other']])assert.throws(()=>validateProfile(invalid));
const {preferences,markers,songKey,schedule,sanitize,plan,frameShot}=require('../flowlyrics.js');
const config=preferences({enabled:true,lines:false,delay:150});
assert.equal(config.global.lines,false);
assert.equal(config.global.delay,150);
assert.equal(config.global.depth,true);
assert.equal(config.enabled,true);
assert.equal(sanitize({theme:'constructor',weight:9000}).theme,'origin');
assert.equal(sanitize({theme:'constructor',weight:9000}).weight,800);
assert.throws(()=>preferences({version:3}));
const song={name:'测试',artist:'artist',localKey:'private-path'};
const key=songKey(song);
assert.equal(songKey({...song}),key);
assert.notEqual(songKey({...song,localKey:'different'}),key);
const points=markers([{time:10,scene:'scope'},{time:2,scene:'record'},{time:10,scene:'depth'},
  {time:-1,scene:'plain'},{time:3,scene:'bad'},{time:15,scene:'auto'},{time:18,scene:'out'}]);
assert.deepEqual(points.map(p=>p.scene),['record','depth','auto','out']);
config.songs[key]={points,options:sanitize({theme:'mist'})};
const json=JSON.stringify(config);
assert.ok(!json.includes(song.localKey));
assert.deepEqual(preferences(JSON.parse(json)),config);
const lines=Array.from({length:12},(_,i)=>({t:i*2,text:'Sample '+(i%7)}));
assert.equal(config.global.follow,'line');
const timed=[{t:0,text:'I watch the moon',translation:'我注视月亮',words:[
  {c0:0,c1:1,t:0,d:.9},{c0:2,c1:7,t:1,d:.75},
  {c0:8,c1:11,t:2,d:.25},{c0:12,c1:16,t:2.5,d:1.4}]}];
for(const popSpeed of [50,100,200]){
  const song=plan(timed,'','',4,{follow:'word',popSpeed,reveal:false});
  assert.deepEqual(song.cues.map(v=>v.text),['I','watch','the','moon']);
  assert.deepEqual(song.cues.map(v=>v.t),[0,1,2,2.5]);
  assert.equal(new Set(song.cues.map(v=>v.x)).size,4);
  assert.ok(song.cues.every(v=>v.main.glyphs.every(g=>g.onset===0)));
  assert.ok(song.cues.every(v=>v.phrase.translation===timed[0].translation));
  const migrated=plan(timed,'','',4,{follow:'char',popSpeed});
  assert.deepEqual(migrated.cues.map(v=>v.text),song.cues.map(v=>v.text));
}
const legacy=preferences({global:{follow:'char'},songs:{[key]:{options:{follow:'char'}}}});
assert.equal(legacy.global.follow,'word');
assert.equal(legacy.songs[key].options.follow,'word');
const {camera}=require('../flowlyrics.js');
const shotPlan=plan(timed,'','',4,{follow:'word'});
const positions=shotPlan.cues.map(v=>camera(shotPlan,v.t).x);
assert.ok(positions.every((x,i)=>i===0||x>positions[i-1]));
const seekTo=camera(shotPlan,1.15);
camera(shotPlan,3.8);
assert.deepEqual(camera(shotPlan,1.15),seekTo);
const track3d=plan([...timed,{t:4,text:'下一行'}],'','',7,{follow:'word',lines:false});
assert.deepEqual(track3d.frames[0].group.slice(0,4).map(v=>v.text),['I','watch','the','moon']);
// The five slots are counted in source lines even when the close-up has
// dozens of stops. Verify the projected composition and seek into its dissolve.
for(const follow of ['word'])for(const count of [1,3,5,8]){
  const rows=Array.from({length:count},(_,i)=>({t:3*i,
    text:i===count-1?'And I watch as things play out like':i+' 风吹过长街，灯火慢慢亮起',
    translation:'Translation number '+i}));
  const end=count*3;
  const song=plan(rows,'','',end,{follow,lines:false});
  const frame=song.frames[0],at=t=>frameShot(song,t,496,310,[],0,frame);
  const mid=at(end-2.6);
  assert.ok(mid.resolve>0&&mid.resolve<1);
  const wide=at(end-.24);
  assert.equal(wide.resolve,1);
  assert.deepEqual(wide.group.map(v=>[v.text,v.translation]),rows.slice(-5).map(v=>[v.text,v.translation]));
  assert.equal(new Set(wide.group.map(v=>v.plane.slot)).size,Math.min(5,count));
  const last=wide.group.at(-1);
  assert.equal(last.main.glyphs.map(g=>g.ch).join(''),last.text);
  assert.ok(last.main.glyphs.every(g=>g.onset+g.fade<=last.span));
  for(const v of wide.group){
    const p=require('../flowlyrics.js').projectPlane(wide.layers[0],v.plane);
    assert.ok(p.visibility===1&&p.blur<1e-6);
    assert.ok(Math.abs(p.x)+p.size*v.extent/2<248);
    assert.ok(Math.abs(p.y)+p.size*v.block/2<149);
  }
  assert.deepEqual(at(end-2.6),mid);
  assert.deepEqual(plan(rows,'','',end,{follow,lines:false,translation:false}).frames[0].overview.group.map(v=>v.translation),
    rows.slice(-5).map(()=>''));
}
const roll=plan(lines,'','',24,{follow:'word'});
assert.deepEqual(roll.frames.map(f=>[f.start,f.end]),plan(lines,'','',24).frames.map(f=>[f.start,f.end]));
for(const f of roll.frames){
  assert.ok(f.group.every(v=>Number.isFinite(v.plane.z)));
  for(let t=f.start;t<f.end;t+=.03){
    const shot=frameShot(roll,t,496,310);
    assert.ok(shot.layers.length&&Number.isFinite(shot.x));
    assert.ok(Math.abs(1-shot.layers.reduce((sum,l)=>sum+l.weight,0))<1e-6);
  }
}
assert.equal(config.global.switchSpeed,100);
assert.equal(sanitize({switchSpeed:1}).switchSpeed,50);
assert.equal(sanitize({switchSpeed:250}).switchSpeed,200);
const speeds=[50,100,200].map(switchSpeed=>plan(lines,'','',24,{switchSpeed}));
const [slow,original,fast]=speeds;
assert.ok(slow.cues[0].depart<original.cues[0].depart&&original.cues[0].depart<fast.cues[0].depart);
const blend=s=>frameShot(s,s.frames[0].group[1].t-.2,496,310).layers.at(-1).weight;
assert.ok(blend(slow)>blend(original)&&blend(original)>blend(fast));
for(const score of speeds){
  assert.deepEqual(score.cues.map(v=>[v.t,v.span,v.main.glyphs.map(g=>g.onset)]),
    original.cues.map(v=>[v.t,v.span,v.main.glyphs.map(g=>g.onset)]));
  for(let i=1;i<2400;i++)assert.ok(score.position(i/100)>=score.position((i-1)/100));
}
const studies=['tide','orbit'];
for(const name of studies)assert.equal(config.global[name],false);
for(let mask=0;mask<64;mask++){
  const flags=Object.fromEntries(['lines','depth','record','scope',...studies].map((k,i)=>[k,!!(mask&(1<<i))]));
  const scored=schedule(lines,'','',24,flags);
  const solo=schedule([],'','',65,flags);
  for(const [score,names] of [[scored,['tide']],[solo,['orbit']]]){
    const shown=new Set();
    for(let t=0;t<score.duration;t++){
      const current=score.at?.(t);
      if(current?.plate)shown.add(current.plate);
      if(current?.mark?.scene&&!['auto','plain'].includes(current.mark.scene))assert.equal(flags[current.mark.scene],true);
    }
    assert.deepEqual(shown,new Set(names.filter(k=>flags[k])));
  }
}
const ink=schedule(lines,'','',24,{rain:true,tide:true,orbit:true},[
  {scene:'orbit',time:2},{scene:'dunes',time:4},{scene:'auto',time:9},{scene:'out',time:10}]);
assert.equal(ink.at(5).plate,'orbit');
assert.equal(ink.at(9).plate,'tide');
assert.equal(ink.at(11).plate,'tide');
assert.equal(ink.at(.7).plate,'tide');
assert.deepEqual(markers([{time:1,scene:'rain'},{time:2,scene:'dunes'}]),[]);
const lyrics=n=>Array.from({length:n},(_,i)=>({t:i*2,text:'Moon '+i}));
const mixed={lines:true,depth:true,tide:true,orbit:true,scope:true,record:true};
const concert=schedule(lyrics(15),'','',44,mixed);
const group=concert.frames[0];
assert.equal(group.group.length,8);
for(let t=group.start;t<group.end;t+=.025)
  assert.equal(concert.at(t+.1,t).frame,group);
assert.equal(concert.at(group.end+.1,group.end).plate,'orbit');
assert.equal(concert.at(group.end-.01).frame,group);
// The last five lines must stay sharp while the dolly continues across the cut.
function checkExit(score,frame){
  const at=t=>frameShot(score,t,496,310,[],-.1,frame).layers.at(-1);
  const revisit=at(frame.end+.35);
  let prev=at(frame.end-.5);
  for(let i=-59;i<=132;i++){
    const cam=at(frame.end+i/120);
    assert.equal(cam.slot,4);
    assert.equal(cam.pull,1);
    assert.ok(cam.z<prev.z&&cam.zoom<prev.zoom,'camera stalled at '+i);
    assert.ok(Math.abs(prev.z-cam.z)<.25,'camera jumped at '+i);
    prev=cam;
  }
  assert.deepEqual(at(frame.end+.35),revisit);
}
checkExit(concert,group);
const directed=schedule(lyrics(15),'','',44,mixed,[{time:0,scene:'depth'}]);
const first=directed.at(1).frame;
checkExit(directed.at(1).score,first);
assert.notEqual(directed.at(first.end).frame,first);
assert.equal(directed.at(first.end).mark.time,first.end);
for(let n=9;n<70;n++){
  const show=schedule(lyrics(n),'','',2*n,mixed);
  for(const f of show.frames){
    assert.ok(f.group.length<=8&&f.group.every(v=>Number.isFinite(v.plane.z)));
    assert.equal(show.at(f.start).frame,f);
    assert.equal(show.at(f.end-.001).frame,f);
    const after=show.at(f.end);
    if(f.end<show.duration&&after.mark.scene==='lines')
      assert.equal(show.at(f.end+6.99).mark.scene,'lines');
  }
}
const songScore=schedule(lines,'Song','Artist',24,sanitize({}),points);
assert.equal(songScore.at(1).score,songScore);
assert.equal(songScore.at(10).score.frames[0].start,0);
assert.equal(songScore.at(4).score.cues[0].solo,true);
assert.equal(songScore.at(4).score.cues[0].scope,false);
assert.equal(songScore.at(15).score,songScore);
assert.equal(songScore.at(20).mark.scene,'out');
assert.equal(songScore.at(4).score,songScore.at(3).score);
assert.equal(schedule(lines,'','',24,sanitize({depth:false}),points).at(10).mark.scene,'record');
const beats=Array.from({length:48},(_,i)=>({time:i/2,strength:i<22?.1:.95,impact:i<22?.1:.9,low:.7}));
const dynamic=plan(lines,'','',24,{},beats),fixed=plan(lines,'','',24,{adaptive:false},beats);
assert.ok(dynamic.cues[8].motion>dynamic.cues[1].motion);
assert.equal(fixed.cues[8].motion,fixed.cues[1].motion);
assert.ok(plan(lines,'','',24,{reveal:false}).cues.every(v=>v.main.glyphs.every(g=>g.onset===0)));
const {wordLife,sceneScope,trail}=require('../flowlyrics.js');
const bilingual=plan([{t:0,text:'  “Hello,” hello!  月亮 🌙  ',translation:'第一句',words:[
  {c0:3,c1:8,t:.3,d:.6},{c0:11,c1:16,t:1,d:.8},{c0:19,c1:20,t:2,d:.25},
  {c0:20,c1:21,t:2.25,d:.25},{c0:22,c1:24,t:2.5,d:.5}]},
  {t:3,text:"Can't stop",translation:'第二句',words:[{c0:0,c1:5,t:3,d:.12}]}],'','',5,{follow:'word',depth:false});
assert.deepEqual(bilingual.cues.map(v=>v.text),['“Hello,”','hello!','月亮','🌙',"Can't",'stop']);
assert.deepEqual(bilingual.cues.slice(0,5).map(v=>v.t+v.onset),[.3,1,2,2.5,3]);
assert.ok(bilingual.cues.at(-1).t>3.8);
for(const v of bilingual.cues)assert.equal(v.phrase.translation,v.t<3?'第一句':'第二句');
assert.equal(wordLife(bilingual.cues[3],2.7),1);
assert.equal(wordLife(bilingual.cues[3],3),0);
const stress=Array.from({length:20},(_,i)=>({t:i*2,text:i%2?'I watch the moon':'风吹过长街，灯火慢慢亮起'}));
const music=Array.from({length:80},(_,i)=>i*.5);
const run=plan(stress,'','',40,{follow:'word',depth:false},music);
let prior,velocity;
for(let n=0;n<4800;n++){
  const t=n/120,cam=camera(run,t);
  assert.ok(cam.head>cam.echo&&cam.echo>cam.u&&cam.roll===0);
  if(prior){
    assert.ok(cam.head>=prior.head&&cam.echo>=prior.echo);
    const dx=cam.x-prior.x;
    assert.ok(dx>=0&&dx<2);
    if(velocity!=null)assert.ok(Math.abs(dx-velocity)<.025);
    velocity=dx;
  }
  prior=cam;
}
const steady=plan(Array.from({length:10},(_,i)=>({t:i,text:'Moon'})),'','',10,{follow:'word',depth:false},music);
const pen=(t,k)=>trail(steady.cues,camera(steady,t,496,310,-.1)[k],k==='echo').x;
for(const k of ['head','echo']){
  const speed=t=>pen(t+.01,k)-pen(t-.01,k);
  assert.ok(speed(3.9)>speed(4.15)*1.5);
}
for(const follow of ['line','word']){
  for(const count of [15,20]){
    const show=schedule([...stress.slice(0,count),{t:count*2+15,text:'Hello again'}],'','',count*2+19,{follow});
    const cue=show.scopes[0],end=cue.t+cue.span;
    const ink=show.ink||show;
    const f=t=>sceneScope(ink,t,show.at(t).part)?.mix??0;
    if(follow==='word'){
      assert.ok(ink.rail);
      assert.ok(show.frames.every(frame=>frame.group.every(v=>!v.rail)));
      assert.deepEqual(ink.scopes.map(v=>v.t),show.scopes.map(v=>v.t));
    }
    assert.ok(show.frames.length);
    if(count===20){
      assert.equal(f(cue.t-1),0);
      assert.ok(f(cue.t-.1)>0&&f(cue.t+.1)<1);
      assert.ok(Math.abs(f(cue.t-.001)-f(cue.t+.001))<.003);
    }else{
      assert.ok(show.at(cue.t-.01).frame);
      assert.equal(f(cue.t),1);
    }
    assert.equal(f(end-3),1);
    assert.ok(f(end-1)>0&&f(end-1)<1);
    assert.equal(f(end-.01),0);
  }
}
console.log('PASS preferences, profiles, scene gates, timeline seeking, music response and typography');
const colorPoints=[{time:0,scene:'cut'}];
const colorOptions={cut:true,lines:true,depth:false};
const paletteTest=schedule(timed,'','',6,colorOptions,colorPoints,[1.2,1.25,1.8,2.4]);
assert.equal(sanitize({}).cut,false);
assert.equal(paletteTest.at(1).plate,'cut');
assert.equal(paletteTest.colorClock(1.19,1.19,0).index,-1);
assert.equal(paletteTest.colorClock(1.2,1.2,0).index,0);
assert.equal(paletteTest.colorClock(1.26,1.26,0).index,0);
assert.ok(paletteTest.colorClock(2.5,2.5,0).index>=2);
assert.equal(paletteTest.colorClock(1.2,1.2,0).index,0);
const colorWords=schedule(timed,'','',6,{...colorOptions,follow:'word'},colorPoints,[1.2,1.7]);
assert.equal(colorWords.colorClock(1,1,0).first,1);
assert.equal(colorWords.colorClock(1.1,1,0).first,1.1);
// Drum hits cannot recolor a held word. Missing drums cannot turn into words.
assert.equal(colorWords.colorClock(1.75,1.75,0).index,0);
assert.equal(colorWords.colorClock(2,2,0).index,1);
const noDrums=schedule(timed,'','',6,colorOptions,colorPoints,[]);
assert.equal(noDrums.colorClock(5,5,0).first,Infinity);
assert.equal(noDrums.colorClock(5,5,0).index,-1);
const drums=schedule(timed,'','',6,colorOptions,colorPoints,[1,1.5,2,3],[1.7,3.8]);
assert.equal(drums.colorClock(1.6,1.6,0).index,-1);
assert.equal(drums.colorClock(3.6,3.6,0).index,0);
assert.equal(drums.colorClock(3.8,3.6,0).index,1);
const fastWords=schedule([{t:0,text:'I see you',words:[
  {t:0,c0:0,c1:1,d:1},{t:1,c0:2,c1:5,d:.2},{t:1.2,c0:6,c1:9,d:1}
]}],'','',3,{...colorOptions,follow:'word'},colorPoints,[],[1.5]);
const before=fastWords.colorClock(1.19,1.19,0),after=fastWords.colorClock(1.2,1.2,0);
assert.equal(after.index,before.index+1);
assert.notEqual(after.color,before.color);
assert.equal(after.color%2,before.color%2);
assert.deepEqual(fastWords.colorClock(1.9,1.9,0),after);
const colorAuto=schedule(lines,'','',24,colorOptions,[],[]);
assert.equal(colorAuto.at(0).mark.scene,'lines');
assert.equal(colorAuto.at(5).plate,'cut');
assert.equal(colorAuto.at(12).mark.scene,'lines');
assert.equal(schedule([], '', '', 20,colorOptions,[],[]).at(2).plate,undefined);
assert.equal(schedule(lines,'','',24,{...colorOptions,cut:false},colorPoints,[]).at,undefined);
console.log('PASS color timing, offset, grouped onsets, scene gates and line return');
