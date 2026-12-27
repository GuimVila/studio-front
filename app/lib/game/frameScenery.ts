import * as THREE from "three";
import type { ShadowFootprint } from "./shadowFootprint";
import type { FarmOcclusion } from "./farmOcclusion";

// The colour view, the sun and a reflection see different subsets. Keep the
// full array for reflection cameras and a compact prefix for the player.
const SUN_LAYER = 30;
const projection = new THREE.Matrix4(),
  matrix = new THREE.Matrix4();
const frustum = new THREE.Frustum(),
  bounds = new THREE.Sphere();
const spare = new Float32Array(16);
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

type View = { camera: THREE.Camera; visible: number; total: number; caster?: THREE.InstancedMesh };
const views = new WeakMap<THREE.InstancedMesh, View>();

// Three uses the shadow camera's layers when a non-default layer is
// enabled. Share geometry and materials, including alpha-tested cutouts.
// Only the transforms need a separate buffer for the light's view.
function sunCaster(mesh: THREE.InstancedMesh) {
  const caster = new THREE.InstancedMesh(mesh.geometry, mesh.material, mesh.instanceMatrix.count);
  caster.customDepthMaterial = mesh.customDepthMaterial;
  caster.castShadow = true;
  caster.frustumCulled = true;
  caster.intersectsFrustum = () => caster.count !== 0;
  caster.layers.set(SUN_LAYER);
  caster.matrixAutoUpdate = false;
  caster.count = 0;
  caster.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = false;
  mesh.add(caster);
  mesh.addEventListener("dispose", () => caster.dispose());
  return caster;
}

type Occlusion = { farm?: FarmOcclusion; shadows?: ShadowFootprint };

// A sphere around a tall tree covers a lot of empty sky and ground.
// Test the actual oriented box on borderline instances, without allocating
// world corners or axis-aligned boxes as the player turns.
function treeVisible(box: THREE.Box3, view: THREE.Frustum) {
  const e = matrix.elements;
  for (const plane of view.planes) {
    const { x, y, z } = plane.normal;
    const a = x*e[0] + y*e[1] + z*e[2];
    const b = x*e[4] + y*e[5] + z*e[6];
    const c = x*e[8] + y*e[9] + z*e[10];
    const offset = x*e[12] + y*e[13] + z*e[14] + plane.constant;
    if (offset + a*(a < 0 ? box.min.x : box.max.x) + b*(b < 0 ? box.min.y : box.max.y)
        + c*(c < 0 ? box.min.z : box.max.z) < -.02) return false;
  }
  return true;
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
    mesh.intersectsFrustum = () => mesh.count > 0;
    mesh.onBeforeRender = (_renderer, _scene, eye) => {
      state.total = mesh.count;
      if (eye === state.camera) mesh.count = Math.min(state.visible, state.total);
    };
    mesh.onAfterRender = () => {
      mesh.count = state.total;
    };
  }
  batch.camera = camera;
  if (shadow && mesh.castShadow && !batch.caster) batch.caster = sunCaster(mesh);
  const caster = shadow && batch.caster;
  const lightView = shadow?.getFrustum();
  const tree = mesh.userData.treeBounds as THREE.Box3 | undefined;
  let visible = 0, shadows = 0, changed = false;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
    bounds.radius += 0.42;
    if (caster && lightView!.intersectsSphere(bounds) && (!tree || treeVisible(tree, lightView!))
        && (!cover?.shadows || cover.shadows.intersects(bounds))) {
      caster.setMatrixAt(shadows++, matrix);
    }
    if (!frustum.intersectsSphere(bounds) || (tree && !treeVisible(tree, frustum)) || cover?.farm?.hidesSphere(bounds)) continue;
    if (i !== visible) {
      swap(mesh.instanceMatrix, i, visible);
      if (mesh.instanceColor) swap(mesh.instanceColor, i, visible);
      changed = true;
    }
    visible++;
  }
  batch.visible = visible;
  if (caster) {
    caster.count = shadows;
    if (shadows) upload(caster.instanceMatrix, shadows);
  }
  if (changed) {
    upload(mesh.instanceMatrix, mesh.count);
    if (mesh.instanceColor) upload(mesh.instanceColor, mesh.count);
  }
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
  }
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projection);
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
