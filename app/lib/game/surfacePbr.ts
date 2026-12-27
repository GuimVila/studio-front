import * as THREE from "three";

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
