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
 vec3 color=vec3(0.93,0.85,1.0)*edge*0.85+vec3(0.33,0.08,0.72)*mist*0.5+vec3(0.6,0.3,1.0)*filament*0.24+vec3(0.15,0.05,0.3)*tail*0.1;
 float a=max(mist,edge)*vertexColor.a*ColorModulator.a;
 if(a<0.002)discard;
 fragColor=vec4(color*vertexColor.rgb*vertexColor.a*ColorModulator.rgb*ColorModulator.a,a);
}
