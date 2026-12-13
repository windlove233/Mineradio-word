const assert=require('node:assert/strict');
const {validateProfile}=require('../flowlyrics-nvenc.cjs');
assert.equal(validateProfile().fps,120);
assert.equal(validateProfile([1920,1080,60,20,'h264']).codec,'h264');
for(const invalid of [[321,240,30,30,'hevc'],[10000,720,60,20,'hevc'],[1920,1080,0,10,'hevc'],
  [1920,1080,60,1,'h264'],[1280,720,60,20,'other']])assert.throws(()=>validateProfile(invalid));
const {preferences,markers,songKey,schedule,sanitize,plan}=require('../flowlyrics.js');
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
const quartet=['rain','tide','orbit','dunes'];
for(const name of quartet)assert.equal(config.global[name],false);
for(let mask=0;mask<256;mask++){
  const flags=Object.fromEntries(['lines','depth','record','scope',...quartet].map((k,i)=>[k,!!(mask&(1<<i))]));
  const scored=schedule(lines,'','',24,flags);
  const solo=schedule([],'','',65,flags);
  for(const [score,names] of [[scored,['rain','tide']],[solo,['orbit','dunes']]]){
    const shown=new Set();
    for(let t=0;t<score.duration;t++){
      const current=score.at?.(t);
      if(current?.plate)shown.add(current.plate);
      if(current?.mark?.scene&&current.mark.scene!=='auto')assert.equal(flags[current.mark.scene],true);
    }
    assert.deepEqual(shown,new Set(names.filter(k=>flags[k])));
  }
}
const ink=schedule(lines,'','',24,{rain:true,tide:true,orbit:true},[
  {scene:'orbit',time:2},{scene:'dunes',time:4},{scene:'auto',time:9},{scene:'out',time:10}]);
assert.equal(ink.at(5).plate,'orbit');
assert.equal(ink.at(9).plate,'tide');
assert.equal(ink.at(11).plate,'tide');
assert.equal(ink.at(.7).plate,'rain');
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
console.log('PASS preferences, profiles, scene gates, timeline seeking, music response and typography');
