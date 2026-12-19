#version 150
uniform float GameTime;
uniform vec4 ColorModulator;
in vec4 vertexColor;
in vec2 texCoord;
out vec4 fragColor;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);}
void main(){
 float time=GameTime*1200.0;
 vec2 p=texCoord*3.0;
 float n=noise(p*2.1+vec2(time*0.08,-time*0.05));
 float vein=abs(sin(p.x*8.0+p.y*5.0+n*7.0));
 float crack=1.0-smoothstep(0.015,0.07,vein);
 float swirl=pow(noise(p*5.0-time*0.11),5.0);
 vec3 obsidian=mix(vec3(0.009,0.004,0.018),vec3(0.048,0.012,0.082),n);
 vec3 light=vec3(0.31,0.045,0.63)*crack*(0.5+0.5*sin(time+p.x))+vec3(0.18,0.03,0.33)*swirl;
 fragColor=vec4(obsidian+light,1.0)*vertexColor*ColorModulator;
}
