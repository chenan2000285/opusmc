#version 150
in vec4 vertexColor;
uniform vec4 ColorModulator;
out vec4 fragColor;
uniform sampler2D Sampler0;
in vec2 texCoord;
void main() {
 vec4 sampleColor = texture(Sampler0, texCoord);
 fragColor = vec4(sampleColor.rgb * sampleColor.a * vertexColor.rgb, sampleColor.a * vertexColor.a) * ColorModulator;
}
