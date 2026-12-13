const assert=require('node:assert/strict');
const {lyricTime}=require('../flowlyrics.js');
assert.equal(lyricTime(0),0);
assert.equal(lyricTime(5),4.9);
assert.equal(lyricTime(5,.1),5);
const {projectPlane,nearestBeat,frameShot,tipRate,rearLimit,scenes,energy,plan,trail,camera,project}=require('../flowlyrics.js');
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
const {scopeAt,danceBeat,scopeBands,scopeSweep}=require('../flowlyrics.js');
for(let mask=0;mask<16;mask++){
  const [lines,depth,record,scope]=[1,2,4,8].map(bit=>!!(mask&bit));
  const modes={lines,depth,record,scope,translation:false};
  const score=plan([{t:6,text:'A',translation:'甲'},{t:27,text:'B'}],'Song','Artist',48,modes);
  for(const cue of score.cues){
    assert.equal(cue.plain,cue.cover?!scope&&!record:!depth&&!lines);
    if(cue.cover)assert.equal(cue.scope,scope&&(!record||cue.t>6&&cue.t<27));
    else{
      assert.equal(cue.translation,'');
      assert.equal(!!cue.framed,depth&&!lines);
      if(cue.framed)assert.ok(Number.isFinite(frameShot(score,cue.t+.2,496,310).zoom));
    }
  }
  assert.equal(!!scopeAt(plan([],'Solo','',30,modes),5),scope);
  const song=plan(Array.from({length:17},(_,i)=>({t:i*3,text:'line'})),'','',51,modes);
  assert.equal(song.frames.length>0,depth);
  if(depth&&!lines)assert.ok(song.cues.every(v=>v.framed));
}
const {bottomWave,sourceTrace,scopePoint,scopeCamera}=require('../flowlyrics.js');
for(const w of [310,550,1102]){
 for(const direction of [-1,1]){
  for(const entering of [true,false]){
   for(let i=1;i<121;i++){
    const offset=i/60;
    const t=entering?gap.scopes[0].t-1.36+offset:27-offset;
    const part=scopeAt(gap,t);
    const cam=camera(gap,t,w,310);
    const view=scopeCamera(cam,part,w);
    if(offset<.48){
      assert.equal(part.mix,0);
      assert.equal(cam,view);
    }else{
      assert.equal(part.ready,1);
      assert.equal(view.roll,0);
      for(const b of [1,2]){
        const path=sourceTrace(b,gap.cues,view,w,310,null,direction,part.ready);
        const front=path[direction>0?480:0];
        assert.ok(front.x*direction>w/2+70,'pen leaves frame before stock changes');
        assert.equal(front.alpha,0);
      }
    }
   }
  }
 }
}
for(const w of [310,550,1102]){
 const bins=Uint8Array.from({length:1024},(_,i)=>128+48*Math.sin(i*.1));
 const wave=bottomWave(bins,310);
 for(const t of [18.55,26.4]){
  const view=camera(gap,t,w,310);
  for(const b of [0,1,2]){
   const src=sourceTrace(b,gap.cues,view,w,310,bins,1);
   assert.equal(src.length,481);
   if(!b)wave.forEach((p,i)=>assert.ok(Math.hypot(src[i*5].x-p.x,src[i*5].y-p.y)<1e-6));
   else{
    const p=project(view,trail(gap.cues,view.u,b===2));
    assert.equal(src[240].x,p.x);
    assert.equal(src[240].y,p.y);
   }
   for(const [i,p] of src.entries()){
    const at=f=>scopePoint(p,f,w,310,i/480,35);
    const start=at(0),middle=at(.5),end=at(1);
    assert.equal(start.x,p.x);
    assert.equal(start.y,p.y);
    assert.ok(Math.abs(2*middle.x-start.x-end.x)<1e-6);
    assert.ok(Math.abs(2*middle.y-start.y-end.y)<1e-6);
    if(i===0||i===480)assert.ok(Math.abs(end.x)>w/2+30,'scope ends outside crop');
   }
  }
 }
}
assert.deepEqual(gap.scopes,[gap.cues[2]]);
for(const t of [1,16.9,27,41])assert.equal(scopeAt(gap,t),null);
assert.equal(scopeAt(gap,22).mix,1);
assert.ok(scopeAt(gap,26).mix<1);
assert.equal(scopeAt(solo,2).mix,1);
assert.equal(scopeAt(solo,50).mix,1);
assert.equal(danceBeat(undefined,6),10);
assert.equal(danceBeat([1,1.5,2],1.75),1.5);
assert.equal(danceBeat([{time:1},{time:2}],1.5),.5);
const sine=f=>Array.from({length:1024},(_,i)=>128+80*Math.sin(f*i));
for(const [b,f] of [.008,.09,.88].entries()){
 const input=sine(f),bands=scopeBands(input);
 const levels=bands.map((samples,i)=>scopeSweep(samples,i,1).level);
 assert.equal(levels.indexOf(Math.max(...levels)),b);
 for(let i=0;i<input.length;i++)assert.ok(Math.abs(bands.reduce((s,v)=>s+v[i],128)-input[i])<.001);
}
for(const bins of [null,[128],new Uint8Array(1024).fill(128)]){
 scopeBands(bins).forEach((v,i)=>assert.ok(scopeSweep(v,i,0).out.every(x=>x===0)));
}
assert.deepEqual(gap.cues.map(v=>v.text),['Song','Stay','Song','Here','Song']);
assert.ok(gap.cues[1].depart>17,'hold the last syllable until it ends');
assert.ok(gap.cues[2].depart<27,'leave before the next vocal');
assert.ok(gap.cues[1].main.glyphs[2].onset>gap.cues[1].main.glyphs[0].onset);
assert.equal(plan([{t:0,text:'No gap'},{t:9,text:'Still singing'}],'Song','',13).cues.length,2);
assert.equal(plan([{t:0,text:'Stay',words:[{t:0,d:14,c0:0,c1:4}]}],'Song','',16).cues.length,1);
assert.equal(plan([{t:0,text:'Hold',source:'yrc-line',duration:11}],'Song','',15).cues.length,1);
assert.ok(Math.abs(camera(gap,22).u-2)<.1);
for(const ratio of [9/16,1,16/9,32/9]){
 let head=-Infinity,echo=-Infinity;
 for(let frame=0;frame<2700;frame++){
   const c=camera(score,frame/60);
   assert.equal(c.roll,0,'camera stays level');
   assert.ok(c.head>=head&&c.echo>=echo);head=c.head;echo=c.echo;
   const width=310*Math.max(1,ratio);
   const height=310*Math.max(1,1/ratio);
   const rear=rearLimit(score.cues,c,width,height);
   for(const grey of [false,true]){
     const p=project(c,trail(score.cues,rear,grey));
     assert.ok(Math.abs(p.x)>width/2||Math.abs(p.y)>height*.515,'tail outside frame');
   }
   assert.ok(Number.isFinite(project(c,trail(score.cues,head)).y));
 }
}
const sequence=plan(Array.from({length:32},(_,i)=>({t:i*3,text:'Hello',translation:'世界'})),'','',96);
let last,blackFirst=false,greyFirst=false,outside=false,returns=0;
for(let frame=0;frame<96*60;frame++){
 const c=camera(sequence,frame/60);
 assert.equal(c.roll,0);
 assert.ok(Math.abs(c.palette.memory+c.palette.blue+c.palette.paper-1)<1e-8);
 if(last){
   assert.ok(c.head>=last.head&&c.echo>=last.echo);
   assert.ok(Math.abs(c.x-last.x)<12&&Math.abs(c.y-last.y)<12,'no camera cut');
   assert.ok(Math.abs(c.palette.memory-last.palette.memory)<.04,'soft scene blend');
   if(last.u<6&&c.u>=6||last.u<18&&c.u>=18)returns++;
 }
 if(c.head-c.echo>.2)blackFirst=true;
 if(c.echo-c.head>.2)greyFirst=true;
 if(Math.abs(project(c,trail(sequence.cues,c.echo,true)).x)>310)outside=true;
 last=c;
}
assert.ok(blackFirst&&greyFirst&&outside&&returns===2);
assert.ok(scenes(0).paper===1&&scenes(5).memory===1&&scenes(8).blue===1);
for(const index of [6,18]){
 const pivot=camera(sequence,index*3+.5);
 const dir=sequence.cues[index].dir;
 assert.ok((pivot.x-camera(sequence,index*3-1).x)*dir>0);
 assert.ok((camera(sequence,index*3+3).x-pivot.x)*dir<0);
 const before=camera(sequence,index*3-1);
 assert.ok(before.u<index&&before.echo>index&&before.head>index);
}
assert.ok(tipRate(55,5,496,310)>tipRate(302,5,496,310)*5);
assert.ok(tipRate(0,12,496,310)>tipRate(0,210,496,310)*5);
for(const [i,v] of sequence.cues.entries()){
 if(!v.thread)continue;
 const center=v.y+(v.main.height-v.sub.height)*.5;
 for(let j=-100;j<=100;j++){
   const p=trail(sequence.cues,i+j/100);
   if(Math.abs(p.x-v.x)<v.run){
     assert.ok(Math.abs(p.y-center)<3);
     assert.equal(p.z,v.z);
   }
 }
}
assert.equal(nearestBeat([{time:3.02}],3,.03),3.05);
assert.equal(nearestBeat([2.5,4],3),3);
assert.equal(nearestBeat(undefined,3),3);
assert.equal(gap.frames.length,0);
assert.equal(sequence.frames[0].group.length,6);
for(const span of [1.25,1.66,3,4.8]){
 const song=plan(Array.from({length:25},(_,i)=>({t:i*span,text:'Hello',translation:'世界'})),'','',25*span);
 const frame=song.frames[0];
 assert.ok(frame.group.length>=5&&frame.group.length<=8);
 const at=t=>frameShot(song,t,496,310);
 assert.ok(at(frame.start-.34).opacity>.4&&at(frame.start-.34).opacity<.6);
 let focus=0,previous;
 for(let t=frame.start;t<frame.end;t+=1/60){
   const shot=at(t);
   assert.ok(Math.abs(shot.layers.reduce((a,b)=>a+b.weight,0)-1)<1e-6);
   for(const layer of shot.layers){
     const old=previous?.layers.find(a=>a.j===layer.j);
     if(!old)continue;
     assert.ok(Math.hypot(layer.x-old.x,layer.y-old.y)<.55,'only micro movement');
     assert.ok(Math.abs(Math.log(layer.zoom/old.zoom))<.014,'less than 1.4% magnification change per 60 Hz frame');
   }
   focus=Math.max(shot.focus,focus);previous=shot;
 }
 assert.ok(focus>.98);
 const seen=new Set();
 for(const [j,cue] of frame.group.entries()){
   const start=at(cue.t).layers.find(l=>l.j===j);
   const finish=at(cue.t+span*.88).layers.find(l=>l.j===j);
   if(j===frame.group.length-1){
     assert.ok(start.zoom/finish.zoom>1.45,'visible wide reveal');
   }else{
     assert.equal([1,2].includes(start.slot),j%2===0,'vertical then horizontal');
     if(j>=frame.group.length-5)seen.add(start.slot);
     assert.ok(Math.abs(Math.log(finish.zoom/start.zoom))>.12,'visible push and pull');
   }
 }
 assert.equal(seen.size,4);
 for(const cue of frame.group.slice(1)){
   for(const delta of [-.4,-.18,0,.17]){
     const t=cue.t+delta;
     for(const layer of at(t).layers){
       const after=at(t+1/60).layers.find(l=>l.j===layer.j);
       assert.ok(after && after.clock>layer.clock && Math.abs(after.z-layer.z)>1e-5,
         'both views keep moving through the dissolve');
     }
   }
 }
 for(const w of [310,496,1102]){
   const c=frameShot(song,frame.end-span*.02,w,310);
   assert.ok(c.pull>.995);
   assert.ok(c.zoom*606<w&&c.zoom*400<310);
   assert.equal(c.layers[0].slot,4);
   assert.ok(Math.hypot(c.x,c.y)<.1);
 }
}
const dense=plan(Array.from({length:20},(_,i)=>({t:3*i,
 text:'One last light in the distance behind us',translation:'身后远处的最后一盏灯'})),'','',60);
