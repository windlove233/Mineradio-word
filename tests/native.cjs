// Run this file with a local Electron runtime, e.g. electron tests/native.cjs path/to/ffmpeg.exe
// The temporary app uses synthetic audio, a hidden window and an isolated output directory.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),ffmpeg=path.resolve(process.env.FLOWLYRICS_TEST_FFMPEG||process.argv[2]);
const work=fs.mkdtempSync(path.join(app.getPath('temp'),'flowlyrics-test-'));
app.setPath('userData',path.join(work,'profile'));
app.commandLine.appendSwitch('mute-audio');
const output=path.join(work,'Downloads','FlowLyrics');
const preload=path.join(work,'preload.cjs');
const config=path.join(work,'FlowLyrics','encoder.json');
fs.copyFileSync(path.join(root,'flowlyrics-nvenc.cjs'),path.join(work,'flowlyrics-nvenc.cjs'));
const legacy=path.join(work,'flowlyrics-encoder.json');
fs.writeFileSync(legacy,JSON.stringify({owner:'FlowLyrics',ffmpeg}));
fs.writeFileSync(preload,`
  process.env.LOCALAPPDATA=__dirname;
  require('node:os').homedir=()=>__dirname;
  window.confirm=message=>message.endsWith(${JSON.stringify(ffmpeg)});
  require('./flowlyrics-nvenc.cjs');`);
const bytes=Buffer.alloc(44+48000*2*4);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
bytes.writeUInt32LE(48000,24);bytes.writeUInt32LE(96000,28);bytes.writeUInt16LE(2,32);
bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40);
for(let i=0;i<48000*4;i++)bytes.writeInt16LE(Math.round(6000*Math.sin(i*.046)),44+2*i);
const page=`<!doctype html><meta charset=utf-8><body>
  <div id="canvas-container"></div><div id="bottom-bar"></div><div id="preset-grid"></div>
  <div id="fx-panel"><div data-fx-page="system"></div></div>
  <script>window.audio={duration:4,paused:true,currentTime:1.2,src:location.origin+'/song.wav'};
  window.playQueue=[{name:'Test'}];window.currentIdx=0;
  window.lyricsLines=[{t:0,text:'River',translation:'河流'},{t:2,text:'Rain'}];
  window.currentBeatMap={beats:Array.from({length:10},(_,i)=>({time:i*.4,impact:i%2?.4:1,strength:.92,low:.7}))};
  window.beatMapSongKey=song=>song.name;
  window.readBeatDiskCache=async key=>key==='Batch'?{cameraBeats:[],beats:window.currentBeatMap.beats}:null;
  window.parseLyricResponseToOriginalState=()=>({lines:window.lyricsLines});
  </script><script src="/flowlyrics.js"></script>`;
