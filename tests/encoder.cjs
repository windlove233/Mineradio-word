// SPDX-License-Identifier: GPL-3.0-only
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {encoderSettings,validEncoder}=require('../flowlyrics-nvenc.cjs');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'flowlyrics-settings-'));
const local=path.join(work,'user','encoder.json');
const legacy=path.join(work,'old.json');
const file=path.join(work,'ffmpeg.exe');
const settings=encoderSettings(local,legacy);
try{
  assert.deepEqual(settings.read(),{});
  assert.equal(validEncoder(null),false);
  assert.equal(validEncoder('ffmpeg.exe'),false);
  assert.equal(validEncoder(process.execPath),false);
  fs.writeFileSync(legacy,'\uFEFF'+JSON.stringify({owner:'FlowLyrics',ffmpeg:file}));
  assert.equal(settings.read().ffmpeg,file);
  assert.equal(validEncoder(file),false);
  assert.throws(()=>settings.save(file));
  assert.ok(!fs.existsSync(local));
  fs.writeFileSync(file,'');
  assert.ok(validEncoder(file));
  settings.save(file);
  assert.equal(encoderSettings(local,legacy).read().ffmpeg,file);
  assert.throws(()=>settings.save(process.execPath));
  assert.equal(settings.read().ffmpeg,file);
  settings.save('');
  assert.deepEqual(settings.read(),{},'Disabled encoder must not fall back to a legacy path');
  assert.equal(encoderSettings(legacy,local).read().ffmpeg,file);
  fs.writeFileSync(local,'broken');
  assert.ok(settings.read().invalid);
  fs.writeFileSync(local,JSON.stringify({owner:'other',ffmpeg:file}));
  assert.ok(settings.read().invalid);
  assert.deepEqual(fs.readdirSync(path.dirname(local)),['encoder.json']);
  console.log('PASS encoder configuration, legacy fallback, missing files and explicit opt-out');
}finally{
  for(const name of [local,legacy,file])if(fs.existsSync(name))fs.unlinkSync(name);
  if(fs.existsSync(path.dirname(local)))fs.rmdirSync(path.dirname(local));
  fs.rmdirSync(work);
}
