#version 150
in vec3 Position;
in vec4 Color;
in vec2 UV0;
uniform mat4 ModelViewMat;
uniform mat4 ProjMat;
uniform float SceneTime;
out vec3 rock;
void main() {
    rock=Position;
    vec3 p=Position;
    p.x+=sin(p.y*.065+SceneTime*.09+p.z*.018)*1.4;
    p.y+=sin(p.x*.035+SceneTime*.12+p.z*.021)*1.7;
    p.z+=cos(p.y*.047+SceneTime*.07+p.x*.02)*1.1;
    gl_Position=ProjMat*ModelViewMat*vec4(p,1.0);
}
