import * as THREE from "three";
import { detailOf } from "./modelDetail";
import { touchesPlane, type ForestDepth } from "./forestDepth";
import type { ShadowFootprint } from "./shadowFootprint";
import type { TerrainCover } from "./terrainView";

// The colour view, the sun and a reflection see different subsets. Keep the
// full array for reflection cameras and a compact prefix for the player.
export const SUN_LAYER = 30;
const projection = new THREE.Matrix4(),
  matrix = new THREE.Matrix4();
const lastProjection = new THREE.Matrix4();
let viewRevision = 0, lastTerrain: TerrainCover | undefined, terrainRevision = -1;
const frustum = new THREE.Frustum(),
  bounds = new THREE.Sphere();
const spare = new Float32Array(16);
let selected = new Uint32Array(0);
function swap(attribute: THREE.InstancedBufferAttribute, i: number, j: number) {
  const a = attribute.array,
    n = attribute.itemSize,
    src = i * n,
    dst = j * n;
  for (let k = 0; k < n; k++) spare[k] = a[src + k]!;
  a.copyWithin(src, dst, dst + n);
  for (let k = 0; k < n; k++) a[dst + k] = spare[k]!;
}
function upload(a: THREE.InstancedBufferAttribute, count: number) {
  a.clearUpdateRanges();
  a.addUpdateRange(0, count * a.itemSize);
  a.needsUpdate = true;
}

type View = {
  camera: THREE.Camera;
  height?: number;
  terrain?: TerrainCover;
  visible: number;
  secondary?: number;
  reflected?: Reflection;
  total: number;
  caster?: THREE.InstancedMesh;
  depth?: ForestDepth;
  revision?: number;
  transforms?: THREE.InstancedBufferAttribute;
  version?: number;
  cutoutVersion?: number;
  recorded?: RecordedCasters;
  geometry?: THREE.BufferGeometry;
  count?: number;
};
type Reflection = {
  view: THREE.Frustum;
  count: number;
  shared: number;
  extra: number;
  swapped: boolean;
};
const views = new WeakMap<THREE.InstancedMesh, View>();

// Three tracks instance matrices and colours on the mesh, separately
// from its shared geometry. Retire the old renderer's listeners without
// destroying CPU data, morph textures or the corresponding sun caster.
export function releaseInstanceBuffers(mesh: THREE.InstancedMesh) {
  const event = { type: "dispose" as const, contextLost: true };
  mesh.dispatchEvent(event);
}

function sameInstances(mesh: THREE.InstancedMesh, batch: View) {
  return batch.transforms === mesh.instanceMatrix && batch.version === mesh.instanceMatrix.version &&
    batch.count === mesh.count && batch.geometry === mesh.geometry;
}

function cutoutVersion(mesh: THREE.InstancedMesh) {
  const depth = mesh.customDepthMaterial as THREE.MeshDepthMaterial | undefined;
  return depth?.map?.version ?? (mesh.material as THREE.MeshStandardMaterial).map?.version;
}

function fixedShadow(mesh: THREE.Object3D) {
  return mesh.userData.treeBounds || mesh.userData.fixedShadow;
}

// A change to the final batch must also repopulate the first one. Check
// the whole forest before reducing any batch to the two exposed strips.
// Light-only casters live outside their original groups, so mirror any
// visibility change even on a frame which already needs a full redraw.
function forestChanged(groups: (THREE.Group | undefined)[], depth: ForestDepth) {
  let changed = false;
  for (const group of groups) {
    if (!group) continue;
    for (const child of group.children) {
      if (!fixedShadow(child)) continue;
      const mesh = child as THREE.InstancedMesh, batch = views.get(mesh);
      const visible = group.visible && mesh.visible;
      if (batch?.caster && batch.caster.visible !== visible) {
        batch.caster.visible = visible;
        changed = true;
      }
      if (visible && !changed && (!batch?.caster || batch.cutoutVersion !== cutoutVersion(mesh) ||
          (!sameInstances(mesh, batch) && !sameDepth(mesh, batch, depth)))) changed = true;
    }
  }
  return changed;
}

