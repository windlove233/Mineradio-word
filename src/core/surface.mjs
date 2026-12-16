// SPDX-License-Identifier: GPL-3.0-only
const workerMode=typeof document==='undefined'&&typeof self!=='undefined'&&typeof self.postMessage==='function';
const newSurface=()=>workerMode?new OffscreenCanvas(1,1):document.createElement('canvas');
const metrics=workerMode||typeof document!=='undefined'?newSurface().getContext('2d'):null;

export { metrics, newSurface, workerMode };
