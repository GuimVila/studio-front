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