// Three uses the shadow camera's layers when a non-default layer is
// enabled. Share geometry and materials, including alpha-tested cutouts.
// Only the transforms need a separate buffer for the light's view.
function sunCaster(mesh: THREE.InstancedMesh, cache?: ForestDepth) {
  const caster = new THREE.InstancedMesh(mesh.geometry, mesh.material, mesh.instanceMatrix.count);
  if (cache) caster.visible = mesh.visible;
  caster.customDepthMaterial = mesh.customDepthMaterial;
  caster.castShadow = true;
  caster.frustumCulled = true;
  caster.intersectsFrustum = () => caster.count !== 0;
  caster.layers.set(SUN_LAYER);
  caster.matrixAutoUpdate = false;
  caster.count = 0;
  caster.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = false;
  (cache?.trees ?? mesh).add(caster);
  cache?.invalidate();
  mesh.addEventListener("dispose", (event) => {
    if ("contextLost" in event && event.contextLost) return;
    caster.removeFromParent();
    cache?.invalidate();
    caster.dispose();
  });
  return caster;
}

type Occlusion = { height?: number; terrain?: TerrainCover; shadows?: ShadowFootprint; depth?: ForestDepth };

// The colour pass can sway independently of its fixed shadow. Bound
// every possible local displacement before applying an instance's
// rotation and scale. Never expand the shared geometry or shadow box.
export function boundScenery(mesh: THREE.InstancedMesh, bendX = 0, bendZ = 0) {
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  mesh.userData.colorBounds = geo.boundingBox!.clone().expandByVector(new THREE.Vector3(bendX, 0, bendZ));
}

// A sphere around a tall tree covers a lot of empty sky and ground.
// Test the actual oriented box on borderline instances, without allocating
// world corners or axis-aligned boxes as the player turns.
function boxVisible(box: THREE.Box3, view: THREE.Frustum) {
  for (const plane of view.planes) if (!touchesPlane(box, matrix, plane)) return false;
  return true;
}

// A new forest-floor or rock window often changes only the far edge,
// outside the saved sunlight map. Keep an independent copy of the exact
// matrices drawn into that map. The live caster buffer will be overwritten
// with narrow strips, and the colour pass is free to permute the source.
class RecordedCasters {
  private data = new Float32Array(0);
  private index = new Map<number, number>();
  private indexed = false;
  private used = new Uint8Array(0);
  private count = 0;

  save(caster: THREE.InstancedMesh) {
    this.indexed = false;
    this.count = caster.count;
    if (!this.count) return;
    if (this.used.length < this.count) {
      this.used = new Uint8Array(caster.instanceMatrix.count);
      this.data = new Float32Array(this.used.length * 16);
    }
    this.data.set(caster.instanceMatrix.array.subarray(0, this.count * 16));
  }

  matches(mesh: THREE.InstancedMesh, view: THREE.Frustum) {
    // Index only when a source actually changes. X is just a lookup key.
    // Ambiguous entries force a redraw, as do missing or modified instances.
    if (mesh.count < this.count) return false;
    if (!this.indexed) {
      this.index.clear();
      for (let i = 0; i < this.count; i++) this.index.set(this.data[i * 16 + 12]!, i);
      this.indexed = true;
    }
    if (this.index.size !== this.count) return false;
    this.used.fill(0, 0, this.count);
    const box = mesh.userData.treeBounds ?? mesh.geometry.boundingBox!;
    let found = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const slot = this.index.get(matrix.elements[12]!);
      if (slot === undefined) {
        if (boxVisible(box, view)) return false;
        continue;
      }
      if (this.used[slot]) return false;
      this.used[slot] = 1;
      for (let j = 0; j < 16; j++) if (matrix.elements[j] !== this.data[slot * 16 + j]) return false;
      found++;
    }
    return found === this.count;
  }
}

