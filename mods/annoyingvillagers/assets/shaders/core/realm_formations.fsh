#version 150
uniform float SceneTime;
in vec3 rock;
out vec4 fragColor;
float hash(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float noise(vec3 p) {
    vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.0),f.x),f.y),f.z);
}
void main() {
    vec3 p=rock*.48;
    float broad=noise(p*.29);
    float grain=noise(p*2.0)*.65+noise(p*4.7)*.26+noise(p*9.1)*.09;
    float cavities=smoothstep(.30,.67,grain+broad*.24);
    vec3 normal=normalize(cross(dFdx(rock),dFdy(rock)));
    float light=.55+.45*abs(dot(normal,normalize(vec3(.5,1,.3))));
    float pulse=.88+.12*sin(SceneTime*.32+rock.y*.13+rock.x*.08);
    vec3 red=mix(vec3(.008,.0005,.001),vec3(.29,.006,.008),cavities)*light*pulse;
    float vein=pow(max(0.0,1.0-abs(noise(p*.65+vec3(0,SceneTime*.015,0))-.5)*18.0),4.0);
    red+=vec3(.09,.001,.001)*vein*broad;
    fragColor=vec4(red,1.0);
}