const server=http.createServer((req,res)=>{
  if(req.headers.host!=='127.0.0.1:'+server.address().port){res.writeHead(403);return res.end();}
  const route={
    '/':['text/html; charset=utf-8',page],'/song.wav':['audio/wav',bytes],
    '/flowlyrics.js':['text/javascript',fs.readFileSync(path.join(root,'flowlyrics.js'))]
  }[req.url];
  if(!route){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',route[0]);res.end(route[1]);
});
async function testPage(){
  document.querySelector('#flowlyrics-preset').click();
  const box=document.querySelector('#flowlyrics-export');
  const el=name=>box.querySelector('[name="'+name+'"]');
  const button=box.querySelector('button');
  if(box.querySelector('.flow-encoder').hidden||box.querySelector('select').selectedIndex!==4)
    throw Error('Valid legacy FFmpeg was not selected');
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function run(target=button,cancel=false){
    target.click();
    if(cancel){await wait(200);button.click();}
    while(box.querySelector('select').disabled)await wait(100);
    const status=box.querySelector('[role=status]').textContent;
    if(!status.includes(cancel?'已取消':'已保存'))throw Error(status);
  }
  el('start').value=1;el('end').value=3;
  await run(button,true);await run();
  el('width').value=1280;el('height').value=720;el('rate').value=12;
  el('fps').value=60;el('codec').value='h264';await run();
  window.confirm=()=>true;
  window.playQueue.push({name:'Batch',localUrl:window.audio.src},{name:'NoBeat',localUrl:window.audio.src});
  el('width').value=640;el('height').value=360;el('fps').value=24;
  await run(box.querySelector('#flow-batch'));
  if(window.audio.currentTime!==1.2||!window.audio.paused)throw Error('Playback changed');
  await wait(550);
}
app.whenReady().then(()=>server.listen(0,'127.0.0.1',async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{preload,contextIsolation:true,sandbox:false,offscreen:true,backgroundThrottling:false}});
  try{
    await win.loadURL('http://127.0.0.1:'+server.address().port);
    await win.webContents.executeJavaScript('('+testPage.toString()+')()');
    const files=fs.readdirSync(output);
    assert.equal(files.length,5);
    for(const [suffix,codec,count,n] of [['1440p120','hevc',240,1],['720p60','h264',120,1],['360p24','h264',96,3]]){
      const matching=files.filter(file=>file.includes(suffix));
      assert.equal(matching.length,n);
      for(const file of matching){
        const proc=spawnSync(ffmpeg,['-hide_banner','-i',path.join(output,file),'-f','null','-'],{encoding:'utf8',windowsHide:true});
        assert.equal(proc.status,0);
        assert.ok(proc.stderr.includes('Video: '+codec)&&proc.stderr.includes('Audio: aac'));
        assert.equal(Number([...proc.stderr.matchAll(/frame=\s*(\d+)/g)].at(-1)[1]),count);
      }
    }
    // Compare decoded luminance, not container metadata or the NVENC bitstream.
    function luminance(name){
      const file=files.find(f=>f.includes(name)&&f.includes('360p24'));
      assert.ok(file,name);
      const proc=spawnSync(ffmpeg,['-v','error','-i',path.join(output,file),'-vf','scale=320:180',
        '-pix_fmt','gray','-f','rawvideo','pipe:1'],{maxBuffer:8*1024*1024,windowsHide:true});
      assert.equal(proc.status,0);
      assert.equal(proc.stdout.length,320*180*96);
      return proc.stdout;
    }
    const current=luminance('Test');
    function difference(frameData){
      let sum=0;
      for(let i=0;i<current.length;i++)sum+=Math.abs(current[i]-frameData[i]);
      return sum/current.length;
    }
    const cached=difference(luminance('Batch')),missing=difference(luminance('NoBeat'));
    console.log({cached,missing});
    assert.ok(missing>.01&&cached<missing*.25,'cached beat fallback should reproduce the playing song');
    assert.ok(!fs.existsSync(config),'Reading legacy config must not alter user settings');
    fs.writeFileSync(legacy,JSON.stringify({owner:'FlowLyrics',ffmpeg:path.join(work,'missing','ffmpeg.exe')}));
    await win.loadURL('http://127.0.0.1:'+server.address().port);
    const state=await win.webContents.executeJavaScript(`(()=>{
      const toggle=document.querySelector('#flowlyrics-preset');
      if(!document.querySelector('#flowlyrics-export'))toggle.click();
      const box=document.querySelector('#flowlyrics-export');
      box.querySelector('#flow-ffmpeg-off').click();
      return [box.querySelector('select').options.length,box.querySelector('select').selectedIndex,
        document.documentElement.dataset.flowlyricsEncoder,box.querySelector('.flow-encoder small').textContent];
    })()`);
    assert.deepEqual(state.slice(0,3),[4,1,'missing']);
    assert.match(state[3],/失效/);
    assert.ok(!fs.existsSync(config),'Synthetic click changed encoder settings');
    console.log('PASS legacy fallback and untrusted click rejection');
    const web=win.webContents,driver=web.debugger;
    const click=async id=>{
      const position=await web.executeJavaScript(`(async()=>{
        window.lastFlowClick=null;
        document.addEventListener('click',e=>{window.lastFlowClick=[e.target.id,e.isTrusted]},{once:true,capture:true});
        document.querySelector('#flowlyrics-export details').open=true;
        const el=document.getElementById('${id}');el.scrollIntoView({block:'center'});
        el.focus();
        if(document.activeElement!==el)throw Error('Button unavailable: '+el.outerHTML);
        await new Promise(r=>setTimeout(r,200));
        const rect=el.getBoundingClientRect();
        const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
        if(document.elementFromPoint(x,y)!==el)throw Error('Button not in view '+x+','+y);
        return {x,y};
      })()`);
      for(const type of ['mouseMove','mouseDown','mouseUp'])
        web.sendInputEvent({type,...position,button:'left',clickCount:1});
      await new Promise(r=>setTimeout(r,200));
      const last=await web.executeJavaScript('window.lastFlowClick');
      assert.deepEqual(last,[id,true]);
    };
    const waitFor=async mode=>{
      for(let i=0;i<100;i++){
        const actual=await web.executeJavaScript('document.documentElement.dataset.flowlyricsEncoder');
        if(actual===mode)return;
        await new Promise(r=>setTimeout(r,100));
      }
      throw Error('Expected '+mode+', got '+await web.executeJavaScript("document.querySelector('.flow-encoder small').textContent"));
    };
    driver.attach('1.3');
    await driver.sendCommand('Page.enable');
    await driver.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await driver.sendCommand('Page.setInterceptFileChooserDialog',{enabled:true});
    const chosen=new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('File chooser timeout')),8000);
      driver.on('message',(_,method,params)=>{
        if(method!=='Page.fileChooserOpened')return;
        clearTimeout(timeout);
        driver.sendCommand('DOM.setFileInputFiles',{files:[ffmpeg],backendNodeId:params.backendNodeId}).then(resolve,reject);
      });
    });
    await click('flow-ffmpeg');
    await chosen;
    await waitFor('ready');
    assert.equal(JSON.parse(fs.readFileSync(config)).ffmpeg,ffmpeg);
    assert.equal(await web.executeJavaScript("document.querySelector('#flowlyrics-export select').selectedIndex"),4);
    await win.loadURL('http://127.0.0.1:'+server.address().port);
    await waitFor('ready');
    await click('flow-ffmpeg-off');
    await waitFor('off');
    assert.equal(JSON.parse(fs.readFileSync(config)).ffmpeg,'');
    assert.equal(await web.executeJavaScript("document.querySelector('#flowlyrics-export select').options.length"),4);
    driver.detach();
    console.log('PASS trusted native picker, config persistence, disable and profile refresh');
    console.log('PASS NVENC cancellation, HEVC, H.264, clips, queue, beat fallback and file cleanup');
    app.exit(0);
  }catch(error){console.error(error);app.exit(1);}
}));
setTimeout(()=>{console.error('Timed out');app.exit(1);},120000);
