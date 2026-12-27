import * as THREE from "three";

// compileAsync prepares programs, but not the vertex buffers of scenery
// outside the first view. Three uploads mesh attributes before checking
// material.visible. Use a short, draw-free pass with the original geometry
// so normal rendering reuses those buffers without altering any draw ranges.
export function geometryWarmup(world: THREE.Group, mobile: boolean, ...scenery: THREE.Group[]) {
  const stage = new THREE.Scene(), eye = new THREE.Camera();
  const material = new THREE.MeshBasicMaterial({ visible: false });
  const empty = new THREE.BufferGeometry();
  const pool = Array.from({ length: mobile ? 5 : 12 }, () => new THREE.Mesh(empty, material));
  for (const mesh of pool) {
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    stage.add(mesh);
  }
  const seen = new WeakSet<THREE.BufferGeometry>();
  const buffers = new Set<THREE.InterleavedBuffer>();
  const pending: THREE.Object3D[] = [...scenery, world];
  const ground = world.children.find(child => child.name === "ground");
  const enqueue = ({ child }: { child: THREE.Object3D }) => pending.push(child);
  ground?.addEventListener("childadded", enqueue);
  const sphere = new THREE.Sphere();
  const origin = new THREE.Vector3(Infinity, 0, 0);
  const range = mobile ? 900 : 1750;
  let remaining = (mobile ? 6 : 20) * 1024 * 1024;
  let stopped = false;

  function dispose() {
    if (stopped) return;
    stopped = true;
    ground?.removeEventListener("childadded", enqueue);
    pending.length = 0;
    stage.clear();
    material.dispose();
    empty.dispose();
  }

  function step(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (stopped || renderer.getRenderTarget() || !world.visible) return;
    if (origin.distanceToSquared(camera.position) > 250 ** 2) {
      if (Number.isFinite(origin.x)) {
        pending.length = 0;
        pending.push(...scenery, world);
      }
      origin.copy(camera.position);
    }
    if (!pending.length) return;
    const end = performance.now() + .6;
    let used = 0, bytes = 0;
    while (pending.length && used < pool.length && performance.now() < end) {
      const obj = pending.pop()!;
      if (!obj.visible || (!obj.parent && obj !== world)) continue;
      for (const child of obj.children) pending.push(child);
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) continue;
      const geo = mesh.geometry;
      if (seen.has(geo) || !geo.attributes.position || (geo as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) continue;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      sphere.copy(geo.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      if (sphere.distanceToPoint(camera.position) > range) continue;
      let size = 0;
      // A shared terrain stream has four attribute views but costs one upload.
      for (const key in geo.attributes) {
        const attribute = geo.attributes[key]!;
        if (attribute instanceof THREE.InterleavedBufferAttribute) {
          if (buffers.has(attribute.data)) continue;
          buffers.add(attribute.data);
        }
        size += attribute.array.byteLength;
      }
      buffers.clear();
      // A single fine terrain tile can exceed a normal batch. Give it its
      // own frame. Streamed tiles release their buffers when they leave.
      const tile = obj.userData.kind === "ground" && !obj.userData.coarse;
      if (size > 1024 * 1024 || (!tile && size > remaining)) continue;
      if (used && bytes + size > (mobile ? 128 : 320) * 1024) {
        pending.push(obj);
        break;
      }
      pool[used++]!.geometry = geo;
      seen.add(geo);
      bytes += size;
      if (!tile) remaining -= size;
    }
    if (!used) return;
    for (let i = 0; i < pool.length; i++) pool[i]!.visible = i < used;
    const clear = renderer.autoClear, shadow = renderer.shadowMap.needsUpdate;
    try {
      renderer.autoClear = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.render(stage, eye);
    } finally {
      renderer.autoClear = clear;
      renderer.shadowMap.needsUpdate = shadow;
      for (let i = 0; i < used; i++) pool[i]!.geometry = empty;
    }
  }
  return { step, dispose };
}