function sameDepth(mesh: THREE.InstancedMesh, batch: View, depth: ForestDepth) {
  return depth.reusable && mesh.userData.fixedShadow && batch.geometry === mesh.geometry &&
    batch.recorded?.matches(mesh, depth.savedView);
}

function pack(mesh: THREE.InstancedMesh, base: number, length: number, unchanged: boolean) {
  // Most of the visible prefix survives a small turn. Fill only its
  // holes with newly visible instances from the tail. Keep both sides
  // of each swap in sync on the GPU for the full river reflection.
  let changes = 0;
  for (let i = base, head = 0, tail = length; i < base + length; i++) {
    if (selected[head] === i) { head++; continue; }
    const j = selected[--tail]!;
    swap(mesh.instanceMatrix, i, j);
    if (mesh.instanceColor) swap(mesh.instanceColor, i, j);
    changes++;
    if (unchanged && changes <= 8) {
      mesh.instanceMatrix.addUpdateRange(i * 16, 16);
      mesh.instanceMatrix.addUpdateRange(j * 16, 16);
      mesh.instanceColor?.addUpdateRange(i * 3, 3);
      mesh.instanceColor?.addUpdateRange(j * 3, 3);
    }
  }
  if (changes && unchanged && changes <= 8) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  } else if (changes || (!unchanged && mesh.count > 0)) {
    // A replacement patch supersedes any swaps still waiting for a draw,
    // even if its new visible prefix happens to be in the right order.
    upload(mesh.instanceMatrix, mesh.count);
    if (mesh.instanceColor) upload(mesh.instanceColor, mesh.count);
  }
}

// The groups are contiguous: shared trees, main-only trees, river-only
// trees. Exchange only the smaller of the two exclusive sets, and undo it
// after drawing. Neither the sun caster nor the full instance list changes.
function exchange(mesh: THREE.InstancedMesh, state: View, reflection: Reflection) {
  const first = reflection.shared, end = state.visible + reflection.extra;
  const n = Math.min(state.visible - first, reflection.extra);
  if (n <= 0) return;
  for (let i = 0; i < n; i++) {
    swap(mesh.instanceMatrix, first + i, end - n + i);
    if (mesh.instanceColor) swap(mesh.instanceColor, first + i, end - n + i);
  }
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!attr) continue;
    attr.addUpdateRange(first * attr.itemSize, n * attr.itemSize);
    attr.addUpdateRange((end - n) * attr.itemSize, n * attr.itemSize);
    attr.needsUpdate = true;
  }
  reflection.swapped = !reflection.swapped;
  state.version = mesh.instanceMatrix.version;
}

function restoreMain(mesh: THREE.InstancedMesh, state: View) {
  const reflection = state.reflected;
  if (!reflection?.swapped) return;
  if (sameInstances(mesh, state)) exchange(mesh, state, reflection);
  else reflection.swapped = false;
}

// Three asks for the reflection frustum before uploading attributes.
// Keep both selections in the same buffer, including when a tree hidden
// behind the farmhouse is visible in the river.
function secondaryView(mesh: THREE.InstancedMesh, state: View, view: THREE.Frustum) {
  const cached = state.reflected;
  if (cached && cached.count >= 0 && view.planes.every((p, i) => p.equals(cached.view.planes[i]!))) {
    if (cached.extra) exchange(mesh, state, cached);
    return cached.count;
  }
  const box = (mesh.userData.treeBounds ?? mesh.userData.colorBounds) as THREE.Box3 | undefined;
  let base = state.visible, end = mesh.count, count = 0;
  for (;;) {
    for (let i = base; i < end; i++) {
      mesh.getMatrixAt(i, matrix);
      if (box) {
        if (!boxVisible(box, view)) continue;
      } else {
        bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
        bounds.radius += .42;
        if (!view.intersectsSphere(bounds)) continue;
      }
      selected[count++] = i;
    }
    if (count || !base) break;
    end = base;
    base = 0;
  }
  pack(mesh, base, count, true);
  const reflection = (state.reflected ??= { view: new THREE.Frustum(), count: 0, shared: 0, extra: 0, swapped: false });
  reflection.view.copy(view);
  reflection.count = base + count;
  reflection.extra = 0;
  if (base && count && box && mesh.userData.treeBounds && state.terrain?.river) {
    let shared = 0;
    for (let i = 0; i < base; i++) {
      mesh.getMatrixAt(i, matrix);
      if (boxVisible(box, view)) selected[shared++] = i;
    }
    if (shared < base) {
      pack(mesh, 0, shared, true);
      reflection.shared = shared;
      reflection.extra = count;
      reflection.count = shared + count;
      exchange(mesh, state, reflection);
    }
  }
  state.version = mesh.instanceMatrix.version;
  return reflection.count;
}

