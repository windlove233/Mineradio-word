// SPDX-License-Identifier: GPL-3.0-only
// Loaded only by the desktop preload. No shell or file paths from the page.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');

function validateProfile(profile=[2560,1440,120,48,'hevc']){
  if(!Array.isArray(profile))throw Error('Invalid profile');
  const [width,height,fps,rate,codec]=profile;
  if(![width,height,fps,rate].every(Number.isSafeInteger)||width%2||height%2||
    Math.min(width,height)<240||Math.min(width,height)>2160||
    Math.max(width,height)<320||Math.max(width,height)>3840||![24,25,30,48,50,60,100,120].includes(fps)||
    rate<2||rate>200||!['hevc','h264'].includes(codec))throw Error('Invalid profile');
  return {width,height,fps,rate,codec};
}
// Only the isolated preload can resolve the File selected by the user. Never
// accept an executable path from the page, a postMessage or an imported profile.
function encoderSettings(local,legacy){
  function read(){
    try{
      const file=fs.existsSync(local)?local:legacy;
      if(!fs.existsSync(file))return {};
      const data=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
      if(data.owner!=='FlowLyrics'||typeof data.ffmpeg!=='string')return {invalid:true};
      return data.ffmpeg?{ffmpeg:data.ffmpeg}:{};
    }catch{return {invalid:true};}
  }
  function save(ffmpeg){
    if(ffmpeg&&!validEncoder(ffmpeg))throw Error('Invalid FFmpeg selection');
    fs.mkdirSync(path.dirname(local),{recursive:true});
    const temp=local+'.'+randomUUID()+'.tmp';
    try{
      fs.writeFileSync(temp,JSON.stringify({owner:'FlowLyrics',ffmpeg}),{flag:'wx'});
      fs.renameSync(temp,local);
    }finally{try{fs.unlinkSync(temp);}catch{}}
  }
  return {read,save};
}
function validEncoder(file){
  try{
    return typeof file==='string'&&path.isAbsolute(file)&&path.basename(file).toLowerCase()==='ffmpeg.exe'&&
      fs.statSync(file).isFile();
  }catch{return false;}
}
function inspectEncoder(file){
  return new Promise((resolve,reject)=>{
    const probe=spawn(file,['-nostdin','-hide_banner','-encoders'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    let result='';
    const timer=setTimeout(()=>{probe.kill();reject(Error('FFmpeg 检查超时'));},8000);
    probe.stdout.on('data',chunk=>{if(result.length<256000)result+=chunk;});
    probe.once('error',()=>{clearTimeout(timer);reject(Error('无法运行所选 FFmpeg'));});
    probe.once('close',code=>{
      clearTimeout(timer);
      if(code!==0||!result.includes('hevc_nvenc')||!result.includes('h264_nvenc'))
        reject(Error('请选择同时支持 HEVC 和 H.264 NVENC 的 FFmpeg'));
      else resolve();
    });
  });
}
function connect(ffmpeg,folder,settings){
  if(window!==window.top||location.hostname!=='127.0.0.1'||location.protocol!=='http:')return;
  const tag='flowlyrics-nvenc-v1';
  let active,choosing=false;
  const defaultFolder=folder;
  function publish(note=''){
    const data=document.documentElement.dataset;
    const ready=validEncoder(ffmpeg);
    data.flowlyricsNvenc=ready?'1':'0';
    if(settings){
      data.flowlyricsEncoder=ready?'ready':ffmpeg||settings.read().invalid?'missing':'off';
      data.flowlyricsEncoderNote=note;
    }
  }
  async function useFile(file){
    if(!file||active||choosing)return;
    choosing=true;
    try{
      const selected=require('electron').webUtils.getPathForFile(file);
      if(!validEncoder(selected)){publish('请选择本机的 ffmpeg.exe');return;}
      if(!window.confirm('将运行以下程序检查编码支持。请确认来源可信。\n\n'+selected))return;
      publish('正在检查编码器…');
      await inspectEncoder(selected);
      settings.save(selected);
      ffmpeg=selected;
      publish();
    }catch(err){publish(err.code?'无法保存设置，请检查用户目录权限':err.message);}
    finally{choosing=false;}
  }
  function selectEncoder(){
    // Chromium needs a connected picker. Keep the file handle private to
    // the isolated preload and release the element on selection or cancel.
    const host=document.createElement('div');
    host.hidden=true;
    const input=document.createElement('input');
    input.type='file';input.accept='.exe';
    host.attachShadow({mode:'closed'}).append(input);
    document.body.append(host);
    input.addEventListener('cancel',()=>host.remove(),{once:true});
    input.addEventListener('change',event=>{
      host.remove();
      if(event.isTrusted)useFile(input.files[0]);
    },{once:true});
    try{input.showPicker();}catch{host.remove();publish('无法打开文件选择框，请重试');}
  }
  // Only a native picker can select the destination. No paths from page messages.
  function choose(){
    if(choosing||active||process.platform!=='win32')return;
    choosing=true;
    const picker=spawn(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-STA','-Command',[
        'Add-Type -AssemblyName System.Windows.Forms',
        '$d=New-Object System.Windows.Forms.FolderBrowserDialog',
        '$d.Description="FlowLyrics MV"',
        'if($d.ShowDialog() -eq "OK"){[Console]::Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($d.SelectedPath)))}'
      ].join(';')],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    let output='';
    picker.stdout.on('data',chunk=>output+=chunk);
    picker.on('error',()=>{choosing=false;});
    picker.on('close',code=>{
      choosing=false;
      if(code||!output||active)return;
      const result=Buffer.from(output.trim(),'base64').toString('utf8');
      if(!path.isAbsolute(result)||!fs.statSync(result,{throwIfNoEntry:false})?.isDirectory())return;
      folder=result;
      document.documentElement.dataset.flowlyricsFolder=folder;
    });
  }
  document.addEventListener('click',event=>{
    if(!event.isTrusted||!event.target.closest?.('#flowlyrics-export'))return;
    if(settings&&!active&&!choosing&&!event.target.matches(':disabled')){
      if(event.target.id==='flow-ffmpeg')selectEncoder();
      if(event.target.id==='flow-ffmpeg-off'){
        try{settings.save('');ffmpeg='';publish();}
        catch{publish('未能保存设置，请检查用户目录权限');}
      }
    }
    if(event.target.id==='flow-folder')choose();
    if(event.target.id==='flow-default-folder'&&!active){
      folder=defaultFolder;document.documentElement.dataset.flowlyricsFolder=folder;
    }
    if(event.target.id==='flow-open-folder'&&fs.existsSync(folder)){
      const proc=spawn(path.join(process.env.SystemRoot,'explorer.exe'),[folder],{windowsHide:true});
      proc.on('error',()=>{});
    }
  });
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin||event.data?.tag!==tag)return;
    const {id,cancel}=event.data;
    if(cancel){if(active?.id===id)active.stop();return;}
    const port=event.ports[0];
    if(!port)return;
    if(choosing||!validEncoder(ffmpeg)){
      if(!choosing)publish();
      port.postMessage({error:choosing?'请先完成选择':'FFmpeg 路径已失效，请重新选择或使用通用编码'});
      port.close();return;
    }
    if(active){port.postMessage({error:'另一个 NVENC 导出正在进行'});port.close();return;}
    const run={id,stop:()=>cleanup()};
    active=run;
    let proc,work,sound,temp,finished=false,pending=false,clock,profile;
    let channels=0,remaining=0,frames=0,expected=0,title='';
    const restartTimer=()=>{
      clearTimeout(clock);
      clock=setTimeout(()=>fail('编码器等待超时，请重新导出'),120000);
    };
    function cleanup(){
      if(finished)return;
      finished=true;clearTimeout(clock);
      window.removeEventListener('pagehide',cleanup);
      if(sound!==undefined){try{fs.closeSync(sound);}catch{}}
      if(proc&&proc.exitCode===null)proc.kill();
      if(work)fs.rm(work,{recursive:true,force:true,maxRetries:6,retryDelay:300},()=>{});
      port.close();
      if(active===run)active=null;
    }
    function fail(error){
      if(!finished){port.postMessage({error});cleanup();}
    }
    function ack(){
      if(finished)return;
      pending=false;restartTimer();port.postMessage({ok:true});
    }
    function startEncoder(){
      const {width,height,fps,rate,codec}=profile;
      fs.closeSync(sound);sound=undefined;
      temp=path.join(work,'movie.mp4');
      proc=spawn(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-n',
        '-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0',
        '-f','f32le','-ar','48000','-ac',String(channels),'-i',path.join(work,'audio.pcm'),
        '-map','0:v','-map','1:a','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
        '-c:v',codec+'_nvenc','-gpu','0','-preset','p5','-rc','vbr','-cq','17',
        '-b:v',rate+'M','-maxrate',Math.ceil(rate*5/3)+'M','-bufsize',rate*2+'M',
        '-g',String(fps*2),'-tag:v',codec==='hevc'?'hvc1':'avc1',
        '-c:a','aac','-b:a','256k',temp],{windowsHide:true,stdio:['pipe','ignore','pipe']});
      let diagnostic='';
      proc.stderr.on('data',d=>{diagnostic=(diagnostic+d).slice(-1024);});
      proc.stdin.on('error',()=>fail('NVENC 写入失败，请检查显卡驱动及磁盘空间'));
      proc.on('error',()=>fail('无法启动 FFmpeg，请检查安装路径'));
      proc.on('close',code=>{
        if(finished)return;
        if(code||frames!==expected){
          console.warn('FlowLyrics NVENC',diagnostic);
          return fail('NVENC 未能完成编码，请检查显卡驱动和磁盘空间');
        }
        try{
          const file=title+' - FlowLyrics '+(height>width?width+'x'+height+'-':height+'p')+fps+' - '+randomUUID().slice(0,8)+'.mp4';
          const dest=path.join(folder,file);
          try{fs.linkSync(temp,dest);}
          catch(err){
            if(err.code==='EEXIST')throw err;
            fs.copyFileSync(temp,dest,fs.constants.COPYFILE_EXCL);
          }
          port.postMessage({saved:file,size:fs.statSync(dest).size});
          cleanup();
        }catch{fail('无法保存成片，请检查下载目录权限');}
      });
    }
    port.onmessage=({data})=>{
      if(finished)return;
      if(pending)return fail('编码队列异常');
      pending=true;restartTimer();
      try{
        if(!work){
          const count=data.samples;
          if(![1,2].includes(data.channels)||!Number.isSafeInteger(count)||count<1)
            return fail('音频参数无效');
          try{profile=validateProfile(data.profile);}catch{return fail('无效的导出画质');}
          channels=data.channels;remaining=count;expected=Math.ceil(count*profile.fps/48000);
          title=String(data.title||'MV').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,72);
          fs.mkdirSync(folder,{recursive:true});
          work=fs.mkdtempSync(path.join(folder,'.render-'));
          sound=fs.openSync(path.join(work,'audio.pcm'),'wx');
          return ack();
        }
        if(remaining){
          const n=Math.min(48000,remaining);
          if(!(data instanceof ArrayBuffer)||data.byteLength!==n*channels*4)return fail('音频块无效');
          if(fs.writeSync(sound,Buffer.from(data))!==data.byteLength)return fail('音频写入不完整');
          remaining-=n;
          if(!remaining)startEncoder();
          return ack();
        }
        if(data?.end&&frames===expected){proc.stdin.end();return;}
        if(!(data instanceof ArrayBuffer)||data.byteLength!==profile.width*profile.height*4||frames>=expected)
          return fail('画面尺寸或帧数不正确');
        frames++;
        proc.stdin.write(Buffer.from(data),err=>err?fail('NVENC 编码中断'):ack());
      }catch(err){fail(err.code==='ENOSPC'?'磁盘空间不足':'无法写入导出目录或启动编码器');}
    };
    port.onmessageerror=cleanup;
    window.addEventListener('pagehide',cleanup,{once:true});
    restartTimer();port.postMessage({ready:true});
  });
  window.addEventListener('DOMContentLoaded',()=>{
    publish();
    document.documentElement.dataset.flowlyricsFolder=folder;
  });
}
module.exports=connect;
module.exports.validateProfile=validateProfile;
module.exports.encoderSettings=encoderSettings;
module.exports.validEncoder=validEncoder;
module.exports.inspectEncoder=inspectEncoder;
if(process.versions.electron&&process.type==='renderer'){
  const local=path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'FlowLyrics','encoder.json');
  const settings=encoderSettings(local,path.join(__dirname,'flowlyrics-encoder.json'));
  connect(settings.read().ffmpeg,path.join(os.homedir(),'Downloads','FlowLyrics'),settings);
}
