// SPDX-License-Identifier: GPL-3.0-only
import { tide } from './tide.mjs';
import { orbit } from './orbit.mjs';

// IDs are persisted in v2 profiles and show files. The order is also the
// control order. Camera scenes share a continuous camera during handoffs.
export const scenes=Object.freeze({
  auto:   {label:'自动', group:'control'},
  lines:  {label:'线条歌词', group:'verse', enabled:true, layer:'camera'},
  depth:  {label:'3D 歌词', group:'verse', enabled:true, layer:'depth'},
  tide:   {label:'归潮', group:'verse', enabled:false, layer:'plate',paint:tide,
    palette:['#f2bfad','#fff3d8','#d9aa96'],anchorX:-.105,textWidth:.51},
  cut:    {label:'跳色', group:'verse', enabled:false, layer:'plate'},
  record: {label:'黑胶唱片', group:'rest', enabled:true, layer:'camera'},
  scope:  {label:'示波器', group:'rest', enabled:true, layer:'camera'},
  orbit:  {label:'星仪', group:'rest', enabled:false, layer:'plate',paint:orbit,
    palette:['#b5b5b9','#fdf6e6','#d6c8bc']},
  plain:  {label:'纯白', group:'control', layer:'camera'},
  out:    {label:'淡出', group:'control'}
});

const entries=Object.entries(scenes);
export const sceneNames=Object.fromEntries(entries.map(([key,v])=>[key,v.label]));
export const sceneDefaults=Object.fromEntries(entries.filter(([,v])=>v.group!=='control').map(([key,v])=>[key,v.enabled]));
export const groups=Object.fromEntries(['verse','rest','control'].map(group=>
  [group,entries.filter(([,v])=>v.group===group).map(([key])=>key)]));