function compact(mesh: THREE.InstancedMesh, camera: THREE.Camera, shadow?: THREE.DirectionalLightShadow, cover?: Occlusion) {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  let batch = views.get(mesh);
  if (!batch) {
    const state: View = { camera, visible: 0, total: 0 };
    batch = state;
    views.set(mesh, state);
    // Even an empty instanced draw would bind the textures and uniforms.
    // Leave all non-empty buffers available to mirrors and secondary views.
    mesh.frustumCulled = true;
    const detail = detailOf(mesh);
    mesh.intersectsFrustum = (view) => {
      detail?.hide();
      restoreMain(mesh, state);
      state.secondary = undefined;
      if (!mesh.count) return false;
      if (!(view instanceof THREE.Frustum) || !sameInstances(mesh, state)) return true;
      const main = view.planes.every((p, i) => p.equals(frustum.planes[i]!));
      const river = state.terrain?.river;
      const count = main ? state.visible : (state.secondary = secondaryView(mesh, state, river?.apply(view) ?? view));
      const eye = main ? state.camera : river?.viewCamera;
      if (detail && eye && state.height && count) {
        detail.select(eye, main ? state.height : river?.pixelHeight ?? state.height, count);
        restoreMain(mesh, state);
        return false;
      }
      return count > 0;
    };
    mesh.onBeforeRender = (_renderer, _scene, eye) => {
      state.total = mesh.count;
      const limit = eye === state.camera ? state.visible : state.secondary;
      if (limit !== undefined) mesh.count = Math.min(limit, state.total);
    };
    mesh.onAfterRender = () => {
      mesh.count = state.total;
      restoreMain(mesh, state);
      state.secondary = undefined;
    };
  }
  restoreMain(mesh, batch);
  batch.camera = camera;
  batch.height = cover?.height;
  batch.terrain = cover?.terrain;
  // Door and window views have no cover, but still repack the same
  // instances. Keep their source edits visible to the owning sun cache.
  const cache = fixedShadow(mesh) ? cover?.depth ?? batch.depth : undefined;
  if (shadow && mesh.castShadow && !batch.caster) {
    batch.caster = sunCaster(mesh, cache);
    batch.depth = cache;
  }

  const unchanged = sameInstances(mesh, batch);
  // Sun frames have already checked every source before selecting strips.
  // A colour-only view may be the first to observe a change in between.
  if (cache) {
    const version = cutoutVersion(mesh);
    if (batch.cutoutVersion !== version || ((!shadow || !cover?.depth) &&
        !unchanged && !sameDepth(mesh, batch, cache))) cache.invalidate();
    batch.cutoutVersion = version;
  }
  const caster = shadow && (!cache || cache.trees.visible) && batch.caster;
  const reuse = unchanged && batch.revision === viewRevision;
  if (reuse && !caster) return;
  const lightView = shadow?.getFrustum();
  const tree = mesh.userData.treeBounds as THREE.Box3 | undefined;
  const box = (tree ?? mesh.userData.colorBounds) as THREE.Box3 | undefined;
  if (selected.length < mesh.count) selected = new Uint32Array(mesh.instanceMatrix.count);
  // Fern and shrub colour shaders can move in the wind. Their fixed
  // depth pass uses the original geometry, so its tighter box is safe
  // for the sun without changing the existing colour or mirror bounds.
  let shadowBox = tree;
  if (caster && !shadowBox && mesh.userData.fixedShadow) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    shadowBox = mesh.geometry.boundingBox!;
  }
  let visible = 0, shadows = 0;
  let shadowStart = Infinity, shadowEnd = 0;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
    bounds.radius += 0.42;
    if (caster && (!cache?.reusable || cache.reachesEdge(bounds, shadowBox, matrix))
        && lightView!.intersectsSphere(bounds) && (!shadowBox || boxVisible(shadowBox, lightView!))
        && (cache?.fullMap || !cover?.shadows || cover.shadows.intersects(bounds))) {
      // Moving sunlight changes the shadow map, but often the exact same
      // trees still cast into it. Compare to the last submitted transforms.
      const at = shadows++ * 16;
      for (let k = 0; k < 16; k++) {
        if (caster.instanceMatrix.array[at + k] === matrix.elements[k]) continue;
        matrix.toArray(caster.instanceMatrix.array, at);
        shadowStart = Math.min(shadowStart, at);
        shadowEnd = at + 16;
        break;
      }
    }
    if (reuse || !frustum.intersectsSphere(bounds) || (box && !boxVisible(box, frustum)) ||
        cover?.terrain?.hidesSphere(bounds, box, matrix)) continue;
    selected[visible++] = i;
  }
  if (caster) {
    caster.count = shadows;
    if (mesh.userData.fixedShadow && cache?.fullMap && !cache.reusable) {
      (batch.recorded ??= new RecordedCasters()).save(caster);
    }
    if (shadowEnd) {
      caster.instanceMatrix.addUpdateRange(shadowStart, shadowEnd - shadowStart);
      caster.instanceMatrix.needsUpdate = true;
    }
  }
  if (reuse) return;
  pack(mesh, 0, visible, unchanged);
  // A new main prefix or changed source order invalidates the reflection
  // even when Three supplies exactly the same reflected camera again.
  if (batch.reflected) batch.reflected.count = -1;
  batch.visible = visible;
  batch.secondary = undefined;
  batch.transforms = mesh.instanceMatrix;
  batch.version = mesh.instanceMatrix.version;
  batch.count = mesh.count;
  batch.geometry = mesh.geometry;
  batch.revision = viewRevision;
}

