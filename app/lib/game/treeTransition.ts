import type { Material, Vector4 } from "three";

// Trees can travel this far relative to the viewer between selection passes.
// Include both sets of instances early enough to cover the full crossfade.
export const TREE_GUARD = 3;
export const TREE_HALF_FADE = 6;
export const treeQueryRadius = (reach: number) => reach + TREE_HALF_FADE + TREE_GUARD;

export function treeBand(reach: number, overflow = Infinity) {
  const end = Math.max(.01, Math.min(treeQueryRadius(reach), overflow) - TREE_GUARD);
  const start = end - Math.min(2 * TREE_HALF_FADE, .4 * end);
  return { start, end, cardFrom: Math.max(0, start - 2 * TREE_GUARD) };
}

// The 79th tree moves with the viewer. Ease its limit between selection
// passes too, even if a tree is felled while the viewer stands still.
export function followBand(uniform: Vector4) {
  let a = 0, b = 0, start = 0, end = 0, progress = 1;
  function advance(x: number, z: number, t: number) {
    progress = Math.max(progress, Math.min(1, t));
    const lo = a + (start - a) * progress, hi = b + (end - b) * progress;
    uniform.set(x, z, lo * lo, hi * hi);
  }
  function select(band: ReturnType<typeof treeBand>) {
    start = band.start;
    end = band.end;
    // On a teleport the old list is obsolete. During normal motion the
    // old boundary is already inside this guard, so this is continuous.
    a = Math.max(start - TREE_GUARD, Math.min(start + TREE_GUARD, Math.sqrt(uniform.z)));
    b = Math.max(end - TREE_GUARD, Math.min(end + TREE_GUARD, Math.sqrt(uniform.w)));
    if (!uniform.w || a >= b || a <= 0) { a = start; b = end; }
    progress = 0;
    advance(uniform.x, uniform.y, 0);
  }
  return { advance, select };
}

// Both representations must agree at the same screen sample. Using a shared
// threshold keeps the depth buffer opaque and avoids two transparent trees.
// Non-instanced draws (the source photograph and felled trees) stay solid.
export function blendTree(material: Material, band: Vector4, card = false) {
  const previous = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, renderer) => {
    previous(sh, renderer);
    sh.uniforms.uTreeBand = { value: band };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
uniform vec4 uTreeBand;
varying float vTreeFar;`)
      .replace(/void main\s*\(\s*\)\s*\{/, `void main() {
#ifdef USE_INSTANCING
  vec2 rootDelta = instanceMatrix[3].xz - uTreeBand.xy;
  // Use the identical origin in the card, branches and canopy. Vary only
  // the start, preserving the common upper bound for the instance budget.
  float stagger = .24 * fract(dot(instanceMatrix[3].xz, vec2(.073,.139)));
  float startTree = mix(uTreeBand.z, uTreeBand.w, stagger);
  vTreeFar = smoothstep(startTree, uTreeBand.w, dot(rootDelta, rootDelta));
  if (${card ? "vTreeFar <= 0." : "vTreeFar >= 1."}) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
#else
  vTreeFar = 0.;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTreeFar;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
  if (${card ? "vTreeFar < 1." : "vTreeFar > 0."}) {
    float cut = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
    if (cut ${card ? ">=" : "<"} vTreeFar) discard;
  }`);
  };
  material.customProgramCacheKey = () => key + (card ? "-card-in" : "-tree-out");
}
