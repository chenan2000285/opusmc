#version 150

uniform vec4 ColorModulator;
uniform float GameTime;
in vec4 vertexColor;
in vec2 texCoord0;
out vec4 fragColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
}

void main() {
    float seed = floor(texCoord0.x);
    float mode = floor(texCoord0.y);
    vec2 uv = (floor(fract(texCoord0) * 64.0) + 0.5) / 64.0;
    float time = GameTime * 1200.0;
    float n = noise(vec2(uv.x * 8.0 + seed * 7.0, uv.y * 6.0 - time * 3.8));
    float alpha;
    float hot;
    if (mode < 0.5) {
        float center = 0.5 + sin(uv.y * 8.0 - time * 5.0 + seed) * uv.y * 0.12;
        float width = (1.0 - uv.y) * 0.43 + (n - 0.5) * 0.25;
        float body = width - abs(uv.x - center);
        alpha = smoothstep(-0.02, 0.04, body) * (1.0 - smoothstep(0.78, 1.0, uv.y));
        hot = (1.0 - uv.y) * 0.9 + n * 0.25;
    } else if (mode < 1.5) {
        float radius = length((uv - 0.5) * 2.0);
        alpha = 1.0 - smoothstep(0.45 + n * 0.22, 1.0, radius);
        hot = 1.0 - radius * 0.75 + n * 0.15;
    } else {
        float square = max(abs(uv.x - 0.5), abs(uv.y - 0.5));
        alpha = 1.0 - smoothstep(0.28, 0.48, square);
        hot = 0.9;
    }
    alpha *= vertexColor.a * ColorModulator.a;
    if (alpha < 0.005) discard;
    vec3 color = mix(vertexColor.rgb, vec3(1.0, 0.94, 1.0), smoothstep(0.35, 0.85, hot));
    fragColor = vec4(color * ColorModulator.rgb, alpha);
}
