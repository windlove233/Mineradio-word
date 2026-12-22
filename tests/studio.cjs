// Run the built file in an isolated Edge profile, without a preview web server.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'.lab','studio-test');
fs.mkdirSync(out,{recursive:true});
const proc=spawn(process.argv[2],['--headless','--inprivate','--no-first-run','--disable-extensions',
 '--no-default-browser-check','--autoplay-policy=no-user-gesture-required','--remote-debugging-pipe',
 '--user-data-dir='+path.join(out,'edge'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
const timer=setTimeout(()=>{console.error('Timeout');proc.kill();process.exitCode=1},60000);
proc.once('exit',()=>clearTimeout(timer));
proc.stderr.on('data',d=>{if(/FATAL|Uncaught/.test(String(d)))console.error(String(d))});
const pending=new Map(),errors=[];
let seq=0,session,buffer='';
proc.stdio[4].setEncoding('utf8');
proc.stdio[4].on('data',data=>{
 buffer+=data;
 const messages=buffer.split('\0');buffer=messages.pop();
 for(const line of messages){
  if(!line)continue;
  const event=JSON.parse(line),cb=pending.get(event.id);
  if(cb){pending.delete(event.id);if(event.error)cb.reject(Error(event.error.message));else cb.resolve(event.result);}
  if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.exception?.description);
  if(event.method==='Page.javascriptDialogOpening')
    send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});
 }
});
function send(method,params={},sessionId=session){
 return new Promise((resolve,reject)=>{
  const id=++seq;pending.set(id,{resolve,reject});
  proc.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
 });
}
async function run(expression){
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
 return r.result.value;
}
const wait=t=>new Promise(r=>setTimeout(r,t));
async function snap(name,width,height){
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
 await wait(200);
 const {data}=await send('Page.captureScreenshot',{format:'png'});
 fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));
}
async function verify(){
 const by=id=>document.getElementById(id),button=id=>by(id).click();
 const check=(ok,why)=>{if(!ok)throw Error(why+' '+by('status').textContent)};
 const tick=t=>new Promise(r=>setTimeout(r,t));
 const seek=t=>{by('seek').value=t;by('seek').dispatchEvent(new Event('input'))};
 const choose=key=>document.querySelector('[data-scene="'+key+'"]').click();
 const frame=()=>by('screen').toDataURL();
 check(by('title').textContent==='晚风来信','demo');
 button('insert');await tick(310);
 check(by('strip').classList.contains('review')&&+by('seek').value>=18&&+by('seek').value<20,'review');
 button('insert');check(+by('seek').value===20&&!by('strip').classList.contains('review'),'end review');
 const tide=document.querySelector('#enabled input[value=tide]');
 tide.click();check(!tide.checked,'disable');button('undo');check(tide.checked,'restore');
 seek(23.7);
 const before=frame(),n=by('count').textContent;
 const frameSelect=by('frame');
 frameSelect.value='tall';frameSelect.dispatchEvent(new Event('change'));
 check(by('screen').width===720&&by('screen').height===1280,'portrait dimensions');
 const frames=new Set();
 for(const id of ['lines','depth','tide','cut','record','scope','orbit','plain','auto','out']){
  choose(id);frames.add(frame());
  check(by('count').textContent===n,'audition changed timeline');
 }
 check(frames.size>=7,'distinct frames '+frames.size);
 frameSelect.value='wide';frameSelect.dispatchEvent(new Event('change'));
 button('followTrack');check(frame()===before,'return from audition');
 seek(15.32);choose('orbit');button('insert');check(by('count').textContent!==n,'insert');
 button('undo');check(by('count').textContent===n,'undo');
 button('redo');check(by('count').textContent!==n,'redo');
 button('remove');check(by('count').textContent===n,'remove');
 seek(19.94);button('repeat');button('toggle');await tick(350);
 check(+by('seek').value>=10&&+by('seek').value<12,'segment loop');
 button('toggle');button('repeat');
 check(by('toggle').getAttribute('aria-label')==='播放','pause');
 button('lyricsTab');by('rows').children[1].click();check(+by('seek').value>2.5&&+by('seek').value<3,'lyric jump');
 button('scenesTab');
 const slider=by('tune-camera');slider.value='135';slider.dispatchEvent(new Event('input'));await tick(60);
 check(slider.nextElementSibling.textContent==='135%','tuning');
 // Capture the real exported Blob without saving it to the user's Downloads.
 let saved;const original=URL.createObjectURL;
 URL.createObjectURL=b=>{saved=b;return original.call(URL,b)};
 HTMLAnchorElement.prototype.click=function(){};
 button('saveShow');
 const show=JSON.parse(await saved.text());
 check(show.format==='FlowLyrics-show'&&show.options.camera===135,'export');
 const json=new File([saved],'demo.json');
 const drop=async files=>{
  const dataTransfer=new DataTransfer();
  files.forEach(f=>dataTransfer.items.add(f));
  document.dispatchEvent(new DragEvent('drop',{dataTransfer}));
  for(let i=0;i<100&&document.querySelector('main').inert;i++)await tick(50);
  check(!document.querySelector('main').inert,'decode timed out');
 };
 button('demo');await drop([json]);check(slider.value==='135','reimport');
 const bytes=new ArrayBuffer(44+48000*2*4),view=new DataView(bytes);
 for(const [pos,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<str.length;i++)view.setUint8(pos+i,str.charCodeAt(i));
 for(const [i,x] of [[4,bytes.byteLength-8],[16,16],[24,48000],[28,96000],[40,bytes.byteLength-44]])view.setUint32(i,x,true);
 for(const [i,x] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(i,x,true);
 for(let i=0;i<192000;i++)view.setInt16(44+i*2,i%24000<4400?Math.sin(i*.06)*9000:0,true);
 const audio=new File([bytes],'音频.wav',{type:'audio/wav'});
 const lrc=new File(['[00:00.00]Moon\n[00:00.00]月亮\n[00:02.00]Sun'],'歌词.lrc');
 await drop([audio,lrc]);check(by('status').classList.contains('error'),'preserve longer show');
 button('demo');await drop([lrc]);seek(1);choose('lines');button('insert');
 await drop([audio]);check(by('count').textContent.startsWith('1 '),'keep edits on adding music');
 button('demo');await drop([audio,lrc]);
 check(by('title').textContent==='音频'&&by('rows').children.length===2,'audio + LRC');
 check(+by('seek').max===4&&!by('status').textContent.includes('· 0 个重音'),'onsets');
 seek(1.25);choose('tide');button('insert');button('saveShow');
 const result=await saved.text();
 await drop([json]);check(by('status').classList.contains('error')&&by('count').textContent.startsWith('1 '),'reject longer show');
 await drop([new File(['invalid'],'bad.lrc')]);check(by('title').textContent==='音频','preserve after bad input');
 return {result,distinct:frames.size};
}
(async()=>{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 session=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await send('Page.enable');await send('Runtime.enable');
 await send('Page.navigate',{url:pathToFileURL(path.join(root,'dist/FlowLyrics-Studio.html')).href});
 await wait(900);
 console.log(await run("document.getElementById('status')?.textContent"),errors);
 await snap('desktop',1440,960);await snap('phone',390,844);await snap('laptop',1280,760);
 const report=await run('('+verify.toString()+')()');
 fs.writeFileSync(path.join(out,'show.json'),report.result);
 assert.deepEqual(errors,[]);
 console.log('PASS local file, audio, LRC, marker editing, loop, seeking, undo, JSON and error recovery',report.distinct);
})().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(()=>send('Browser.close',{},null).catch(()=>proc.kill()));
