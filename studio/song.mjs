// SPDX-License-Identifier: GPL-3.0-only
// A self-contained 96 BPM demo with a quiet instrumental middle eight.
export const demo={
  title:'晚风来信',duration:60,rate:24000,
  lines:[
    ['Keep a little light','留一盏灯'],['Where the river bends','在河流转弯的地方'],
    ['I watch the moon','我望着月亮'],['Slip between the trains','从列车之间滑过'],
    ['Every passing window','每一扇擦肩的窗'],['Holds a different sky','都藏着不同的天色'],
    ['If you hear the wind','若你听见风声'],['Let it answer me','就让它替你回信'],
    ['The waves come home','潮水归岸'],['One breath at a time','一息又一息'],
    ['Our shadows meet','我们的影子相逢'],['Under the tide','在潮汐深处'],
    ['A spark','一点星火'],['A sound','一声轻响'],['A heartbeat','一次心跳'],['We turn around','我们回望'],
    ['The night folds in','夜色合拢'],['I leave the light on','我仍为你留着灯']
  ].map(([text,translation],i)=>({t:i*2.5+(i>=12?15:0),text,translation})),
  points:['lines','depth','tide','scope','orbit','record','cut','lines','out'].map((scene,i)=>({scene,time:[0,10,20,30,36,41,45,55,58.5][i]})),
  beats:Array.from({length:96},(_,i)=>({time:i*.625,strength:i%4?.61:1,impact:i%4?.68:1,low:i%2?.36:.9,snap:.5,body:.63}))
};
export function demoPcm(){
  const data=new Float32Array(demo.duration*demo.rate);
  const chords=[[50,57,60,65,69],[46,53,57,62,65],[48,55,59,64,67],[45,52,55,60,64]];
  const hz=n=>2*Math.PI*440*2**((n-69)/12);
  for(let i=0;i<96;i++){
    const chord=chords[(i>>2)%4],notes=i%4?[chord[[2,4,3,2,4,2,3,1][i%8]]+12]:chord;
    const a=i*.625;
    for(const note of notes){
      const w=hz(note);
      for(let j=0;j<2.5*demo.rate&&a*demo.rate+j<data.length;j++){
        const t=j/demo.rate;
        data[a*demo.rate+j]+=(Math.sin(t*w)+.18*Math.sin(t*w*2.002))*(i%4?.095:.055)*
          Math.min(1,t*90)*Math.exp(-t*(i%4?3:1.48))*Math.min(1,(2.5-t)*8);
      }
    }
    for(let j=0;j<.32*demo.rate;j++){
      const t=j/demo.rate;
      data[a*demo.rate+j]+=(i%2?.06:.23)*Math.exp(-t*17)*Math.sin(305*t+18*(1-Math.exp(-t*40)));
    }
  }
  for(let j=0;j<demo.rate;j++)data[data.length-1-j]*=j/demo.rate;
  return data;
}
