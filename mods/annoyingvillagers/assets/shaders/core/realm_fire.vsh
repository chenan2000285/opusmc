#version 150
in vec3 Position;
in vec2 UV0;
uniform mat4 ModelViewMat;
uniform mat4 ProjMat;
uniform mat4 ViewRotation;
uniform vec3 FireOrigin;
uniform float Mirror;
uniform float FireHeight;
uniform float Glow;
uniform float SceneTime;
uniform float FirePhase;
out vec3 localPosition;
out vec2 texCoord;
out vec3 flameNormal;
// Same curve as RealmAtmosphereRenderer.ribbonVertex; finite differences provide
// smooth interpolated normals rather than exposing each tessellation triangle.
vec3 ribbonPoint(float u,float y,float ribbon) {
    float angle=ribbon*3.14159265/3;
    float across=(u-.5)*.92;
    float curl=sin(y*3.14159265)*(.21*sin(u*6.2831853+ribbon*1.7)
        +.12*sin(y*6.2831853+ribbon));
    float radius=length(vec2(across,curl));
    if(radius>.48) { across*=.48/radius; curl*=.48/radius; }
    return vec3(.5+cos(angle)*across-sin(angle)*curl,y*(1-ribbon*.025),
        .5+sin(angle)*across+cos(angle)*curl);
}
void main() {
    float ribbon=floor(UV0.x/2),u=UV0.x-ribbon*2,y=1-UV0.y;
    vec3 physicalScale=vec3(1,FireHeight*(Mirror>.5?-1:1),1);
    vec3 tangent=(ribbonPoint(u+.002,y,ribbon)-ribbonPoint(u-.002,y,ribbon))*physicalScale;
    vec3 vertical=(ribbonPoint(u,y+.002,ribbon)-ribbonPoint(u,y-.002,ribbon))*physicalScale;
    flameNormal=normalize(cross(tangent,vertical));
    vec3 p=Position;
    float sway=sin(p.y*3.14159265)*.018;
    p.x+=sin(SceneTime*2.1+FirePhase+p.y*7)*sway;
    p.z+=cos(SceneTime*1.7+FirePhase+p.y*6)*sway;
    localPosition=Glow>.5?(p-vec3(.5,0,.5))*vec3(1.08,1.01,1.08)+vec3(.5,0,.5):p;
    texCoord=UV0;
    vec3 world=FireOrigin+localPosition*vec3(1,FireHeight*(Mirror>.5?-1:1),1);
    gl_Position=ProjMat*ModelViewMat*ViewRotation*vec4(world,1);
    if(Mirror>.5) {
        vec3 floorPoint=world*((FireOrigin.y+.008)/min(-.0001,world.y));
        vec4 clip=ProjMat*ModelViewMat*ViewRotation*vec4(floorPoint,1);
        gl_Position.z=clip.z/clip.w*gl_Position.w;
    }
}
