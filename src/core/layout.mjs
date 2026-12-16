// SPDX-License-Identifier: GPL-3.0-only
import { clamp } from './math.mjs';
import { defaults } from './preferences.mjs';
import { metrics } from './surface.mjs';

const codepoints = s => Array.from(String(s || ''));
const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;
const chars = s => graphemes ? Array.from(graphemes.segment(s),g=>g.segment) : codepoints(s);
const faces=['"Times New Roman","SimSun",serif','"Microsoft YaHei","DengXian",sans-serif'];
const paperFaces=['"Courier New","DengXian Light",monospace','"DengXian Light","Microsoft YaHei",sans-serif'];
const memoryFaces=['"Segoe UI Light","DengXian Light",sans-serif',paperFaces[1]];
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

export { chars, faces, graphemes, layout, memoryFaces, paperFaces };
