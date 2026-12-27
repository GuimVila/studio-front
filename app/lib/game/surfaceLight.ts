import { ShaderChunk } from "three";

// A lamp whose power is zero or whose range ends before this fragment makes
// no direct contribution. Keep the shader variant stable when a light turns
// on, and keep Three's full BRDF and shadows inside every lamp's radius.
// If a future Three version changes its loop syntax, use the standard chunk.
export const surfaceLights = ShaderChunk.lights_fragment_begin.replace(
  /((pointLight|spotLight) = \2s\[ i \];)([\s\S]*?RE_Direct\( directLight,[^;]*;)/g,
  (_, assign, light, body) => `${assign}
    if (any(notEqual(${light}.color, vec3(0.0))) &&
        (${light}.distance <= 0.0 || distance(${light}.position, geometryPosition) < ${light}.distance)) {
      ${body}
    }
  `,
);

// On ordinary terrain and vegetation, both direct terms are multiplied by
// max(dot(normal, light), 0). Avoid all five PCF fetches on the unlit side.
// Other materials (e.g. water with a separate clearcoat normal) stay untouched.
export const landscapeLights = surfaceLights.replace(
  /(getDirectionalLightInfo\( directionalLight, directLight \);)([\s\S]*?RE_Direct\( directLight,[^;]*;)/,
  "$1\nif (dot(geometryNormal, directLight.direction) > 0.0) {\n$2\n}",
);

// Rotate the same five Vogel disk offsets by one common angle per pixel.
// This avoids four extra sine/cosine pairs without reducing the sample count.
const pcf = ShaderChunk.shadowmap_pars_fragment;
const angle = "float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;";
export const landscapeShadows = pcf.includes(angle) ? pcf
  .replace(angle, angle + `
    vec2 axis = vec2(cos(phi), sin(phi));
    mat2 diskRotation = mat2(axis, vec2(-axis.y, axis.x));`)
  .replace(/vogelDiskSample\( (\d), 5, phi \)/g, (_, index) => {
    const theta = Number(index) * 2.399963229728653;
    const r = Math.sqrt((Number(index) + .5) / 5);
    return `(diskRotation * vec2(${(r * Math.cos(theta)).toFixed(10)}, ${(r * Math.sin(theta)).toFixed(10)}))`;
  }) : pcf;
