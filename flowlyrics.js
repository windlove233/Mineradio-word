// SPDX-License-Identifier: GPL-3.0-only
// FlowLyrics for Mineradio 2.2.0. World units are independent of display pixels.
(function () {
  'use strict';
  const clamp = (x, lo=0, hi=1) => Math.min(hi, Math.max(lo,x));
  const smooth = x => (x=clamp(x), x*x*(3-2*x));
  const mix = (a,b,p) => a+(b-a)*p;
  const {sin, cos, floor} = Math;
  const codepoints = s => Array.from(String(s || ''));
  const graphemes = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;
  const chars = s => graphemes ? Array.from(graphemes.segment(s),g=>g.segment) : codepoints(s);
  const faces=['"Times New Roman","SimSun",serif','"Microsoft YaHei","DengXian",sans-serif'];
  const paperFaces=['"Courier New","DengXian Light",monospace','"DengXian Light","Microsoft YaHei",sans-serif'];
  const memoryFaces=['"Segoe UI Light","DengXian Light",sans-serif',paperFaces[1]];
  const workerMode=typeof document==='undefined'&&typeof self!=='undefined'&&typeof self.postMessage==='function';
  const newSurface=()=>workerMode?new OffscreenCanvas(1,1):document.createElement('canvas');
  const metrics=workerMode||typeof document!=='undefined'?newSurface().getContext('2d'):null;
  const unit = ch => /[^\x00-\xff]/.test(ch) ? 1 : .596;
  function layout(text, native, start, span, translation=false,style=faces,modes=defaults) {
    const letters=chars(text);
    if(metrics)metrics.font=modes.weight+' 100px '+style[+translation];
    const widths=letters.map(ch=>{
      const advance=metrics ? metrics.measureText(ch).width/100||unit(ch) : unit(ch);
      return Math.max(.04,advance*(/\s/.test(ch)?.86:unit(ch)===1?.955:.975)+modes.spacing/100);
    });

    const width=widths.reduce((a,b)=>a+b,0);
    const rows=Math.min(5,Math.max(1,Math.ceil(width*(translation?11:15)*modes.size/23800)));
    const rowSize=Math.min((style===paperFaces?(translation?13:18):style===memoryFaces?(translation?14:20):(translation?15:22))*modes.size/100,238*rows/Math.max(1,width));
    let pos=0, index=0;
    const groups=[[]];
    let edge=width/rows;
    for(let j=0;j<letters.length;j++) {
      const w=widths[j], word=native.find(v=>index>=v.c0 && index<v.c1);
      const progress=pos/Math.max(1,width);
      const within=word?(index-word.c0)/(word.c1-word.c0):0;
      const onset=word ? clamp(word.t-start+within*Math.min(.32,(word.d||0)*.48),0,span*.94)
        : progress*Math.min(1.28,span*.38);
      const hold=word ? Math.min(Number(word.d)||0,span-onset) : 0;
      // Prefer a nearby word boundary. Allow long unbroken strings to wrap.
      if(groups.length<rows && groups.at(-1).length &&
        (pos+w/2>=edge+2 || (pos>=edge-2 && !/[a-z0-9']/i.test(letters[j-1]+letters[j]) ) ||
         (pos>=edge-2 && /\s/.test(letters[j-1])))){
        groups.push([]);edge=pos+(width-pos)/(rows-groups.length+1);
      }
      groups.at(-1).push({ch:letters[j],w,onset:modes.reveal?onset:0,hold,progress});
      pos+=w;
      index+=letters[j].length;
    }
    groups.forEach((row,r)=>{
      const length=row.reduce((a,v)=>a+v.w,0);
      const font=Math.min(rowSize,238/Math.max(1,length));
      let x=-length*font/2;
      for(const v of row) {
        v.x=x+v.w*font/2;
        v.y=r*rowSize*1.09;
        v.font=font;
        x+=v.w*font;
      }
    });
    return {glyphs:groups.flat(), height:rowSize*1.09*groups.length};
  }
  const defaults={lines:true,depth:true,record:true,scope:true,tide:false,orbit:false,cut:false,translation:true,delay:100,
    theme:'origin',font:'auto',weight:400,size:100,spacing:0,reveal:true,switchSpeed:100,follow:'line',popSpeed:100,camera:100,
    dissolve:100,frequency:24,adaptive:true,duet:false,mood:"auto",symbols:true,hearts:true,chase:false,analysis:'auto',gesture:'rhythm',intensity:100,grain:100,light:100,performance:'balanced',gpu:false};
  const choices={
    mood:{auto:'自动 · 随歌曲',blue:'忧郁',tender:'浪漫',bright:'欢快',bold:'激昂',airy:'空灵'},
    analysis:{auto:'自动 · MR 优先',local:'本地文件优先',mr:'仅 MR'},
    gesture:{rhythm:'律动 · 1.2',classic:'经典 · 1.1'},
    follow:{line:'整句 · 原版',word:'逐词跟随'},
    theme:{origin:'初始',paper:'纸白',memory:'回忆',cinema:'胶片',midnight:'午夜',mist:'雾'},
    font:{auto:'场景字体',sans:'黑体',serif:'宋体',mono:'等宽'},
    performance:{eco:'节能 · 1080p30',balanced:'均衡 · 1080p60',high:'高画质 · 1440p120',ultra:'极致 · 2160p60'}
  };
  const ranges={delay:[-1000,1000,50],switchSpeed:[50,200,5],weight:[300,800,100],size:[70,135,5],spacing:[-5,25,1],
    popSpeed:[50,200,5],intensity:[40,160,5],camera:[0,150,5],dissolve:[0,150,5],frequency:[8,40,2],grain:[0,150,5],light:[0,150,5]};
  const sceneNames={auto:'自动',lines:'线条歌词',depth:'3D 歌词',tide:'归潮',cut:'跳色',record:'黑胶唱片',scope:'示波器',orbit:'星仪',plain:'纯白',out:'淡出'};
  const versePrints=['tide','cut'],restPrints=['orbit'];
  function sanitize(input){
    const result={...defaults};
    for(const key of Object.keys(defaults)){
      const value=key==='follow'&&input?.follow==='char'?'word':input?.[key];
      if(ranges[key]){
        if(Number.isFinite(value))result[key]=clamp(Math.round(value),...ranges[key]);
      }else if(choices[key]){
        if(typeof value==='string'&&Object.hasOwn(choices[key],value))result[key]=value;
      }else if(typeof value==='boolean')result[key]=value;
    }
    return result;
  }
  function markers(rows){
    const points=new Map();
    if(Array.isArray(rows))for(const row of rows.slice(0,500)){
      if(Number.isFinite(row?.time)&&row.time>=0&&row.time<86400&&
         typeof row.scene==='string'&&Object.hasOwn(sceneNames,row.scene))
        points.set(Math.round(row.time*100)/100,row.scene);
    }
    return Array.from(points,([time,scene])=>({time,scene})).sort((a,b)=>a.time-b.time);
  }
  function preferences(data){
    if(data?.version!=null&&![1,2].includes(data.version))throw Error('不支持此版本的配置');
    const songs=Object.create(null);
    for(const [key,v] of Object.entries(data?.songs||{})){
      if(!/^s[0-9a-f]{16}$/.test(key)||!v)continue;
      songs[key]={options:v.options?sanitize(v.options):null,points:markers(v.points)};
    }
    return {version:2,enabled:data?.enabled===true,global:sanitize(data?.global||data),songs};
  }
  // Do not copy local paths, titles or provider IDs into exported profiles.
  function songKey(song){
    if(!song)return '';
    const id=globalThis.beatMapSongKey?.(song)||JSON.stringify([song.localKey,song.id,song.name||song.title,song.artist,song.duration]);
    let hash=14695981039346656037n;
    for(let i=0;i<id.length;i++)hash=BigInt.asUintN(64,(hash^BigInt(id.charCodeAt(i)))*1099511628211n);
    return 's'+hash.toString(16).padStart(16,'0');
  }
  // One timeline for the full composition. Never interrupt a depth group
  // or put a sliver of another scene between its wide shot and the break.
  function plates(score,beats){
    const {modes:m,cues,frames}=score,events=[];
    if(!m.cut&&!m.tide&&!m.orbit&&!frames.length)return events;
    const rest=['orbit','scope','record'].filter(k=>m[k]);
    const byFirst=new Map(frames.map(f=>[f.group[0],f]));
    let verse=0,pause=0;
    function add(time,scene,frame){
      events.push({time:events.length?time:0,scene,frame});
    }
    for(let i=0;i<cues.length;){
      const v=cues[i],frame=byFirst.get(v);
      if(v.cover){
        if(!m.orbit)add(v.t,v.scope?'scope':m.record?'record':'plain');
        else{
          let at=v.t;
          add(at,rest[pause++%rest.length]);
          while(rest.length>1&&at+25<=v.t+v.span){
            const beat=nearestBeat(beats,at+14);
            at=beat>=at+13&&beat<=at+15?beat:at+14;
            add(at,rest[pause++%rest.length]);
          }
        }
        i++;
      }else if(frame){
        const coast=m.tide&&!m.lines&&verse++%2===0;
        add(v.t,coast?'tide':'depth',coast?null:frame);
        i+=frame.group.length;
      }else{
        let end=i+1;
        while(end<cues.length&&!cues[end].cover&&!cues[end].framed)end++;
        const until=cues[end-1].t+cues[end-1].span;
        do{
          const coast=m.tide&&(!m.lines||verse++%2===0);
          const start=cues[i].t;
          add(start,coast?'tide':m.lines?'lines':'plain');
          if(!m.tide||!m.lines){i=end;break;}
          do{i++;}while(i<end&&((cues[i].unit&&cues[i].line===cues[i-1].line)||cues[i].t-start<14||until-cues[i].t<10));
        }while(i<end);
      }
    }
    if(m.cut){
      // Keep whole phrases, depth groups and instrumental transitions intact.
      const inserts=[];
      for(const [i,event] of events.entries()){
        if(event.scene==='plain'&&!m.lines&&!(cues.findLast(c=>c.t<=event.time)||cues[0]).cover){
          event.scene='cut';continue;
        }
        if(event.scene!=='lines'&&event.scene!=='tide')continue;
        const end=events[i+1]?.time??score.duration;
        const rows=cues.filter((c,j)=>!c.cover&&c.t>=event.time&&c.t<end&&(!c.unit||c.line!==cues[j-1]?.line));
        let cursor=rows[0]?.t;
        while(cursor<end-9){
          const first=rows.find(c=>c.t>=cursor+4);
          if(!first||end-first.t<5)break;
          const back=rows.find(c=>c.t>=first.t+6);
          if((!back||end-back.t<4)&&events[i+1]?.scene==='scope')break;
          inserts.push({time:first.t,scene:'cut'});
          if(!back||end-back.t<4)break;
          inserts.push({time:back.t,scene:event.scene});
          cursor=back.t+9;
        }
      }
      events.push(...inserts);events.sort((a,b)=>a.time-b.time);
    }
    for(const [i,event] of events.entries()){
      const before=events[i-1],after=events[i+1];
      event.fromLines=event.scene==='scope'&&before?.scene==='lines';
      event.toLines=event.scene==='scope'&&after?.scene==='lines';
      event.toScope=event.scene==='lines'&&after?.scene==='scope';
      event.fromScope=event.scene==='lines'&&before?.scene==='scope';
    }
    return events;
  }
  // Beats use audio time. Word attacks follow the calibrated lyric clock.
  function colorClock(score,beats,kicks){
    const word=score.modes.follow==='word';
    const events=word?score.cues.filter(c=>c.unit&&!c.cover).map(c=>c.t+(c.onset||0)):
      !score.modes.adaptive?[]:kicks?.length?kicks:
      beats.filter(b=>b?.onset?b.impact>=.42&&(b.low>=.55||b.snap>=.48):
        typeof b==='number'||(b?.low??0)>=.55||(b?.impact??b?.strength??1)>=.52).map(b=>b?.time??b);
    const times=[...new Set(events.filter(Number.isFinite))].sort((a,b)=>a-b);
    let lastOffset,lastStart,keys,colors;
    return (raw,t,start)=>{
      const offset=word?Math.round((t-raw)*1000)/1000:0;
      start=Math.round(start*1e6)/1e6;
      if(offset!==lastOffset||lastStart!==start){
        lastStart=start;lastOffset=offset;
        const time=start+(score.modes.lines?.78:0);
        keys=[];colors=[];
        let contrast=-Infinity;
        for(const event of times){
          const x=event-offset;
          if(x<time-1e-7)continue;
          const dense=x-contrast<.42-1e-7;
          if(dense&&!word)continue;
          // Each word gets a different hue. Keep the same luminance family
          // between closely spaced words instead of flashing dark/light.
          colors.push(colors.length?(colors.at(-1)+(dense?2:1))%8:0);
          if(!dense)contrast=x;
          keys.push(event);
        }
      }
      const index=keys.findLastIndex(x=>x<=(word?t:raw));
      return {first:(keys[0]??Infinity)-offset,index,color:colors[index]};
    };
  }
  function schedule(lines,title,artist,duration,options,points=[],beats=[],kicks){
    const saved=new Map(),base=plan(lines,title,artist,duration,options,beats);
    const list=markers(points).filter(p=>base.modes[p.scene]!==false);
    const automatic=plates(base,beats);
    if(base.modes.cut)base.colorClock=colorClock(base,beats,kicks);
    if(base.modes.lines&&base.modes.depth&&base.modes.follow==='word'){
      base.ink=inkPlan(lines,title,artist,duration,{...base.modes,depth:false},beats);
    }
    if(!list.length&&!automatic.length)return base;
    base.at=(time,clock=time)=>{
      let mark=list.findLast(p=>p.time<=time);
      const auto=automatic.findLast(p=>p.time<=clock);
      if(auto&&(!mark||mark.scene==='auto')){
        const {scene,frame}=auto;
        const start=auto.time>0?time+(auto.time-clock):0;
        const boundary=Math.max(start,mark?.time||0);
        const info={scene,time:boundary,automatic:true};
        if(scene==='orbit'||versePrints.includes(scene))return {score:base,mark:info,plate:scene};
        if(frame)return {score:base,mark:info,frame};
        if(scene==='record'&&base.modes.scope&&base.modes.orbit){
          if(!saved.has('autoRecord'))saved.set('autoRecord',plan(lines,title,artist,duration,{...options,scope:false},beats));
          return {score:saved.get('autoRecord'),mark:info,part:auto};
        }
        return {score:base,mark:info,part:auto};
      }
      const name=mark?.scene;
      if(!name||name==='auto')return {score:base,mark};
      if(name==='out'){
        return {...base.at(mark.time-.001,clock+(mark.time-time)-.001),mark};
      }
      if(versePrints.includes(name)||restPrints.includes(name))return {score:base,mark,plate:name};
      if(!saved.has(name)){
        const instrumental=name==='record'||name==='scope';
        const modes={...options,lines:name==='lines',depth:name==='depth',tide:false,
          record:instrumental?name==='record':name!=='plain'&&options.record,
          scope:instrumental?name==='scope':name!=='plain'&&options.scope};
        saved.set(name,plan(instrumental?[]:lines,title,artist,duration,modes,beats));
        if(name==='lines')bindVisibility(saved.get(name));
      }
      const score=saved.get(name);
      if(name==='depth'){
        const frame=score.frames.find(f=>clock>=f.start&&clock<f.end);
        const cue=score.cues.findLast(v=>v.t<=clock)||score.cues[0];
        const start=frame?.start??cue.t;
        const boundary=start>0?time+(start-clock):0;
        const local={...mark,time:Math.max(mark.time,boundary)};
        if(frame)return {score,frame,mark:local};
        if(cue.cover)return {score,mark:local,part:{scene:cue.scope?'scope':cue.plain?'plain':'record'}};
      }
      return {score,mark};
    };
    // A hidden loop must not consume the next visible verse's cooldown.
    const ink=base.ink||base;
    const shown=time=>{
      const part=base.at(time);
      return !part.plate&&!part.frame&&(!part.mark||['lines','auto'].includes(part.mark.scene));
    };
    function bindVisibility(score){
      if(heartTracks.has(score.cues))heartTracks.set(score.cues,shown);
      if(penScores.has(score.cues))penScores.get(score.cues).shown=shown;
    }
    bindVisibility(ink);
    return base;
  }
  // Local onset analysis. Keep the renderer clock independent of playback
  // speed, analyser callbacks and seeks. All windows are in audio seconds.
  function analysePCM(samples,rate){
    const hop=Math.round(rate*.01);
    if(!samples?.length||!Number.isFinite(rate)||hop<1)return [];
    const frames=[],slow=1-Math.exp(-2*Math.PI*175/rate),fast=1-Math.exp(-2*Math.PI*1850/rate);
    let low=0,body=0,peak=0;
    for(let i=0;i+hop<=samples.length;i+=hop){
      let l=0,m=0,h=0;
      for(let j=i;j<i+hop;j++){
        const x=samples[j]||0;
        low+=slow*(x-low);body+=fast*(x-body);
        l+=low*low;m+=(body-low)**2;h+=(x-body)**2;
      }
      const bands=[l,m,h].map(n=>Math.sqrt(n/hop));
      peak=Math.max(peak,...bands);
      frames.push(bands);
    }
    if(peak<.0001||frames.length<30)return [];
    const ref=peak*.015;
    const flux=frames.map((f,i)=>{
      const prev=frames[Math.max(0,i-3)];
      return f.reduce((sum,v,b)=>sum+Math.max(0,Math.log((v+ref)/(prev[b]+ref)))*[1.2,1,.85][b],0);
    });
    const prefix=values=>{
      let sum=0;
      const sums=[0];
      for(const x of values)sums.push(sum+=x);
      return (i,n)=>{
        const lo=Math.max(0,i-n),hi=Math.min(values.length,i+n+1);
        return (sums[hi]-sums[lo])/(hi-lo);
      };
    };
    const mean=prefix(flux),energy=prefix(frames.map(f=>Math.hypot(...f)));
    const peaks=[];
    for(let i=1;i<flux.length-1;i++){
      const x=flux[i];
      if(x<.32||x<mean(i,38)*2.1||x<=flux[i-1]||x<flux[i+1])continue;
      const last=peaks.at(-1);
      if(last&&i-last.i<19){
        if(x<=last.x)continue;
        peaks.pop();
      }
      peaks.push({i,x});
    }
    if(peaks.length<3)return [];
    const scale=peaks.map(p=>p.x).sort((a,b)=>a-b)[floor(peaks.length*.9)];
    const out=[];
    for(const {i,x} of peaks){
      if(x<scale*.14)continue;
      let start=i;
      while(start>0&&i-start<3&&flux[start-1]>x*.1)start--;
      const [low,body,snap]=frames[i].map(v=>clamp(Math.sqrt(v/peak)));
      const impact=clamp(x/scale),level=clamp(energy(i,85)/Math.max(ref,energy(i,500))* .55);
      out.push({onset:true,time:start*hop/rate,low,body,snap,impact,strength:clamp(.52*impact+.28*level+.2*low)});
    }
    return out.length>=3?out:[];
  }
  function wantsAnalysis(options,song,url,beats){
    if(!options.adaptive||options.gesture!=='rhythm'||options.analysis==='mr'||typeof url!=='string'||!url)return false;
    if(options.analysis!=='local'&&beats?.length>=2)return false;
    if(url.startsWith('blob:'))return true;
    if(!song?.localUrl||song.localUrl!==url||!(song.type==='local'||song.localKey||song.localFileId))return false;
    try{return new URL(url,location.href).origin===location.origin;}catch{return false;}
  }
  function validPulses(rows){
    return Array.isArray(rows)&&rows.length<=5000&&rows.every((b,i)=>Number.isFinite(b?.time)&&b.time>=0&&
      (!i||b.time>rows[i-1].time)&&['strength','impact','low','body','snap'].every(k=>Number.isFinite(b[k])&&b[k]>=0&&b[k]<=1));
  }
  // Share the onset envelope between arrangements until the track is released.
  const envelopes=new WeakMap();
  function rhythmMap(beats,modes){
    if(!modes.lines||!modes.adaptive||modes.gesture!=='rhythm'||!beats?.length)return null;
    const cached=envelopes.get(beats);
    if(cached?.count===beats.length)return cached;
    const pulses=[];
    const read=(n,fallback)=>Number.isFinite(n)?clamp(n):fallback;
    for(const b of beats){
      const t=b?.time??b;
      if(!Number.isFinite(t)||t<0||t<=(pulses.at(-1)?.t??-1))continue;
      const power=read(b.strength,.55),hit=read(b.impact,power);
      pulses.push({t,hit:.42*power+.58*hit,bass:read(b.low,power),air:read(b.snap,hit)});
    }
    if(pulses.length<2)return null;
    function at(t){
      let lo=0,hi=pulses.length;
      while(lo<hi){
        const m=(lo+hi)>>>1;
        if(pulses[m].t<=t)lo=m+1;else hi=m;
      }
      let kick=0,echo=0,bass=0,air=0;
      for(let j=Math.max(0,lo-5);j<Math.min(lo+3,pulses.length);j++){
        const p=pulses[j],d=t-p.t;
        const accent=(x,r)=>smooth(1-Math.abs(x)/r);
        kick=Math.max(kick,p.hit*accent(d+.045,.185));
        echo=Math.max(echo,(p.air*.6+p.hit*.4)*accent(d-.095,.225));
        bass=Math.max(bass,p.bass*accent(d,.95));
        air=Math.max(air,p.air*accent(d,.64));
      }
      const last=pulses[lo-1];
      return {kick,echo,bass,air,age:last?t-last.t:Infinity,hit:last?.hit||0};
    }
    // Compare successive beat periods, not absolute BPM alone. A sudden
    // double-time section and a steady fast verse should feel different.
    const times=pulses.map(p=>p.t);
    // Local onsets include fills and vocal consonants. A single short gap
    // accents the nib but must not launch a multi-second acceleration.
    const local=beats[0]?.onset===true;
    const periods=local&&times.slice(1).map((t,i)=>t-times[i]);
    const tempo=local&&periods.map((gap,j)=>{
      const recent=periods.slice(j,j+4).sort((a,b)=>a-b);
      const period=recent[recent.length>>1];
      const past=periods.slice(Math.max(0,j-8),j).sort((a,b)=>a-b);
      const baseline=past.length>=5?past[(past.length-1)>>1]:period;
      const rise=recent.length===4?smooth((baseline/period-1.18)/.65):0;
      return {period,rise};
    });
    function drive(t){
      const count=danceBeat(times,t),j=clamp(floor(count),0,times.length-2);
      if(local){
        const {period,rise}=tempo[j];
        const active=smooth((t-times[0]+.24)/.24)*smooth((times.at(-1)+.85-t)/.85);
        return {count,rise:rise*active,pace:active*smooth((.88-period)/.56)};
      }
      const period=times[j+1]-times[j],i=Math.max(0,j-6);
      const baseline=j>i?(times[j]-times[i])/(j-i):period;
      const rise=smooth((baseline/period-1.03)/.55);
      // A regular downbeat is an accent, not a new acceleration every bar.
      const previous=Math.max(pulses[j-1]?.hit||0,pulses[j-4]?.hit||0);
      const gain=j>0?smooth((pulses[j].hit-previous-.15)/.52):0;
      const active=smooth((t-times[0]+.24)/.24)*smooth((times.at(-1)+.85-t)/.85);
      return {count,rise:Math.max(rise,gain*.84)*active,pace:active*smooth((.88-period)/.56)};
    }
    // Keep the strongest note in a tight cluster. The complete beat map
    // still drives playback, pen speed, the camera and the colour clock.
    const accents=[];
    for(const p of pulses){
      const last=accents.at(-1);
      if(last&&p.t-last.t<.27){
        if(p.hit>last.hit)accents[accents.length-1]=p;
      }else accents.push(p);
    }
    const map={count:beats.length,at,drive,local,accents};
    envelopes.set(beats,map);
    return map;
  }
  // Bake spatial modulation once. Sampling a live analyser here would move
  // old ink and make seeking change the shape of the line.
  function scoreInk(cues,beats,modes){
    const map=rhythmMap(beats,modes);
    if(map)for(const v of cues){
      const mid=map.at(v.t+v.span*.5),edge=map.at(v.t);
      v.colour={bass:Math.sqrt((edge.bass+mid.bass)*.5),air:Math.sqrt((edge.air+mid.air)*.5)};
    }
    if(modes.lines&&modes.gesture==='rhythm'&&(modes.symbols||modes.duet))composePens(cues,map,modes);
    if(map&&modes.duet)duets.set(cues,composeDuet(cues,beats,map));
    if(modes.lines&&modes.hearts)heartTracks.set(cues,()=>true);
    return map;
  }
  // Keep the interaction separate from the camera's prediction path.
  // Choose a handoff on a phrase boundary or an accent, skipping subdivisions.
  const duets=new WeakMap();
  function composeDuet(cues,beats,map){
    const keys=[];
    let i=0;
    for(const b of beats){
      const t=b?.time??b;
      if(!Number.isFinite(t)||t<0)continue;
      while(i+1<cues.length&&cues[i+1].t<=t)i++;
      const cue=cues[i],last=keys.at(-1);
      if(cue.cover)continue;
      const hit=map.at(t),gap=t-(last?.t??-Infinity);
      const phrase=t-cue.t<.32&&(!cue.unit||cues[i-1]?.line!==cue.line);
      if(gap<1.15||gap<2.65&&!phrase&&hit.hit<.68)continue;
      keys.push({t,sign:keys.length%2?-1:1,hit:hit.hit,air:hit.air,bass:hit.bass,
        weave:hit.hit>.63&&gap<2.65});
    }
    function sample(t){
      let lo=0,hi=keys.length;
      while(lo<hi){
        const m=(lo+hi)>>>1;
        if(keys[m].t<=t)lo=m+1;else hi=m;
      }
      if(!lo)return null;
      const key=keys[lo-1],next=keys[lo],age=t-key.t;
      const ease=smooth(age/.68),phase=clamp(age/Math.min(3,next?next.t-key.t:3));
      const fade=1-smooth((age-1.6)/1.5);
      const previous=keys[lo-2];
      const prior=previous?previous.sign*(1-smooth((key.t-previous.t-1.6)/1.5))*(.36+.64*previous.hit):0;
      const hand=mix(prior,key.sign*(.36+.64*key.hit),ease)*fade;
      const arc=sin(Math.PI*phase)**2*key.sign;
      return {hand,arc,key};
    }
    return sample;
  }
  function arrange(cues,beats,modes){
    const repeats=new Map(),pulses=beats||[];
    let index=0;
    for(const v of cues){
      const key=v.text.toLowerCase().trim();
      const repeated=repeats.has(key)&&v.t-repeats.get(key)>12;
      if(!v.cover&&!repeats.has(key))repeats.set(key,v.t);
      const energy=[];
      while(index<pulses.length){
        const b=pulses[index],time=b?.time??b;
        if(time>=v.t+v.span)break;
        index++;
        if(time<v.t)continue;
        const intensity=Number(b?.strength??.45),impact=Number(b?.impact??intensity);
        const spectrum=Number(b?.low||0)*.5+Number(b?.body||0)*.3+Number(b?.snap||0)*.2;
        energy.push(clamp(.48*intensity+.36*impact+.16*spectrum)||0);
      }
      const loud=energy.reduce((n,x)=>n+x,0)/Math.max(1,energy.length);
      const tempo=clamp(energy.length/v.span/3),density=clamp(chars(v.text).length/v.span/10);
      const drive=.55*loud+.18*tempo+.12*density+.15*Number(repeated);
      v.drive=modes.adaptive&&energy.length?drive:.5;
      v.motion=modes.camera/100*(1+.65*(v.drive-.5));
    }
  }
  const words=graphemes?new Intl.Segmenter(undefined,{granularity:'word'}):null;
  // Group laid-out graphemes, keeping MR's UTF-16 offsets for timed lyrics.
  function followSteps(v,modes){
    const steps=[],byWord=modes.follow==='word';
    const boundaries=new Set();
    if(byWord){
      const parts=words?words.segment(v.text):v.text.matchAll(/[a-z0-9']+|[^\s]/gi);
      for(const part of parts)if(part.isWordLike!==false)boundaries.add(part.index);
    }
    let index=0;
    for(const g of v.main.glyphs){
      const start=index;index+=g.ch.length;
      if(!g.ch.trim())continue;
      const last=steps.at(-1);
      if(!last||!byWord||boundaries.has(start)){
        steps.push({start});
      }
      const step=steps.at(-1);
      step.end=index;
    }
    const rate=modes.popSpeed/100;
    const window=v.span*Math.min(.85,.72/rate);
    // Split a sung word across its letters, without moving the next word's beat.
    const anchors=[];
    for(const word of v.words){
      const i=steps.findIndex(s=>s.end>word.c0&&s.start<word.c1);
      if(i<0||i<=anchors.at(-1)?.i)continue;
      const time=clamp(word.t-v.t,anchors.at(-1)?.time||0,v.span*.98);
      anchors.push({i,time,d:Math.max(0,Number(word.d)||0)});
    }
    if(!anchors.length||anchors[0].i>0)anchors.unshift({i:0,time:0,d:0});
    for(const [n,a] of anchors.entries()){
      const next=anchors[n+1],end=next?.i??steps.length;
      const available=(next?.time??v.span)-a.time;
      const spread=Math.min(available*.96,a.d?a.d*Math.min(1,1/rate):next?available:window);
      for(let i=a.i;i<end;i++){
        steps[i].time=a.time+spread*(i-a.i)/(end-a.i);
      }
    }
    // Each stop is a separate lyric cue. Keep coincident syllables together
    // and leave the song's actual line and instrumental boundaries untouched.
    const units=[];
    for(const step of steps){
      const text=v.text.slice(step.start,step.end);
      const last=units.at(-1),t=v.t+step.time;
      if(last&&(t-last.t<.025||v.span-step.time<.025)){
        last.text+=v.text.slice(last.end,step.end);last.end=step.end;
      }else{
        units.push({t:units.length?t:v.t,text,end:step.end,unit:true,
          onset:units.length?0:step.time,translation:'',words:[],phrase:v});
      }
    }
    return units;
  }
  function inkSteps(v,modes){
    // Offset ranges stay in UTF-16, including emoji and combining marks.
    const steps=[];
    const parts=words?words.segment(v.text):v.text.matchAll(/[\p{L}\p{N}']+|[^\s]/gu);
    let prefix;
    for(const part of parts){
      const text=part.segment??part[0],start=part.index,end=start+text.length;
      if(!text.trim())continue;
      if(part.isWordLike===false&&!/\p{Extended_Pictographic}/u.test(text)){
        if(!steps.length||/^[“‘「『（(【《]$/u.test(text))prefix??=start;
        else if(prefix==null)steps.at(-1).end=end;
        continue;
      }
      steps.push({start:prefix??start,end});
      prefix=undefined;
    }
    if(!steps.length)steps.push({start:0,end:v.text.length});
    steps.at(-1).end=v.text.length;
    // Multiple syllables of a lexical word share its first sung onset.
    // A single timestamp covering several words is subdivided only locally.
    const anchors=[];
    for(const word of v.words){
      const i=steps.findIndex(s=>s.end>word.c0&&s.start<word.c1);
      if(i<0||i<=anchors.at(-1)?.i||word.t>=v.t+v.span)continue;
      const time=clamp(word.t-v.t,anchors.at(-1)?.time||0,v.span);
      anchors.push({i,time,d:Math.max(0,Number(word.d)||0),until:word.c1});
    }
    if(!anchors.length||anchors[0].i>0)anchors.unshift({i:0,time:0,d:0});
    for(const [n,a] of anchors.entries()){
      const next=anchors[n+1],end=next?.i??steps.length;
      const available=(next?.time??(v.lineDuration>0?Math.min(v.span,v.lineDuration):v.span))-a.time;
      const covered=a.until>=steps[end-1].end;
      const span=Math.max(0,Math.min(available,covered&&a.d?a.d:available));
      // A timed, held word followed by untimed text reserves its sung
      // duration. Share the remaining time without moving the next anchor.
      const hold=modes.gesture==='rhythm'&&a.d>.46&&!covered&&end>a.i+1
        &&a.until>=steps[a.i].end&&a.until<=steps[a.i+1].start
        ?Math.min(a.d,span*.85):0;
      const weights=steps.slice(a.i,end).map(s=>Math.sqrt(Math.min(8,chars(v.text.slice(s.start,s.end)).length)));
      const total=weights.reduce((x,y)=>x+y,0);
      let elapsed=0;
      for(let i=a.i;i<end;i++){
        // Change the timing curve, never the source sentence boundaries.
        const start=hold&&i>a.i?hold:0;
        const ratio=start?(elapsed-weights[0])/(total-weights[0]):elapsed/total;
        steps[i].time=a.time+start+(span-start)*Math.pow(ratio,Math.sqrt(modes.popSpeed/100));
        elapsed+=weights[i-a.i];
      }
    }
    // Each stop is a separate lyric cue. Keep coincident syllables together
    // and leave the song's actual line and instrumental boundaries untouched.
    const units=[];
    for(const step of steps){
      const text=v.text.slice(step.start,step.end);
      const last=units.at(-1),t=v.t+Math.min(step.time,v.span-.001);
      if(last&&(t-last.t-last.onset<.025||v.span-step.time<.025)){
        last.text+=v.text.slice(last.end,step.end);last.end=step.end;
      }else{
        units.push({t:units.length?t:v.t,text,end:step.end,unit:true,
          onset:units.length?0:t-v.t,translation:'',words:[],phrase:v});
      }
    }
    return units;
  }
  // Both cameras need the same UTF-16 reference when MR supplies padded text.
  function timedRows(lines){
    return (lines||[]).map(v=>{
      if(!v?.words?.length||typeof v.text!=='string')return v;
      const leading=v.text.length-v.text.trimStart().length,text=v.text.trim();
      const words=v.words.filter(w=>Number.isFinite(w?.t)).map(w=>({...w,c0:Math.max(0,w.c0-leading),c1:Math.min(text.length,w.c1-leading)}))
        .filter(w=>w.c1>w.c0&&text.slice(w.c0,w.c1).trim()).sort((a,b)=>a.c0-b.c0||a.t-b.t);
      return {...v,text,words};
    });
  }
  function timeUnit(v,modes){
    const remaining=Math.max(.001,v.span-v.onset);
    for(const glyph of v.main.glyphs){
      glyph.onset=v.onset;
      if(modes.gesture==='rhythm'){
        glyph.fade=remaining*.74;
        if(remaining>.75)glyph.hold=remaining;
      }
    }
  }
  function inkPlan(lines,title,artist,duration,modes,beats){
    const source=plan(timedRows(lines),title,artist,duration,{...modes,depth:false,follow:'line'},beats);
    if(source.cues[0].solo)return source;
    const cues=source.cues.flatMap((v,line)=>v.cover?[{...v,line}]:
      inkSteps(v,modes).map(unit=>({...unit,line,style:v.style,weight:v.weight,memory:v.memory})));
    for(const [i,v] of cues.entries()){
      const prev=cues[i-1];
      if(v.unit){
        v.span=Math.max(.001,(cues[i+1]?.t??(v.phrase.t+v.phrase.span))-v.t);
        v.main=layout(v.text,[],v.t,v.span,false,v.style,modes);
        v.sub=layout('',[],v.t,v.span,true,v.style,modes);
        timeUnit(v,modes);
        v.extent=Math.max(1,...v.main.glyphs.map(g=>2*Math.abs(g.x)+g.font*g.w));
        v.height=v.block=v.main.height;
      }
      v.dir=1;
      const step=prev?.unit&&v.unit?Math.max(clamp(prev.span*112,25,180),(prev.extent+v.extent)*.5+12):180;
      v.x=prev?prev.x+step:0;
    }
    const rhythm=scoreInk(cues,beats,modes),rail=wordRail(cues,beats,modes,rhythm);
    return {cues,rail,rhythm,position:t=>rail.index(rail.distance(t)),duration,frames:[],modes,scopes:cues.filter(v=>v.scope)};
  }
  function plan(lines,title,artist,duration,options={},beats=[]) {
    const modes={...defaults,...options};
    if(modes.follow==='char')modes.follow='word';
    if(modes.follow==='word'&&modes.lines&&!modes.depth)
      return inkPlan(lines,title,artist,duration,modes,beats);
    const sharedWords=modes.follow==='word'&&modes.gesture==='rhythm';
    if(sharedWords)lines=timedRows(lines);
    const custom={sans:['"Segoe UI","Microsoft YaHei",sans-serif',faces[1]],serif:faces,mono:paperFaces}[modes.font];
    function typeset(v,style){
      v.style=custom||style;v.weight=modes.weight;
      v.main=layout(v.text,v.words,v.t,v.span,false,v.style,modes);
      v.sub=layout(v.translation,[],v.t,v.span,true,v.style,modes);
      if(v.unit)timeUnit(v,modes);
    }
    const sorted=(lines||[]).filter(v=>v && !v.fallback && Number.isFinite(v.t) &&
      v.t>=0 && typeof v.text==='string' && v.text.trim()).slice().sort((a,b)=>a.t-b.t);
    if(sorted.length===1&&/^(纯音乐|纯音乐请欣赏|暂无歌词|instrumental|no lyrics)$/i.test(
      sorted[0].text.replace(/[\s，。,.！!~～]/g,'')))sorted.length=0;
    const linesByTime=[];
    for(const v of sorted) {
      const last=linesByTime.at(-1),text=v.text.trim();
      if(last && v.t-last.t<.05) {
        if(text!==last.text && !last.translation) last.translation=text;
        continue;
      }
      linesByTime.push({t:v.t,text,lineDuration:v.source==='yrc-line'?Number(v.duration)||0:0,translation:String(v.translation||'').trim(),
        words:(v.words||[]).filter(w=>Number.isFinite(w.t)&&w.c1>w.c0)});
    }
    let cues=[];
    const record=t=>({t,text:title||'♪',translation:artist==='本地文件'?'':artist||'',
      words:[],cover:true,solo:!linesByTime.length});
    if(!linesByTime.length||linesByTime[0].t>3.2)cues.push(record(0));
    for(const [i,line] of linesByTime.entries()){
      cues.push(line);
      const next=linesByTime[i+1]?.t??duration;
      // Keep timed syllables through their actual end. Plain LRC has no end
      // timestamp, so allow extra reading time before assuming an interlude.
      const end=line.words.reduce((t,w)=>Math.max(t,w.t+(Number(w.d)||0)),line.t+line.lineDuration);
      const release=end>line.t?Math.max(line.t+3,end+1.6)
        :line.t+clamp(4.8+chars(line.text).length*.095,5.6,8);
      if(next-release>=5){
        const gap=record(release);
        gap.scope=!!linesByTime[i+1];
        cues.push(gap);
      }
    }
    // Establish scene boundaries on whole lines first. Extra stops must not
    // make a verse count as dozens of scenes or manufacture instrumental gaps.
    const split=modes.follow!=='line'&&(modes.lines||modes.depth||modes.tide||modes.cut);
    const original=split?plan(lines,title,artist,duration,{...modes,follow:'line'},beats):null;
    if(original){
      for(const f of original.frames)for(const v of f.group)v.chapter=f.start;
      cues=original.cues.flatMap((v,i)=>{
        if(v.cover)return [{...v}];
        const units=sharedWords?inkSteps(v,modes):followSteps(v,modes);
        return units.map(unit=>({...unit,line:i}));
      });
    }
    for(const v of cues){
      if(!v.cover){
        if(!modes.translation)v.translation='';
        v.plain=!modes.lines&&!modes.depth;
      }else{
        v.scope=modes.scope&&(!modes.record||v.solo||!!v.scope);
        v.plain=!modes.scope&&!modes.record;
      }
    }
    const count=cues.length;
    let direction=1,baseline=0;
    cues.forEach((v,i)=>{
      const span=Math.max(v.unit ? .001 : .05,(cues[i+1]?.t || (duration>v.t?duration:v.t+6))-v.t);
      v.span=span;
      const phase=(v.line??i)%12,prev=cues[i-1];
      v.memory=modes.lines&&!v.cover&&phase>=3&&phase<=6;
      typeset(v,v.plain?faces:v.memory?memoryFaces:phase>=7&&phase<=10?faces:paperFaces);
      v.thread=modes.lines&&!!v.translation&&!v.cover&&!v.memory&&(i%3===0||phase===2);
      v.gap=v.thread?13:1;
      if(v.thread){
        v.run=Math.max(...[v.main,v.sub].map(row=>row.glyphs.reduce((n,g)=>Math.max(n,Math.abs(g.x)+g.font*g.w/2),0)))+4;
      }
      v.height=v.main.height+(v.translation ? v.sub.height+v.gap : 0);
      if(v.scope&&!v.solo)v.height=0;
      else if(v.cover){
        v.discSpace=v.solo&&v.height<69?108:72;
        v.height+=v.discSpace;
        v.progressTime=v.solo?duration:span;
      }
      // The path folds onto a new row. Its parameter always increases, even
      // while the camera and both pen tips travel back across the screen.
      if(phase===7&&prev&&(!v.unit||prev.line!==v.line)){direction*=-1;baseline=prev.y+152;}
      v.dir=direction;
      const pair=v.memory&&prev?.memory;
      v.x=i?prev.x+direction*(pair?84:phase===7?220:258):0;
      v.y=pair?prev.y+Math.max(62,(prev.height+v.height)*.5+21):
        baseline+64*sin(i*1.94)+25*sin(i*.733);
      v.z=v.memory?500+14*cos(i*1.73):490+65*cos(i*1.73);
      if(v.unit){
        // Dense runs share a travelling shot. Positions are fixed once, in
        // world units, including the depth of the incoming and receding words.
        v.extent=Math.max(1,...v.main.glyphs.map(g=>2*Math.abs(g.x)+g.font*g.w));
        const step=prev?.unit?clamp(20+prev.span*125,30,190):155;
        const advance=prev?.unit?Math.max(step,(prev.extent+v.extent)*.5+18):step;
        v.x=prev?prev.x+direction*advance:0;
        v.y=baseline+25*sin(v.t*.86)+12*sin(v.t*1.52);
        v.z=500+42*cos(v.t*.93);
      }
      // Scale only the handoff around each cue, never the lyric clock.
      const enter=Math.min(.32,span*.19);
      const leave=Math.min(v.words.length?1.35:1.85,span*(v.memory?.51:.49));
      const stretch=v.cover?1:Math.min(100/modes.switchSpeed,.86*span/(enter+leave));
      v.arrive=v.t+enter*stretch;
      v.depart=v.t+span-leave*stretch;
    });
    // Each segment has an approach and a glide. Bounded tangents prevent overshoot.
    const keys=[];
    cues.forEach((v,i)=>{
      if(v.unit){
        // A single uninterrupted spline through the faster stops, with
        // a little extra travel time on either side of a held syllable.
        if(v.span<.72&&cues[i+1]?.unit&&cues[i+1].line===v.line)keys.push([v.t,i]);
        else keys.push([v.t,i],[v.depart,i+.24]);
        return;
      }
      const enter=v.memory&&cues[i-1]?.memory ? .26:.065;
      const leave=v.memory&&cues[i+1]?.memory ? .27:i===count-1?.045:.093;
      keys.push([v.arrive,i-enter],[v.depart,i+leave]);
    });
    const slopes=keys.slice(1).map(([t,u],i)=>(u-keys[i][1])/(t-keys[i][0]));
    keys.forEach((k,i)=>{
      const a=slopes[i-1]||0,b=slopes[i]||0;
      k.push(a*b ? 2*a*b/(a+b) : 0);
    });
    function position(t) {
      let lo=0, hi=keys.length-1;
      if(t<=keys[0][0])return keys[0][1];
      if(t>=keys[hi][0])return keys[hi][1];
      while(hi-lo>1) {
        const mid=(lo+hi)>>1;
        if(keys[mid][0]<=t)lo=mid;else hi=mid;
      }
      const [a,u,m]=keys[lo],[b,v,n]=keys[hi],p=(t-a)/(b-a);
      return mix(u,v,smooth(p))+(b-a)*p*(1-p)*((1-p)*m-p*n);
    }
    // Shorter phrases can share a shot. Only the last five remain in the wide view.
    // Skip record cards and rapid fragments that would make the pan frantic.
    arrange(cues,beats,modes);
    const frames=[];
    // In mixed mode leave room for the approach and the final pull-back.
    if(original){
      for(let i=0;i<count;){
        const chapter=cues[i].phrase?.chapter;
        if(chapter==null){i++;continue;}
        let end=i+1;
        while(end<count&&cues[end].phrase?.chapter===chapter)end++;
        const group=cues.slice(i,end);
        addFrame(group);
        // Reuse the measured planes of the unsplit lyrics. A word is a camera
        // stop in the close-up, but never consumes a slot in the wide shot.
        const phrases=[...new Set(group.map(v=>v.phrase))].slice(-5);
        const last=phrases.at(-1),units=group.filter(v=>v.phrase===last);
        let index=0,offset=0;
        for(const g of last.main.glyphs){
          while(index+1<units.length&&offset>=units[index].end)index++;
          const unit=units[index];
          g.onset=unit.t-last.t+unit.onset;
          g.fade=Math.min(unit.span*.74,(last.span-g.onset)*.8);
          offset+=g.ch.length;
        }
        last.overview=true;
        frames.at(-1).overview={group:phrases,start:phrases[0].t,end:last.t+last.span,wide:true};
        i=end;
      }
    }
    const depthOnly=modes.depth&&!modes.lines;
    for(let start=depthOnly?0:Math.min(7,Math.max(0,count-6));!original&&modes.depth&&start<count;start++){
      if(cues[start].cover)continue;
      if(depthOnly){
        const group=[];
        while(group.length<8&&start+group.length<count&&!cues[start+group.length].cover)
          group.push(cues[start+group.length]);
        // Keep the final groups balanced within the eight available planes.
        let remaining=group.length;
        while(remaining<16&&cues[start+remaining]&&!cues[start+remaining].cover)remaining++;
        if(remaining>8&&remaining<16)group.length=Math.ceil(remaining/2);
        addFrame(group);
        start+=group.length-1;
        continue;
      }
      if(start+4>=count)break;
      if(modes.adaptive&&beats?.length){
        let peak=start;
        for(let i=start+1;i<=Math.min(start+4,count-5);i++){
          if(cues[i].drive>cues[peak].drive+.06&&cues.slice(i,i+5).every(v=>!v.cover&&v.span>=1.18))peak=i;
        }
        start=peak;
      }
      const group=cues.slice(start,start+5);
      while(group.length<8&&start+group.length<count-1&&
            group.at(-1).t+group.at(-1).span-group[0].t<17){
        const next=cues[start+group.length];
        if(next.cover||next.span<1.18)break;
        group.push(next);
      }
      if(group.some(v=>v.cover||v.span<1.18))continue;
      let left=start;
      while(left>0&&!cues[left-1].cover&&!cues[left-1].framed)left--;
      if(left<start&&group[0].t-cues[left].t<7)continue;
      let tail=start+group.length;
      while(tail<count&&!cues[tail].cover&&cues[tail].t-cues[start+group.length].t<7)tail++;
      if(tail>start+group.length&&(tail===count||cues[tail].cover)){
        const extra=cues.slice(start+group.length,tail);
        if(extra.at(-1).t+extra.at(-1).span-extra[0].t<7){
          if(extra.some(v=>v.span<1.18)||group.length+extra.length>8)continue;
          group.push(...extra);
        }
      }
      addFrame(group);
      start+=Math.max(group.length,modes.frequency)-1;
    }
    function addFrame(group){
      group.forEach(v=>{
        v.framed=true;
        typeset(v,memoryFaces);
        v.height=v.main.height+(v.translation?v.sub.height+v.gap:0);
      });
      frames.push({group,start:group[0].t,end:group.at(-1).t+group.at(-1).span});
    }
    // Fit before a cue is visible. These measurements stay fixed during playback.
    for(const v of cues){
      v.extent=Math.max(1,...[v.main,v.sub].map(row=>row.glyphs.reduce(
        (r,g)=>Math.max(r,2*Math.abs(g.x)+g.font*g.w),0)));
      v.block=v.main.height+(v.translation?v.sub.height+2:0);
    }
    for(const {group} of frames)group.forEach((v,j)=>{
      const slot=slotFor(j,group.length);
      v.fit=Math.min(slot===4?1.35:1.14,[305,134,192,276,231][slot]/v.extent,
        [73,80,52,55,53][slot]/v.block);
      const index=j-(group.length-5);
      // Back-project the final composition once. Every shot sees the same
      // world objects, including when the camera passes a nearby line.
      const z=index< -3?-422+54*(j%3):[-422,-360,-258,-171,-45,61,144,0][index+3];
      const unit=1+z/600;
      const [x,y]=index<0?leadIn[slot]:stops[slot];
      if(index<0)v.fit=Math.min(1.16,(slot===1?154:214)/v.extent,80/v.block);
      const pt=(a,b)=>({x:a*unit*.91,y:b*unit*.94,z});
      const bar=slot===4?null:bars[slot];
      const ends=bar?[pt(bar[0]+x-stops[slot][0],bar[1]+y-stops[slot][1]),
        pt(bar[2]+x-stops[slot][0],bar[3]+y-stops[slot][1])]:null;
      v.plane={...pt(x,y),size:v.fit*unit,slot,unit,ends};
    });
    return {cues,position,duration,frames,modes,rhythm:scoreInk(cues,beats,modes),scopes:cues.filter(v=>v.scope)};
  }
  function scenes(u){
    const phase=((u%12)+12)%12;
    const memory=smooth((phase-1.7)/1.9)*(1-smooth((phase-6)/1.55));
    const blue=smooth((phase-6)/1.55)*(1-smooth((phase-9.3)/2.6));
    return {memory,blue,paper:1-memory-blue};
  }
  function wordLife(v,t){
    const end=v.phrase.t+v.phrase.span;
    const release=1-smooth((t-v.t-v.span)/Math.min(.85,v.span*1.45));
    // A receding word must not read as part of the next translation.
    return release*smooth((end-t)/Math.min(.16,(end-v.t-v.onset)*.28));
  }
  function railPoint(x){
    return {x,y:21*sin(x*.005)+8*sin(x*.009),z:500+32*cos(x*.0055)};
  }
  // Round velocity changes with the integral of smoothstep. Symmetric
  // support keeps the shot seekable without accumulating playback state.
  function wordRail(cues,beats,modes,rhythm){
    const knots=[];
    for(const [i,v] of cues.entries()){
      const time=v.t+(v.onset||0);
      v.rail=true;Object.assign(v,railPoint(v.x));
      knots.push({time,x:v.x});
      if(!cues[i+1])knots.push({time:v.t+v.span,x:v.x+Math.min(95,v.span*65)});
    }
    const radius=.58;
    let previous=0;
    for(let i=0;i<knots.length;i++){
      const a=knots[i],b=knots[i+1];
      a.incoming=previous;
      previous=b?(b.x-a.x)/Math.max(.001,b.time-a.time):0;
      a.change=previous-a.incoming;
    }
    function distance(t){
      let lo=0,hi=knots.length;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(knots[mid].time<t-radius)lo=mid+1;else hi=mid;
      }
      const start=knots[lo];
      if(!start)return knots.at(-1).x;
      let x=start.x+(t-start.time)*start.incoming;
      for(let i=lo;i<knots.length;i++){
        const a=knots[i],q=(t-a.time+radius)/(2*radius);
        if(q<=0)break;
        x+=a.change*radius*q*q*q*(2-q);
      }
      return x;
    }
    function index(x){
      let lo=0,hi=cues.length-1;
      if(x>=cues[hi].x)return hi+(x-cues[hi].x)/258;
      if(x<0)return x/258;
      while(hi-lo>1){
        const mid=(lo+hi)>>1;
        if(cues[mid].x<=x)lo=mid;else hi=mid;
      }
      return lo+(x-cues[lo].x)/(cues[hi].x-cues[lo].x);
    }
    // Warp time inside each beat, keeping both endpoints fixed. Velocity
    // peaks on the downbeat and never reverses, even across tempo changes.
    function tip(t,offset,w,grey){
      const clock=t-offset;
      let warp=0;
      if(modes.adaptive&&beats?.length>1){
        const i=clamp(floor(danceBeat(beats,clock)),0,beats.length-2);
        const at=j=>beats[j].time??beats[j];
        const period=at(i+1)-at(i);
        const accent=rhythm?.at(at(i));
        const gain=accent?1+(grey?accent.air:accent.kick)*.95:1;
        if(period>0&&(!rhythm||clock>=at(i)&&clock<=at(i+1)&&period<2))
          warp=Math.min(period,1.2)*(grey?.043:.067)*gain*sin(2*Math.PI*(clock-at(i))/period);
      }
      const lead=Math.min(w,620)*(grey?.135:.21);
      return index(distance(t+(grey?.19:.34)+warp)+lead);
    }
    return {distance,index,tip};
  }
  function point(cues,u) {
    if(cues[0].rail){
      const i=clamp(floor(u),0,cues.length-1),a=cues[i];
      const x=a.x+(u-i)*(u<0||!cues[i+1]?258:cues[i+1].x-a.x);
      return railPoint(x);
    }
    const last=cues.length-1;
    if(u<0||u>=last){
      const i=u<0?0:last,a=cues[i];
      return {x:a.x+(u-i)*258*a.dir,y:a.y,z:a.z};
    }
    const i=floor(u),a=cues[i],b=cues[i+1],p=u-i;
    const d=b.x-a.x;
    const tangent=x=>d*x>0?2*d*x/(d+x):0;
    const m=i?tangent(a.x-cues[i-1].x):a.unit?d:258;
    const n=i+1===last?(b.unit?d:258*b.dir):tangent(cues[i+2].x-b.x);
    const dy=a.unit?0:p*(1-p)*((1-p)*(a.memory?60:0)-p*(b.memory&&i+1<last?60:0));
    return {x:mix(a.x,b.x,smooth(p))+p*(1-p)*((1-p)*m-p*n),
      y:mix(a.y,b.y,smooth(p))+dy,z:mix(a.z,b.z,smooth(p))};
  }
  // The two strands are samples of fixed paths, independent of frame history.
  function trail(cues,u,grey=false) {
    const p=point(cues,u);
    const i=clamp(floor(u),0,cues.length-1),a=cues[i],b=cues[i+1]||a;
    const f=smooth(u-i);
    const bass=a.colour?mix(a.colour.bass,b.colour.bass,f):0;
    const air=a.colour?mix(a.colour.air,b.colour.air,f):0;
    if(a.rail||(a.unit&&b.unit)){
      // Parameterise the waves by distance so a flurry of tiny stops does
      // not compress a whole sentence's worth of curves under every letter.
      const q=p.x*.025;
      p.y+=35+9*sin(q)+5*cos(q*1.63)+(grey?13*sin(q*1.31+.2):0);
      p.y+=bass*12*sin(q*.62)+(grey?air*9*sin(q*1.64):0);
      p.z+=grey?21:12;
      return p;
    }
    const blend=smooth((u-i-.16)/.68);
    const phase=u%12;
    const album=u<0?0:scenes(u).memory;
    const bend=phase>4&&phase<7?smooth((phase-4)/2)*smooth(7-phase):0;
    const old=mix(a.y+a.height*.5,b.y+b.height*.5,blend)+26+8*sin(u*4.35)+5*cos(u*6.2)
      +19*sin(Math.PI*u)**2*sin(u*3.2);
    const ledge=p.y+mix(a.height,b.height,smooth(u-i))*.5+44+7*sin(u*3.2);
    p.y=mix(old,ledge,album);
    const bendY=bass*24*sin(u*3.8+.6)+(grey?air*24*cos(u*7.3):0);
    p.y+=bendY<0?bendY*.58:bendY;
    if(u>=0&&u<cues.length-1){
      const dir=cues[i-i%12].dir;
      p.x+=dir*smooth(cues.length-1-u)*(-74*album*(1-smooth((phase-4)/2))+55*bend);
    }
    if(grey){
      p.y+=sin(u*5.6+.2)*(15+9*cos(u*2.6));
      p.x+=album*18*sin(u*3.6);
    }
    p.z+=grey?21:12;
    // Keep the dark strand coplanar with the text across its whole width.
    // Ease back to the original curve only beyond the letter margins.
    if(!grey){
      for(const index of [floor(u),floor(u)+1]){
        const cue=cues[index];
        if(!cue?.thread)continue;
        const x=p.x-cue.x;
        const lock=(1-smooth((Math.abs(x)-cue.run)/134))*(1-smooth((Math.abs(u-index)-.81)/.19));
        const center=cue.y+(cue.main.height-cue.sub.height)*.5;
        p.y=mix(p.y,center+2.45*sin(x*.023),lock);
        p.z=mix(p.z,cue.z,lock);
      }
    }
    return p;
  }
  // Sample by world position, never the current frame. The taper at both
  // ends of a verse leaves the existing interlude and its tail intact.
  function duetTrail(cues,u,grey=false){
    const p=trail(cues,u,grey),sample=duets.get(cues);
    if(!sample||u<0||u>=cues.length-1)return p;
    const i=floor(u),a=cues[i],b=cues[i+1],f=u-i;
    if(a.cover||b.cover)return p;
    const hold=a.span>3.6&&!a.rail;
    const state=sample(mix(a.t,b.t,hold?.5:f));
    if(!state)return p;
    const {arc,key}=state;
    let space=1;
    for(const v of [a,b]){
      const dx=Math.abs(p.x-v.x);
      const width=v.run??(v.extent||0)*.5;
      const margin=Math.max(dx-width,Math.abs(p.y-v.y)-(v.height||0)*.5);
      const influence=1-smooth((Math.abs(u-(v===a?i:i+1))-.7)/.3);
      space=Math.min(space,mix(1,smooth((margin-5)/40),influence));
    }
    if(i===0||cues[i-1].cover)space*=smooth(f);
    if(!cues[i+2]||cues[i+2].cover)space*=smooth(1-f);
    // Keep a single arc across fast words, without rippling at each token.
    const envelope=a.rail?1:smooth(Math.min(f,1-f)/.22);
    const wave=hold?key.sign*sin(Math.PI*f)**2:arc*envelope;
    const bend=wave*space*(a.rail?12:22);
    if(grey){
      const close=space*envelope*(hold?1:Math.abs(arc))*(key.weave?.74:.58*(1-key.hit));
      p.y=mix(p.y,trail(cues,u,false).y,close);
    }
    p.y+=bend*(grey?-(.42+.75*key.air):.5+.65*key.bass)*(key.weave?1:.5);
    return p;
  }
  // A small loop belongs to the stroke itself. Reserve space once, after
  // typesetting. Only the solid pen spends extra arc length drawing it.
  const hearts=new WeakMap(),heartTracks=new WeakMap();
  function heartSpans(cues){
    const onScreen=heartTracks.get(cues);
    if(!onScreen)return null;
    if(hearts.has(cues))return hearts.get(cues);
    const spans=new Map();
    let previous=-Infinity;
    for(let i=0;i<cues.length-1&&spans.size<3;i++){
      const a=cues[i],b=cues[i+1];
      if(a.cover||b.cover||a.t-previous<32||a.span<(a.rail?.65:1.6))continue;
      if(!/\blove\b|[爱愛]/iu.test(a.text+' '+(a.translation||''))||!onScreen(a.t+a.span*.5))continue;
      const size=a.rail?12:18;
      for(const f of [.51,.43,.59,.34,.66]){
        const center=i+f,p=duetTrail(cues,center);
        const l=duetTrail(cues,center-.2),r=duetTrail(cues,center+.2);
        if(Math.abs(r.x-l.x)<size*2.7||Math.abs(r.y-l.y)>Math.abs(r.x-l.x)*.89)continue;
        const crowded=cues.slice(Math.max(0,i-2),i+4).some(v=>
          Math.abs(p.x-v.x)<v.extent*.5+size*1.4+7&&
          Math.abs(p.y-size-v.y)<v.height*.5+size+9);
        if(crowded)continue;
        spans.set(i,{center,p,size,dir:Math.sign(r.x-l.x)});
        previous=a.t;break;
      }
    }
    hearts.set(cues,spans);
    return spans;
  }
  const heartCurve=[
    [0,0,.46,-.28,1.12,-.82,.98,-1.36],
    [.98,-1.36,.84,-1.95,.17,-1.9,-.04,-1.28],
    [-.04,-1.28,-.24,-1.93,-1.04,-1.87,-1.03,-1.24],
    [-1.03,-1.24,-1.02,-.64,-.38,-.32,0,0]
  ];
  // The score owns these decisions. Playback, seek and export only sample
  // the resulting curves. Neither the camera nor the analyser redraws them.
  const penScores=new WeakMap();
  const temperaments={
    blue:{lift:62,cycles:1,drop:28,hold:.48,rest:.135,release:.51},
    tender:{lift:54,cycles:1,drop:0,hold:.38,rest:.08,release:.42},
    bright:{lift:41,cycles:2,drop:-7,hold:.24,rest:.045,release:.28},
    bold:{lift:87,cycles:1,drop:-14,hold:.46,rest:.09,release:.25},
    airy:{lift:74,cycles:1,drop:-24,hold:.55,rest:.12,release:.62}
  };
  function inkMood(cues,map,requested){
    if(Object.hasOwn(temperaments,requested))return requested;
    const words=cues.filter(v=>!v.cover).map(v=>v.text+' '+(v.translation||'')).join(' ');
    const a=map.accents;
    let bass=0,hit=0,air=0;
    for(const p of a){bass+=p.bass;hit+=p.hit;air+=p.air}
    const n=a.length||1;
    const pace=clamp((n-1)/Math.max(1,a.at(-1).t-a[0].t)/2.7);
    const has=re=>re.test(words)?1:0;
    const sorrow=has(/\b(?:cry|tears?|lonely|alone|goodbye|hurt|falling|fading|broken)\b|泪|孤独|难过|心碎|再见|悲伤/i);
    const love=has(/\b(?:love|kiss|darling|together|baby)\b|爱|愛|亲吻|相拥/i);
    const sky=has(/\b(?:sky|dreams?|moon|stars?|clouds?|breathe)\b|月亮|星空|梦|云端/i);
    const strength=(hit*.64+bass*.36)/n;
    const grief=has(/\b(?:drowning|lost it all|in tears|heartbreak|grief)\b|失去一切|悲痛|泪流/i);
    const scores={blue:.45*(1-pace)+.45*(1-strength)+.69*sorrow+.52*grief,
      tender:.42+.12*(1-Math.abs(.52-strength)*2)+.59*love,
      bright:.58*pace+.38*air/n+.31*has(/\b(?:dance|happy|smile|laugh)\b|欢笑|快乐|跳舞/i),
      bold:.46*pace+.63*strength+.29*has(/\b(?:fight|fire|burn|roar)\b|燃烧|奔跑/i),
      airy:.48*(1-pace)+.5*(1-bass/n)+.47*sky};
    return Object.keys(scores).reduce((a,b)=>scores[b]>scores[a]?b:a);
  }
  function symbolFor(text){
    for(const [name,re] of [
      ['pulse',/\b(?:heart[ -]?beats?|beating heart)\b|心跳|心搏/i],
      ['infinity',/\b(?:infinity|infinite|forever|eternity)\b|无限|無限|永恒|永遠|永远/i],
      ['moon',/\b(?:moon|moonlight|lunar)\b|月亮|月光|明月|弯月|彎月/i],
      ['star',/\bstars?\b|\bstarlight\b|星星|星光|星空|繁星/i],
      ['rain',/\brain(?:s|ing|y|drops?)?\b|雨/i],
      ['part',/\b(?:good[ -]?bye|farewell)\b|再见|再見|离别|告别/i],
      ['join',/\b(?:together|reunite)\b|一起|重逢|相聚|并肩/i]
    ])if(re.test(text))return name;
  }
  function composePens(cues,map,modes){
    const active=!!(modes.duet&&map);
    const mood=active?inkMood(cues,map,modes.mood):null;
    const pauses=[];
    if(active)for(const [i,p] of map.accents.entries()){
      const next=map.accents[i+1];
      if(next&&next.t-p.t>1.65&&p.t+.72-(pauses.at(-1)?.t??-Infinity)>1.8){
        pauses.push({t:p.t+.72,quiet:true});continue;
      }
      if(p.t-(pauses.at(-1)?.t??-Infinity)<3.1||p.hit<.56&&map.drive(p.t).rise<.45)continue;
      pauses.push({t:p.t,quiet:false});
    }
    penScores.set(cues,{mood,pauses,modes,shown:()=>true});
  }
  // Integrate a smooth brake, a held nib and an accelerating catch-up.
  // Match both position and speed at the ends. Never borrow future ink.
  function penTime(pens,time,grey,start,stop,shift){
    if(!pens?.mood)return time;
    const style=temperaments[pens.mood],list=pens.pauses;
    let l=0,r=list.length;
    while(l<r){
      const mid=(l+r)>>>1;
      if(list[mid].t+shift+(grey?.115:0)+(list[mid].quiet?.66:style.release)<=time)l=mid+1;else r=mid;
    }
    if(l===list.length)return time;
    const {hold,rest,release}=list[l].quiet?{hold:.34,rest:.22,release:.66}:style;
    const beat=list[l].t+shift+(grey?.115:0),begin=beat-rest-hold;
    if(begin<start||beat+release>stop-.35||time<=begin)return time;
    if(time<beat-rest){
      const x=(time-begin)/hold;
      return begin+hold*(x-x*x*x*(1-x*.5));
    }
    const held=begin+hold*.5;
    if(time<=beat)return held;
    const q=(time-beat)/release;
    return held+release*q*q*(2-q)+(beat-held)*smooth(q);
  }
  function penFigures(cues){
    const state=penScores.get(cues);
    if(!state)return null;
    if(state.figures)return state.figures;
    const figures=state.figures=new Map(),hearts=heartSpans(cues);
    let last=-Infinity,lastTurn=-Infinity,turn=0;
    const recent=new Map();
    for(let i=0;i<cues.length-1;i++){
      const a=cues[i],b=cues[i+1];
      if(a.cover||b.cover||a.framed||hearts?.has(i)||!state.shown(a.t+a.span*.5))continue;
      const nextWord=a.unit&&b.line===a.line?b.text:'';
      const pair=nextWord&&(/^(beating|heart)$/i.test(a.text)||/^[心星月再一永無无]$/.test(a.text))
        ?a.text+(/^[a-z]/i.test(a.text)?' ':'')+nextWord:'';
      const translation=a.unit&&a.line!==cues[i-1]?.line?a.phrase?.translation:a.translation;
      const text=[a.text,pair,translation].filter(Boolean).join(' ');
      const kind=state.modes.symbols&&symbolFor(text);
      if(kind&&a.t-last>=6&&a.t-(recent.get(kind)??-Infinity)>=22&&a.span>=(a.rail?.24:1)){
        const p=duetTrail(cues,i+.5),dir=Math.sign(b.x-a.x)||1;
        const size=a.rail?13:20;
        const side=p.y>=a.y?1:-1;
        figures.set(i,{kind,p,dir,size,side});
        last=a.t;recent.set(kind,a.t);continue;
      }
      if(!state.mood||a.span<(a.rail?.75:1.45)||a.t-lastTurn<4.8||
          Math.abs(b.x-a.x)<(a.rail?72:145)||/\blove\b|爱|愛/i.test(text))continue;
      const kindTurn=['sweep','orbit','spiral','exchange'][turn++%4];
      const accent=state.pauses.find(p=>!p.quiet&&p.t>a.t+.25&&p.t<b.t-.15);
      figures.set(i,{kind:kindTurn,dir:Math.sign(b.x-a.x),side:a.y<=b.y?-1:1,
        style:temperaments[state.mood],mood:state.mood,
        accent:accent?(accent.t-a.t)/a.span:null});
      lastTurn=a.t;
    }
    return figures;
  }
  function figurePoint(cues,u,grey,p,fig){
    const i=floor(u),f=u-i,{kind,dir,side,style}=fig;
    const a=cues[i],wave=Math.sin(Math.PI*f)**2;
    const sign=grey?-1:1;
    if(style){
      const lift=style.lift*(a.rail?.72:1);
      if(kind==='orbit'||kind==='spiral'){
        const spin=kind==='spiral',q=clamp((f-.19)/.63);
        const angle=Math.PI*(spin?2.12:1)*(q-.5);
        const radius=spin?(.8+.36*q):1;
        const rx=Math.min(157,Math.max(72,(a.extent||95)*.53+27));
        const blend=smooth(f/.26)*smooth((1-f)/.24);
        const above=side*sign;
        const ry=Math.max(lift+22,a.height*.66+39);
        p.x=mix(p.x,a.x+dir*rx*radius*sin(angle)+(spin?dir*68*(q-.5):0),blend);
        p.y=mix(p.y,a.y+above*ry*radius*cos(angle)+style.drop*wave*.48,blend);
        p.z+=sign*wave*42*sin(angle);
      }else{
        const bend=sin(2*Math.PI*style.cycles*f);
        const exchange=kind==='exchange'?cos(3*Math.PI*f):bend;
        p.y+=wave*(style.drop+side*sign*lift*exchange);
        p.x+=dir*wave*(kind==='exchange'?sign*38:28)*cos(2*Math.PI*f);
        p.z+=sign*wave*33*exchange;
      }
      if(fig.accent!==null){
        const coil=(f-fig.accent)/.17;
        if(Math.abs(coil)<1){
          const k=wave*(1-coil*coil)**2;
          p.x-=dir*17*k*sin(Math.PI*coil);
          p.y+=side*sign*11*k*cos(Math.PI*coil);
        }
      }
      return p;
    }
    if(kind==='part'||kind==='join'){
      const other=duetTrail(cues,u,!grey);
      const close=kind==='join'?smooth(f/.48)*(1-smooth((f-.78)/.22)):0;
      p.y+=sign*wave*(kind==='part'?56:26*(1-close));
      if(close){
        const mid=(p.y+other.y-sign*wave*26*(1-close))*.5;
        p.y=mix(p.y,mid+sign*3,close);
        p.x=mix(p.x,(p.x+other.x)/2,close);
        p.z=mix(p.z,(p.z+other.z)/2,close);
      }
      return p;
    }
    if(grey||kind==='rain')return p;
    const d=(f-.5)/.25;
    if(Math.abs(d)>=1)return p;
    const {size}=fig;
    if(kind==='pulse'){
      const knots=[0,0,.27,-.36,1.42,-.8,.22,0,0],s=(d+1)*4,k=floor(s);
      p.y-=size*mix(knots[k],knots[k+1],s-k);return p;
    }
    const origin=fig.p,base=side*size*.4;
    const q=clamp((d+.6)/1.2),angle=2*Math.PI*q;
    let x,y;
    if(kind==='infinity'){x=1.44*sin(angle);y=.72*sin(angle*2)}
    else if(kind==='star'){
      x=1.16*sin(angle)**3;y=1.16*(1-cos(angle)**3);
    }else{
      const inner=q>.5,t=inner?2-2*q:2*q;
      x=(inner?-.44:-1.23)*sin(Math.PI*t)+.68*t;
      y=1-cos(Math.PI*t)+(inner?.12:0)*sin(2*Math.PI*t);
    }
    const k=smooth((1-Math.abs(d))/.4);
    p.x=mix(p.x,origin.x+dir*x*size,k);
    p.y=mix(p.y,origin.y+base+side*y*size,k);
    p.z=mix(p.z,origin.z,k);
    return p;
  }
  function visibleTrail(cues,u,grey=false){
    const loop=!grey&&heartSpans(cues)?.get(floor(u));
    if(!loop||Math.abs(u-loop.center)>=.22){
      const p=duetTrail(cues,u,grey),fig=penFigures(cues)?.get(floor(u));
      return fig?figurePoint(cues,u,grey,p,fig):p;
    }
    const {center,p,size,dir}=loop,d=u-center;
    if(Math.abs(d)>.115){
      const f=(Math.abs(d)-.115)/.105;
      const offset=.105*f+.115*smooth(f);
      const q=duetTrail(cues,center+Math.sign(d)*offset);
      // Round the approach and departure into the crossing at the point.
      q.y=mix(p.y+size*.95*f,q.y,smooth(f));
      return q;
    }
    const phase=clamp((d+.115)/.23)*4,j=Math.min(3,floor(phase));
    const a=heartCurve[j],t=phase-j,s=1-t;
    const bez=k=>s*s*s*a[k]+3*s*s*t*a[k+2]+3*s*t*t*a[k+4]+t*t*t*a[k+6];
    const x=bez(0),y=bez(1);
    return {x:p.x+dir*size*(x-.18*y),y:p.y+size*(y+.18*x),z:p.z};
  }
  function pose(score,t) {
    let u=score.position(t);
    // A short symmetric shutter softens abrupt changes in camera velocity.
    // Text timing and the location of each word stay on the original clock.
    if(score.rhythm&&!score.rail){
      const radius=.21*score.modes.camera/100;
      u=.6*u+.2*(score.position(t-radius)+score.position(t+radius));
    }
    const p=point(score.cues,u);
    if(score.rail){
      const v=score.cues.findLast(v=>v.t<=t)||score.cues[0];
      const phrase=v.phrase||v;
      const phase=v.line+clamp((t-phrase.t)/phrase.span);
      const palette=scenes(phase);
      const motion=score.modes.camera/100;
      p.z-=465+motion*9*cos(t*.61);
      p.y+=motion*3*sin(t*.53);
      return {...p,u,roll:0,palette,album:palette.memory};
    }
    const solo=score.cues[0].solo;
    const here=score.cues[clamp(floor(u),0,score.cues.length-1)];
    const phase=here.unit?here.line+clamp((t-here.phrase.t)/here.phrase.span):u;
    const palette=scenes(solo?t/4:phase);
    const album=solo?0:palette.memory;
    const dir=score.cues[clamp(Math.round(u),0,score.cues.length-1)].dir;
    // Ease the horizontal offset back to zero before reversing direction.
    const bias=album*(1-smooth((phase%12-5.4)/.6));
    p.x-=dir*42*bias;
    const k=clamp(u,0,score.cues.length-1),a=floor(k);
    const motion=mix(score.cues[a].motion,(score.cues[a+1]||score.cues[a]).motion,smooth(k-a));
    p.z-=mix(438+12*motion*cos(phase*2.1+t*.32),528,album);
    p.y+=mix(motion*(2.4*sin(t*.42)+3*sin(phase*Math.PI*2)),-46,album);
    if(solo)p.x+=7*sin(t*.17);
    if(score.duration>0)p.x+=score.cues.at(-1).dir*32*smooth(1-(score.duration-t)/2.2);
    p.roll=0;
    p.u=u;p.palette=palette;p.album=album;
    return p;
  }
  // Integrate on a fixed playback clock, so a seek always reconstructs the
  // same tips. The viewport controls speed, never the already drawn path.
  function tipRate(x,y,w,h){
    const edge=Math.max(Math.abs(x)/(w*.5),Math.abs(y)/(h*.5));
    return mix(1.68,.24,smooth((edge-.64)/.57));
  }
  function camera(score,t,w=496,h=310,offset=0){
    const cam=pose(score,t),hz=40;
    if(score.rail){
      cam.head=score.rail.tip(t,offset,w,false);
      cam.echo=score.rail.tip(t,offset,w,true);
      return cam;
    }
    const frame=clamp(t,0,score.cues.at(-1).t+12)*hz;
    let cache=score.tips;
    const shift=score.rhythm?Math.round(offset*1000)/1000:0;
    if(!cache||cache.w!==w||cache.h!==h||cache.shift!==shift)
      cache=score.tips={w,h,shift,values:[[.05,.21]],speed:[.78,.55]};
    const {values,speed}=cache;
    while(values.length<=floor(frame)+1){
      const time=(values.length-1)/hz,c=pose(score,time);
      const beat=score.rhythm?.at(time-shift);
      const prev=values.at(-1),next=[];
      for(let j=0;j<2;j++){
        const p=project(c,trail(score.cues,prev[j],!!j));
        const pace=tipRate(p.x,p.y,w,h);
        const phase=sin(time*1.85+c.u*.6);
        const accent=beat?(j?beat.echo:beat.kick):0;
        const pulse=(1+(j?-.48:.48)*phase)*(1+1.85*accent)/(1+.56*(beat?.bass||0));
        const lead=prev[j]-c.u;
        // Preserve some runway for the next attack. The echo sits closer
        // during sustained notes, then catches up on the offbeat.
        const edge=Math.max(Math.abs(p.x)*2/w,Math.abs(p.y)*2/h);
        const runway=beat?(1-smooth((edge-.63)/.5))*(1-smooth((lead-(j?.51:.63))/.86))
          :1-smooth((lead-1.04)/.88);
        const target=pace*pulse*runway+Math.max(0,(beat&&j?.39:.54)-lead)*5;
        speed[j]+= .16*(target-speed[j]);
        const advance=prev[j]+speed[j]/hz;
        next.push(score.modes.follow==='line'?advance:Math.max(advance,c.u+(j?.76:1.1)));
      }
      values.push(next);
    }
    const k=floor(frame);
    cam.head=mix(values[k][0],values[k+1][0],frame-k);
    cam.echo=mix(values[k][1],values[k+1][1],frame-k);
    return cam;
  }
  // Measure both existing curves in world units. Equal increments in lyric
  // index can be a tight turn or a long straight across an entire screen.
  function measureInk(cues,grey){
    const loops=!grey&&heartSpans(cues),figures=penFigures(cues);
    const regular=cues[0].rail?8:36,lengths=[0],starts=[],knots=[-2];
    let a=visibleTrail(cues,-2,grey);
    for(let i=-2;i<cues.length+2;i++){
      starts.push(lengths.length-1);
      const steps=loops&&loops.has(i)||figures?.has(i)?144:regular;
      for(let j=1;j<=steps;j++){
        const u=i+j/steps,b=visibleTrail(cues,u,grey);
        knots.push(u);
        lengths.push(lengths.at(-1)+Math.max(.001,Math.hypot(b.x-a.x,b.y-a.y)));
        a=b;
      }
    }
    starts.push(lengths.length-1);
    function distance(u){
      const seg=clamp(floor(u)+2,0,starts.length-2);
      const x=mix(starts[seg],starts[seg+1],u+2-seg),j=clamp(floor(x),0,lengths.length-2);
      return mix(lengths[j],lengths[j+1],x-j);
    }
    function index(d){
      let l=0,r=lengths.length-1;
      while(r-l>1){
        const m=(l+r)>>>1;
        if(lengths[m]<=d)l=m;else r=m;
      }
      return mix(knots[l],knots[r],(d-lengths[l])/(lengths[r]-lengths[l]));
    }
    return {distance,index};
  }
  const scopeLead=1.36;
  const performances=new WeakMap();
  // Interpolate travelled distance with shared, monotone tangents. At 120 Hz
  // the nib now changes speed continuously between the 40 Hz music samples.
  function inkDistance(values,k,f){
    const a=values[k],b=values[k+1],d=b-a;
    const tangent=x=>x*d>0?2*x*d/(x+d):0;
    const left=k?tangent(a-values[k-1]):d,right=tangent(values[k+2]-b);
    return mix(a,b,smooth(f))+f*(1-f)*((1-f)*left-f*right);
  }
  function performInk(score,view,i,t,w,h,offset){
    const {cues,rhythm}=score,shift=Math.round(offset*1000)/1000;
    let performance=performances.get(score);
    if(!performance||performance.w!==w||performance.h!==h||performance.shift!==shift){
      const arcs=performance?.arcs||[measureInk(cues,false),measureInk(cues,true)];
      performance={w,h,shift,arcs,runs:new Map()};
      performances.set(score,performance);
    }
    let run=performance.runs.get(i);
    if(!run){
      let first=i,end=i+1;
      while(first&&!cues[first-1].cover)first--;
      while(end<cues.length&&!cues[end].cover)end++;
      const start=first?cues[first].t:0;
      const stop=cues[end]?cues[end].t-(cues[end].scope?scopeLead:0):Infinity;
      // Match the untouched interlude at both boundaries. In the lyric
      // section neither the viewport nor the predicted nib limits travel.
      const entry=first?camera(score,start,w,h,shift):null;
      const exit=cues[end]?camera(score,stop,w,h,shift):null;
      const pens=performance.arcs.map((arc,j)=>{
        const name=j?'echo':'head';
        const from=arc.distance(entry?entry[name]:first-(j?.66:.46));
        const to=exit?arc.distance(exit[name]):Infinity;
        return {name,arc,from,to,values:[from],speed:42};
      });
      run={first,end,start,stop,pens,cursor:first,energy:0,surge:0};
      for(let n=first;n<end;n++)performance.runs.set(n,run);
    }
    const {pens,start,stop,end}=run,gain=score.modes.intensity/100,duet=duets.get(cues);
    if(t>=stop||stop<=start){Object.assign(view,camera(score,t,w,h,shift));return;}
    const hz=40,frame=Math.max(0,t-start)*hz,k=floor(frame);
    // Integrate on audio time, never animation frames. The lead survives
    // line breaks. Slow passages still move, even after the pen leaves view.
    while(pens[0].values.length<=k+2){
      const time=start+pens[0].values.length/hz;
      while(run.cursor+1<end&&time>=cues[run.cursor+1].t)run.cursor++;
      const v=cues[run.cursor],f=clamp((time-v.t)/v.span);
      const beat=rhythm.at(time-shift),drive=rhythm.drive(time-shift);
      const accent=Math.max(beat.kick,beat.echo*.8);
      const power=.46*beat.bass+.54*beat.hit*smooth(1-beat.age/1.1);
      run.energy+=.055*(power-run.energy);
      const attack=Math.max(drive.rise,smooth((accent-run.energy-.21)/.54));
      run.surge=rhythm.local?Math.max(drive.rise,run.surge*.935):Math.max(attack,run.surge*.973);
      const pair=duet?.(time-shift);
      for(const [j,pen] of pens.entries()){
        const {arc,values,from,to}=pen,prev=values.at(-1);
        const base=mix(arc.distance(run.cursor),arc.distance(run.cursor+1),f);
        const stride=(arc.distance(run.cursor+1)-arc.distance(run.cursor))/v.span;
        const swing=(duet?(pair?.hand||0):sin(drive.count*Math.PI/5+.6))*(j?-1:1);
        const pulse=j?beat.echo:beat.kick;
        const energy=smooth((run.energy-.23)/.42);
        // On sustained lines the camera has less distance to catch up.
        // Scale the burst to the available travel, never clamp a tip to the frame.
        const travel=clamp(stride/135);
        const lead=rhythm.local?(score.rail?-112:-247)+119*swing+energy*37+drive.pace*16
          +run.surge*(j?420:600)*(.72+.28*swing)*gain*(.22+.78*travel)
          :(score.rail?-93:-201)+123*swing+energy*60+drive.pace*25
          +run.surge*(j?440:620)*(.72+.28*swing)*gain;
        const cruise=Math.min(265,stride)*(.62+.4*drive.pace);
        const glide=(16+7*drive.pace+5*(1+swing)+17*pulse)*(rhythm.local?.55+.45*travel:1);
        const push=duet?(.55+.45*(j?beat.air:beat.bass))*(1+.32*swing):1;
        const speed=Math.max(glide,cruise+1.35*(base+lead-prev)+pulse*140*gain*push);
        pen.speed+=(speed-pen.speed)*(speed>pen.speed?.155:.083);
        let d=prev+pen.speed/hz;
        if(Number.isFinite(to)){
          const remaining=Math.max(0,stop-time);
          const reserve=Math.min(24,(to-from)/(stop-start)*.55);
          const ceiling=to-reserve*remaining;
          const weight=smooth(1-remaining/Math.min(2.1,stop-start));
          d=mix(Math.min(d,ceiling),ceiling,weight*.075);
          if(remaining<.32)d=mix(d,ceiling,smooth(1-remaining/.32));
        }
        values.push(d);
      }
    }
    const state=penScores.get(cues);
    for(const {name,arc,values} of pens){
      const sample=clamp((penTime(state,t,name==='echo',start,stop,shift)-start)*hz,0,frame);
      const j=floor(sample);
      view[name]=arc.index(inkDistance(values,j,sample-j));
    }
  }
  // A scene change can hide the pens for several bars. Re-enter from
  // behind the reading plane, on the SAME two paths, even after a seek.
  const handoffArcs=new WeakMap();
  // Pressure is a travelling envelope over fixed arc length. No part
  // of the path is recomputed from a live analyser or the current crop.
  function inkWaves(score,t,raw,grey){
    const {rhythm,cues}=score;
    const v=cues.findLast(c=>c.t<=t);
    if(!rhythm||!v||v.cover)return [];
    const events=rhythm.accents,clock=raw-(grey?.115:0),gain=Math.sqrt(score.modes.intensity/100);
    let lo=0,hi=events.length;
    while(lo<hi){
      const m=(lo+hi)>>>1;
      if(events[m].t<=clock)lo=m+1;else hi=m;
    }
    const waves=[];
    for(let i=lo-1;i>=0&&clock-events[i].t<.84;i--){
      const note=events[i],attack=.64*note.hit+.36*(grey?note.air:note.bass);
      const pace=rhythm.drive(note.t).pace;
      const q=(clock-note.t)/(.82-.26*pace);
      if(q>=1||attack<=.05)continue;
      const anchor=score.position(note.t+Math.round((t-raw)*1000)/1000);
      const power=smooth((attack-.25)/.62);
      waves.push({anchor,travel:-192+(292+85*power)*(q+.23*q*(1-q)),
        reach:38+52*power,weight:gain*(.65+2.45*power)*(grey?.72:1),
        alpha:(.23+.77*attack)*sin(Math.PI*q)**1.4,
        split:score.modes.duet?smooth((attack-.58)/.31)*sin(Math.PI*q):0});
    }
    {
      const word=v.words?.reduce((best,w)=>!best||w.d>best.d?w:best,null);
      const timed=word?.d>.95;
      const duration=timed?word.d:v.span;
      const q=(t-(timed?word.t:v.t))/duration;
      if(duration>((v.unit||timed) ? .95 : 2.75)&&q>0&&q<1){
        const swell=sin(Math.PI*q)**2;
        waves.push({anchor:score.position(timed?word.t:v.t),travel:-150+230*q,reach:55+118*swell,
          weight:gain*(grey?1.35:2.1),alpha:.64*swell,split:0});
      }
    }
    return waves;
  }
  const entryMarks=new WeakMap();
  function entryDistances(score,arcs,start,offset,w,h){
    // The chase camera may be a full lyric ahead of the predicted pose.
    // Locate the actual crop once at the cut, never chase a moving edge.
    start=Math.round(start*1e6)/1e6;
    offset=Math.round(offset*1000)/1000;
    const key=[start,offset,w,h].join('/');
    const saved=entryMarks.get(score);
    if(saved?.key===key)return saved.distances;
    const anchor=present(score,camera(score,start,w,h,offset),start,null,w,h,offset);
    const distances=arcs.map((arc,j)=>{
      const last=arc.distance(j?anchor.echo:anchor.head);
      let d=Math.min(last,arc.distance(anchor.u)-.38*w);
      for(let n=0;n<160;n++,d-=16){
        const p=project(anchor,visibleTrail(score.cues,arc.index(d),!!j));
        if(Math.abs(p.x)>w*.5+46||Math.abs(p.y)>h*.515+46)break;
      }
      return d;
    });
    entryMarks.set(score,{key,distances});
    return distances;
  }
  function inkHandoff(score,cam,move,w,h){
    if(!move||score.modes.gesture!=='rhythm')return cam;
    const {start,age,span,exit,offset}=move;
    if(age<0||age>=span||!span)return cam;
    let arcs=performances.get(score)?.arcs||handoffArcs.get(score);
    if(!arcs){
      arcs=[measureInk(score.cues,false),measureInk(score.cues,true)];
      handoffArcs.set(score,arcs);
    }
    const drive=score.rhythm?.drive(start-offset);
    const pace=drive?.pace??.5;
    const beat=score.rhythm?.at(start-offset);
    const force=.55*pace+.45*(beat?.kick??.35);
    const view={...cam};
    const behind=exit?null:entryDistances(score,arcs,start,offset,w,h);
    for(const [j,name] of ['head','echo'].entries()){
      const arc=arcs[j],d=arc.distance(cam[name]);
      const phase=age/span,lag=j*(.16-.07*pace);
      if(exit){
        // Carry momentum through the outgoing dissolve, including the
        // quieter grey offbeat. No stretching of already written ink.
        const q=smooth((phase-lag)/(.9-lag));
        view[name]=arc.index(d+q*Math.min(w*.45,235)*(.6+.55*force)*(j?.79:1));
      }else{
        const q=clamp((phase-lag)/(1-lag));
        const advance=smooth(q+force*.65*q*(1-q));
        view[name]=arc.index(mix(Math.min(behind[j],d),d,advance));
      }
    }
    return view;
  }
  // Sample a separate camera path in audio time. Keys are fixed per score,
  // so a seek, a dropped preview frame and a 120 fps export agree.
  const chaseTracks=new WeakMap();
  function chaseFraming(score,view,i,t,offset){
    const {modes,cues,rail,rhythm}=score;
    if(!modes.chase||!modes.camera)return view;
    const shift=Math.round(offset*1000)/1000;
    let track=chaseTracks.get(score);
    if(!track||track.shift!==shift){
      let begin=0,finish=Infinity;
      const keys=cues.map((v,j)=>{
        const prev=cues[j-1];
        if(!prev||prev.cover)begin=v.t;
        const time=v.t+(v.onset||0),beat=rhythm?.at(time-shift);
        const power=beat?clamp(.48*beat.bass+.32*beat.kick+.2*beat.hit):.45;
        const pickup=rhythm?rhythm.at(time-shift-.23).kick-rhythm.at(time-shift+.16).kick:0;
        const duration=Math.min(prev?.span??v.span,v.span);
        const radius=Math.min(duration*.34,(rail ? .24 : 1.03)*(1.18-.42*power)*100/modes.switchSpeed);
        // Reserve reading time for wide bilingual lines at either end.
        const room=rail?1:1-.57*smooth((Math.max(v.extent||0,prev?.extent||0)-100)/138);
        const lead=room*clamp(.36*sin(time*.91+.8)+.74*(power-.5)+.38*pickup,-.39,.44)*radius;
        return {begin,time,radius,lead,power};
      });
      for(let j=cues.length-1;j>=0;j--){
        if(cues[j].cover)finish=cues[j].t-(cues[j].scope?scopeLead:0);
        keys[j].finish=finish;
      }
      track={keys,shift};chaseTracks.set(score,track);
    }
    const {keys}=track,key=keys[i],v=cues[i];
    const gain=modes.camera/100;
    const gate=smooth((t-key.begin)/.78)*smooth((key.finish-t)/1.15);
    if(!gate)return view;
    const ease=x=>{x=clamp(x);return x*x*x*(10+x*(6*x-15))};
    // Smoothly trade the lead at phrase boundaries. Short words share
    // the rail's integrated velocity instead of stopping at every anchor.
    const f=ease((t-v.t)/v.span);
    const next=keys[i+1]||key;
    const power=mix(key.power,next.power,f);
    const drift=mix(key.lead,next.lead,f);
    const lag=rail ? .036+.031*(1-power) : .085+.085*(1-power);
    function read(clock,focus){
      if(rail)return rail.index(rail.distance(clock+drift-(focus?lag:0)));
      const cross=j=>{
        const k=keys[j];
        if(!k||!j||cues[j].cover||cues[j-1].cover)return 0;
        const r=Math.max(.001,k.radius);
        const delay=focus?Math.min(r*.32,lag):0;
        return ease(.5+(clock-k.time+k.lead-delay)/(2*r));
      };
      const arrival=i&&!cues[i-1].cover?cross(i)-1:0;
      return i+arrival+cross(i+1);
    }
    const u=read(t,false),p=point(cues,u);
    const focus=read(t,true);
    // Keep a little lateral travel even while a long vowel is held.
    // A single phase continues through the entire verse.
    const phase=t*.83+.37*sin(t*.47);
    const reach=rail?5:10;
    const blend=gate*Math.min(1,gain);
    view.x=mix(view.x,p.x+reach*gain*sin(phase),blend);
    view.y=mix(view.y,p.y+4*gain*sin(phase*.83+.3),blend);
    const hold=clamp((v.span-(rail ? .6 : 1.5))/(rail?1.5:2.6));
    const progress=clamp((t-v.t)/v.span);
    const push=hold*ease(progress/.78)*(1-ease((progress-.68)/.32));
    const distance=(rail?465:454)-gain*(11*sin(phase*.74)+(rail?12:27)*push);
    view.z=mix(view.z,p.z-distance,blend);
    view.u=mix(view.u,u,blend);
    view.focusU=mix(view.u,focus,blend);
    return view;
  }
  // Only the visible portion of each path changes here. The prediction
  // clock, world coordinates and history used by camera() remain untouched.
  function present(score,cam,t,scope,w=496,h=310,offset=0){
    if(score.modes.gesture!=='rhythm'||!score.modes.lines||scope)return cam;
    const {cues,rail}=score;
    const i=Math.max(0,cues.findLastIndex(v=>v.t<=t));
    const v=cues[i],next=cues[i+1];
    if(v.solo||v.cover)return cam;
    const view={...cam};
    if(!rail){
      // Keep the reading line near the optical centre through the last
      // syllable. Cross the gap on a gently rounded, shorter camera move.
      const prev=cues[i-1];
      const start=v.t,end=v.t+v.span;
      const window=(a,b)=>Math.min(1.56,.65*Math.min(a.span,b.span))*100/Math.max(80,score.modes.switchSpeed);
      let focus=i;
      if(prev&&!prev.cover&&t<start+window(prev,v)*.55)
        focus-=1-smooth((t-start)/window(prev,v)+.45);
      if(next&&!next.cover&&t>end-window(v,next)*.45)
        focus+=smooth((t-end)/window(v,next)+.45);
      const p=point(cues,focus);
      const easeIn=prev?.cover?smooth((t-start)/Math.min(.7,v.span*.3)):1;
      // Scope preparation owns the camera before the instrumental cue.
      // Reach zero framing offset and zero offset velocity at that handoff.
      const release=next?.scope?next.t-scopeLead:end;
      const easeOut=next?.cover?smooth((release-t)/Math.min(1.36,v.span*.5)):1;
      const strength=.68*easeIn*easeOut;
      view.x=mix(cam.x,p.x,strength);
      view.y=mix(cam.y,p.y,strength);
      view.u=mix(cam.u,focus,strength);
    }
    if(score.rhythm){
      performInk(score,view,i,t,w,h,offset);
      return chaseFraming(score,view,i,t,offset);
    }
    // Without beat analysis retain RC2 timing.
    if(rail){
      // Two strictly increasing reading clocks. The faster pen trades
      // places with the slower one without retracting an existing stroke.
      const phase=sin(t*1.63+.4);
      view.head=Math.min(cam.head,rail.index(rail.distance(t+.14+.49*phase)));
      view.echo=Math.min(cam.echo,rail.index(rail.distance(t+.08-.48*phase)));
    }else{
      const f=clamp((t-v.t)/v.span);
      const route=mix(f,smooth(f),.26);
      // The two tips reach each lyric at different fractions of its span.
      // Shared endpoint keys make the reveal continuous across a cut.
      const key=(n,grey)=>n-.29+(grey?-.24:.24)*sin(n*2.23+.8);
      const reveal=grey=>mix(key(i,grey),key(i+1,grey),route);
      view.head=Math.min(cam.head,reveal(false));
      view.echo=Math.min(cam.echo,reveal(true));
    }
    // Restore the unmodified scope entrance before its first frame.
    const upcoming=cues.find((c,j)=>j>i&&c.cover);
    const until=upcoming?upcoming.t-t-(upcoming.scope?scopeLead:0):Infinity;
    if(until<1.25){
      const k=smooth(1-until/1.25);
      for(const name of ['head','echo','x','y','u'])view[name]=mix(view[name],cam[name],k);
    }
    // Never erase ink already visible as the scope or record recedes.
    const previous=cues.findLastIndex((c,j)=>j<i&&c.cover);
    if(previous>=0){
      const edge=camera(score,cues[previous+1].t,w,h,offset);
      view.head=Math.max(view.head,edge.head);
      view.echo=Math.max(view.echo,edge.echo);
    }
    return chaseFraming(score,view,i,t,offset);
  }

  function project(cam,p) {
    const k=(cam.lens??420)/(p.z-cam.z);
    return {x:(p.x-cam.x)*k+(cam.shiftX||0),y:(p.y-cam.y)*k,k};
  }
  function rearLimit(cues,cam,w,h){
    // A reversed shot can leave by either side or above the frame.
    let u=cam.u-3.8-w/258;
    while(u>-2*w/258-3){
      if([false,true].every(grey=>{
        const p=project(cam,trail(cues,u,grey));
        return Math.abs(p.x)>w/2+90||Math.abs(p.y)>h*.515+90;
      }))break;
      u-=1;
    }
    return u;
  }
  function energy(bins){
    if(!bins?.length)return 0;
    let sum=0;
    for(const n of bins)sum+=(n-128)**2;
    return Math.tanh(Math.sqrt(sum/bins.length)/44);
  }
  // Keep the scope uninterrupted on instrumental tracks.
  function scopeAt(score,t){
    const solo=score.cues[0];
    if(solo.solo)return solo.scope?{cue:solo,mix:1}:null;
    const cue=score.scopes.find(v=>t>v.t-scopeLead&&t<v.t+v.span);
    if(!cue)return null;
    const age=t-cue.t,left=cue.span-age;
    // Clear the lens before the travelling shot. Reverse the stages on exit.
    const entering=age<cue.span/2;
    const time=entering?(cue.t===0?2.01:age+scopeLead):
      (cue===score.cues.at(-1)?2.01:left);
    const ready=smooth(time/.48);
    // With no pen tips to prepare, dissolve directly into the incoming lyric.
    const travel=score.modes.lines?smooth((time-.48)/1.53):smooth(time/scopeLead);
    return {cue,age,ready,travel,entering,mix:travel};
  }
  // Only morph on the side of a break that actually borders the ink.
  // A depth group or another interlude keeps its own direct dissolve.
  function sceneScope(score,t,part){
    if(!part)return scopeAt(score,t);
    if(part.scene==='lines')return part.toScope?scopeAt(score,t):null;
    if(part.scene!=='scope')return null;
    const morph=scopeAt(score,t);
    if(morph&&(morph.entering?part.fromLines:part.toLines))return morph;
    return {cue:score.cues.findLast(v=>v.cover&&v.t<=t)||score.cues[0],mix:1};
  }
  function scopeCamera(cam,part,w){
    if(!part?.travel)return cam;
    const p=part.travel;
    const direction=part.cue.dir*(part.entering?1:-1);
    return {...cam,x:cam.x+direction*p*Math.min(w*.18,96),
      y:cam.y+16*p,z:cam.z+42*p};
  }
  function bottomWave(bins,h){
    const wave=[];
    for(let j=0;j<=96;j++){
      let peak=0;
      if(bins?.length){
        const end=Math.ceil((j+1)*bins.length/97);
        for(let b=floor(j*bins.length/97);b<end;b++){
          const value=bins[b]-128;
          if(Math.abs(value)>Math.abs(peak))peak=value;
        }
      }
      const envelope=sin(Math.PI*j/96)**.55;
      wave.push({x:(j-48)*1.39,y:h*.395+envelope*18*Math.tanh(peak/54)});
    }
    return wave;
  }
  // Sample the two projected pen paths and the same mini waveform used by
  // the lyric view. Keep the densest samples near the camera, not the tail.
  function sourceTrace(b,cues,cam,w,h,bins,direction,ready=0){
    if(b===0){
      const wave=bottomWave(bins,h);
      return Array.from({length:481},(_,j)=>{
        const i=Math.min(95,floor(j/5)),a=wave[i],z=wave[i+1],f=j/5-i;
        return {x:mix(a.x,z.x,f),y:mix(a.y,z.y,f),alpha:smooth(Math.min(j,480-j)/34)};
      });
    }
    const grey=b===2,tip=grey?cam.echo:cam.head;
    const rear=cues[0].rail?rearLimit(cues,cam,w,h):cam.u-3.8-w/258,points=[];
    for(let j=0;j<=480;j++){
      const q=(j-240)/240;
      const u=cam.u+(q<0?(cam.u-rear)*q*(.25+.75*q*q):(tip-cam.u)*q);
      const p=project(cam,visibleTrail(cues,u,grey));
      p.alpha=smooth((u-rear)/1.16);
      points.push(p);
    }
    // Continue only the leading segment beyond the crop. The existing stroke
    // keeps its projection, including when a lyric sits on a returning row.
    if(ready){
      const end=points[480],before=points[476];
      const length=Math.max(0,w*.5+78-direction*end.x)*ready;
      if(length>0){
        const slope=clamp((end.y-before.y)/Math.max(1,Math.abs(end.x-before.x)),-.8,.8);
        const extra=Math.ceil(length/3);
        for(let j=1;j<=extra;j++){
          const d=length*j/extra;
          points.push({x:end.x+direction*d,y:end.y+46*slope*(1-Math.exp(-d/46)),alpha:1});
        }
        const front=points.splice(240);
        for(let j=0;j<=240;j++){
          const k=j*(front.length-1)/240,i=Math.min(floor(k),front.length-2);
          points.push({x:mix(front[i].x,front[i+1].x,k-i),y:mix(front[i].y,front[i+1].y,k-i),alpha:1});
        }
      }
    }
    let distance=0;
    for(let i=480;i>=0&&distance<24;i--){
      const p=points[i];
      p.alpha*=smooth(distance/24);
      if(i)distance+=Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y);
    }
    return direction<0?points.reverse():points;
  }
  function scopePoint(source,f,w,h,u,y){
    const x=(w+64)*(u-.5),v=h*.015+y;
    if(!source)return {x,y:v,alpha:1};
    const edge=smooth(Math.min(u,1-u)*(w+64)/28);
    return {x:mix(source.x,x,f),y:mix(source.y,v,f),
      alpha:mix(source.alpha,edge,smooth((f-.65)/.32))};
  }
  // Interpolate the beat clock with matching velocities on each side of a beat.
  function danceBeat(beats,time){
    if(!(beats?.length>1))return time/.6;
    const at=i=>typeof beats[i]==='number'?beats[i]:beats[i]?.time;
    let lo=0,hi=beats.length-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(at(mid)<=time)lo=mid;else hi=mid;
    }
    const span=at(hi)-at(lo);
    if(!(span>0))return time/.6;
    const p=(time-at(lo))/span;
    if(p<=0||p>=1)return lo+p;
    const m=lo?2*span/(at(hi)-at(lo-1)):1;
    const n=hi<beats.length-1?2*span/(at(hi+1)-at(lo)):1;
    return lo+smooth(p)+p*(1-p)*((1-p)*m-p*n);
  }
  // Forward/backward filters split the signal without shifting peaks in time.
  // The three residuals sum back to the original waveform.
  function scopeBands(bins,rate=48000){
    const input=Float32Array.from(bins||[],v=>v-128);
    function lowpass(hz){
      const a=1-Math.exp(-2*Math.PI*hz/rate);
      const y=input.slice();
      for(let i=1;i<y.length;i++)y[i]=mix(y[i-1],y[i],a);
      for(let i=y.length-2;i>=0;i--)y[i]=mix(y[i+1],y[i],a);
      return y;
    }
    const low=lowpass(180),body=lowpass(2100);
    return [low,body.map((v,i)=>v-low[i]),input.map((v,i)=>v-body[i])];
  }
  // Each trace has its own time base and rising-edge trigger. A little drift
  // keeps the treble moving while the bass remains easy to follow.
  function scopeSweep(samples,band,t){
    const n=480,out=new Float32Array(n+1),length=samples.length;
    if(length<4)return {out,level:0};
    let power=0;
    for(const x of samples)power+=x*x;
    const rms=Math.sqrt(power/length);
    const level=Math.tanh(rms/[22,15,6][band]);
    const span=Math.min(length*.79,[870,565,154][band]);
    const margin=length-span-1;
    let start=floor(margin*.12);
    for(let i=start+1;i<margin*.86;i++){
      if(samples[i-1]<=0&&samples[i]>0){start=i;break;}
    }
    start+=Math.min(margin*.08,6)*sin(t*1.42+band*2);
    for(let j=0;j<=n;j++){
      const x=clamp(start+span*j/n,0,length-1.001),i=floor(x);
      const v=mix(samples[i],samples[i+1],x-i);
      out[j]=Math.tanh(v/(1.7*rms+2));
    }
    return {out,level};
  }
  // Follow sung phrases, including any lead-in before the final five.
  const order=[1,0,2,3]; // left, top, right, bottom
  const slotFor=(j,count)=>j===count-1?4:order[j%4];
  const bars=[[-298,-166,166,-166],[-264,-192,-264,79],[273,-113,273,200],[-204,162,303,162]];
  const leadIn=[[60,-71],[-38,-47],[86,33],[-41,82]];
  const stops=[[43,-114],[-177,-35],[148,-8],[-55,122],[21,50]];
  function nearestBeat(beats,target,offset=0){
    if(!beats?.length)return target;
    const at=i=>(typeof beats[i]==='number'?beats[i]:beats[i]?.time)+offset;
    let lo=0,hi=beats.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(at(mid)<target)lo=mid+1;else hi=mid;
    }
    const a=at(lo-1),b=at(lo);
    const near=lo===0?b:lo===beats.length||target-a<b-target?a:b;
    return Math.abs(near-target)<.125?near:target;
  }
  function frameShot(score,t,w,h,beats,offset=0,locked=null){
    const scene=locked||score.frames.find(f=>t>=f.start-.68&&t<f.end);
    if(!scene)return null;
    const {group,start,end}=scene,last=group.at(-1);
    const enter=start===0?1:smooth((t-start+.68)/.66);
    const exit=last===score.cues.at(-1)?0:smooth(1-(end-t)/Math.min(.68,last.span*.26));
    const opacity=locked?1:enter*(1-exit);
    const finalLine=scene.overview?.group.at(-1);
    const resolve=finalLine?smooth((t-finalLine.t)/Math.min(.85,finalLine.span*.42)):0;
    if(resolve===1){
      const wide=frameShot(score,t,w,h,beats,offset,scene.overview);
      return {...wide,opacity,resolve};
    }
    // Keep both cameras travelling throughout the overlap.
    const layers=[];
    let focus=0;
    for(let j=scene.wide?group.length-1:0;j<group.length;j++){
      const v=group[j],slot=v.plane.slot;
      const beat=v.unit||scene.wide?v.t:nearestBeat(beats,v.t,offset);
      const next=group[j+1]?(v.unit?group[j+1].t:nearestBeat(beats,group[j+1].t,offset)):end;
      const ramp=(at,span)=>v.unit?smooth((t-at)/Math.min(.46,span*.86)+.45):
        smooth(((t-at)*(score.modes.switchSpeed/100)+.47)/.72);
      const weight=scene.wide?1:(j?ramp(beat,Math.min(v.span,group[j-1].span)):1)*
        (j===group.length-1?1:1-ramp(next,Math.min(v.span,group[j+1].span)));
      if(weight<=0)continue;
      const clock=t;
      const duration=next-beat;
      const phase=clamp((t-beat+.47)/(duration+.72));
      // Mild easing with nonzero entry and exit velocity.
      const q=mix(phase,smooth(phase),.28);
      const wide=Math.min(w/640,h/448);
      const settle=locked?Math.min(.95,duration*.44):0;
      const pull=slot===4?smooth((t-beat+.47)/Math.max(.25,duration+.47-settle)):0;
      const dir=j%2?-1:1;
      const plane=v.plane;
      const travel=clamp(duration/1.6,.96,1)*v.motion;
      const reveal=clamp(v.span/1.9,.78,1)*Math.min(1.2,v.motion);
      const approach=clamp(1.05/v.fit,1,1.38);
      const zoom=slot===4?wide*Math.pow(1.86,reveal*(1-pull)):
        [1.22,1.18,1.23,1.20][slot]*approach*Math.pow(1.24,dir*travel*(q-.5));
      // Fixed lens throughout a shot. Dolly in Z instead of resizing text.
      const lens=wide*600;
      // Carry the dolly through the wide shot and into the dissolve. Integrate
      // a velocity ramp so the camera is already moving when focus settles.
      const elapsed=t-next+settle+.32;
      const glide=slot===4&&locked&&elapsed>0
        ?(elapsed<.32?elapsed*elapsed/.64:elapsed-.16)*v.motion:0;
      let distance=lens*plane.unit/zoom+16*glide;
      // A shared lateral arc carries motion through the zoom reversals.
      const arc=(t-start)*.57;
      let x=slot===4?8*(1-pull):plane.x*.9+v.motion*(9*sin(arc)+dir*(q-.5)*6);
      let y=slot===4?13*(1-pull):plane.y*.92+v.motion*(5*cos(arc)+(q-.5)*4);
      const layer={j,slot,lens,pull,clock,weight};
      if(score.modes.chase&&score.modes.gesture==='rhythm'&&slot!==4&&v.motion){
        // Off-axis horizontal arc: shift the lens to keep the reading
        // plane framed. Nearer planes get more parallax. No camera roll.
        const pace=clamp(duration/1.4),motion=Math.min(v.motion,1.35)*(.42+.58*pace);
        const angle=.14*motion*sin((t-start)*.94);
        const radius=distance*Math.exp(-dir*motion*(q-.5)*.14);
        distance=radius*cos(angle);
        const sweep=radius*sin(angle);
        x+=sweep+dir*motion*(q-.5)*8;
        layer.shiftX=lens*sweep/distance;
        const settleFocus=1-smooth((t-beat+.09)/Math.min(.48,Math.max(.14,duration*.38)));
        layer.focusDistance=distance*(1+motion*.15*settleFocus);
      }
      layers.push({...layer,x,y,z:plane.z-distance,distance,zoom:lens*plane.unit/distance});
      focus=Math.max(focus,4*weight*(1-weight));
    }
    if(resolve>0){
      const wide=frameShot(score,t,w,h,beats,offset,scene.overview);
      for(const layer of layers)layer.weight*=1-resolve;
      layers.push({...wide.layers[0],group:wide.group,weight:resolve});
      focus*=1-resolve;
    }
    const center=key=>layers.reduce((n,a)=>n+a[key]*a.weight,0);
    return {group,layers,time:t,x:center('x'),y:center('y'),zoom:center('zoom'),pull:center('pull'),opacity,focus,resolve};
  }
  function projectPlane(cam,plane){
    const depth=plane.z-cam.z;
    if(depth<=20)return null;
    const p=project(cam,plane);
    // Circle of confusion is proportional to the difference in inverse depth.
    // Stop down for the final wide view so the whole arrangement is sharp.
    const coc=cam.lens*Math.abs(1/depth-1/(cam.focusDistance??cam.distance))*(1-cam.pull);
    return {...p,depth,size:p.k*plane.size,blur:Math.min(5,coc*3.8),
      visibility:smooth((depth-20)/55)};
  }
  const lyricTime=(raw,offset=0,delay=100)=>Math.max(0,raw+offset-delay/1000);
  if(typeof module==='object' && module.exports && typeof document==='undefined'){
    module.exports={penFigures,penTime,inkMood,symbolFor,inkWaves,inkDistance,inkHandoff,visibleTrail,analysePCM,validPulses,wantsAnalysis,beatSource,present,wordLife,sceneScope,preferences,sanitize,markers,songKey,schedule,scopeCamera,bottomWave,sourceTrace,scopePoint,scopeBands,scopeSweep,scopeAt,danceBeat,lyricTime,projectPlane,nearestBeat,frameShot,tipRate,rearLimit,scenes,energy,plan,point,trail,camera,project};return;
  }

  // Run the same scene code in a dedicated worker when WebCodecs is available.
  if(workerMode){
    self.onmessage=async({data})=>{
      try{
        if(data.analyse){self.postMessage({pulses:analysePCM(data.analyse,data.rate)});return;}
        const result=await renderMovie(data,new AbortController().signal,
          progress=>self.postMessage({progress}));
        self.postMessage({result});
      }catch(err){
        self.postMessage({error:err.userMessage||'后台编码失败，请尝试其他画质',reason:err.name});
      }
    };
    self.postMessage({ready:!!metrics,codecs:typeof VideoEncoder==='function'&&typeof AudioEncoder==='function'});
    return;
  }
  const scriptUrl=document.currentScript?.src;
  if(document.getElementById('flowlyrics-stage'))return;
  const canvas=document.createElement('canvas');
  canvas.id='flowlyrics-stage';
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;display:none';
  // The desktop shell is transformed and therefore creates its own stacking context.
  // Mount next to the native stage so the shell's controls stay above the artwork.
  const nativeStage=document.getElementById('canvas-container');
  const bar=document.getElementById('bottom-bar');
  if(!nativeStage||!bar)return;
  nativeStage.after(canvas);
  const preview=createRenderer(canvas);
  if(!preview){canvas.remove();return;}
  const {resize,draw,textures,home}=preview;
  const timingOffset=()=>window.getActiveLyricTimingOffsetSeconds?.()??
    ((window.getAdjustedLyricPlaybackTime?.(60)??60)-60);
  function beatSource(map){
    return map?.cameraBeats?.length?map.cameraBeats:map?.beats?.length?map.beats:map?.kicks;
  }
  // IndexedDB stores only versioned content digests, timestamps and onset
  // descriptors. A failed or disabled store never prevents playback/export.
  function pulseStore(action,key,beats){
    return new Promise(resolve=>{
      let db,settled=false;
      const finish=result=>{settled=true;clearTimeout(timer);db?.close();resolve(result)};
      const timer=setTimeout(()=>finish(null),2500);
      let open;
      try{open=indexedDB.open('FlowLyrics-Pulses',1)}catch{return finish(null)}
      open.onupgradeneeded=()=>open.result.createObjectStore('tracks',{keyPath:'key'}).createIndex('created','created');
      open.onerror=open.onblocked=()=>finish(null);
      open.onsuccess=()=>{
        db=open.result;
        if(settled){db.close();return}
        try{
          const tx=db.transaction('tracks',action==='get'?'readonly':'readwrite');
          const tracks=tx.objectStore('tracks');
          let result=true;
          tx.oncomplete=()=>finish(result);
          tx.onabort=()=>finish(null);
          if(action==='get'){
            const request=tracks.get(key);
            request.onsuccess=()=>{result=validPulses(request.result?.beats)?request.result.beats:null};
          }else if(action==='clear')tracks.clear();
          else{
            tracks.put({key,beats,created:Date.now()});
            const keys=tracks.index('created').getAllKeys();
            keys.onsuccess=()=>{for(const id of keys.result.slice(0,-100))tracks.delete(id)};
          }
        }catch{finish(null)}
      };
    });
  }
  function pulseWorker(pcm,rate,signal){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(scriptUrl,{name:'FlowLyrics local audio'});
      const finish=(data,error)=>{
        clearTimeout(timer);signal.removeEventListener('abort',cancel);worker.terminate();
        if(error)reject(error);else resolve(data);
      };
      const cancel=()=>finish(null,signal.reason);
      const timer=setTimeout(()=>finish(null,Error('Audio analysis timeout')),30000);
      signal.addEventListener('abort',cancel,{once:true});
      worker.onerror=()=>finish(null,Error('Audio worker unavailable'));
      worker.onmessage=({data})=>{
        if(data.error)finish(null,Error(data.error));
        else if(data.pulses)finish(data.pulses);
      };
      worker.postMessage({analyse:pcm,rate},[pcm.buffer]);
    });
  }
  let cacheEpoch=0;
  async function localPulses(bytes,signal){
    signal.throwIfAborted();
    if(!bytes.byteLength||bytes.byteLength>64*1024*1024)throw Error('Audio size');
    const epoch=cacheEpoch;
    const digest=await crypto.subtle?.digest('SHA-256',bytes).catch(()=>null);
    const key=digest&&'2:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    const cached=key&&await pulseStore('get',key);
    signal.throwIfAborted();
    if(cached)return {beats:cached,cache:'命中缓存'};
    const audio=await new OfflineAudioContext(1,1,12000).decodeAudioData(bytes);
    signal.throwIfAborted();
    if(audio.duration>900)throw Error('Long audio');
    const pcm=audio.getChannelData(0).slice();
    if(audio.numberOfChannels>1){
      const other=audio.getChannelData(1);
      for(let i=0;i<pcm.length;i++)pcm[i]=(pcm[i]+other[i])*.5;
    }
    const beats=await pulseWorker(pcm,audio.sampleRate,signal);
    signal.throwIfAborted();
    if(!validPulses(beats))throw Error('Invalid analysis');
    const stored=key&&epoch===cacheEpoch&&await pulseStore('put',key,beats);
    return {beats,cache:stored?'已缓存':'仅本次'};
  }
  let analysisTask;
  function stopAnalysis(){
    analysisTask?.controller.abort();analysisTask=null;
  }
  function resolvePulses(song,a,beats){
    const url=song.localUrl||a.currentSrc||a.src;
    const wants=wantsAnalysis(settings,song,url,beats);
    const label=motionBox.querySelector('[data-beat-status]');
    const fallback=beats?.length>=2?'MR 拍点':'歌词计时';
    const message=text=>{if(label.textContent!==text)label.textContent=text};
    if(!wants||a.duration>900){
      if(analysisTask)stopAnalysis();
      message(wants?'长音频 · '+fallback:settings.analysis==='local'?'非本地音源 · '+fallback:fallback);
      return beats;
    }
    if(analysisTask?.song!==song||analysisTask.url!==url){
      stopAnalysis();
      const controller=new AbortController(),signal=controller.signal;
      const task=analysisTask={song,url,controller};
      task.promise=(async()=>{
        const response=await fetch(url,{signal});
        if(!response.ok||Number(response.headers.get('Content-Length'))>64*1024*1024)throw Error('Audio unavailable');
        return localPulses(await response.arrayBuffer(),signal);
      })().then(result=>{
        if(task===analysisTask)task.result=result;
        return result;
      }).catch(()=>{if(task===analysisTask)task.failed=true;return null});
    }
    const {result,failed}=analysisTask;
    message(failed?'分析不可用 · '+fallback:!result?'正在本机分析…':result.beats.length?
      '本机 · '+result.beats.length+' 个重音 · '+result.cache:'未检测到连续重音 · '+fallback);
    return result?.beats.length?result.beats:beats;
  }
  const playbackMap=()=>window.djMode?.active&&window.currentDjBeatMap||window.currentBeatMap;
  const playbackBeats=()=>beatSource(playbackMap());
  const kickTimes=rows=>Array.from(rows||[],b=>b?.time??b).filter(Number.isFinite);

  // The scene stays on Canvas. Only the final color, bloom and grain pass
  // uses a second surface, so losing a GPU context never takes down playback.
  function makeGrade(){
    const surface=newSurface(),gl=surface.getContext('webgl2',{alpha:false,antialias:false,depth:false});
    if(!gl)return null;
    const program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,'#version 300 es\n'+source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`out vec2 uv;
      void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        uv=vec2(p.x,1.-p.y);gl_Position=vec4(2.*p-1.,0.,1.);}`);
    attach(gl.FRAGMENT_SHADER,`precision highp float;
      uniform sampler2D scene;
      uniform vec3 tint;
      uniform vec4 fx;
      in vec2 uv;out vec4 result;
      void main(){
        vec3 c=texture(scene,uv).rgb;
        if(fx.x<-.2)c=1.-c;
        vec3 blend=fx.x>0.?c*tint:1.-(1.-c)*(1.-tint);
        c=mix(c,blend,abs(fx.x));
        vec2 d=uv-vec2(.5,.45);
        float shade=length(d)*abs(fx.y)*.65;
        vec2 texel=2./vec2(textureSize(scene,0));
        vec3 glow=(texture(scene,uv+texel).rgb+texture(scene,uv-texel).rgb+
          texture(scene,uv+texel*vec2(1.,-1.)).rgb+texture(scene,uv-texel*vec2(1.,-1.)).rgb)*.25;
        c+=max(glow-.72,0.)*.12*max(0.,fx.y);
        c=mix(c,fx.y>0.?vec3(.09):vec3(1.),shade);
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy+fx.w,vec2(.06711,.00584))))-.5;
        result=vec4(c+fx.z*noise,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    const color=gl.getUniformLocation(program,'tint'),fx=gl.getUniformLocation(program,'fx');
    return (canvas,ctx,tint,look,time)=>{
      if(gl.isContextLost())return false;
      if(surface.width!==canvas.width||surface.height!==canvas.height){
        surface.width=canvas.width;surface.height=canvas.height;gl.viewport(0,0,canvas.width,canvas.height);
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
      const hex=parseInt(tint?.slice(1)||'ffffff',16);
      gl.uniform3f(color,(hex>>16)/255,((hex>>8)&255)/255,(hex&255)/255);
      const strength=look.theme==='midnight'?-.54:look.theme==='paper'?-.18:tint?.54:0;
      gl.uniform4f(fx,strength,(look.light-100)/100,look.grain*(look.theme==='cinema'?.0007:.0001),floor(time*25));
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(gl.getError()!==gl.NO_ERROR)return false;
      ctx.drawImage(surface,0,0);return true;
    };
  }
  // Playback and offline encoding have independent texture caches and surfaces.
  function createRenderer(canvas){
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)return;
    const ink='#1e3036';
    const pi=Math.PI;
    let width,height,scale,paper,look=defaults,gpuGrade;
    const diffusion=newSurface();
    const soft=diffusion.getContext('2d');
    const channels=newSurface();
    const rgb=channels.getContext('2d');
    const fog=newSurface();
    fog.width=96;fog.height=64;
    const grain=fog.getContext('2d');
    // A fixed, low-resolution texture gives the frame scene a cloudy paper edge.
    for(let y=0;y<64;y++)for(let x=0;x<96;x++){
      const n=sin(x*127.1+y*311.7)*43758.5453;
      grain.fillStyle='rgba(106,79,94,'+((n-floor(n))*.13)+')';
      grain.fillRect(x,y,1,1);
    }
    function resize(fixedWidth,fixedHeight) {
      const cap={eco:1920,balanced:1920,high:2560,ultra:3840};
      const ratio=fixedWidth?1:Math.min(devicePixelRatio||1,cap[settings.performance]/Math.max(1,innerWidth,innerHeight*16/9));
      const w=fixedWidth||Math.max(1,Math.round(innerWidth*ratio)),h=fixedHeight||Math.max(1,Math.round(innerHeight*ratio));
      if(w===width && h===height)return false;
      canvas.width=width=w;canvas.height=height=h;
      scale=Math.min(w,h)/310;
      channels.width=Math.min(w,1440);
      channels.height=Math.max(1,Math.round(h*channels.width/w));
      diffusion.width=Math.max(1,Math.round(w/Math.max(3,scale*2.8)));
      diffusion.height=Math.max(1,Math.round(h/Math.max(3,scale*2.8)));
      paper=newSurface();
      paper.width=w;paper.height=h;
      const c=paper.getContext('2d');
      const g=c.createRadialGradient(w*.46,h*.41,0,w*.46,h*.41,Math.hypot(w,h)*.62);
      g.addColorStop(0,'#fffaf0');g.addColorStop(.54,'#f7efde');g.addColorStop(1,'#dfcdb9');
      c.fillStyle=g;c.fillRect(0,0,w,h);
      const data=c.getImageData(0,0,w,h);
      let seed=207;
      for(let i=0;i<data.data.length;i+=4) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const delta=(seed>>>29)-3;
        for(let j=0;j<3;j++) data.data[i+j]+=delta;
      }
      c.putImageData(data,0,0);return true;
    }
    function stroke(points,alpha,weight){
      ctx.beginPath();
      points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.globalAlpha=clamp(alpha);ctx.lineWidth=weight;ctx.stroke();
    }
    const paths=new WeakMap();
    function fillRibbon(edges){
      ctx.beginPath();
      for(const p of edges)ctx.lineTo(p[0],p[1]);
      for(let i=edges.length-1;i>=0;i--)ctx.lineTo(edges[i][2],edges[i][3]);
      ctx.closePath();ctx.fill();
    }
    // A single continuous nib silhouette. A linear gradient measured from
    // end to end used to erase both sides of a tight bend or a heart.
    function writeNib(points,alpha,weight,pulse){
      let k=points.length-1,d=0;
      const reach=36+16*pulse,edges=[];
      while(k>=0){
        const p=points[k],a=points[k-1]||p,b=points[k+1]||p;
        const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
        if(len>1e-6){
          const pressure=1+(.45+.85*pulse)*smooth(d/14)*(1-smooth((d-14)/(reach-14)));
          const r=weight*.5*smooth(d/16)*pressure/len;
          edges.push([p.x-dy*r,p.y+dx*r,p.x+dy*r,p.y-dx*r]);
        }
        if(d>=reach||!k)break;
        d+=Math.hypot(p.x-a.x,p.y-a.y);k--;
      }
      if(k)stroke(points.slice(0,k+1),alpha,weight);
      if(edges.length<2)return;
      ctx.save();ctx.fillStyle=ctx.strokeStyle;ctx.globalAlpha=clamp(alpha);
      fillRibbon(edges);ctx.restore();
    }
    function drawTrail(score,cam,flow,rawTime,t){
      const {cues}=score,beat=score.rhythm?.at(rawTime);
      // Fade by distance along the stroke. A screen-space gradient would cut off
      // the returning branch at a U-turn. Keep the tail invisible on wide screens.
      const grid=72,rear=rearLimit(cues,cam,width/scale,height/scale);
      let cache=paths.get(cues);
      if(!cache){cache=[new Map(),new Map()];paths.set(cues,cache);}
      for(const grey of [true,false]){
        const tip=grey?cam.echo:cam.head;
        const alpha=flow*(grey?.6:.8);
        ctx.strokeStyle=grey?'#797c80':'#202125';
        const path=cache[+grey];
        const at=(u,n)=>{
          if(n===undefined)return project(cam,visibleTrail(cues,u,grey));
          if(!path.has(n)){
            if(path.size>=2048)path.delete(path.keys().next().value);
            path.set(n,visibleTrail(cues,u,grey));
          }
          return project(cam,path.get(n));
        };
        const loops=!grey&&heartSpans(cues),figures=penFigures(cues);
        let points=[at(rear)],last=0;
        for(let n=floor(rear*grid)+1;n<=Math.ceil(tip*grid);n++){
          const u=Math.min(tip,n/grid);
          const loop=loops&&loops.get(floor(u));
          if(figures?.has(floor(u-1e-9))||loop&&Math.abs(u-loop.center)<.24){
            for(let j=1;j<4;j++){
              const k=n-1+j/4;
              if(k/grid>rear&&k/grid<u)points.push(at(k/grid,k));
            }
          }
          const fade=smooth((cues[0].rail?u-rear:u-cam.u+3.8+width/scale/258)/1.16);
          const opacity=Math.round(fade*18)/18;
          points.push(at(u,u===tip?undefined:n));
          if(opacity!==last||u===tip){
            const weight=(grey?.64:.84)*(1+.32*(grey?beat?.echo||0:beat?.kick||0));
            // Taper only the last few projected pixels. A single continuous
            // gradient here avoids overlapping round caps at the moving tip.
            if(u===tip&&points.length>2&&score.modes.gesture==='rhythm'){
              const pulse=(grey?beat?.echo:beat?.kick)||0;
              writeNib(points,alpha*opacity,weight,pulse*Math.sqrt(score.modes.intensity/100));
            }else if(u===tip&&points.length>2){
              const end=points.at(-1);
              let k=points.length-2;
              while(k>0&&Math.hypot(points[k].x-end.x,points[k].y-end.y)<24)k--;
              const base=points[k];
              if(k)stroke(points.slice(0,k+1),alpha,weight);
              const brush=ctx.createLinearGradient(base.x,base.y,end.x,end.y);
              const color=grey?'#797c80':'#202125';
              brush.addColorStop(0,color);brush.addColorStop(.32,color+'ec');brush.addColorStop(1,color+'00');
              ctx.strokeStyle=brush;
              stroke(points.slice(k),alpha,weight);
            }else stroke(points,alpha*(last+opacity)/2,weight);
            points=[points.at(-1)];
          }
          last=opacity;
        }
        if(!grey&&figures?.size){
          for(let i=Math.max(0,floor(rear));i<=Math.min(cues.length-1,floor(tip));i++){
            if(figures.get(i)?.kind!=='rain')continue;
            for(let j=0;j<5;j++){
              const u=i+.12+j*.135;
              if(u>tip)break;
              const q=(tip-u)/.27;
              if(q<=0||q>=1)continue;
              const p=at(u),fade=smooth((tip-u)/.055)*sin(Math.PI*q);
              ctx.save();ctx.globalAlpha=alpha*fade;ctx.fillStyle='#32383e';
              ctx.beginPath();ctx.ellipse(p.x,p.y+q*q*63,1.46,2.1+q*2.7,0,0,2*Math.PI);ctx.fill();ctx.restore();
            }
          }
        }
        const arc=performances.get(score)?.arcs[+grey];
        if(!arc||!beat)continue;
        const end=arc.distance(tip),begin=arc.distance(rear);
        for(const wave of inkWaves(score,t,rawTime,grey)){
          const {travel,anchor,reach,weight,split}=wave;
          const center=arc.distance(anchor)+travel;
          const left=Math.max(begin,center-reach),right=Math.min(end,center+reach);
          if(right-left<2||wave.alpha<.005)continue;
          const count=Math.ceil((right-left)/2.6),edge=[],echo=[];
          let prev=at(arc.index(left-1)),p=at(arc.index(left));
          for(let i=0;i<=count;i++){
            const d=mix(left,right,i/count);
            const next=at(arc.index(d+(right-left)/count));
            const dx=next.x-prev.x,dy=next.y-prev.y,len=Math.hypot(dx,dy)||1;
            const f=smooth(1-Math.abs(d-center)/reach)*smooth((end-d)/18)*smooth((d-begin)/75);
            const r=weight*.5*f/len;
            edge.push([p.x-dy*r,p.y+dx*r,p.x+dy*r,p.y-dx*r]);
            if(split>.01){
              const lift=(grey?-1:1)*8*split*f/len;
              echo.push({x:p.x-dy*lift,y:p.y+dx*lift});
            }
            prev=p;p=next;
          }
          ctx.save();
          ctx.globalAlpha=clamp(alpha*wave.alpha);
          ctx.fillStyle=ctx.strokeStyle=grey?'#545a60':'#15171a';
          fillRibbon(edge);
          if(echo.length)stroke(echo,alpha*wave.alpha*split*.72,.54);
          ctx.restore();
        }
      }
      ctx.strokeStyle=ink;
    }
    let trace,filmGrain,gate,stock,stockFrame;
    function fixedStock(t){
      // At 120 fps each 25 Hz film exposure spans four or five wave frames.
      if(stock&&(stock.width!==width||stock.height!==height||stock.grain!==look.grain)){
        stock=undefined;stockFrame=undefined;
      }
      const frame=floor(t*25);
      if(!stock||stockFrame!==frame){
        film(t,1);
        if(!stock){stock=newSurface();stock.width=width;stock.height=height;stock.grain=look.grain;}
        stock.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
        stockFrame=frame;
      }else{
        ctx.setTransform(1,0,0,1,0,0);
        ctx.globalAlpha=1;
        ctx.drawImage(stock,0,0);
      }
    }
    function film(t,alpha,direction=1){
      ctx.save();
      ctx.setTransform(1,0,0,1,0,0);
      // Light passes through aged yellow stock while the camera travels.
      // The image gate stays locked to the screen after the move.
      const center=width*(.5+direction*(1-alpha)*.31);
      const wash=ctx.createRadialGradient(center,height*.45,0,center,height*.45,Math.hypot(width,height)*.66);
      wash.addColorStop(0,'#fff4c8');wash.addColorStop(.58,'#f4e2a7');wash.addColorStop(1,'#c6a36a');
      ctx.globalAlpha=alpha;ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);
      if(!filmGrain){
        const tile=newSurface();tile.width=tile.height=256;
        const c=tile.getContext('2d'),pixels=c.createImageData(256,256);
        let seed=1729;
        for(let i=0;i<pixels.data.length;i+=4){
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=seed>>>24;
          pixels.data[i+3]=255;
        }
        c.putImageData(pixels,0,0);filmGrain=ctx.createPattern(tile,'repeat');
      }
      const frame=floor(t*25),dx=frame*73%256,dy=frame*137%256;
      // Coarse moving emulsion over a fine grain layer at 25 film frames/s.
      ctx.fillStyle=filmGrain;
      for(const [size,amount] of [[1,.043],[Math.max(2,scale),.103]]){
        ctx.save();ctx.scale(size,size);ctx.translate(-dx,-dy);
        ctx.globalAlpha=amount*alpha*look.grain/100;
        ctx.fillRect(dx,dy,width/size+1,height/size+1);
        ctx.restore();
      }
      // Dust clumps last two exposures. Longer curved hairs persist briefly.
      const noise=(seed,i)=>{const k=sin((seed*137+i)*78.233)*43758.5453;return k-floor(k);};
      const rand=i=>noise(floor(frame/2),i);
      const density=smooth(alpha);
      // Fine parallel abrasions drift by a fraction of a pixel. A few deeper
      // cuts persist for several exposures with occasional breaks in the emulsion.
      ctx.lineCap='round';ctx.strokeStyle='#21160c';
      for(let i=0;i<15;i++){
        const deep=i<4;
        const reel=floor((frame+11*i)/(deep?19:64));
        const anchor=noise(reel,501+i);
        const x=(deep?(.07+anchor*.86):(.13+anchor*.27))*width
          +scale*(.26*sin(t*3+i)+.14*rand(240+i));
        const drift=scale*(noise(reel,601+i)-.5)*2;
        ctx.lineWidth=scale*(deep?.33+.28*noise(reel,710+i):.21);
        ctx.globalAlpha=density*(deep?.23+.21*rand(301+i):.065+.06*rand(301+i));
        ctx.beginPath();
        for(let j=0;j<=48;j++){
          const u=j/48;
          const px=x+drift*u+scale*.12*sin(u*9+i);
          if(j===0||noise(frame+i,820+j)<.055)ctx.moveTo(px,height*u);
          else ctx.lineTo(px,height*u);
        }
        ctx.stroke();
      }
      for(let i=0;i<32;i++){
        const a=rand(i)*width,b=rand(i+32)*height,r=scale*(.14+.63*rand(i+64)**3);
        ctx.fillStyle=rand(i+96)<.93?'#130e09':'#fffbea';
        ctx.globalAlpha=density*(.24+.52*rand(i+128));
        ctx.beginPath();ctx.ellipse(a,b,r*1.45,r,rand(i+160)*pi,0,2*pi);ctx.fill();
        if(i%7===0)for(let j=1;j<5;j++){
          ctx.beginPath();ctx.arc(a+j*r,b+rand(i*4+j)*4*r,r*.65,0,2*pi);ctx.fill();
        }
      }
      const hair=i=>noise(floor(frame/5),i+350);
      if(hair(0)<.58){
        const a=width*hair(1)+frame%5*scale*.3,b=height*hair(2);
        const dx=(hair(3)-.5)*width*.43,dy=(hair(4)-.5)*height*.62;
        ctx.strokeStyle=hair(5)<.92?'#180f09':'#ffdeb1';
        ctx.lineWidth=scale*.32;ctx.globalAlpha=.31*density;
        ctx.beginPath();ctx.moveTo(a,b);
        ctx.bezierCurveTo(a+dx*.52,b+dy*.04,a+dx*.62,b+dy*1.18,a+dx,b+dy);
        ctx.stroke();
      }
      if(rand(203)>.78){
        ctx.globalAlpha=.19*density;ctx.fillStyle='#ffedc4';
        ctx.fillRect(width*rand(204),height*(rand(205)-.35),Math.max(1,.24*scale),height*.73);
      }
      ctx.restore();
    }
    function filmGate(alpha){
      if(!gate){
        gate=newSurface();gate.width=560;gate.height=320;
        const painter=gate.getContext('2d'),image=painter.createImageData(560,320);
        for(let y=0;y<320;y++)for(let x=0;x<560;x++){
          const u=Math.abs((x+.5)/280-1),v=Math.abs((y+.5)/160-1);
          const radius=(u**6+v**6)**(1/6);
          const i=(y*560+x)*4;
          image.data[i]=13;image.data[i+1]=10;image.data[i+2]=6;
          image.data[i+3]=255*clamp(.39*radius**3+.62*radius**11);
        }
        painter.putImageData(image,0,0);
      }
      ctx.save();ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=alpha;ctx.drawImage(gate,0,0,width,height);ctx.restore();
    }
    function drawScope(part,t,bins,beats,open,rate,score,cam){
      const beat=danceBeat(beats,t),dt=t-trace?.time;
      const bands=scopeBands(bins,rate).map((samples,b)=>scopeSweep(samples,b,t));
      const fresh=!trace||trace.cue!==part.cue||!bins||!(dt>0&&dt<.2);
      if(fresh)trace={cue:part.cue,bands};
      else bands.forEach(({out,level},b)=>{
        const old=trace.bands[b],a=1-Math.exp(-dt*[10,14,18][b]);
        old.level=mix(old.level,level,1-Math.exp(-dt*(level>old.level?18:5)));
        for(let j=0;j<out.length;j++)old.out[j]=mix(old.out[j],out[j],a);
      });
      trace.time=t;
      const w=width/scale,h=height/scale;
      const [bass,mid]=trace.bands;
      const pulse=(.5+.5*cos(2*pi*beat))**3;
      const swell=1+.13*pulse+.28*bass.level;
      const f=part.mix;
      const colors=[[149,65,22],[33,28,24],[26,93,93]];
      const inkColors=[[30,48,54],[32,33,37],[121,124,128]];
      ctx.save();
      for(const b of [2,0,1]){
        const source=f<1&&score.modes.lines?sourceTrace(b,score.cues,cam,w,h,bins,part.cue.dir,part.ready):null;
        const {level,out}=trace.bands[b],points=[];
        for(let j=0;j<out.length;j++){
          const u=j/(out.length-1);
          const arch=sin(2*pi*u-beat*pi/4)*19;
          const shared=arch-32*bass.out[j]*bass.level-11*mid.out[j]*mid.level;
          // The outer voices meet and trade sides every four beats.
          const spread=32*cos(beat*pi/4+1.8*(u-.5));
          const own=out[j]*[76,59,37][b]*(.35+level);
          const y=shared+spread*(1-b)-own+sin(4*pi*u-b*1.7-beat*pi/2)*(6+level*5);
          points.push(scopePoint(source?.[j],f,w,h,u,112*Math.tanh(y*swell/112)));
        }
        const opacity=open*(score.modes.lines?1:f)*mix([.86,.8,.6][b],.79+.15*level+.06*pulse,f);
        const weight=mix([.79,.84,.64][b],[1.07,.89,.66][b],f);
        const rgb=colors[b].map((v,i)=>Math.round(mix(inkColors[b][i],v,smooth((f-.44)/.32))));
        ctx.strokeStyle='rgb('+rgb.join(',')+')';
        ctx.globalCompositeOperation='multiply';
        const glow=opacity*smooth((f-.72)/.28);
        stroke(points,glow*.042,9);
        stroke(points,glow*.11,3.2);
        ctx.globalCompositeOperation='source-over';
        if(!source)stroke(points,opacity,weight);
        else{
          const outline=4*f*(1-f)*.15;
          const color=ctx.strokeStyle;
          // Keep the lyric pen taper until both endpoints have left the frame.
          let start=0;
          for(let i=1;i<points.length;i++){
            if(i===480||Math.abs(points[i].alpha-points[start].alpha)>.055){
              const segment=points.slice(start,i+1);
              const a=opacity*(points[i].alpha+points[start].alpha)*.5;
              ctx.strokeStyle='#211815';
              stroke(segment,a*outline,weight+1.2);
              ctx.strokeStyle=color;
              stroke(segment,a,weight);
              start=i;
            }
          }
        }
      }
      ctx.restore();
    }
    function drawRecord(v,age,alpha,level){
      // A time-driven miniature record works with local music, without artwork requests.
      ctx.save();
      ctx.translate(0,-v.height/2+v.discSpace*.44);
      const open=smooth((age+.14)/.68);
      const size=(.72+.28*open)*v.discSpace/72;
      ctx.scale(size,size);
      if(v.progressTime>0){
        const end=-pi/2+2*pi*clamp(age/v.progressTime);
        ctx.globalAlpha=alpha*open*.24;ctx.lineWidth=.42;
        ctx.beginPath();ctx.arc(0,0,32,0,2*pi);ctx.stroke();
        ctx.globalAlpha=alpha*open*.84;ctx.lineWidth=.75;
        ctx.beginPath();ctx.arc(0,0,32,-pi/2,end);ctx.stroke();
        ctx.beginPath();ctx.arc(32*cos(end),32*sin(end),1.55,0,pi*2);ctx.fill();
      }
      if(level>.01){
        ctx.globalAlpha=alpha*open*level*.54;ctx.lineWidth=.55;
        ctx.beginPath();ctx.arc(0,0,33+level*6,0,2*pi);ctx.stroke();
      }
      ctx.globalAlpha=alpha*open;
      ctx.beginPath();ctx.arc(0,0,28,0,2*pi);ctx.fill();
      if(ctx.createConicGradient){
        const sheen=ctx.createConicGradient(.28+.09*sin(age),0,0);
        for(const t of [0,.5,1])sheen.addColorStop(t,'#ffffff00');
        for(const t of [.12,.62]){
          sheen.addColorStop(t-.08,'#ffffff00');sheen.addColorStop(t,'#b5d5ec58');
          sheen.addColorStop(t+.06,'#ffffff00');
        }
        ctx.fillStyle=sheen;ctx.fill();
      }
      ctx.rotate(age*.94);
      ctx.strokeStyle='#deeff0';ctx.lineWidth=.46;
      for(let r=12;r<27;r+=2){
        ctx.globalAlpha=alpha*open*.23;
        ctx.beginPath();ctx.arc(0,0,r,0,2*pi);ctx.stroke();
        ctx.globalAlpha=alpha*open*.67;
        ctx.beginPath();ctx.arc(0,0,r,-.42,.21);ctx.stroke();
      }
      ctx.globalAlpha=alpha*open;ctx.fillStyle='#e6c69e';
      ctx.beginPath();ctx.arc(0,0,10,0,2*pi);ctx.fill();
      if(look.art){
        ctx.save();ctx.clip();
        const {width:w,height:h}=look.art,d=Math.min(w,h);
        ctx.drawImage(look.art,(w-d)/2,(h-d)/2,d,d,-10,-10,20,20);ctx.restore();
      }
      ctx.fillStyle=ink;ctx.beginPath();ctx.arc(0,0,1.7,0,2*pi);ctx.fill();
      ctx.beginPath();ctx.arc(0,-6,1,0,2*pi);ctx.fill();
      ctx.restore();
      ctx.translate(0,v.discSpace);
    }
    function drawUnits(score,t){
      const cam=pose(score,t),i=floor(cam.u);
      for(let j=Math.max(0,i-3);j<=Math.min(score.cues.length-1,i+1);j++){
        const v=score.cues[j];
        if(v.unit)drawCue(v,j,cam,t,0,1);
      }
    }
    function drawCue(v,i,cam,t,level,flow) {
      const p=project(cam,v), age=t-v.t, offset=Math.abs(i-cam.u);
      const past=cam.u-i;
      const echo=v.memory&&past>0?cam.album*(1-smooth((past-2.25)/1.12)):0;
      const focalOffset=Math.abs(i-(cam.focusU??cam.u));
      const defocus=smooth((focalOffset-.09)/.65)*(1-echo);
      const flash=smooth((cam.u%12-5.64)/.66)*(1-smooth((cam.u%12-6.3)/.54));
      const normal=(1-.81*defocus)*(1-smooth((offset-.64)/.29));
      const held=echo*clamp(1-.34*past+.43*flash*smooth(past-1));
      if(v.unit){
        if(age<v.onset||(v.rail?age>v.span+.85:past>2.8))return;
        const focus=smooth((age-v.span)/Math.min(.34,v.span*.65))*smooth(offset/1.25);
        const fade=(1-.7*focus)*(v.rail?wordLife(v,t):1-smooth((past-1.65)/1.15));
        ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.k,p.k);
        ctx.fillStyle=ink;
        const rack=cam.focusU==null?0:.46*smooth((focalOffset-.58)/1.12);
        lettering(v,age,flow*fade,Math.max(focus,rack),0);
        ctx.restore();return;
      }
      const speed=v.cover?1:look.switchSpeed/100;
      const alpha=flow*Math.max(normal,held)*smooth((age*speed+.46)/.48);
      if(alpha<.003)return;
      ctx.save();
      ctx.translate(p.x,p.y);ctx.scale(p.k,p.k);
      const wrap=look.duet&&look.gesture==='rhythm'&&v.main.height>28;
      if(wrap||!v.thread&&(v.memory||v.main.height>28||v.sub.height>20)){
        // Soften ink at the sides of wrapped lines without moving the underlying path.
        const radius=wrap?Math.max(.65,v.extent/205):v.memory?Math.min(1,.14+v.main.glyphs.reduce((n,g)=>n+g.w*g.font,0)/255):1;
        ctx.save();ctx.scale(radius,(v.height+(wrap?48:24))/290);
        const veil=ctx.createRadialGradient(0,0,60,0,0,155);
        const tint=v.memory?'#faeff1':'#f7faf9';
        veil.addColorStop(0,tint);veil.addColorStop(.63,tint);veil.addColorStop(1,tint+'00');
        ctx.fillStyle=veil;ctx.globalAlpha=.9*alpha;ctx.fillRect(-156,-156,312,312);
        ctx.restore();
      }
      if(v.memory){
        ctx.fillStyle='#36383d';
        const last=v.main.glyphs.at(-1);
        const wait=age-last.onset-.25;
        if(wait>0&&past<.85){
          for(let j=0;j<3;j++){
            const dot=smooth((wait-j*.16)/.15);
            ctx.globalAlpha=alpha*dot*(1-smooth((past-.3)/.55))*(.63+.24*sin(wait*5-j));
            ctx.beginPath();ctx.arc(last.x+last.font*.68+j*6,
              last.y-v.height/2+last.font*.79,1.58,0,pi*2);ctx.fill();
          }
        }
      }
      const anchor=sin(i*1.41)*65;
      const ringStart=v.words.length ? v.words.reduce((a,b)=>b.d>a.d?b:a).t-v.t : Math.min(1.28,v.span*.31);
      if(v.cover)drawRecord(v,age,alpha,level);
      else if(!v.memory&&i%4===2){
        for(let n=0;n<4;n++){
          const a=smooth((age-n*Math.min(.27,v.span*.12))/.24);
          ctx.globalAlpha=alpha*a*.82;ctx.beginPath();
          ctx.arc((n-1.5)*12,-v.height/2-13,2.1*a,0,pi*2);ctx.fill();
        }
      }
      if(!v.memory&&!v.cover&&i%4===0)for(const delay of [0,.38]){
        const q=(age-ringStart-delay)/1.85;
        if(q<=0||q>=1)continue;
        ctx.globalAlpha=alpha*(1-smooth(q))*.38;
        ctx.lineWidth=.65+3*Math.exp(-18*q);ctx.beginPath();
        ctx.arc(anchor,4,1+96*(1-(1-q)**2),0,pi*2);ctx.stroke();
      }
      if(v.cover)ctx.translate(0,-v.discSpace/2);
      lettering(v,age,alpha,defocus,v.gap);
      ctx.restore();
    }
    function lettering(v,age,alpha,defocus,gap,depthBlur=0,paint=ctx){
      const block=v.main.height+(v.translation?v.sub.height+gap:0);
      const speed=v.cover?1:look.switchSpeed/100;
      for(const [row,sub] of [[v.main,false],[v.sub,true]]){
        let font='';
        for(const glyph of row.glyphs) {
          const d=age-glyph.onset-(sub?.065:0);
          const soft=v.unit||v.overview;
          const a=soft?smooth(d/Math.max(.001,Math.min(.31*100/look.popSpeed,glyph.fade??v.span*.74))):
            v.memory?smooth((d*speed+.035)/.105):smooth((d*speed+.18)/Math.min(.42,v.span*.36));
          if(!a)continue;
          const breathe=(!soft||v.unit)&&glyph.hold>.46?smooth(d/glyph.hold):0;
          paint.globalAlpha=alpha*a*(sub?.88:1);
          const face=v.weight+' '+glyph.font+'px '+v.style[+sub];
          if(font!==face)paint.font=font=face;
          const blur=scale*(depthBlur+(soft?defocus*1.65+(1-a)*1.75:v.memory?0:defocus*1.65+(1-a)*1.45));
          const filter=blur>.45?'blur('+Math.round(blur*2)/2+'px)':'none';
          if(paint.filter!==filter)paint.filter=filter;
          const y=glyph.y-block/2+glyph.font*.56+(sub?v.main.height+gap:0);
          const x=glyph.x*(1+.018*breathe),baseline=soft?y:y+2*(1-a)-breathe*.55;
          if(paint===ctx&&!depthBlur&&!defocus&&(soft||a===1)&&glyph.ch.trim()){
            paint.strokeStyle='#f7f9f5';paint.lineWidth=1.55;paint.strokeText(glyph.ch,x,baseline);
          }
          paint.fillText(glyph.ch,x,baseline);
        }
      }
    }


    // Cache a small blur pyramid in object space. The current camera chooses
    // the two surrounding levels; no screen coordinates are stored here.
    const textures=new Map();
    function drawPast(v,p,alpha){
      const pad=14,density=2.5;
      let levels=textures.get(v);
      if(!levels){
        if(textures.size>=8)textures.delete(textures.keys().next().value);
        const base=newSurface();
        base.width=Math.ceil((v.extent+pad*2)*density);
        base.height=Math.ceil((v.block+pad*2)*density);
        const c=base.getContext('2d');
        c.setTransform(density,0,0,density,base.width/2,base.height/2);
        c.textAlign='center';c.textBaseline='middle';c.fillStyle='#34343c';
        lettering(v,v.span+1,1,0,2,0,c);
        levels=[base];textures.set(v,levels);
      }
      const sigma=clamp(p.blur/p.size,0,3.75);
      const level=Math.sqrt(sigma/.15),lo=floor(level);
      for(const n of [lo,lo+1]){
        const weight=1-Math.abs(level-n);
        if(weight<.001)continue;
        if(!levels[n]){
          const img=newSurface();
          img.width=levels[0].width;img.height=levels[0].height;
          const c=img.getContext('2d');
          c.filter='blur('+(n*n*.15*density)+'px)';
          c.drawImage(levels[0],0,0);
          levels[n]=img;
        }
        const img=levels[n],w=img.width/density,h=img.height/density;
        ctx.globalAlpha=weight*alpha;
        ctx.drawImage(img,-w/2,-h/2,w,h);
      }
    }
    function drawFrame(shot){
      for(const camera of shot.layers){
        const group=camera.group||shot.group;
        const objects=[];
        for(let j=Math.max(0,camera.j-7);j<=camera.j;j++){
          const v=group[j],p=projectPlane(camera,v.plane);
          if(!p)continue;
          // Intro lines recede before their slot is reused for the final five.
          const life=j<group.length-5?1-smooth((shot.time-v.t-v.span)/Math.min(2.1,v.span)) : 1;
          if(life>0)objects.push({j,v,p,life});
        }
        objects.sort((a,b)=>b.p.depth-a.p.depth);
        for(const {j,v,p,life} of objects){
          const opacity=shot.opacity*camera.weight*life*p.visibility;
          const {ends,slot}=v.plane;
          const active=j===camera.j;
          const age=shot.time-v.t;
          const light=active?1:mix(.55,.81,camera.pull);
          const blur=p.blur*scale;
          ctx.save();
          if(ends){
            const a=project(camera,ends[0]),b=project(camera,ends[1]);
            const q=smooth((camera.clock-v.t+.44)/.78);
            ctx.lineCap='butt';ctx.strokeStyle='#222128';
            if(q>0){
              const pts=[a,{x:mix(a.x,b.x,q),y:mix(a.y,b.y,q)}];
              const width=[2.1,2.7,1.85,2.36][slot]*p.k*v.plane.unit;
              const strength=opacity*(active?.86:mix(.46,.88,camera.pull));
              if(blur<.5)stroke(pts,strength,width);
              else for(const r of [1,2.5,4.25]){
                const spread=width+r*p.blur;
                stroke(pts,strength*.4*width/spread,spread);
              }
            }
          }
          const {extent,block}=v;
          if(age>=-.32&&Math.abs(p.x)<width/scale*.5+p.size*(extent/2+30)&&
              Math.abs(p.y)<height/scale*.52+p.size*(block/2+30)){
            ctx.translate(p.x,p.y);ctx.scale(p.size,p.size);
            if(slot<4&&active&&age<v.span){
              const vertical=slot===0;
              const beat=v.span*.16;
              const away=1-smooth((age/v.span-.42)/.24);
              ctx.fillStyle='#151318';
              for(let n=0;n<4;n++){
                const onset=v.words[n]?v.words[n].t-v.t:n*beat;
                const amount=smooth((age+.29-Math.min(n*beat,onset))/.16);
                const dx=vertical?Math.min(extent/2+22,140):(n-1.5)*18;
                const dy=vertical?(n-1.5)*17:-block*.5-16;
                ctx.beginPath();ctx.globalAlpha=opacity*away*amount;
                ctx.arc(dx,dy,4.1*amount,0,pi*2);ctx.fill();
              }
            }
            ctx.fillStyle=slot===4?'#16171c':'#34343c';
            const alpha=opacity*light*(v.unit?1:smooth((age*(look.switchSpeed/100)+.055)/.25));
            if(alpha>0){
              if(!active&&age>=v.span)drawPast(v,p,alpha);
              else lettering(v,age,alpha,0,2,p.blur);
            }
          }
          ctx.restore();
        }
      }
    }
    function framePaper(shot,t){
      const phase=smooth((t-shot.group[0].t)/Math.max(.1,(shot.group.at(-3)||shot.group.at(-1)).t-shot.group[0].t));
      const cx=width*(.5-.013*shot.x/180),cy=height*(.51-.012*shot.y/110);
      const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.hypot(width,height)*.62);
      glow.addColorStop(0,'#fffefe');
      glow.addColorStop(.51,'rgb('+Math.round(236+18*phase)+',230,'+Math.round(231+4*phase)+')');
      glow.addColorStop(1,'#a5a1a6');
      ctx.globalAlpha=shot.opacity;ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
      ctx.globalAlpha=shot.opacity*.37;
      ctx.drawImage(fog,-width*.09-shot.x*scale*.009,-height*.09-shot.y*scale*.009,width*1.18,height*1.18);
    }
    function transition(shot,cam){
      const blend=shot?4*shot.opacity*(1-shot.opacity):0;
      const memory=cam.album;
      const cross=4*memory*(1-memory)*(1-(shot?.opacity||0));
      const blue=cam.palette.blue;
      const paperEdge=cam.palette.paper*blue*4*(1-(shot?.opacity||0));
      const split=shot?.focus||0;
      const power=clamp(Math.max(blend*.7,split*.36,cross*.42,paperEdge*.37)*look.dissolve/100);
      if(power<.015)return;
      // One small diffusion buffer for lettering and strokes together.
      soft.imageSmoothingQuality='high';
      soft.drawImage(canvas,0,0,diffusion.width,diffusion.height);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=power*.95;
      ctx.filter='blur('+Math.max(.5,power*scale*1.42)+'px)';
      ctx.drawImage(diffusion,0,0,width,height);
      ctx.filter='none';
      if(split>.02){
        // A narrow red/cyan fringe on ink only. Keep the paper luminance intact.
        const d=Math.min(1.6,scale*.54)*split;
        for(const sign of [-1,1]){
          rgb.drawImage(canvas,0,0,channels.width,channels.height);
          rgb.globalCompositeOperation='lighten';
          rgb.fillStyle=sign===1?'#ff0000':'#00ffff';
          rgb.fillRect(0,0,channels.width,channels.height);
          rgb.globalCompositeOperation='source-over';
          ctx.globalCompositeOperation='darken';ctx.globalAlpha=.38*split;
          ctx.drawImage(channels,sign*d,0,width,height);
        }
        ctx.globalCompositeOperation='source-over';
        ctx.globalAlpha=.13*split;ctx.drawImage(fog,0,0,width,height);
      }
      ctx.globalAlpha=Math.max(blend*.40,cross*.18,paperEdge*.16);
      ctx.fillStyle='#fffdfb';ctx.fillRect(0,0,width,height);
      ctx.restore();
    }
    function plainPage(cue,t,bins){
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=1;ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
      if(!cue)return;
      ctx.save();
      const disc=cue.cover&&!cue.plain&&!cue.scope;
      const fit=Math.min(scale*1.25,width*.84/cue.extent,height*.78/(disc?cue.height:cue.block));
      ctx.setTransform(fit,0,0,fit,width/2,height/2);
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=ctx.strokeStyle=ink;
      if(disc){
        drawRecord(cue,t-cue.t,1,energy(bins));
        ctx.translate(0,-cue.discSpace/2);
      }
      // Use the same measured line breaks, but show the whole sentence at once.
      let top=-cue.block/2;
      for(const [i,row] of [cue.main,cue.sub].entries()){
        ctx.globalAlpha=i?.66:1;
        for(const g of row.glyphs){
          ctx.font=cue.weight+' '+g.font+'px '+cue.style[i];
          ctx.fillText(g.ch,g.x,top+g.y+g.font*.56);
        }
        top+=row.height+2;
      }
      ctx.restore();
    }
    // Ink studies. World coordinates and seeded details are functions
    // of song time only, so scrubbing and offline renders use the same drawing.
    const turn=2*pi,red='#b54834',slate='#233e48';
    const fract=n=>n-floor(n);
    const seed=n=>fract(sin(47.13*n+9.26)*7317.1);
    function pen(color,a,size){
      ctx.strokeStyle=color;ctx.lineWidth=size;ctx.globalAlpha=clamp(a);ctx.stroke();
    }
    function line(x,y,u,v,color=slate,a=.6,size=.4){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);pen(color,a,size);
    }
    function oval(x,y,r,h,color,a=1,size=0,tilt=0){
      if(r<=0||h<=0)return;
      ctx.beginPath();ctx.ellipse(x,y,r,h,tilt,0,turn);
      if(size)pen(color,a,size);
      else{ctx.fillStyle=color;ctx.globalAlpha=clamp(a);ctx.fill();}
    }
    function pool(x,y,r,color,amount){
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,color+'00');
      ctx.globalAlpha=clamp(amount);ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    function drawPlate(name,cue,t,raw,bins,beats,rate,score){
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
      ctx.drawImage(paper,0,0);
      const w=width/scale,h=height/scale;
      ctx.setTransform(scale,0,0,scale,width/2,height/2);
      ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
      const beat=danceBeat(beats,raw),pulse=(.5+.5*cos(turn*beat))**4;
      const level=energy(bins),move=look.camera/100;
      const sky=ctx.createLinearGradient(0,-h/2,0,h/2);
      const palette={tide:['#f2bfad','#fff3d8','#d9aa96'],
        orbit:['#b5b5b9','#fdf6e6','#d6c8bc']}[name];
      palette.forEach((c,i)=>sky.addColorStop(i/2,c));
      ctx.fillStyle=sky;ctx.globalAlpha=.78;ctx.fillRect(-w/2,-h/2,w,h);
      const art={w,h,time:raw,beat,pulse,level,move};
      if(name==='tide')tide(art);
      if(name==='orbit')orbit(art);
      // Offset registration specks and paper fibres, fixed on the negative.
      ctx.globalAlpha=.27*look.grain/100;ctx.globalCompositeOperation='multiply';
      ctx.drawImage(paper,-w/2,-h/2,w,h);
      ctx.globalCompositeOperation='source-over';
      for(let j=0;j<124;j++){
        const x=(seed(j+89)-.5)*w+move*3*sin(.34*raw+j);
        const y=(fract(seed(j-12)-raw*(.003+.005*seed(j)))-.5)*h;
        oval(x,y,.18+seed(j)*.55,.36,j%5?slate:'#fff',(.08+.09*sin(j+raw))*look.grain/100);
      }
      if(name==='tide'&&cue.unit){
        ctx.save();ctx.translate(-.105*w,-h*.154);
        drawUnits(score,t);
        ctx.restore();
      }else if(versePrints.includes(name)&&(!cue.cover||cue.solo)){
        const age=t-cue.t;
        const y=-h*.154;
        const x=(name==='tide'?-.105*w:0)+move*4*sin(raw*.38);
        const zoom=Math.min(1.15,w*(name==='tide'?.51:.74)/cue.extent,h*.27/(cue.block+5))*(1-.036*move*cos(raw*.58));
        ctx.translate(x,y+move*2*sin(raw*.67));ctx.scale(zoom,zoom);
        const release=1-smooth(1-(cue.span-age)/Math.min(.46*100/look.switchSpeed,cue.span*.24));
        ctx.fillStyle=slate;
        lettering(cue,age,release,0,5);
      }
      ctx.restore();
    }
    function tide({w,h,time,beat,move,level}){
      const horizon=.102*h,xSun=w*.232+move*7*sin(time*.28),ySun=horizon-44-6*sin(time*.31);
      pool(xSun,ySun,118,'#ffaf75',.74);
      oval(xSun,ySun,36,36,'#d65b40',.94);
      for(let i=0;i<6;i++){
        const y=ySun+8+i*4;
        const x=xSun+19*sin(time*.4+i);
        line(x-44,y,x+25,y,'#fff2db',.4,.55+.3*i);
      }
      for(let j=0;j<4;j++){
        const side=j%2?1:-1;
        ctx.beginPath();ctx.moveTo(-w*.55,horizon);
        for(let i=0;i<=240;i++){
          const u=i/240-.5,x=u*w*1.1;
          const p=x+move*(10+j*4)*sin(time*.21+j*.8);
          const ridge=(.52+.48*sin(p*.041+3*j))*9+4*sin(.13*p+j)+1.8*sin(.28*p)+.68*cos(.83*p);
          const v=clamp(u*side+.28);
          const y=horizon-v*v*(65+j*11)-v*ridge+2*j;
          ctx.lineTo(x,y);
        }
        ctx.lineTo(w*.55,horizon+9);ctx.lineTo(-w*.55,horizon+9);ctx.closePath();
        ctx.globalAlpha=.64;ctx.fillStyle=['#c79c91','#b39289','#7b8581','#506668'][j];ctx.fill();
      }
      ctx.globalAlpha=1;ctx.fillStyle='#f3e3cb';ctx.fillRect(-w/2,horizon,w,h*.5);
      for(let j=0;j<49;j++){
        const d=fract(j/49+time*.022),y=horizon+d*d*h*.48;
        ctx.beginPath();
        for(let i=0;i<=142;i++){
          const u=i/142-.5,x=u*w*1.08;
          const wind=sin(.039*x+time*1.3-d*8)+.4*sin(.104*x-time+d*18);
          ctx.lineTo(x,y+(1.1+7*d*d)*wind+1.6*d*sin(beat*pi/2+x*.02));
        }
        pen(j%6?'#395960':'#bb5338',(.14+.55*d)*(1-smooth((d-.9)*10))*smooth(d*16),.29+.66*d);
        const r=(1-d)*30*seed(j+50)+2;
        const x=xSun+sin(120*j+time)*(d*16+5);
        line(x-r,y,x+r,y,'#fffcdd',.94*smooth(d*16)*(1-smooth((d-.88)*8)),1+level);
      }
      // Fine strokes of the flock separate in depth on the slow pan.
      for(let j=0;j<6;j++){
        const x=w*(fract(.5+time*.023-.033*j)-.5)*1.35;
        const y=-h*.286-8*sin(time*.8+j*.39)+12*sin(j*4);
        const r=3.3+seed(j)*3,a=sin(time*4.3+.85*j)*.54;
        ctx.beginPath();ctx.moveTo(x-r,y-r*a);
        ctx.quadraticCurveTo(x-r*.28,y-2,x,y+1);
        ctx.quadraticCurveTo(x+r*.36,y-2,x+r,y-r*a);
        pen(slate,.85,.72);
      }
    }
    function orbit({w,h,time,beat,pulse,level,move}){
      const ox=move*10*sin(time*.41),oy=move*6*cos(time*.47);
      ctx.save();ctx.translate(ox,oy);
      const k=1+move*.052*sin(time*.39);
      ctx.scale(k,k);
      const radius=42;
      pool(0,0,145,'#fffdf2',.97);
      // Etched dial with an interrupted outer circle and a moving index.
      for(let i=0;i<144;i++){
        const a=i*turn/144+time*.038,r=108;
        const long=i%12===0,size=long?7:i%3===0?3.4:1.4;
        line(r*cos(a),r*sin(a),(r+size)*cos(a),(r+size)*sin(a),long?red:slate,long?.72:.34,long?.64:.35);
      }
      for(let j=0;j<42;j++){
        const x=(seed(j)-.5)*w*1.13,y=(seed(j+145)-.5)*h;
        if(Math.hypot(x,y)<118)continue;
        const r=.8+1.25*(1+sin(j+beat*.8));
        line(x-r,y,x+r,y,slate,.66,.42);line(x,y-r,x,y+r,slate,.66,.42);
      }
      for(let j=0;j<3;j++){
        const r=96+j*6+level*2;
        ctx.beginPath();ctx.arc(0,0,r,1.4*j+time*.11,1.4*j+time*.11+pi*1.43);
        pen(j===1?red:slate,.56,j===1?.6:.31);
      }
      // Draw each tilted orbit twice. The moon occludes its far half.
      for(let pass=0;pass<2;pass++){
        if(pass===1){
          const shift=radius*(.85+.74*sin(time*.83));
          oval(0,0,radius+5,radius+5,red,.58,.51);
          oval(0,0,radius,radius,'#273d43');
          ctx.save();ctx.clip();
          oval(shift-7,-4,radius,radius,'#f1ae78');
          oval(shift,-4,radius,radius,'#fff2ca');
          for(let j=-56;j<59;j++){
            const x=j*1.15;
            line(x-32,-49,x+32,49,slate,.09+seed(j+50)*.22,.27);
          }
          for(let j=0;j<100;j++){
            const x=(seed(j)-.5)*88,y=(seed(j+133)-.5)*88,r=.2+seed(6*j)*1.35;
            oval(x,y,r,r,'#fffdea',seed(j+3)*.25);
          }
          ctx.restore();
        }
        for(let j=0;j<4;j++){
          const a=[-.38,.28,1.14,-.95][j]+.15*sin(time*.41+j);
          const r=[w*.73,169,86,74][j],b=[24,36,57,33][j]+7*sin(time*.66+j);
          const color=j===1?red:slate;
          ctx.save();ctx.rotate(a);
          const phase=turn*fract((j===1?1:-1)*beat/[12,8,16,24][j]+.27*j);
          ctx.beginPath();ctx.ellipse(0,0,r,b,0,pass?0:pi,pass?pi:turn);
          pen(color,j===3?.36:.83,j===1?.94:.58);
          if((phase<pi)===!!pass){
            const x=r*cos(phase),y=b*sin(phase),d=(j===1?4.8:2.8)+sin(phase)+pulse*.58;
            for(let i=1;i<=14;i++){
              const p=phase+(j===1?-1:1)*i*.024;
              oval(r*cos(p),b*sin(p),.78,.78,color,.68*(1-i/15));
            }
            oval(x,y,d+1,d+1,'#fff5e6');
            oval(x,y,d,d,color);
            if(j===1){
              const u=fract(beat/2);
              oval(x,y,d+22*u,d+22*u,red,.87*(1-u),.63);
            }
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }
    let dissolveLayer;
    const cutColors=[
      ['#2439c6','#fffbdc'],['#ffce48','#161725'],['#572491','#fff6cf'],
      ['#ff9678','#20102b'],['#093f3b','#cfff98'],['#d5c4ff','#26163c'],
      ['#7c1641','#fff0cf'],['#a4ebd7','#082c38']
    ];
    function colorPage(cue,index,approach){
      const [paper,ink]=cutColors[index]||['#fffaf1','#202125'];
      const translation=look.translation&&(cue.phrase?.translation||cue.translation);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=1;
      if(!approach){ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);}
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=approach?'#202125':ink;
      const size=Math.min(height,width*.8);
      const title=cue.text.trim(),face=look.font==='auto'?'"Segoe UI","Microsoft YaHei",sans-serif':cue.style[0];
      ctx.font=Math.max(700,look.weight)+' 100px '+face;
      ctx.letterSpacing='-2px';
      const measure=s=>ctx.measureText(s).width;
      let rows=[title];
      if(measure(title)>860){
        let best=Infinity;
        for(const token of title.matchAll(/\s+|(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu)){
          const a=title.slice(0,token.index).trim(),b=title.slice(token.index).trim();
          if(!a||!b||/^[，。！？、；：]/.test(b))continue;
          const span=Math.max(measure(a),measure(b));
          if(span<best){rows=[a,b];best=span;}
        }
      }
      const px=Math.min(size*(cue.unit?.196:.145)*look.size/100,width*82/Math.max(1,...rows.map(measure)),height*.34/rows.length);
      const y=height*.5-(translation?size*.046:0);
      if(approach){
        const {cam,lock}=approach,p=project(cam,cue);
        const zoom=mix(Math.min(1,scale*p.k*(cue.main.glyphs[0]?.font||20)/px),1,lock);
        ctx.translate(width*.5+(1-lock)*p.x*scale,mix(height*.485+p.y*scale,y,lock));
        ctx.scale(zoom,zoom);
        ctx.globalAlpha=smooth((lock-.065)/.13);
      }else ctx.translate(width*.5,y);
      ctx.save();ctx.scale(px/100,px/100);
      rows.forEach((row,j)=>ctx.fillText(row,0,(j-(rows.length-1)/2)*113));
      ctx.restore();
      if(translation){
        ctx.font='500 '+size*.037+'px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.letterSpacing=size*.003+'px';
        ctx.fillText(translation,0,px*rows.length*.56+size*.048,width*.78);
      }
      ctx.restore();
    }
    function draw(base,t,bins,rawTime,beats=playbackBeats(),rate=window.analyser?.context?.sampleRate||48000) {
      const selected=base.at?.(rawTime,t)||{score:base};
      const mark=selected.mark,age=rawTime-mark?.time;
      const amount=base.modes.dissolve/100;
      const prior=mark?.time>0&&mark.scene!=='out'&&age<1.1*amount
        ?base.at(mark.time-.001,t-age-.001):null;
      const span=(prior?.frame ? 1.1 : mark?.scene==='plain' ? .44 : selected.plate||prior?.plate ? 1.1 :
        selected.frame ? .78 : .44)*amount;
      const continuous=prior?.score===selected.score&&
        ((prior?.part?.toScope&&selected.part?.fromLines)||(prior?.part?.toLines&&selected.part?.fromScope));
      const leavingCut=prior?.plate==='cut'&&selected.plate!=='cut';
      const lineScene=(s,time)=>s?.score.modes.lines&&!s.frame&&!s.plate&&
        (s.part?.scene==='lines'||(!s.part&&!s.score.cues.findLast(v=>v.t<=time)?.cover));
      const moving=prior&&!continuous&&base.modes.gesture==='rhythm'&&amount>0;
      const start=t-age,offset=t-rawTime;
      const wasInk=moving&&lineScene(prior,start-.001),isInk=moving&&lineScene(selected,start);
      const liveExit=wasInk&&!isInk;
      const returning=isInk&&!wasInk&&
        (!leavingCut||base.colorClock(mark.time-.001,start-.001,prior.mark.time).index>=0);
      const entrySpan=prior?.frame?span:Math.max(span,.82*amount);
      const overlap=prior&&!continuous&&!leavingCut&&age<span&&selected.plate!=='cut';
      if(overlap){
        // Lock the outgoing group, not its clock. Both cameras keep moving.
        paint(prior,prior.frame||liveExit?t:Math.max(0,start-.001),bins,rawTime,beats,rate,
          liveExit?{start,age,span,offset,exit:true}:null);
        if(!dissolveLayer||dissolveLayer.width!==width||dissolveLayer.height!==height){
          dissolveLayer=newSurface();dissolveLayer.width=width;dissolveLayer.height=height;
        }
        dissolveLayer.getContext('2d').drawImage(canvas,0,0);
      }
      paint(selected,t,bins,rawTime,beats,rate,returning&&age<entrySpan?
        {start,age,span:entrySpan,offset,exit:false}:null);
      if(leavingCut&&age<.18*amount){
        // Only the paper carries over. Never superimpose two different lyrics.
        const {index,color}=base.colorClock(mark.time-.001,t-age-.001,prior.mark.time);
        if(index>=0){
          ctx.save();ctx.setTransform(1,0,0,1,0,0);
          ctx.globalAlpha=.82*(1-smooth(age/(.18*amount)));
          ctx.fillStyle=cutColors[color][0];
          ctx.fillRect(0,0,width,height);ctx.restore();
        }
      }
      if(overlap){
        ctx.save();ctx.setTransform(1,0,0,1,0,0);
        const u=clamp(age/span);
        ctx.globalAlpha=1-(prior.frame?u*u*u*(10+u*(6*u-15)):smooth(u));
        ctx.drawImage(dissolveLayer,0,0);ctx.restore();
      }
    }
    // One typeset translation per source phrase, independent of word focus.
    const captions=new WeakMap();
    function inkCaption(v,t){
      const age=t-v.t;
      if(age<=0||age>=v.span)return;
      const enter=smooth(age/Math.min(.32,v.span*.24));
      const leave=smooth((v.span-age)/Math.min(.25,v.span*.21));
      const text=v.translation,wide=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);
      const face=look.font==='auto'?'"Segoe UI","Microsoft YaHei",sans-serif':v.style[1];
      const size=(wide?10.3:11)*look.size/100;
      const limit=Math.min(width*.77,scale*346);
      ctx.save();
      ctx.font=v.weight+' 100px '+face;
      ctx.letterSpacing=((wide?14:3)+look.spacing)+'px';
      ctx.textAlign='center';ctx.textBaseline='middle';
      let block=captions.get(v);
      if(!block||block.width!==width||block.height!==height){
        const measure=line=>ctx.measureText(line).width;
        const full=measure(text),max=limit*100/(scale*size);
        let lines=[text],span=full;
        if(full>max){
          // Balance the two rows at a word boundary, preferring punctuation.
          const parts=words?words.segment(text):text.matchAll(/\S+/gu);
          let best=Infinity;
          for(const {index} of parts){
            if(!index||index<text.length*.18||index>text.length*.82)continue;
            const a=text.slice(0,index).trim(),b=text.slice(index).trim();
            if(!a||!b||/^[，。！？、；：…,.!?;:’”）]/u.test(b)||/[“‘（]$/u.test(a))continue;
            const largest=Math.max(measure(a),measure(b));
            const cost=largest-(/[，。！？、；：,.!?;:]$/u.test(a)?full*.05:0);
            if(cost<best){best=cost;lines=[a,b];span=largest;}
          }
        }
        const px=Math.min(size*scale,limit*100/Math.max(1,span),height*(lines.length===1?.043:.032));
        block={width,height,lines,px};captions.set(v,block);
      }
      const {lines,px}=block;
      ctx.setTransform(px/100,0,0,px/100,width*.5,height*.742+px*.19*(1-enter));
      ctx.globalAlpha=.83*enter*leave;
      ctx.fillStyle='#33464a';
      lines.forEach((line,i)=>ctx.fillText(line,0,(i-(lines.length-1)*.5)*142));
      ctx.restore();
    }
    function paint({score,mark,plate,frame,part},t,bins,rawTime,beats,rate,move){
      if(score.ink&&!frame&&!plate&&(!part||part.scene==='lines'||part.scene==='scope'))score=score.ink;
      look=score.modes;
      let caption=1;
      const cue=score.cues.findLast(v=>v.t<=t)||score.cues[0];
      let solid=false;
      if(plate==='cut'){
        const {first,index,color}=score.colorClock(rawTime,t,mark.time);
        if(cue.cover||t<cue.t){
          render(score,t,bins,rawTime,beats,rate,null);
        }else if(index<0&&look.lines&&first-rawTime>1.5){
          render(score.ink||score,t,bins,rawTime,beats,rate,{scene:'lines'});
          if(cue.unit&&cue.phrase?.translation)inkCaption(cue.phrase,t);
        }else if(index<0&&look.lines){
          // Ease the display clock to a stop, keeping the beat clock live.
          const remain=first-rawTime,lock=smooth(1-(remain-.13)/(Math.min(1.5,first-mark.time)-.13));
          const freeze=Math.max(0,.25-remain);
          const delay=freeze<.12?freeze*freeze/.24:freeze-.06;
          const inkScore=score.ink||score;
          const target=inkScore.cues.findLastIndex(v=>v.t<=t+remain-.19);
          render(inkScore,t-delay,bins,rawTime-delay,beats,rate,{scene:'lines',lock,target});
          const unit=inkScore.cues.findLast(v=>v.t<=t-delay);
          if(unit?.rail&&unit.phrase?.translation&&lock<.08)inkCaption(unit.phrase,t-delay);
        }else{
          const active=cue.unit&&t<cue.t+cue.onset?
            score.cues.findLast(v=>v.unit&&v.t+v.onset<=t):cue;
          colorPage(active||cue,color);solid=true;
        }
      }else if(plate)drawPlate(plate,cue,t,rawTime,bins,beats,rate,score);
      else if(frame){
        const shot=frameShot(score,t,width/scale,height/scale,beats,t-rawTime,frame);
        caption=1-shot.resolve;
        ctx.save();ctx.setTransform(1,0,0,1,0,0);
        framePaper(shot,t);
        ctx.setTransform(scale,0,0,scale,width/2,height*.485);
        ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
        drawFrame(shot);
        transition(shot,{album:0,palette:{blue:0,paper:1}});
        ctx.restore();
      }else render(score,t,bins,rawTime,beats,rate,part,move);
      if(move?.exit)caption=0;
      if(cue.rail&&cue.unit&&cue.phrase.translation&&!plate&&!frame){
        if(!move?.exit||cue.phrase.t<move.start)inkCaption(cue.phrase,t);
      }
      else if(cue.unit&&cue.phrase.translation&&(plate==='tide'||!plate&&!cue.plain)&&(!frame||t<frame.end)){
        const v=cue.phrase,age=t-v.t;
        ctx.save();ctx.setTransform(scale,0,0,scale,width/2,height*.84);
        const fit=Math.min(1,width/scale*.78/v.extent);
        ctx.scale(fit,fit);ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.globalAlpha=caption*.78*smooth(age/.24)*smooth((v.span-age)/.26);
        ctx.fillStyle=ink;ctx.strokeStyle='#fff9ed';ctx.lineWidth=1.8;
        for(const g of v.sub.glyphs){
          ctx.font=v.weight+' '+g.font+'px '+v.style[1];
          const y=g.y+g.font*.55-v.sub.height/2;
          ctx.strokeText(g.ch,g.x,y);ctx.fillText(g.ch,g.x,y);
        }
        ctx.restore();
      }
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
      if(frame||plate||!cue.plain){
        if(!solid)grade(rawTime);
        fadeOut(score,rawTime);
      }
      if(mark?.scene==='out'){
        ctx.globalAlpha=smooth((rawTime-mark.time)/1.5);
        ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
      }
      ctx.restore();
    }
    function grade(time){
      const tint={paper:'#ffffff',memory:'#ffdbe3',cinema:'#ffdd8a',mist:'#badcf5',midnight:'#172d4c'}[look.theme];
      const shade=(look.light-100)/100;
      if(look.gpu){
        try{
          if(gpuGrade===undefined)gpuGrade=makeGrade();
          if(gpuGrade?.(canvas,ctx,tint,look,time)){
            if(canvas.dataset)canvas.dataset.post='webgl2';
            return;
          }
        }catch(error){console.warn('FlowLyrics WebGL2',error);}
        gpuGrade=null;
      }
      if(canvas.dataset&&canvas.dataset.post!=='canvas')canvas.dataset.post='canvas';
      if(tint){
        if(look.theme==='midnight'){
          ctx.globalCompositeOperation='difference';ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
          ctx.globalCompositeOperation='screen';
        }else ctx.globalCompositeOperation=look.theme==='paper'?'screen':'multiply';
        ctx.fillStyle=tint;ctx.globalAlpha=look.theme==='paper'?.18:.54;ctx.fillRect(0,0,width,height);
      }
      ctx.globalCompositeOperation='source-over';
      if(shade){
        const glow=ctx.createRadialGradient(width*.5,height*.45,0,width*.5,height*.45,Math.hypot(width,height)*.56);
        glow.addColorStop(0,'transparent');glow.addColorStop(1,shade>0?'#171725':'#fff');
        ctx.globalAlpha=Math.abs(shade)*.5;ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
      }
      if(look.theme==='cinema'){
        ctx.globalAlpha=.28*look.grain/100;
        ctx.drawImage(fog,-width*.1*(floor(time*25)%3),0,width*1.3,height);
      }
    }
    function render(score,t,bins,rawTime,beats,rate,part,move){
      const scope=sceneScope(score,t,part);
      if(scope?.mix===1){
        // No camera, projected trails or lyric backgrounds in the sustained shot.
        fixedStock(rawTime);
        ctx.setTransform(scale,0,0,scale,width/2,height*.485);
        ctx.lineCap=ctx.lineJoin='round';
        drawScope(scope,rawTime,bins,beats,1,rate,score,null);
        filmGate(1);
        return;
      }
      const current=score.cues.findLast(v=>v.t<=t)||score.cues[0];
      const lines=score.modes.lines&&!current?.plain;
      if(!lines){
        const shot=!part&&score.modes.depth?frameShot(score,t,width/scale,height/scale,beats,t-rawTime):null;
        plainPage(current.framed||current.scope||t<current.t?null:current,t,bins);
        if(shot)framePaper(shot,t);
        ctx.setTransform(scale,0,0,scale,width/2,height*.485);
        ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
        if(shot){
          drawFrame(shot);
          transition(shot,{album:0,palette:{blue:0,paper:1}});
        }
        if(scope){
          film(rawTime,scope.mix,scope.cue.dir*(scope.entering?1:-1));
          drawScope(scope,rawTime,bins,beats,1,rate,score,null);
          filmGate(scope.mix);
        }else trace=null;
        return;
      }
      const predicted=camera(score,t,width/scale,height/scale,t-rawTime);
      let cam=scopeCamera(present(score,predicted,t,scope,width/scale,height/scale,t-rawTime),scope,width/scale);
      if(!scope&&move)cam=inkHandoff(score,cam,move,width/scale,height/scale);
      if(part?.lock){
        const k=part.lock,target=score.cues[part.target]||current;
        cam={...cam,x:mix(cam.x,target.x,k),y:mix(cam.y,target.y,k),
          u:mix(cam.u,Math.max(0,part.target),k)};
      }
      ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
      const {memory,blue}=cam.palette;
      const wash=ctx.createLinearGradient(0,0,0,height);
      wash.addColorStop(0,'#cfeef9');wash.addColorStop(.54,'#fbffff');wash.addColorStop(1,'#e8e3e2');
      ctx.globalAlpha=.85*blue;
      ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);
      if(memory>0){
        const x=width*(.49+.13*sin(cam.x*.005));
        const haze=ctx.createRadialGradient(x,height*.45,0,x,height*.45,Math.hypot(width,height)*.66);
        haze.addColorStop(0,'#fffefe');haze.addColorStop(.54,'#f1dfe4');haze.addColorStop(1,'#b3b2b8');
        ctx.globalAlpha=memory*(.87+.009*sin(15*t)+.005*sin(26*t));
        ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);
        ctx.fillStyle='#554651';ctx.globalAlpha=.034*memory;
        for(let y=sin(13*t)*.72;y<height;y+=4)ctx.fillRect(0,y,width,1);
      }
      const shot=part?null:frameShot(score,t,width/scale,height/scale,beats,t-rawTime);
      if(shot)framePaper(shot,t);
      ctx.setTransform(scale,0,0,scale,width/2,height*.485);
      ctx.strokeStyle=ctx.fillStyle=ink;ctx.lineCap=ctx.lineJoin='round';
      ctx.textAlign='center';ctx.textBaseline='middle';

      const open=1-(shot?.opacity||0);
      const flow=open*(1-(scope?.mix||0));
      if(scope){
        film(rawTime,scope.mix,scope.cue.dir*(scope.entering?1:-1));
        drawScope(scope,rawTime,bins,beats,open,rate,score,cam);
      }
      else trace=null;
      if(flow>0){
        ctx.save();
        const lock=part?.lock||0;
        if(!scope)drawTrail(score,cam,flow*(1-.76*lock),rawTime,t);
        const i=score.rail?score.cues.indexOf(current):floor(cam.u),level=energy(bins);
        for(let j=Math.max(0,i-3);j<=Math.min(score.cues.length-1,i+2);j++){
          const cue=score.cues[j];
          if(move?.exit&&cue.t>=move.start-1e-6)continue;
          const opacity=1-smooth(lock/(cue===current ? .08 : .58));
          if(opacity&&!cue.framed&&!cue.scope&&!cue.plain)drawCue(cue,j,cam,t,level,flow*opacity);
        }
        ctx.restore();
        if(lock)colorPage(current,0,{cam,lock});
      }
      if(shot)drawFrame(shot);
      if(flow>0&&!scope){
        const wave=bottomWave(bins,height/scale);
        const taper=ctx.createLinearGradient(wave[0].x,0,wave.at(-1).x,0);
        taper.addColorStop(0,ink+'00');taper.addColorStop(.07,ink);
        taper.addColorStop(.93,ink);taper.addColorStop(1,ink+'00');
        ctx.strokeStyle=taper;
        stroke(wave,.86*flow,.79);
      }
      if(scope)filmGate(scope.mix);
      else transition(shot,cam);
    }
    function fadeOut(score,rawTime){
      const last=score.cues.at(-1);
      const span=Math.min(1.5,score.duration*.08,last.framed?last.span*.32:1.5);
      const fade=span>0?smooth(1-(score.duration-rawTime)/span):0;
      if(fade>0){
        ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=fade;
        ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
      }
    }

    // The dashboard owns all foreground content. Cache the paper and ink until resize.
    function home(){
      visible('home');
      if(!resize()&&previous==='home')return;
      ctx.setTransform(1,0,0,1,0,0);
      if(!settings.lines){
        plainPage(null);
        previous='home';return;
      }
      ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
      ctx.strokeStyle=ink;ctx.lineWidth=scale*.75;ctx.globalAlpha=.42;
      ctx.beginPath();
      ctx.moveTo(0,height*.29);
      ctx.bezierCurveTo(width*.22,-height*.32,width*.54,height*1.32,width*.79,height*.91);
      ctx.bezierCurveTo(width*.88,height*.78,width*.93,height*.8,width,height*.46);
      ctx.stroke();
      for(const r of [12,21,36]){
        ctx.beginPath();ctx.globalAlpha=4/r;ctx.lineWidth=scale*.55;
        ctx.arc(width*.79,height*.91,r*scale,0,pi*2);ctx.stroke();
      }
      previous='home';
    }
    return {resize,draw,textures,home};
  }

  // Store the overlay separately from MR's numeric shader preset.
  const storageKey='flowlyrics.preferences.v2';
  let saved=preferences(),activeKey='',selectedSong=null,settings=saved.global,points=[];
  try{saved=preferences(JSON.parse(localStorage.getItem(storageKey)||localStorage.getItem('flowlyrics.preferences.v1')));}catch{}
  settings=saved.global;
  function persist(){
    saved.enabled=enabled;
    try{localStorage.setItem(storageKey,JSON.stringify(saved));}
    catch{window.showToast?.('悬浮歌词设置未能保存');}
  }
  let enabled=false,score,source,track,media,token,length,duration,previous,failed=false;
  const grid=document.getElementById('preset-grid');
  if(!grid){canvas.remove();return;}
  const card=document.createElement('div');
  card.id='flowlyrics-preset';
  card.className='preset-card';
  card.dataset.preset='flowlyrics';
  card.tabIndex=0;
  card.setAttribute('role','button');
  card.setAttribute('aria-keyshortcuts','Alt+Shift+L');
  card.title='悬浮歌词 · Alt + Shift + L 切换';
  card.innerHTML=`
    <div class="pc-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
      <path d="M2 18C10 18 10 6 22 6M3 7h5M3 10h3M16 15h5M14 18h7"/></svg></div>
    <div class="pc-name">悬浮歌词 <span class="pc-name-en">FLOW LYRICS</span></div>
    <div class="pc-desc">空间运镜 · 曲线引导</div>`;
  const style=document.createElement('style');
  style.textContent=`
    #flowlyrics-preset .pc-icon{color:#e2be8e}
    #flowlyrics-preset:focus-visible{outline:2px solid #8ce3d8;outline-offset:2px}
    body.flowlyrics-on #bottom-bar.visible:not(.soft-hidden),body.flowlyrics-on #top-right .icon-btn,
    body.flowlyrics-on #bottom-handle,body.flowlyrics-on .desktop-window-controls button,
    body.flowlyrics-on #fx-fab,body.flowlyrics-on #playlist-panel.peek{background-color:rgba(32,46,48,.82)!important}
    body.flowlyrics-home #flowlyrics-stage{z-index:1!important}
    body.flowlyrics-home #canvas-container,body.flowlyrics-on #canvas-container{opacity:0!important}
  `;
  document.head.append(style);
  const exportBox=document.createElement('div');
  exportBox.id='flowlyrics-export';
  exportBox.innerHTML=`<button type="button" class="fx-mini-btn active">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
    <span>一键导出 MV</span></button>
    <select aria-label="MV 导出画质">
      <option>720p · 30 fps　快速预览</option>
      <option selected>1080p · 30 fps　高清</option>
      <option>1080p · 60 fps　流畅</option>
      <option>4K · 30 fps　超高清</option>
    </select>
    <details><summary>片段与编码设置</summary>
      <fieldset>
        <label>起点（秒）<input name="start" type="number" min="0" step=".01" value="0"></label>
        <label>终点（秒）<input name="end" type="number" min="0" step=".01" placeholder="到结尾"></label>
        <section hidden>
          <label>宽度<input name="width" type="number" min="320" max="3840" step="2" value="2560"></label>
          <label>高度<input name="height" type="number" min="240" max="2160" step="2" value="1440"></label>
          <label>帧率<select name="fps"><option>24</option><option>25</option><option>30</option><option>48</option><option>50</option><option>60</option><option>100</option><option selected>120</option></select></label>
          <label>目标码率 Mbps<input name="rate" type="number" min="2" max="200" value="48"></label>
          <label>视频编码<select name="codec"><option value="hevc">HEVC</option><option value="h264">H.264</option></select></label>
          <button type="button" id="flow-folder">选择保存目录</button>
          <button type="button" id="flow-default-folder">恢复下载目录</button>
          <small></small>
        </section>
        <button type="button" id="flow-batch">批量导出播放队列</button>
      </fieldset>
    </details>
    <progress hidden max="100" aria-label="导出进度"></progress>
    <button type="button" id="flow-open-folder" hidden>打开保存目录</button>
    <div class="fx-sub" role="status"></div>`;
  style.textContent+=`
    #flowlyrics-export{margin:4px 0 12px}
    #flowlyrics-export button{width:100%;height:38px;display:flex;gap:8px;align-items:center;justify-content:center;
      border-radius:11px;font-size:13px;background:linear-gradient(105deg,rgba(244,210,138,.16),rgba(244,210,138,.04))}
    #flowlyrics-export button:hover{background:rgba(244,210,138,.22)}
    #flowlyrics-export select{box-sizing:border-box;width:100%;margin-top:7px;padding:6px 9px;border:1px solid #ffffff24;
      border-radius:8px;color:#eee7d8;background:#ffffff0a;font:inherit;font-size:12px;cursor:pointer;color-scheme:dark}
    #flowlyrics-export option{background:#222629}
    #flowlyrics-export [hidden]{display:none!important}
    #flowlyrics-export details{margin-top:9px;font-size:12px}
    #flowlyrics-export summary{cursor:pointer;padding:6px 0}
    #flowlyrics-export fieldset{border:0;padding:0;min-width:0}
    #flowlyrics-export label{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:4px 0}
    #flowlyrics-export label :is(input,select){margin:0;width:47%;box-sizing:border-box;border:1px solid #ffffff24;
      border-radius:7px;color:inherit;background:#ffffff09;font:inherit;padding:5px}
    #flowlyrics-export small{display:block;overflow-wrap:anywhere;padding:5px 0}
    #flowlyrics-export button:not(:first-child),#flowlyrics-export fieldset button{margin-top:5px;color:inherit;cursor:pointer;border:1px solid #ffffff24}
    #flowlyrics-export progress{width:100%;height:6px;margin-top:7px;accent-color:#f4d28a}
    #flowlyrics-export .fx-sub{margin:6px 0 0;text-align:center;overflow-wrap:anywhere}`;
  const exportButton=exportBox.querySelector('button'),label=exportButton.querySelector('span');
  const status=exportBox.querySelector('[role=status]');
  const quality=exportBox.querySelector('select'),meter=exportBox.querySelector('progress');
  const advanced=exportBox.querySelector('fieldset'),custom=advanced.querySelector('section');
  const batch=advanced.querySelector('#flow-batch'),openFolder=exportBox.querySelector('#flow-open-folder');
  const field=name=>advanced.querySelector('[name="'+name+'"]');
  const folderLabel=()=>custom.querySelector('small').textContent=document.documentElement.dataset.flowlyricsFolder||'下载 / FlowLyrics';
  new MutationObserver(folderLabel).observe(document.documentElement,{attributes:true,attributeFilter:['data-flowlyrics-folder']});
  const profiles=[[1280,720,30,5],[1920,1080,30,12],[1920,1080,60,18],[3840,2160,30,38]];
  status.textContent='整首歌曲 · 保留原声';
  function offerNvenc(){
    if(document.documentElement.dataset.flowlyricsNvenc!=='1'||profiles.length>4)return;
    profiles.push([2560,1440,120,48,'hevc']);
    quality.add(new Option('2.5K · 120 fps　NVENC / 自定义'));
    quality.selectedIndex=4;
    custom.hidden=false;folderLabel();
    status.textContent='2560 × 1440 · HEVC · 约 360–600 MB/分钟';
  }
  offerNvenc();
  window.addEventListener('DOMContentLoaded',offerNvenc,{once:true});
  quality.onchange=()=>{
    custom.hidden=quality.selectedIndex!==4;
    const [,,fps,mbps]=profiles[quality.selectedIndex];
    const seconds=window.audio?.duration;
    status.textContent=fps===120?field('width').value+' × '+field('height').value+' · '+field('fps').value+
      ' fps · '+field('codec').selectedOptions[0].textContent+' · '+field('rate').value+' Mbps':
      Number.isFinite(seconds)?'预计 '+Math.ceil(seconds*(mbps+.192)/8)+' MB · '+fps+' fps':'整首歌曲 · 保留原声';
  };
  custom.oninput=()=>quality.onchange();
  let batchLabel='';
  function showProgress({percent,remaining,ext}){
    meter.value=percent;
    const eta=remaining>0?' · 约剩 '+floor(remaining/60)+' 分 '+remaining%60+' 秒':'';
    status.textContent=batchLabel+(percent===100?'正在合并音画…':ext.toUpperCase()+' · '+percent+'%'+eta);
  }
  let job;
  function syncExport(){
    if(!enabled){
      job?.abort();
      exportBox.remove();
      return;
    }
    const page=document.querySelector('#fx-panel [data-fx-page="system"]');
    if(page&&exportBox.parentNode!==page)page.prepend(exportBox);
  }
  const panel=document.getElementById('fx-panel');
  const lyricsBox=document.createElement('section'),motionBox=document.createElement('section');
  lyricsBox.id='flowlyrics-lyrics';motionBox.id='flowlyrics-motion';
  const toggle=(key,name)=>`<label><input type="checkbox" data-flow="${key}">${name}</label>`;
  const slider=(key,name)=>`<label>${name}<output></output><input type="range" aria-label="${name}" data-flow="${key}"
    min="${ranges[key][0]}" max="${ranges[key][1]}" step="${ranges[key][2]}"></label>`;
  const select=(key,name)=>`<label>${name}<select data-flow="${key}">${Object.entries(choices[key])
    .map(([id,title])=>`<option value="${id}">${title}</option>`).join('')}</select></label>`;
  lyricsBox.innerHTML=`<fieldset><legend>悬浮歌词</legend>
    ${toggle('translation','显示译文')}
    <label>歌词延迟 <output></output><input type="range" aria-label="歌词延迟（毫秒）"
      data-flow="delay" min="-1000" max="1000" step="50"></label>
    <small>叠加到当前歌曲的校准时间，负值表示提前。</small>
    ${slider('switchSpeed','换句速度')}
    ${select('follow','镜头跟随')}
    ${slider('popSpeed','切词速度')}
    <small data-follow-help></small></fieldset>`;
  motionBox.innerHTML=`<fieldset><legend>歌词场景</legend>
    <div>${toggle('lines','线条歌词')}${toggle('depth','3D 歌词')}${toggle('tide','归潮')}${toggle('cut','跳色')}</div>
    <small></small></fieldset>
    <fieldset><legend>间奏场景</legend>
    <div>${toggle('record','黑胶唱片')}${toggle('scope','示波器')}${toggle('orbit','星仪')}</div>
    <small></small></fieldset>`;
  const appearance=document.createElement('section'),system=document.createElement('section');
  lyricsBox.insertAdjacentHTML('beforeend',`<fieldset><legend>文字排版</legend>
    ${select('font','字体')}${slider('weight','字重')}${slider('size','字号')}${slider('spacing','字间距')}${toggle('reveal','逐字浮现')}</fieldset>`);
  motionBox.insertAdjacentHTML('beforeend',`<details><summary>镜头与转场</summary>
    ${select('gesture','线条与转场')}${toggle('adaptive','跟随音乐强弱')}${slider('intensity','双线律动强度')}
    ${toggle('duet','双线互动')}
    ${select('mood','线条性格')}
    ${toggle('hearts','爱心彩蛋')}${toggle('symbols','歌词彩蛋')}
    ${toggle('chase','追光 · 独立运镜')}
    ${slider('camera','运镜幅度')}${slider('dissolve','转场强度')}
    ${slider('frequency','3D 场景间隔')}</details>
    <details data-analysis><summary>音乐分析</summary>
    ${select('analysis','拍点来源')}<small data-beat-status aria-live="polite"></small>
    <button type="button" data-clear-beats>清空节奏缓存</button>
    <small data-clear-status></small></details>
    <details><summary>单曲演出</summary>
    <label><input type="checkbox" id="flow-remember">为这首歌单独保存视觉设置</label>
    <small>时间轴仅用于当前歌曲。未勾选的场景会跳过。</small>
    <div class="flow-time"><input aria-label="歌曲时间" type="text" placeholder="分:秒" value="0:00">
    <button type="button">取当前时间</button></div>
    <div class="flow-time"><select aria-label="演出场景"></select><button type="button">写入场景</button></div>
    <ol></ol><small role="status"></small></details>`);
  appearance.innerHTML=`<fieldset><legend>悬浮歌词 · 画面</legend>${select('theme','视觉预设')}
    ${slider('grain','胶片颗粒')}${slider('light','光影强度')}</fieldset>`;
  system.innerHTML=`<details><summary>悬浮歌词 · 性能与配置</summary>
    ${select('performance','预览')}${toggle('gpu','WebGL2 后期加速')}
    <div><button type="button">导出配置</button><button type="button">导入配置</button></div>
    <input type="file" accept=".json" hidden><button type="button">恢复当前视觉默认值</button>
    <small role="status"></small></details>`;
  const boxes=[lyricsBox,motionBox,appearance,system];
  const remember=motionBox.querySelector('#flow-remember'),list=motionBox.querySelector('ol');
  const timeField=motionBox.querySelector('.flow-time input'),sceneField=motionBox.querySelector('.flow-time select');
  const [stamp,write]=motionBox.querySelectorAll('.flow-time button');
  motionBox.querySelector('[data-clear-beats]').onclick=async()=>{
    cacheEpoch++;
    const ok=await pulseStore('clear');
    if(analysisTask?.result)analysisTask.result.cache='仅本次';
    motionBox.querySelector('[data-clear-status]').textContent=ok?'节奏缓存已清空，当前歌曲继续播放。':'此环境无法清空缓存。';
  };
  const notice=motionBox.querySelector('[role=status]');
  const clockText=t=>floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
  for(const [key,name] of Object.entries(sceneNames))sceneField.add(new Option(name,key));
  let artwork,artRequest;
  async function coverBitmap(song){
    try{
      if(!song||typeof createImageBitmap!=='function')return null;
      const url=window.songCoverSrc?.(song,320)||song.cover;
      if(!url)return null;
      const response=await fetch(url,{signal:AbortSignal.timeout(4500)});
      if(!response.ok)return null;
      const blob=await response.blob();
      if(blob.size>12000000||!blob.type.startsWith('image/'))return null;
      return await createImageBitmap(blob,{resizeWidth:320});
    }catch{return null;}
  }
  function syncProfile(song){
    if(song!==selectedSong){
      stopAnalysis();
      artwork?.close();artwork=null;
      const request=artRequest=coverBitmap(song);
      request.then(image=>{
        if(request!==artRequest)return image?.close();
        if(image){artwork=image;previous=source=undefined;}
      });
    }
    selectedSong=song;activeKey=songKey(song);
    const local=saved.songs[activeKey];
    settings=local?.options||saved.global;points=local?.points||[];
    source=previous=undefined;
    remember.checked=!!local?.options;
    remember.disabled=stamp.disabled=write.disabled=!activeKey;
    notice.textContent=activeKey?'':'请先选择歌曲';
    describe();showPoints();
  }
  function showPoints(){
    list.replaceChildren();
    for(const point of points){
      const row=document.createElement('li'),jump=document.createElement('button'),remove=document.createElement('button');
      jump.type=remove.type='button';
      jump.textContent=clockText(point.time)+'  '+sceneNames[point.scene]+(settings[point.scene]===false?' · 已停用':'');
      jump.onclick=()=>{
        timeField.value=clockText(point.time);sceneField.value=point.scene;
        if(window.audio)window.audio.currentTime=point.time;
      };
      remove.textContent='删除';
      remove.onclick=()=>savePoints(points.filter(p=>p!==point));
      row.append(jump,remove);list.append(row);
    }
  }
  function savePoints(rows){
    if(!activeKey)return;
    const local=saved.songs[activeKey]??={options:null};
    local.points=markers(rows);syncProfile(selectedSong);persist();update();
  }
  remember.onchange=()=>{
    if(!activeKey)return;
    saved.songs[activeKey]={options:remember.checked?{...settings}:null,points};
    syncProfile(selectedSong);persist();update();
  };
  stamp.onclick=()=>timeField.value=clockText(Math.round((window.audio?.currentTime||0)*100)/100);
  write.onclick=()=>{
    const match=/^(?:(\d+):)?(\d+(?:\.\d{1,2})?)$/.exec(timeField.value.trim());
    const time=match?Number(match[1]||0)*60+Number(match[2]):NaN;
    if(!Number.isFinite(time)||match[1]&&match[2]>=60||time>=(window.audio?.duration||86400))
      return notice.textContent='请输入歌曲范围内的分:秒或秒数';
    if(points.length>=500&&!points.some(p=>p.time===time))return notice.textContent='每首歌最多 500 个时间点';
    savePoints([...points.filter(p=>p.time!==time),{time,scene:sceneField.value}]);
  };
  const [download,upload,reset]=system.querySelectorAll('button'),file=system.querySelector('input[type=file]');
  const feedback=system.querySelector('[role=status]');
  download.onclick=()=>{
    const link=document.createElement('a');
    link.download='FlowLyrics-v2.json';link.href=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  };
  upload.onclick=()=>file.click();
  file.onchange=async()=>{
    const input=file.files[0];if(!input)return;
    file.value='';
    try{
      if(input.size>4000000)throw Error();
      const data=JSON.parse(await input.text());
      if(data?.version!==2||!data.global||!data.songs||typeof data.global.lines!=='boolean')throw Error();
      const imported=preferences(data);
      if(!window.confirm('替换全局设置和单曲演出？建议先导出当前配置。'))return;
      saved=imported;syncProfile(selectedSong);persist();update();feedback.textContent='已导入配置';
    }catch{feedback.textContent='请选择有效的 FlowLyrics v2 配置文件';}
  };
  reset.onclick=()=>{Object.assign(settings,defaults);describe();showPoints();persist();source=previous=undefined;update();};
  function describe(){
    for(const box of boxes)for(const control of box.querySelectorAll('[data-flow]')){
      const key=control.dataset.flow;
      if(control.type==='checkbox')control.checked=settings[key];
      else control.value=settings[key];
      const value=control.parentElement.querySelector('output');
      if(value)value.textContent=settings[key]+(key==='frequency'?' 句':key==='weight'?'':'%');
    }
    lyricsBox.querySelector('output').textContent=settings.delay+' ms';
    motionBox.querySelector('[data-analysis]').hidden=!settings.adaptive||settings.gesture!=='rhythm';
    const tracking=settings.follow!=='line';
    motionBox.querySelector('[data-flow="chase"]').parentElement.style.display=
      settings.gesture==='rhythm'&&(settings.lines||settings.depth)?'':'none';
    motionBox.querySelector('[data-flow="hearts"]').parentElement.style.display=settings.lines?'':'none';
    motionBox.querySelector('[data-flow="symbols"]').parentElement.style.display=
      settings.lines&&settings.gesture==='rhythm'?'':'none';
    motionBox.querySelector('[data-flow="mood"]').parentElement.style.display=
      settings.lines&&settings.adaptive&&settings.duet&&settings.gesture==='rhythm'?'':'none';
    motionBox.querySelector('[data-flow="duet"]').parentElement.style.display=
    motionBox.querySelector('[data-flow="intensity"]').parentElement.style.display=
      settings.lines&&settings.adaptive&&settings.gesture==='rhythm'?'':'none';
    lyricsBox.querySelector('[data-flow="popSpeed"]').parentElement.style.display=tracking?'':'none';
    lyricsBox.querySelector('[data-flow="reveal"]').parentElement.style.display=tracking?'none':'';
    lyricsBox.querySelector('[data-follow-help]').textContent=tracking?
      '镜头平滑推进，优先跟随原曲词时间。普通歌词按句长估算。':'切换到逐词跟随，可调节切词速度。';
    const [verse,rest]=motionBox.querySelectorAll('small');
    verse.textContent=settings.cut?'跳色 · 整句只跟鼓点，逐词只跟新词。含快速换色。':settings.tide?'归潮 · 暮色海岸，按完整乐句切换。':settings.lines&&settings.depth?'随乐句穿插两种场景。':
      settings.lines?'全程使用双线引导。':settings.depth?'全程使用空间运镜。':'纯白背景，居中显示歌词。';
    rest.textContent=settings.orbit?'星仪 · 环绕月相，短间奏保持一个场景。':settings.record&&settings.scope?'前奏和尾奏用唱片，长间奏和纯音乐用示波器。':
      settings.record||settings.scope?'前奏、间奏、尾奏及纯音乐均使用所选场景。':'纯白背景，显示歌名与歌手。';
  }
  for(const box of boxes){
    box.className='flowlyrics-options';
    for(const control of box.querySelectorAll('[data-flow]')){
      const key=control.dataset.flow;
      control.oninput=()=>{
        settings[key]=ranges[key]?control.valueAsNumber:choices[key]?control.value:control.checked;
        persist();describe();
        if(Object.hasOwn(sceneNames,key))showPoints();
        if(key!=='delay')source=undefined;
        previous=undefined;update();
      };
    }
  }
  describe();
  style.textContent+=`
    #fx-panel.flowlyrics-selected [data-fx-page="motion"]>.fx-console-group,
    #fx-panel.flowlyrics-selected [data-fx-page="lyrics"]>.fx-console-group:not([data-fx-console-group="desktop"]):not([data-fx-console-group="display"]),
    #fx-panel.flowlyrics-selected [data-fx-page="lyrics"] [data-fx-console-group="display"] [data-fx-console-entry]:not(#lyric-source-seg),
    #fx-panel.flowlyrics-selected [data-fx-page="lyrics"] [data-fx-console-group="display"] .fx-fold-title small{display:none!important}
    .flowlyrics-options fieldset{margin:5px 0 16px;padding:12px;border:1px solid #ffffff20;border-radius:14px;min-width:0}
    .flowlyrics-options legend{padding:0 6px;font-size:14px;font-weight:600}
    .flowlyrics-options fieldset>div{display:grid;grid-template-columns:1fr 1fr;gap:7px}
    .flowlyrics-options label{display:flex;align-items:center;gap:7px;padding:10px 8px;border-radius:9px;
      cursor:pointer;font-size:13px;background:#ffffff09;border:1px solid #ffffff16}
    .flowlyrics-options label:has(:checked){background:#e2be8e19;color:#f4d5ac;border-color:#e2be8e70}
    .flowlyrics-options input{accent-color:#e2be8e;cursor:pointer;margin:0}
    .flowlyrics-options input[type="checkbox"]{appearance:auto;width:15px;height:15px}
    .flowlyrics-options label+label:has(output){margin-top:8px;flex-wrap:wrap}
    .flowlyrics-options output{margin-left:auto;font-variant-numeric:tabular-nums}
    .flowlyrics-options input[type="range"]{width:100%}
    .flowlyrics-options small{display:block;font-size:12px;opacity:.72;line-height:1.6;margin-top:9px}
    .flowlyrics-options details{border-top:1px solid #ffffff20;padding:10px 0;font-size:13px}
    .flowlyrics-options summary{cursor:pointer;padding:6px;font-weight:600}
    .flowlyrics-options :is(button,select,input[type=text]){cursor:pointer;border:1px solid #ffffff24;border-radius:8px;
      background:#ffffff0b;color:inherit;font:inherit;padding:7px;margin:3px 0;color-scheme:dark;min-width:0}
    .flowlyrics-options button:hover{background:#e2be8e25}
    .flowlyrics-options select{margin-left:auto}
    .flowlyrics-options option{background:#25272b}
    .flowlyrics-options label:has(output){flex-wrap:wrap}
    .flowlyrics-options :is(.flow-time,li,details>div){display:flex;gap:6px}
    .flowlyrics-options :is(.flow-time,li,details>div)>:first-child{flex:1}
    .flowlyrics-options ol{padding:0;max-height:240px;overflow:auto}
  `;
  function syncConsole(){
    syncExport();
    panel?.classList.toggle('flowlyrics-selected',enabled);
    for(const [tab,box] of [['lyrics',lyricsBox],['motion',motionBox],['interface',appearance],['system',system]]){
      const page=panel?.querySelector('[data-fx-page="'+tab+'"]');
      if(!enabled)box.remove();
      else if(page&&box.parentNode!==page){
        if(box===system&&exportBox.parentNode===page)exportBox.after(box);
        else page.prepend(box);
      }
    }
  }
  if(panel)new MutationObserver(syncConsole).observe(panel,{childList:true});
  async function queuedLyrics(song){
    const custom=window.getCustomLyricEntry?.(song);
    if(custom?.text&&window.parseCustomLyricText)return window.parseCustomLyricText(custom.text);
    let payload=song.lyric?{lyric:song.lyric}:await window.readPersistentLyricCache?.(song);
    if(!payload&&song.hasLyric&&song.localFileId)
      payload=await window.desktopWindow?.readLocalMusicLyric?.(song.localFileId);
    if(!payload&&!song.localUrl&&window.lyricEndpointForSong&&window.apiJson)
      payload=await window.apiJson(window.lyricEndpointForSong(song),{timeoutMs:10000}).catch(()=>null);
    return window.parseLyricResponseToOriginalState?.(song,payload)?.lines||[];
  }
  batch.onclick=()=>startExport(true);
  exportButton.onclick=()=>startExport(false);
  async function startExport(all){
    if(job){job.abort();status.textContent='正在取消…';return;}
    if(!enabled)return;
    const song=window.playQueue?.[window.currentIdx],a=window.audio;
    const url=song?.localUrl||a?.currentSrc||a?.src;
    if(!song||!url||!Number.isFinite(a?.duration)||a.duration<=0){
      status.textContent='请先加载一首完整歌曲';return;
    }
    const queue=all?[...window.playQueue]:[song];
    if(all&&!window.confirm('按队列顺序导出 '+queue.length+' 首完整歌曲？不可读取的歌曲会跳过。'))return;
    const start=all?0:field('start').valueAsNumber||0;
    const end=all||!field('end').value?null:field('end').valueAsNumber;
    if(start<0||start>=a.duration||end!==null&&(!Number.isFinite(end)||end<=start)){
      status.textContent='请检查片段起止时间';return;
    }
    const native=quality.selectedIndex===4;
    const profile=native?[...['width','height','fps','rate'].map(k=>Number(field(k).value)),field('codec').value]:profiles[quality.selectedIndex];
    if(native&&Array.from(custom.querySelectorAll('input')).some(i=>!i.value||!i.reportValidity()))return;
    job=new AbortController();
    const {signal}=job;
    advanced.disabled=quality.disabled=true;meter.value=0;meter.hidden=false;openFolder.hidden=true;
    label.textContent='取消导出';
    status.textContent='正在读取音频…';
    try{
      const snapshot=structuredClone(saved),currentLines=structuredClone(window.lyricsLines||[]),currentOffset=timingOffset();
      const currentBeats=playbackBeats(),currentKicks=kickTimes(playbackMap()?.kicks),skips=[];
      for(const [index,item] of queue.entries()){
        signal.throwIfAborted();
        const title=item.name||item.title||'FlowLyrics';
        batchLabel=all?(index+1)+' / '+queue.length+' · '+title+' · ':'';
        status.textContent=batchLabel+'正在读取音频…';meter.value=0;
        let art;
        try{
          const local=snapshot.songs[songKey(item)];
          const options={...(local?.options||snapshot.global)};
          const input=item===song?url:item.localUrl||await window.fetchBeatPrefetchAudioUrl?.(item);
          if(!input)throw Error('Missing audio');
          const lyrics=item===song?currentLines:await queuedLyrics(item);
          const lines=lyrics.filter(v=>v&&!window.isNoLyricText?.(v.text));
          const offset=item===song?currentOffset:window.getLyricTimingOffsetForSong?.(item)||0;
          const cacheKey=item.localKey?window.localBeatDiskKey?.(item.localKey,'mr'):window.beatMapSongKey?.(item);
          const map=item===song?null:await window.readBeatDiskCache?.(cacheKey);
          const pulses=item===song?currentBeats:beatSource(map);
          if(options.record)art=await coverBitmap(item);
          signal.throwIfAborted();
          const result=await encodeSong(input,{title,artist:item.artist,lines,offset,options:{...options,art},
            points:local?.points,profile,start,end,kicks:item===song?currentKicks:kickTimes(map?.kicks),beats:Array.from(pulses||[],b=>{
              if(typeof b==='number')return b;
              const {time,strength,impact,low,body,snap}=b;
              return {time,strength,impact,low,body,snap};
            })},signal,item);
          signal.throwIfAborted();
          if(result.saved){
            openFolder.hidden=false;
            status.textContent='已保存 '+(result.size/1e6).toFixed(1)+' MB · '+result.saved;
            if(!all)window.showToast?.('MV 已保存');
            continue;
          }
          const link=document.createElement('a');
          link.download=title.replace(/[\\/:*?"<>|]/g,'_').slice(0,100)+' - FlowLyrics.'+result.ext;
          link.href=URL.createObjectURL(result.blob);
          document.body.append(link);
          link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(link.href),60000);
          status.textContent='已发起保存 · '+(result.blob.size/1e6).toFixed(1)+' MB · '+link.download;
          if(!all)window.showToast?.('MV 已生成，请查看下载或保存窗口');
        }catch(error){
          if(!all||signal.aborted)throw error;
          skips.push(title);
        }finally{art?.close();}
      }
      if(all)status.textContent=(native?'已保存 ':'已发起下载 ')+(queue.length-skips.length)+' / '+queue.length+
        (skips.length?' · 未完成 '+skips.join('、'):'');
    }catch(err){
      status.textContent=signal.aborted?'已取消导出':(err.userMessage||'导出失败，请尝试本地音频或检查编码支持');
      if(!signal.aborted)console.warn('FlowLyrics export',err.name);
    }finally{
      job=null;batchLabel='';advanced.disabled=quality.disabled=false;meter.hidden=true;label.textContent='一键导出 MV';
    }
  };
  async function encodeSong(url,options,signal,item){
    const response=await fetch(url,{signal});
    if(!response.ok)throw Object.assign(Error(),{userMessage:'无法读取完整音源，请尝试本地文件'});
    const bytes=await response.arrayBuffer();
    signal.throwIfAborted();
    if(bytes.byteLength<=64*1024*1024&&wantsAnalysis(options.options,item,url,options.beats)){
      status.textContent='正在匹配整曲节奏…';
      try{
        const task=analysisTask;
        const running=task?.song===item&&task.url===url?await task.promise:null;
        const result=running||await localPulses(bytes.slice(0),signal);
        if(result?.beats.length){options.beats=result.beats;options.kicks=undefined;}
      }catch{signal.throwIfAborted()}
      signal.throwIfAborted();
    }
    status.textContent='正在解码音频…';
    const audio=await new OfflineAudioContext(2,1,48000).decodeAudioData(bytes);
    signal.throwIfAborted();
    const from=Math.round(options.start*audio.sampleRate);
    const to=options.end==null?audio.length:Math.min(audio.length,Math.round(options.end*audio.sampleRate));
    if(from>=to)throw Object.assign(Error(),{userMessage:'导出片段超出音频时长'});
    const pcm=Array.from({length:Math.min(2,audio.numberOfChannels)},(_,i)=>
      from||to<audio.length?audio.getChannelData(i).slice(from,to):audio.getChannelData(i));
    const task={...options,pcm,start:from/audio.sampleRate,total:audio.duration,sampleRate:audio.sampleRate};
    status.textContent='正在准备编码器…';
    if(scriptUrl&&typeof Worker==='function'&&typeof OffscreenCanvas==='function'){
      const result=await backgroundMovie(task,signal);
      if(result)return result;
    }
    signal.throwIfAborted();
    if(task.profile[4])throw Object.assign(Error(),{userMessage:'后台线程不可用，无法启动 NVENC'});
    return renderMovie(task,signal,showProgress);
  }
  function backgroundMovie(task,signal){
    return new Promise((resolve,reject)=>{
      let worker;
      try{worker=new Worker(scriptUrl,{name:'FlowLyrics export'});}
      catch{return resolve(null);}
      let started=false,channel;
      const native=!!task.profile[4];
      const tag='flowlyrics-nvenc-v1',id=native?crypto.randomUUID():null;
      const timeout=setTimeout(()=>finish(null),8000);
      const cancel=()=>finish(null,signal.reason);
      function finish(result,error){
        clearTimeout(timeout);
        signal.removeEventListener('abort',cancel);
        if(channel&&!result?.saved)window.postMessage({tag,id,cancel:true},location.origin);
        channel?.port1.close();
        worker.terminate();
        if(error)reject(error);else resolve(result);
      }
      signal.addEventListener('abort',cancel,{once:true});
      worker.onerror=e=>{
        e.preventDefault();
        finish(null,started?Error('Worker failed'):null);
      };
      worker.onmessageerror=()=>finish(null,Error('Worker message failed'));
      worker.onmessage=({data})=>{
        if('ready' in data){
          if(!data.ready||(!native&&!data.codecs))return finish(null);
          clearTimeout(timeout);
          try{
            const transfers=task.pcm.map(samples=>samples.buffer);
            if(native){
              channel=new MessageChannel();
              window.postMessage({tag,id},location.origin,[channel.port2]);
              task.port=channel.port1;transfers.push(task.port);
            }
            worker.postMessage(task,transfers);
            started=true;
          }catch{finish(null);}
        }else if(data.progress)showProgress(data.progress);
        else if(data.error)finish(null,Object.assign(Error(data.reason),{userMessage:data.error}));
        else finish(data.result);
      };
    });
  }
  // Stream to immutable Blob slices. Muxers may seek back to patch a header.
  // Keep only the current write batch in JS memory, not a growable movie buffer.
  function movieSink(media){
    let parts=[],size=0;
    const stream=new WritableStream({write({position,data}){
      const chunk=new Blob([data]);
      if(position===size)parts.push(chunk);
      else{
        const file=new Blob(parts);
        const gap=position>size?new Uint8Array(position-size):null;
        parts=[file.slice(0,position),...(gap?[gap]:[]),chunk,file.slice(position+data.byteLength)];
      }
      size=Math.max(size,position+data.byteLength);
    }});
    return {target:new media.StreamTarget(stream,{chunked:true,chunkSize:4*1024*1024}),
      file:ext=>new Blob(parts,{type:'video/'+ext})};
  }
  async function renderNative({title,artist,lines,offset,beats,kicks,pcm,port,options,points,profile,start:origin,total},progress){
    const [width,height,fps]=profile;
    const surface=new OffscreenCanvas(width,height),renderer=createRenderer(surface);
    const ctx=surface.getContext('2d');
    const samples=pcm[0].length,frames=Math.ceil(samples*fps/48000);
    const movie=schedule(lines,title,artist,total,options,points,beats,kicks);
    renderer.resize(width,height);
    function send(data,timeout=120000){
      return new Promise((resolve,reject)=>{
        const fail=message=>reject(Object.assign(Error(),{userMessage:message}));
        const timer=setTimeout(()=>fail('NVENC 模块无响应，请重启播放器'),timeout);
        port.onmessage=({data:reply})=>{
          clearTimeout(timer);
          if(reply.error)fail(reply.error);else resolve(reply);
        };
        if(data)port.postMessage(data,data instanceof ArrayBuffer?[data]:[]);
      });
    }
    await send(null,8000);
    await send({title,samples,channels:pcm.length,profile});
    for(let start=0;start<samples;start+=48000){
      const n=Math.min(48000,samples-start),data=new Float32Array(n*pcm.length);
      for(let j=0;j<n;j++)for(let c=0;c<pcm.length;c++)data[j*pcm.length+c]=pcm[c][start+j];
      await send(data.buffer);
    }
    const began=performance.now(),bins=new Uint8Array(1024);
    let last=began-300,pending=null;
    for(let i=0;i<frames;i++){
      const raw=origin+i/fps;
      fillWave(bins,pcm,Math.round(i*48000/fps));
      renderer.draw(movie,lyricTime(raw,offset,movie.modes.delay),bins,raw,beats,48000);
      const pixels=ctx.getImageData(0,0,width,height).data;
      // Draw the next frame while FFmpeg drains the last one. Never queue
      // a whole sequence of uncompressed 14 MiB frames in the player.
      if(pending)await pending;
      pending=send(pixels.buffer);
      const now=performance.now();
      if(now-last>250){
        progress({percent:floor(100*i/frames),remaining:now-began<1200?0:Math.ceil((frames-i-1)*(now-began)/(i+1)/1000),ext:'NVENC'});
        last=now;
      }
    }
    await pending;
    progress({percent:100,ext:'NVENC'});
    return send({end:true});
  }
  function fillWave(bins,pcm,start){
    for(let k=0;k<bins.length;k++){
      const l=pcm[0][start+k]||0,r=pcm.length===2?pcm[1][start+k]||0:l;
      bins[k]=clamp(128+64*(l+r),0,255);
    }
  }
  async function renderMovie(task,signal,progress){
    if(task.port)return renderNative(task,progress);
    const {title,artist,lines,offset,beats,pcm,sampleRate,profile}=task;
    const media=await import('./flowlyrics-media.js');
    signal.throwIfAborted();
    const [width,height,fps,mbps]=profile,bitrate=mbps*1000000;
    const numberOfChannels=pcm.length,seconds=pcm[0].length/sampleRate;
    const videoCodec=await media.getFirstEncodableVideoCodec(['avc','vp9','vp8'],{width,height,bitrate});
    const audioCodec=await media.getFirstEncodableAudioCodec(videoCodec==='avc'?['aac','opus']:['opus'],
      {numberOfChannels,sampleRate,bitrate:192000});
    if(!videoCodec||!audioCodec)throw Object.assign(Error(),{userMessage:'当前播放器缺少视频或音频编码器'});
    const mp4=videoCodec==='avc',ext=mp4?'mp4':'webm';
    const surface=newSurface(),renderer=createRenderer(surface);
    renderer.resize(width,height);
    const movie=schedule(lines,title,artist,task.total,task.options,task.points,beats,task.kicks);
    const sink=movieSink(media),target=sink.target;
    const output=new media.Output({target,format:mp4?new media.Mp4OutputFormat({fastStart:false}):new media.WebMOutputFormat()});
    const video=new media.CanvasSource(surface,{codec:videoCodec,bitrate});
    const sound=new media.AudioSampleSource({codec:audioCodec,bitrate:192000});
    output.addVideoTrack(video,{frameRate:fps});
    output.addAudioTrack(sound);
    const bins=new Uint8Array(1024),frames=Math.ceil(seconds*fps);
    try{
      await output.start();
      const began=performance.now();
      let last=began-300,yielded=began;
      for(let i=0;i<frames;i++){
        signal.throwIfAborted();
        const raw=i/fps,start=Math.round(raw*sampleRate);
        if(i%fps===0){
          const length=Math.min(sampleRate,pcm[0].length-start);
          const data=new Float32Array(numberOfChannels*length);
          pcm.forEach((channel,c)=>data.set(channel.subarray(start,start+length),c*length));
          const chunk=new media.AudioSample({data,numberOfChannels,sampleRate,format:'f32-planar',timestamp:raw});
          try{await sound.add(chunk);}finally{chunk.close();}
        }
        fillWave(bins,pcm,start);
        const clock=task.start+raw;
        renderer.draw(movie,lyricTime(clock,offset,movie.modes.delay),bins,clock,beats,sampleRate);
        await video.add(raw,Math.min(1/fps,seconds-raw));
        const now=performance.now();
        if(now-last>=250){
          const remaining=now-began<1200?0:Math.ceil((frames-i-1)*(now-began)/(i+1)/1000);
          progress({percent:floor(100*i/frames),remaining,ext});
          last=now;
        }
        if(!workerMode&&now-yielded>24){
          await new Promise(resolve=>setTimeout(resolve,0));
          yielded=performance.now();
        }
      }
      signal.throwIfAborted();
      video.close();sound.close();
      progress({percent:100,ext});
      await output.finalize();
      return {ext,blob:sink.file(ext)};
    }finally{
      if(output.state==='started')await output.cancel();
      surface.width=surface.height=1;
    }
  }
  // MR reserves numeric IDs for its shaders. Keep the underlying preset intact
  // so an exit restores its exact settings without saving an invalid shader ID.
  function syncGrid(){
    if(card.parentNode!==grid)grid.insertBefore(card,grid.children[1]||null);
    card.setAttribute('aria-pressed',String(enabled));
    for(const el of grid.querySelectorAll('.preset-card')){
      const active=el===card?enabled:!enabled&&Number(el.dataset.preset)===window.fx?.preset;
      if(el.classList.contains('active')!==active)el.classList.toggle('active',active);
    }
  }
  new MutationObserver(syncGrid).observe(grid,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  grid.addEventListener('click',event=>{
    const selected=event.target.closest('.preset-card');
    if(!selected)return;
    if(selected===card){
      selectMode(true);
      window.toggleFxPanel?.(false);
    }
    else if(enabled)selectMode(false);
  },true);
  card.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)card.click();
    }
  });
  let view='initial';
  function visible(next){
    if(view===next)return;
    view=next;
    canvas.hidden=!next;
    canvas.style.display=next?'block':'none';
    document.body.classList.toggle('flowlyrics-on',next==='player');
    document.body.classList.toggle('flowlyrics-home',next==='home');
    previous=undefined;
  }
  function selectMode(on){
    if(on&&pending===undefined)pending=requestAnimationFrame(frame);
    if(!on)stopAnalysis();
    enabled=on;failed=false;
    persist();syncConsole();
    syncGrid();update();
  }
  // Let MR own the edge detection and panel timers. Only help when the bar is
  // completely hidden and its usual narrow hover target cannot be reached.
  window.addEventListener('mousemove',e=>{
    if(view!=='player'||e.clientY<innerHeight-22||!window.audio||!window.playQueue?.[window.currentIdx]||
      document.body.matches('.splash-active,.empty-home-active,.home-wallpaper-preview')||
      document.querySelector('#playlist-panel.peek,#fx-panel.peek')||
      window.isBottomControlsSuppressedForShelf?.())return;
    if(!bar.classList.contains('visible')||bar.classList.contains('soft-hidden'))
      window.revealBottomControls?.(900);
  },{passive:true});
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyL'||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||
        e.defaultPrevented||e.isComposing||window.isTypingTarget?.(e.target)||
        document.querySelector('[role="dialog"][aria-modal="true"]:not([aria-hidden=true]).show, [id$="-modal"].show,dialog[open]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)selectMode(!enabled);
  },true);
  function refresh(){
    if(!enabled||failed||document.hidden||document.body.matches('.splash-active')){
      visible(false);return;
    }
    const song=window.playQueue?.[window.currentIdx];
    if(selectedSong!==song)syncProfile(song);
    if(document.body.matches('.empty-home-active,.home-wallpaper-preview'))return home();
    if(window.shelfPinnedOpen||window.shelfManager?.hasOpenContent?.()){
      visible(false);return;
    }
    const a=window.audio;
    if(!a){visible(false);return;}
    if(!song||!(a.currentSrc||a.src||a.srcObject)||a.error){stopAnalysis();visible(false);return;}
    const lyrics=window.lyricsLines||[];
    const seconds=Number.isFinite(a.duration)?a.duration:0;
    const mr=playbackBeats(),beats=resolvePulses(song,a,mr);
    const kicks=settings.cut&&settings.follow==='line'&&beats===mr?playbackMap()?.kicks:undefined;
    if(source!==lyrics||length!==lyrics.length||track!==song||media!==a||
        token!==window.trackSwitchToken||duration!==seconds||score?.beatSource!==beats||score?.kickSource!==kicks){
      const usable=lyrics.filter(v=>v && !window.isNoLyricText?.(v.text));
      textures.clear();
      score=schedule(usable,song.name||song.title,song.artist,seconds,{...settings,art:artwork},points,beats,kickTimes(kicks));
      score.kickSource=kicks;
      score.beatSource=beats;
      source=lyrics;length=lyrics.length;track=song;media=a;
      token=window.trackSwitchToken;duration=seconds;previous=undefined;
    }
    visible('player');
    const time=lyricTime(a.currentTime,timingOffset(),settings.delay);
    if(!resize() && previous===time)return;
    draw(score,time,!a.paused&&window.analyser?window.timeDomainData:null,a.currentTime,beats);
    previous=time;
  }
  function update(){
    try{refresh();}catch(error){
      failed=true;enabled=false;visible(false);syncConsole();syncGrid();console.error('FlowLyrics',error);
      window.showToast?.('悬浮歌词暂不可用，已恢复原版画面');
    }
  }
  let pending,lastPaint=-Infinity;
  function frame(){
    pending=undefined;
    if(!enabled||failed)return;
    const fps={eco:30,balanced:60,high:120,ultra:60}[settings.performance];
    const interval=1000/fps,now=performance.now();
    if(now-lastPaint>=interval-.45||window.audio?.paused||document.hidden){
      update();
      lastPaint=now-lastPaint>interval*2||window.audio?.paused?now:lastPaint+interval;
    }
    if(failed)return;
    // Keep a separate clock for high refresh displays when Chromium groups
    // animation callbacks into bursts. Draw only on new media timestamps.
    if(fps===120&&!document.hidden&&!window.audio?.paused&&view==='player'){
      pending=setTimeout(frame,Math.max(1,lastPaint+interval-performance.now()-.35));
    }else pending=requestAnimationFrame(frame);
  }
  syncGrid();visible(false);
  if(saved.enabled===true)selectMode(true);
})();
