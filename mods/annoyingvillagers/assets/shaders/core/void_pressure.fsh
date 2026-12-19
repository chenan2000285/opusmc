#version 150
uniform float GameTime;
uniform vec4 ColorModulator;
in vec4 vertexColor;
in vec2 texCoord;
out vec4 fragColor;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);}
void main(){
 float time=GameTime*2400.0;
 vec2 uv=texCoord;float side=uv.y*2.0-1.0;
 float taper=pow(max(0.0,1.0-side*side),0.65);
 float curve=0.86-0.66*side*side;
 float turbulence=(noise(vec2(side*19.0,time*1.8))-0.5)*0.012*taper;
 float d=uv.x-curve-turbulence;
 float edge=exp(-pow(d/0.009,2.0))*taper;
 float mist=exp(-abs(d)/0.065)*taper;
 float filament=exp(-pow((d+0.047+0.012*sin(side*23.0+time*3.0))/0.007,2.0))*taper;
 float tail=exp(-pow((d+0.105)/0.07,2.0))*taper;
 float inside=smoothstep(-0.15*taper,-0.12*taper,d)*(1.0-smoothstep(-0.01,0.01,d));
 vec3 core=vec3(0.008,0.003,0.022)+vec3(0.06,0.01,0.13)*noise(vec2(side*30.0,uv.x*60.0-time));
 vec3 color=mix(core,vec3(0.91,0.86,1.0),edge);
 color+=vec3(0.20,0.04,0.43)*filament;
 float a=max(inside*0.94,edge)*taper;
 if(a<0.002)discard;
 fragColor=vec4(color,a)*vertexColor*ColorModulator;
}
