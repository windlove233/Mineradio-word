// Test the renderer in a separate profile without starting the desktop app.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const root=path.resolve(process.argv[3]||'.lab/public');
if (!fs.existsSync(path.join(root,'js/index-loader.js')) ||
    !fs.existsSync(path.join(root,'js/flowlyrics.js'))) throw Error('Expected patched Mineradio public folder');
fs.mkdirSync('.lab',{recursive:true});
const fallback=process.argv[5]==='--fallback';
const fixture=!fallback&&process.argv[5]?JSON.parse(fs.readFileSync(process.argv[5],'utf8')):null;
const script='window.studioFixture='+JSON.stringify(fixture)+';\n'+fs.readFileSync(fallback?'tests/fallback.js':'tests/smoke.js','utf8');
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(req.headers.host!=='127.0.0.1:'+server.address().port){res.writeHead(403);res.end();return;}
 if(name==='/result'&&req.method==='POST'){
   let result='';req.on('data',d=>result+=d);req.on('end',()=>{
    const report=JSON.parse(result);
    if(report.movie){
      fs.writeFileSync('.lab/export.'+(report.movie.startsWith('data:video/mp4')?'mp4':'webm'),Buffer.from(report.movie.split(',')[1],'base64'));
      delete report.movie;
    }
    if(report.png)fs.writeFileSync('.lab/render.png',Buffer.from(report.png.split(',')[1],'base64'));
    if(report.record)fs.writeFileSync('.lab/record.png',Buffer.from(report.record.split(',')[1],'base64'));
    delete report.record;
    if(report.scenes)fs.writeFileSync('.lab/scenes.png',Buffer.from(report.scenes.split(',')[1],'base64'));
    delete report.scenes;
    if(report.sheet)fs.writeFileSync('.lab/motion.png',Buffer.from(report.sheet.split(',')[1],'base64'));
    delete report.sheet;
    delete report.png;console.log(report,'checks:',report.steps?.length);res.end('ok');finish(report.pass?0:1);
   });return;
 }
 if(name==='/smoke.js'){res.setHeader('Content-Type','text/javascript');res.end(script);return;}
 const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   res.writeHead(404);res.end('{}');return;
 }
 const ext=path.extname(file);
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json'})[ext]||'application/octet-stream');
 if(ext==='.html'){
   res.setHeader('Content-Security-Policy',"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'");
   res.end(fs.readFileSync(file,'utf8').replace('</body>','<script src="/smoke.js"></script></body>'));
 }else fs.createReadStream(file).pipe(res);
});
let proc,timeout;
function finish(code){
 clearTimeout(timeout);server.close();server.closeAllConnections();
 if(proc && proc.exitCode===null)proc.kill();process.exitCode=code;
}
server.listen(0,'127.0.0.1',()=>{
 // Pixel-exact seek checks read back the entire stage many times. Pin Canvas2D
 // to one backend so Chromium cannot change rounding midway through the test.
 const flags=/msedge\.exe$/i.test(process.argv[2])?['--inprivate','--no-first-run','--disable-extensions',
   '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']:[];
 proc=spawn(process.argv[2],['--headless',...flags,'--disable-accelerated-2d-canvas','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required',
 '--mute-audio','--window-size='+(process.argv[4]||'1280,800'),'--user-data-dir='+path.resolve('.lab/test-profile'),
 'http://127.0.0.1:'+server.address().port],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 proc.once('exit',(code)=>{if(!server.listening)return;console.log('browser exit',code);finish(1)});
 proc.stderr.on('data',d=>{if(/Uncaught|FlowLyrics|FATAL/.test(String(d)))console.log(String(d).slice(0,250))});
 timeout=setTimeout(()=>{console.error('No renderer response');finish(1)},fallback?30000:130000);
});