const plates=dense.frames[0].group;
assert.equal(new Set(plates.map(v=>v.plane.z)).size,plates.length);
const original=JSON.stringify(plates.map(v=>v.plane));
const all=plates.slice(-5);
for(const [i,v] of all.entries()){
 const shot=frameShot(dense,v.t+.47,496,310);
 const cam=shot.layers[0];
 const focused=projectPlane(cam,v.plane);
 assert.ok(focused&&focused.blur<1e-8,'focus plane is sharp');
 assert.ok(Math.abs(focused.size-cam.zoom*v.fit)<1e-8);
 const shifted={...cam,x:cam.x+9};
 for(const old of all.slice(0,i)){
   const near=projectPlane(cam,old.plane);
   if(!near)continue;
   const moved=projectPlane(shifted,old.plane);
   assert.ok(Math.abs(near.x-moved.x-9*cam.lens/near.depth)<1e-8);
   assert.ok(near.blur>0);
   if(near.depth<focused.depth)assert.ok(near.x-moved.x>9*focused.k);
   if(old.plane.ends){
     for(const end of old.plane.ends)assert.equal(project(cam,end).k,near.k);
   }
 }
 assert.equal(projectPlane({...cam,z:v.plane.z},v.plane),null);
}
const farShot=frameShot(dense,dense.frames[0].end-1e-7,496,310).layers[0];
for(const v of all){
 const p=projectPlane(farShot,v.plane);
 assert.ok(p.blur<1e-5);
 assert.ok(Math.abs(p.size-v.fit*farShot.zoom)<1e-8);
}
assert.equal(JSON.stringify(plates.map(v=>v.plane)),original);
const clip=plan(Array.from({length:15},(_,i)=>({t:2*i,text:'Across the sky',translation:'划过天空'})),'','',30);
const positions=new Set();
for(const [j,v] of clip.frames[0].group.entries()){
 const cam=frameShot(clip,v.t+.55,496,310).layers[0];
 if(j){
   const p=projectPlane(cam,clip.frames[0].group[j-1].plane);
   if(p)positions.add(Math.sign(p.x)+','+Math.sign(p.y));
 }
}
assert.ok(positions.size>=3,'previous words are not pinned to one corner');
const frozen=trail(score.cues,1.73);
const pose=camera(score,2.6);
camera(score,24);
assert.deepEqual(camera(score,2.6),pose);
assert.deepEqual(trail(score.cues,1.73),frozen);
console.log('PASS: 10800 framing checks, 5760 scene and turn frames, seeks, rear clipping, English, Chinese, translations, word timing, sustained vocals, interludes, perspective, parallax, depth of field and fallback');
