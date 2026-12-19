#version 150
in vec4 vertexColor;
in vec2 texCoord;
uniform vec4 ColorModulator;
out vec4 fragColor;
void main() {
    vec2 p = texCoord * 2.0 - 1.0;
    float r2 = dot(p,p);
    float light = max(0.0, exp(-5.0*r2)-exp(-5.0)) / (1.0-exp(-5.0));
    // ONE/ONE blend: premultiply falloff and opacity into RGB, as PortalGlow does.
    fragColor = vec4(vertexColor.rgb * vertexColor.a * light, vertexColor.a * light) * ColorModulator;
}
