// SPDX-License-Identifier: GPL-3.0-only
const clamp = (x, lo=0, hi=1) => Math.min(hi, Math.max(lo,x));
const smooth = x => (x=clamp(x), x*x*(3-2*x));
const mix = (a,b,p) => a+(b-a)*p;
const {sin, cos, floor} = Math;

export { clamp, cos, floor, mix, sin, smooth };
