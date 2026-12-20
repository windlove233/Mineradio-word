// SPDX-License-Identifier: GPL-3.0-only
import { defaults } from '../core/preferences.mjs';

// Borrow MR's skin without registering plugin controls as built-in FX parameters.
export function skinPanel(box){
  for(const group of box.querySelectorAll('details,fieldset:not(#flowlyrics-export fieldset)')){
    group.classList.add('fx-fold');
    const summary=group.querySelector(':scope > summary');
    if(summary){
      summary.className='fx-fold-head';
      const arrow=document.createElement('span');
      arrow.className='arrow';arrow.ariaHidden='true';arrow.textContent='▶';
      summary.append(arrow);
      group.ontoggle=()=>group.classList.toggle('open',group.open);
    }
  }
  for(const button of box.querySelectorAll('button'))button.classList.add('fx-mini-btn');
  for(const input of box.querySelectorAll('input[type="checkbox"]')){
    input.parentElement.classList.add('fx-toggle');
    input.parentElement.append(input);
    input.classList.add('dot');
  }
  for(const input of box.querySelectorAll('input[type="range"]')){
    const row=document.createElement('div'),old=input.parentElement;
    const label=document.createElement('label'),reset=document.createElement('button');
    input.id='flow-param-'+input.dataset.flow;
    label.htmlFor=input.id;label.textContent=old.firstChild.textContent;
    row.className='fx-slider';
    reset.type='button';reset.className='fx-reset-one';
    reset.ariaLabel=reset.title='还原'+label.textContent;
    reset.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M2 7a6 6 0 1 1 1 4M2 2v5h5"/></svg>';
    reset.onclick=()=>{
      input.value=defaults[input.dataset.flow];
      input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    row.append(label,input,old.querySelector('output'),reset);
    old.replaceWith(row);
  }
}

export const panelStyle=`
  .flowlyrics-options,.flowlyrics-options :is(select,button,input),#flowlyrics-export{font-family:var(--font-sans,inherit)}
  .flowlyrics-options fieldset,.flowlyrics-options details,#flowlyrics-export details{min-width:0;margin:0 0 9px;padding:0 11px 11px}
  .flowlyrics-options legend{float:left;width:100%;padding:13px 0 10px}
  .flowlyrics-options legend+*{clear:both}
  .flowlyrics-options legend,.flowlyrics-options summary,#flowlyrics-export summary{font-size:12px;letter-spacing:.45px;color:#ffffffd2;font-weight:700}
  .flowlyrics-options summary,#flowlyrics-export summary{display:flex;margin:0 -11px;min-height:50px;list-style:none}
  .flowlyrics-options details:not([open]),#flowlyrics-export details:not([open]){padding-bottom:0}
  .flowlyrics-options fieldset>div:not(.fx-slider){display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .flowlyrics-options .fx-toggle{margin:0;gap:6px}
  .flowlyrics-options details>.fx-toggle+label,.flowlyrics-options details>.fx-toggle+div{margin-top:7px}
  .flowlyrics-options details>.fx-toggle{margin-bottom:7px}
  .flowlyrics-options input.dot{appearance:none;flex:none;margin:0;border:0;cursor:pointer}
  .flowlyrics-options .fx-toggle:focus-within{outline:1px solid var(--fc-accent)}
  .flowlyrics-options .fx-slider{grid-template-columns:minmax(68px,88px) minmax(0,1fr) 48px 24px;gap:7px}
  .flowlyrics-options label:not(.fx-toggle):has(select),#flowlyrics-export label{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:6px 0;color:#ffffffbd;font-size:11.5px}
  .flowlyrics-options :is(select,input[type=text]),#flowlyrics-export :is(input,select){color:var(--fc-ink);color-scheme:dark;background:#0008;font-size:11.5px;border:1px solid #ffffff1c;border-radius:9px;padding:7px;min-width:0;max-width:68%}
  .flowlyrics-options option,#flowlyrics-export option{background:var(--fc-paper)}
  .flowlyrics-options small,#flowlyrics-export small{display:block;font-size:10.5px;color:#ffffff85;line-height:1.55;letter-spacing:.25px;margin-top:7px;overflow-wrap:anywhere}
  .flowlyrics-options small:empty,#flowlyrics-export small:empty{display:none}
  .flowlyrics-options :is(.flow-time,li,details>div){display:flex;gap:6px;margin-top:7px}
  .flowlyrics-options :is(.flow-time,li,details>div)>:first-child{flex:1}
  .flowlyrics-options .fx-mini-btn{padding:0 10px}
  .flowlyrics-options ol{padding:0;max-height:240px;overflow:auto}
  #flow-edit,#flowlyrics-export>button:first-child{width:100%;height:38px;display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:8px;font-size:12px}
  #flowlyrics-export{margin-bottom:12px}
  #flowlyrics-export button,#flowlyrics-export>select{width:100%;max-width:none}
  #flowlyrics-export details{margin-top:9px}
  #flowlyrics-export fieldset{border:0;padding:0;min-width:0}
  #flowlyrics-export label :is(input,select){width:47%}
  #flowlyrics-export .flow-encoder{margin:10px 0;padding:10px;border-radius:10px;background:#ffffff08}
  #flowlyrics-export fieldset button{margin-top:6px}
  #flowlyrics-export progress{width:100%;height:6px;margin-top:7px;accent-color:var(--fc-accent)}
  #flowlyrics-export .fx-sub{margin:6px 0 0;text-align:center;overflow-wrap:anywhere}
  #flowlyrics-export [hidden],.flowlyrics-options [hidden]{display:none!important}
`;
