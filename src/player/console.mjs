// SPDX-License-Identifier: GPL-3.0-only
import { floor } from '../core/math.mjs';
import { choices, defaults, markers, preferences, ranges, sceneNames, songKey } from '../core/preferences.mjs';
import { coverBitmap } from './mineradio.mjs';

import { groups } from '../scenes/catalog.mjs';
import { readProgram, writeProgram } from '../core/program.mjs';
import { openEditor } from './editor.mjs';

function createConsole({state,style,analysis,persist,update,syncExport,exportBox}){
  let activeKey='',artRequest;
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
    <div>${groups.verse.map(id=>toggle(id,sceneNames[id])).join('')}</div>
    <small></small></fieldset>
    <fieldset><legend>间奏场景</legend>
    <div>${groups.rest.map(id=>toggle(id,sceneNames[id])).join('')}</div>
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
    <button type="button" id="flow-edit">编排本曲 MV</button>
    <label><input type="checkbox" id="flow-remember">为这首歌单独保存视觉设置</label>
    <small>时间轴仅用于当前歌曲。未勾选的场景会跳过。</small>
    <div class="flow-time"><input aria-label="歌曲时间" type="text" placeholder="分:秒" value="0:00">
    <button type="button">取当前时间</button></div>
    <div class="flow-time"><select aria-label="演出场景"></select><button type="button">写入场景</button></div>
    <div><button type="button" id="flow-score-save">导出编排</button><button type="button" id="flow-score-load">导入编排</button></div>
    <input type="file" accept=".json" hidden id="flow-score-file">
    <ol></ol><small role="status"></small></details>`);
  appearance.innerHTML=`<fieldset><legend>悬浮歌词 · 画面</legend>${select('theme','视觉预设')}
    ${slider('grain','胶片颗粒')}${slider('light','光影强度')}</fieldset>`;
  system.innerHTML=`<details><summary>悬浮歌词 · 性能与配置</summary>
    ${select('performance','预览')}${toggle('gpu','WebGL2 后期加速')}
    <div><button type="button">导出配置</button><button type="button">导入配置</button></div>
    <input type="file" accept=".json" hidden id="flow-profile-file"><button type="button">恢复当前视觉默认值</button>
    <small role="status"></small></details>`;
  const boxes=[lyricsBox,motionBox,appearance,system];
  const remember=motionBox.querySelector('#flow-remember'),list=motionBox.querySelector('ol');
  const timeField=motionBox.querySelector('.flow-time input'),sceneField=motionBox.querySelector('.flow-time select');
  const [stamp,write]=motionBox.querySelectorAll('.flow-time button');
  motionBox.querySelector('[data-clear-beats]').onclick=async()=>{
    const ok=await analysis.clear();
    motionBox.querySelector('[data-clear-status]').textContent=ok?'节奏缓存已清空，当前歌曲继续播放。':'此环境无法清空缓存。';
  };
  const notice=motionBox.querySelector('[role=status]');
  const edit=motionBox.querySelector('#flow-edit');
  edit.onclick=async()=>{
    edit.disabled=true;
    const key=activeKey;
    try{
      await openEditor(state,analysis,show=>{
        if(key!==activeKey)throw Error('歌曲已切换，请重新打开编排');
        const backup=state.saved.songs[key];
        state.saved.songs[key]=show;
        if(!persist()){
          if(backup)state.saved.songs[key]=backup;
          else delete state.saved.songs[key];
          throw Error('保存失败，请检查本地存储空间后重试');
        }
        syncProfile(state.selectedSong);update();notice.textContent='本曲编排已保存，可在「系统」导出 MV';
      });
    }catch(error){notice.textContent=error.message||'无法打开单曲编排';}
    finally{edit.disabled=false;}
  };
  const clockText=t=>floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
  for(const [key,name] of Object.entries(sceneNames))sceneField.add(new Option(name,key));
  const saveShow=motionBox.querySelector('#flow-score-save'),loadShow=motionBox.querySelector('#flow-score-load');
  const scoreFile=motionBox.querySelector('#flow-score-file');
  let requestedSong;
  saveShow.onclick=()=>downloadJson('FlowLyrics-show.json',writeProgram(state.settings,state.points));
  loadShow.onclick=()=>{requestedSong=state.selectedSong;scoreFile.click();};
  scoreFile.onchange=async()=>{
    const file=scoreFile.files[0],song=requestedSong,key=activeKey;
    scoreFile.value='';
    if(!file||!key)return;
    try{
      if(file.size>262144)throw Error('编排文件过大');
      const show=readProgram(await file.text(),state.settings,window.audio?.duration);
      if(!song||state.selectedSong!==song||key!==activeKey||window.playQueue?.[window.currentIdx]!==song)
        throw Error('歌曲已切换，请重新导入');
      if(!window.confirm('将编排应用到「'+(song.name||song.title||'未命名')+'」？将覆盖这首歌的视觉设置和时间轴，导入 '+show.points.length+' 个切换点。'))return;
      state.saved.songs[key]=show;
      syncProfile(song);persist();update();notice.textContent='已应用单曲编排';
    }catch(error){notice.textContent=error.message||'无法读取编排';}
  };
  function syncProfile(song){
    if(song!==state.selectedSong){
      analysis.stopAnalysis();
      state.artwork?.close();state.artwork=null;
      const request=artRequest=coverBitmap(song);
      request.then(image=>{
        if(request!==artRequest)return image?.close();
        if(image){state.artwork=image;state.previous=state.source=undefined;}
      });
    }
    state.selectedSong=song;activeKey=songKey(song);
    const local=state.saved.songs[activeKey];
    state.settings=local?.options||state.saved.global;state.points=local?.points||[];
    state.source=state.previous=undefined;
    remember.checked=!!local?.options;
    remember.disabled=stamp.disabled=write.disabled=saveShow.disabled=loadShow.disabled=!activeKey;
    notice.textContent=activeKey?'':'请先选择歌曲';
    describe();showPoints();
  }
  function showPoints(){
    list.replaceChildren();
    for(const point of state.points){
      const row=document.createElement('li'),jump=document.createElement('button'),remove=document.createElement('button');
      jump.type=remove.type='button';
      jump.textContent=clockText(point.time)+'  '+sceneNames[point.scene]+(state.settings[point.scene]===false?' · 已停用':'');
      jump.onclick=()=>{
        timeField.value=clockText(point.time);sceneField.value=point.scene;
        if(window.audio)window.audio.currentTime=point.time;
      };
      remove.textContent='删除';
      remove.onclick=()=>savePoints(state.points.filter(p=>p!==point));
      row.append(jump,remove);list.append(row);
    }
  }
  function savePoints(rows){
    if(!activeKey)return;
    const local=state.saved.songs[activeKey]??={options:null};
    local.points=markers(rows);syncProfile(state.selectedSong);persist();update();
  }
  remember.onchange=()=>{
    if(!activeKey)return;
    state.saved.songs[activeKey]={options:remember.checked?{...state.settings}:null,points:state.points};
    syncProfile(state.selectedSong);persist();update();
  };
  stamp.onclick=()=>timeField.value=clockText(Math.round((window.audio?.currentTime||0)*100)/100);
  write.onclick=()=>{
    const match=/^(?:(\d+):)?(\d+(?:\.\d{1,2})?)$/.exec(timeField.value.trim());
    const time=match?Number(match[1]||0)*60+Number(match[2]):NaN;
    if(!Number.isFinite(time)||match[1]&&match[2]>=60||time>=(window.audio?.duration||86400))
      return notice.textContent='请输入歌曲范围内的分:秒或秒数';
    if(state.points.length>=500&&!state.points.some(p=>p.time===time))return notice.textContent='每首歌最多 500 个时间点';
    savePoints([...state.points.filter(p=>p.time!==time),{time,scene:sceneField.value}]);
  };
  const [download,upload,reset]=system.querySelectorAll('button'),file=system.querySelector('input[type=file]');
  const feedback=system.querySelector('[role=status]');
  download.onclick=()=>downloadJson('FlowLyrics-v2.json',JSON.stringify(state.saved,null,2));
  function downloadJson(name,content){
    const link=document.createElement('a');
    link.download=name;link.href=URL.createObjectURL(new Blob([content],{type:'application/json'}));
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
      state.saved=imported;syncProfile(state.selectedSong);persist();update();feedback.textContent='已导入配置';
    }catch{feedback.textContent='请选择有效的 FlowLyrics v2 配置文件';}
  };
  reset.onclick=()=>{Object.assign(state.settings,defaults);describe();showPoints();persist();state.source=state.previous=undefined;update();};
  function describe(){
    for(const box of boxes)for(const control of box.querySelectorAll('[data-flow]')){
      const key=control.dataset.flow;
      if(control.type==='checkbox')control.checked=state.settings[key];
      else control.value=state.settings[key];
      const value=control.parentElement.querySelector('output');
      if(value)value.textContent=state.settings[key]+(key==='frequency'?' 句':key==='weight'?'':'%');
    }
    lyricsBox.querySelector('output').textContent=state.settings.delay+' ms';
    motionBox.querySelector('[data-analysis]').hidden=!state.settings.adaptive||state.settings.gesture!=='rhythm';
    const tracking=state.settings.follow!=='line';
    motionBox.querySelector('[data-flow="chase"]').parentElement.style.display=
      state.settings.gesture==='rhythm'&&(state.settings.lines||state.settings.depth)?'':'none';
    motionBox.querySelector('[data-flow="hearts"]').parentElement.style.display=state.settings.lines?'':'none';
    motionBox.querySelector('[data-flow="symbols"]').parentElement.style.display=
      state.settings.lines&&state.settings.gesture==='rhythm'?'':'none';
    motionBox.querySelector('[data-flow="mood"]').parentElement.style.display=
      state.settings.lines&&state.settings.adaptive&&state.settings.duet&&state.settings.gesture==='rhythm'?'':'none';
    motionBox.querySelector('[data-flow="duet"]').parentElement.style.display=
    motionBox.querySelector('[data-flow="intensity"]').parentElement.style.display=
      state.settings.lines&&state.settings.adaptive&&state.settings.gesture==='rhythm'?'':'none';
    lyricsBox.querySelector('[data-flow="popSpeed"]').parentElement.style.display=tracking?'':'none';
    lyricsBox.querySelector('[data-flow="reveal"]').parentElement.style.display=tracking?'none':'';
    lyricsBox.querySelector('[data-follow-help]').textContent=tracking?
      '镜头平滑推进，优先跟随原曲词时间。普通歌词按句长估算。':'切换到逐词跟随，可调节切词速度。';
    const [verse,rest]=motionBox.querySelectorAll('small');
    verse.textContent=state.settings.cut?'跳色 · 整句只跟鼓点，逐词只跟新词。含快速换色。':state.settings.tide?'归潮 · 暮色海岸，按完整乐句切换。':state.settings.lines&&state.settings.depth?'随乐句穿插两种场景。':
      state.settings.lines?'全程使用双线引导。':state.settings.depth?'全程使用空间运镜。':'纯白背景，居中显示歌词。';
    rest.textContent=state.settings.orbit?'星仪 · 环绕月相，短间奏保持一个场景。':state.settings.record&&state.settings.scope?'前奏和尾奏用唱片，长间奏和纯音乐用示波器。':
      state.settings.record||state.settings.scope?'前奏、间奏、尾奏及纯音乐均使用所选场景。':'纯白背景，显示歌名与歌手。';
  }
  for(const box of boxes){
    box.className='flowlyrics-options';
    for(const control of box.querySelectorAll('[data-flow]')){
      const key=control.dataset.flow;
      control.oninput=()=>{
        state.settings[key]=ranges[key]?control.valueAsNumber:choices[key]?control.value:control.checked;
        persist();describe();
        if(Object.hasOwn(sceneNames,key))showPoints();
        if(key!=='delay')state.source=undefined;
        state.previous=undefined;update();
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
    panel?.classList.toggle('flowlyrics-selected',state.enabled);
    for(const [tab,box] of [['lyrics',lyricsBox],['motion',motionBox],['interface',appearance],['system',system]]){
      const page=panel?.querySelector('[data-fx-page="'+tab+'"]');
      if(!state.enabled)box.remove();
      else if(page&&box.parentNode!==page){
        if(box===system&&exportBox.parentNode===page)exportBox.after(box);
        else page.prepend(box);
      }
    }
  }
  if(panel)new MutationObserver(syncConsole).observe(panel,{childList:true});
  const label=motionBox.querySelector("[data-beat-status]");
  const status=text=>{if(label.textContent!==text)label.textContent=text};
  return {syncProfile,syncConsole,status};
}

export { createConsole };
