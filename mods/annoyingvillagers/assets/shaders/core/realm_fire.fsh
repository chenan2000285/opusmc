#version 150
uniform sampler2D Sampler0;
uniform mat4 ModelViewMat;
uniform mat4 ProjMat;
uniform mat4 ViewRotation;
uniform vec3 FireOrigin;
uniform float SceneTime;
uniform float FirePhase;
uniform float Mirror;
uniform float FireHeight;
uniform float Glow;
uniform float ViewFade;
in vec3 localPosition;
in vec2 texCoord;
in vec3 flameNormal;
out vec4 fragColor;
vec4 frame(vec2 uv,float index) {
    vec2 tile=vec2(mod(index,8),floor(index/8));
    vec2 inset=vec2(.5/256,.5/512);
    return textureLod(Sampler0,(tile+clamp(uv,inset,vec2(1)-inset))/vec2(8,8),0);
}
void main() {
    float ribbon=floor(texCoord.x/2);
    vec2 uv=vec2(texCoord.x-ribbon*2,texCoord.y);
    float animation=(SceneTime+FirePhase)*32+ribbon*11;
    float index=floor(animation),blend=fract(animation);
    vec4 a=frame(uv,mod(index,64)),b=frame(uv,mod(index+1,64));
    float alpha=mix(a.a,b.a,blend);
    vec3 emission=mix(a.rgb*a.a,b.rgb*b.a,blend);
    if(alpha<.004) discard;
    if(Mirror>.5) {
        vec3 world=FireOrigin+localPosition*vec3(1,-FireHeight,1);
        world*=((FireOrigin.y+.008)/min(-.0001,world.y));
        vec4 clip=ProjMat*ModelViewMat*ViewRotation*vec4(world,1);
        gl_FragDepth=clip.z/clip.w*.5+.5;
    } else gl_FragDepth=gl_FragCoord.z;
    // Fade grazing ribbons so their compressed texture cannot form hard luminous knife edges.
    vec3 scale=vec3(1,FireHeight*(Mirror>.5?-1:1),1);
    vec3 normal=normalize(flameNormal);
    vec3 eye=normalize(-(FireOrigin+localPosition*scale));
    float facing=smoothstep(.08,.45,abs(dot(normal,eye)));
    float fade=ViewFade*facing*(Mirror>.5?.58*(1-localPosition.y*.18):1);
    if(Glow>.5) fragColor=vec4(emission*fade*.075,alpha*fade*.075);
    else fragColor=vec4(emission*fade,alpha*fade);
}
