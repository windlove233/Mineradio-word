// SPDX-License-Identifier: GPL-3.0-only
import { floor } from '../core/math.mjs';
import { newSurface } from '../core/surface.mjs';

// The scene stays on Canvas. Only the final color, bloom and grain pass
// uses a second surface, so losing a GPU context never takes down playback.
function makeGrade(){
  const surface=newSurface(),gl=surface.getContext('webgl2',{alpha:false,antialias:false,depth:false});
  if(!gl)return null;
  const program=gl.createProgram();
  function attach(type,source){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,'#version 300 es\n'+source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,`out vec2 uv;
    void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      uv=vec2(p.x,1.-p.y);gl_Position=vec4(2.*p-1.,0.,1.);}`);
  attach(gl.FRAGMENT_SHADER,`precision highp float;
    uniform sampler2D scene;
    uniform vec3 tint;
    uniform vec4 fx;
    in vec2 uv;out vec4 result;
    void main(){
      vec3 c=texture(scene,uv).rgb;
      if(fx.x<-.2)c=1.-c;
      vec3 blend=fx.x>0.?c*tint:1.-(1.-c)*(1.-tint);
      c=mix(c,blend,abs(fx.x));
      vec2 d=uv-vec2(.5,.45);
      float shade=length(d)*abs(fx.y)*.65;
      vec2 texel=2./vec2(textureSize(scene,0));
      vec3 glow=(texture(scene,uv+texel).rgb+texture(scene,uv-texel).rgb+
        texture(scene,uv+texel*vec2(1.,-1.)).rgb+texture(scene,uv-texel*vec2(1.,-1.)).rgb)*.25;
      c+=max(glow-.72,0.)*.12*max(0.,fx.y);
      c=mix(c,fx.y>0.?vec3(.09):vec3(1.),shade);
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy+fx.w,vec2(.06711,.00584))))-.5;
      result=vec4(c+fx.z*noise,1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const color=gl.getUniformLocation(program,'tint'),fx=gl.getUniformLocation(program,'fx');
  return (canvas,ctx,tint,look,time)=>{
    if(gl.isContextLost())return false;
    if(surface.width!==canvas.width||surface.height!==canvas.height){
      surface.width=canvas.width;surface.height=canvas.height;gl.viewport(0,0,canvas.width,canvas.height);
    }
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    const hex=parseInt(tint?.slice(1)||'ffffff',16);
    gl.uniform3f(color,(hex>>16)/255,((hex>>8)&255)/255,(hex&255)/255);
    const strength=look.theme==='midnight'?-.54:look.theme==='paper'?-.18:tint?.54:0;
    gl.uniform4f(fx,strength,(look.light-100)/100,look.grain*(look.theme==='cinema'?.0007:.0001),floor(time*25));
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(gl.getError()!==gl.NO_ERROR)return false;
    ctx.drawImage(surface,0,0);return true;
  };
}

export { makeGrade };
