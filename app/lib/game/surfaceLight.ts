import { ShaderChunk } from "three";

// A lamp whose power is zero or whose range ends before this fragment makes
// no direct contribution. Keep the shader variant stable when a light turns
// on, and keep Three's full BRDF and shadows inside every lamp's radius.
// If a future Three version changes its loop syntax, use the standard chunk.
function localLights(checkNormal: boolean) {
  return ShaderChunk.lights_fragment_begin.replace(
    /((pointLight|spotLight) = \2s\[ i \];)([\s\S]*?RE_Direct\( directLight,[^;]*;)/g,
    (_, assign, light, body) => `${assign}
      if (any(notEqual(${light}.color, vec3(0.0)))) {
        vec3 toLamp = ${light}.position - geometryPosition;
        if (${checkNormal ? "dot(geometryNormal, toLamp) > 0.0 &&" : ""}
            (${light}.distance <= 0.0 || dot(toLamp,toLamp) < ${light}.distance * ${light}.distance)) {
          ${body}
        }
      }
    `,
  );
}

export const surfaceLights = localLights(false);

// On ordinary terrain and vegetation, both direct terms are multiplied by
// max(dot(normal, light), 0). Avoid all five PCF fetches on the unlit side.
// Other materials (e.g. water with a separate clearcoat normal) stay untouched.
// Fully shadowed direct light has zero irradiance. Keep the indirect
// terms and the separate transmission added by leaves and grasses.
export const landscapeLights = localLights(true).replace(
  /(getDirectionalLightInfo\( directionalLight, directLight \);)([\s\S]*?RE_Direct\( directLight,[^;]*;)/,
  "$1\nif (dot(geometryNormal, directLight.direction) > 0.0) {\n$2\n}",
).replace(/RE_Direct\( directLight,[^;]*;/g, "if (any(notEqual(directLight.color, vec3(0.0)))) { $& }");

// Ground is opaque. By this point all derivatives (including geometry
// roughness) have run. Keep writing depth behind the fog for silhouettes
// and postprocessing. The DFG lookup table has a single level.
export const groundLights = `
  #if defined(USE_FOG) && !defined(FOG_EXP2)
    if (hiddenByFog) {
      gl_FragColor = vec4(fogColor, 1.);
      return;
    }
  #endif
` + landscapeLights.replace("texture2D( dfgLUT, vec2( material.roughness, dotNVms ) )",
  "textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0. )");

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

// Standard fur has no metal or clearcoat and its roughness is fixed at 1.
// Adding geometry roughness would still clamp to 1. At that endpoint Three
// samples the normal at ENVMAP_MAX_LOD for both diffuse and specular light.
// Reuse that filtered texel, removing the diffuse integral's PI factor.
export const furPhysical = ShaderChunk.lights_physical_fragment.replace(
  /vec3 dxy =[\s\S]*?material.roughness = min[^;]+;/,
  "material.roughness = 1.0;",
);
export const furMaps = ShaderChunk.lights_fragment_maps.replace(
  "getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )",
  "iblIrradiance * RECIPROCAL_PI",
);

// Substituting the diffuse PMREM tap is exact only at the roughness
// endpoint. Wet stone, paths and every glossier pixel keep their own ray.
export const groundMaps = ShaderChunk.lights_fragment_maps.replace(
  "getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )",
  "(material.roughness == 1.0 ? iblIrradiance * RECIPROCAL_PI : getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ))",
);
