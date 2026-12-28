import * as THREE from "three";

// Keep the decoded image and the sampler, but upload only the channels
// used for XY slopes or occlusion and roughness. Leave the source available
// to materials which need a tangent-space normal or a metallic component.
const pairs = new WeakMap<THREE.Texture, THREE.Texture>();
export function surfaceRG(texture: THREE.Texture) {
  const existing = pairs.get(texture);
  if (existing) return existing;
  const xy = texture.clone();
  xy.format = THREE.RGFormat;
  pairs.set(texture, xy);
  return xy;
}

// Shared by rivers and pools. Only the optics are fixed: the flow, normals,
// geometric roughness, lights and both kinds of reflections remain live.
export const waterOptics = Object.freeze({
  metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.5, specularIntensity: 1,
});

// Two four-second cycles, half a cycle apart. Match the precision of the
// old float uniform, especially at the instant either wave wraps.
export function waterClock(out: THREE.Vector4, seconds: number) {
  const t = Math.fround(seconds);
  const cycles = t * 0.25;
  const phase = cycles - Math.floor(cycles);
  const second = Math.fround(phase + 0.5);
  return out.set(t, phase * 4, (second - Math.floor(second)) * 4, Math.abs(phase * 2 - 1));
}

export function fixedWaterOptics(source: string) {
  // Keep Three's physical lighting chunks intact. A renamed declaration
  // simply stays a uniform with the value from the material.
  for (const [name, value] of Object.entries(waterOptics)) {
    source = source.replace(`uniform float ${name};`, `const float ${name} = float(${value});`);
  }
  return source.replace("uniform vec3 specularColor;", "const vec3 specularColor = vec3(1.0);");
}

const prepared = new WeakSet<THREE.MeshStandardMaterial>();
const aoRead = "texture2D( aoMap, vAoMapUv )";
const sharedAO = THREE.ShaderChunk.aomap_fragment.replace(aoRead, "texelRoughness");

// For scenery with fixed material maps and a metalness factor of zero.
// Keep Three's dielectric BRDF, DFG, normal maps and environment lighting.
// The constant also makes the metallic scattering terms dead code.
export function fixedDielectric(m: THREE.Material) {
  if (!(m instanceof THREE.MeshStandardMaterial) || m instanceof THREE.MeshPhysicalMaterial ||
      m.metalness !== 0 || prepared.has(m)) return;
  prepared.add(m);
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey();
  // The static glTF rocks and plants pack roughness in G and metalness
  // in B. At zero metalness only R (optional occlusion) and G contribute.
  // A raw buffer has a fixed byte stride, so only use decoded images here.
  const orm = m.roughnessMap;
  if (orm && orm === m.metalnessMap && (!m.aoMap || m.aoMap === orm) &&
      orm.format === THREE.RGBAFormat && orm.type === THREE.UnsignedByteType &&
      orm.colorSpace === THREE.NoColorSpace && !orm.mipmaps.length &&
      ((typeof ImageBitmap !== "undefined" && orm.image instanceof ImageBitmap) ||
       (typeof HTMLImageElement !== "undefined" && orm.image instanceof HTMLImageElement))) {
    m.roughnessMap = m.metalnessMap = surfaceRG(orm);
    if (m.aoMap === orm) m.aoMap = m.roughnessMap;
  }
  // Identity implies identical UV channel, transform, mip and filtering.
  // Two textures sharing only their image can have different UVs.
  const packed = !!m.aoMap && m.aoMap === m.roughnessMap &&
    THREE.ShaderChunk.roughnessmap_fragment.includes("vec4 texelRoughness =") &&
    THREE.ShaderChunk.aomap_fragment.includes(aoRead);
  m.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    let source = shader.fragmentShader.replace("#include <metalnessmap_fragment>", "const float metalnessFactor = 0.;");
    if (packed && source.includes("#include <roughnessmap_fragment>")) {
      source = source.replace("#include <aomap_fragment>", sharedAO);
    }
    shader.fragmentShader = source;
  };
  m.customProgramCacheKey = () => key + (packed ? "-dielectric-orm" : "-dielectric");
}