// These three groups store world transforms directly, without a parent offset.
export function frameScenery(
  camera: THREE.Camera,
  sun: THREE.DirectionalLight | undefined,
  cover: Occlusion | undefined,
  ...groups: (THREE.Group | undefined)[]
) {
  if (sun) {
    sun.shadow.camera.layers.enable(SUN_LAYER);
    sun.updateWorldMatrix(true, false);
    sun.target.updateWorldMatrix(true, false);
    sun.shadow.updateMatrices(sun);
    const depth = cover?.depth;
    if (depth && forestChanged(groups, depth)) depth.invalidate();
    depth?.prepare(sun);
  }
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const terrain = cover?.terrain;
  if (!viewRevision || !projection.equals(lastProjection) || lastTerrain !== terrain || terrainRevision !== (terrain?.revision ?? -1)) {
    lastProjection.copy(projection);
    lastTerrain = terrain;
    terrainRevision = terrain?.revision ?? -1;
    viewRevision++;
    frustum.setFromProjectionMatrix(projection);
  }
  for (const g of groups) {
    if (!g?.visible) continue;
    for (const child of g.children) {
      const mesh = child as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh) continue;
      const vertices = mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0;
      // Include clumps of small leaves and ground debris, not the four-
      // triangle distant tree cards, which are cheaper to clip in hardware.
      if (vertices >= 120) compact(mesh, camera, sun?.shadow, cover);
    }
  }
}
