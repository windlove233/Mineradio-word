// SPDX-License-Identifier: GPL-3.0-only
import { markers, preferences, sanitize, songKey } from './core/preferences.mjs';
import { metrics, workerMode } from './core/surface.mjs';
import { analysePCM, beatSource, energy, validPulses, wantsAnalysis } from './engine/audio.mjs';
import { camera, project, rearLimit, tipRate } from './engine/camera.mjs';
import { frameShot, projectPlane } from './engine/depth.mjs';
import { inkMood, penFigures, penTime, symbolFor, visibleTrail } from './engine/figures.mjs';
import { present } from './engine/framing.mjs';
import { inkHandoff } from './engine/handoff.mjs';
import { inkDistance, inkWaves } from './engine/ink.mjs';
import { lyricTime, scenes, wordLife } from './engine/lyrics.mjs';
import { point, trail } from './engine/path.mjs';
import { plan } from './engine/plan.mjs';
import { danceBeat, nearestBeat } from './engine/rhythm.mjs';
import { schedule } from './engine/schedule.mjs';
import { bottomWave, sceneScope, scopeAt, scopeBands, scopeCamera, scopePoint, scopeSweep, sourceTrace } from './engine/scope.mjs';
import { renderMovie } from './export/movie.mjs';
import { mount } from './player/mount.mjs';

export function start(nodeModule){
  if(nodeModule?.exports && typeof document==='undefined'){
    nodeModule.exports={penFigures,penTime,inkMood,symbolFor,inkWaves,inkDistance,inkHandoff,visibleTrail,analysePCM,validPulses,wantsAnalysis,beatSource,present,wordLife,sceneScope,preferences,sanitize,markers,songKey,schedule,scopeCamera,bottomWave,sourceTrace,scopePoint,scopeBands,scopeSweep,scopeAt,danceBeat,lyricTime,projectPlane,nearestBeat,frameShot,tipRate,rearLimit,scenes,energy,plan,point,trail,camera,project};return;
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
  mount();
}
