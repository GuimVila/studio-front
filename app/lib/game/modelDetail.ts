import * as THREE from "three";

type Level = { offset: number; length: number; error: number };
type RecordEntry = { vertices: number; indices: number; levels: Level[] };
type Library = { table: Record<string, RecordEntry>; data: Uint16Array };

export function readDetail(data: ArrayBuffer): Library {
  const size = new DataView(data).getUint32(0, true);
  const table = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  return { table, data: new Uint16Array(data, 4 + size + size % 2) };
}

let pending: Promise<Library | undefined> | undefined;
export function modelLibrary() {
  // Start concurrently with the models. A missing or stale optional file
  // must leave the full resolution geometry usable.
  return pending ??= fetch("/game/models/detail-v1.bin")
    .then(r => r.ok ? r.arrayBuffer() : undefined)
    .then(buffer => buffer && readDetail(buffer)).catch(() => undefined);
}

const model = new THREE.Matrix4(), centre = new THREE.Vector3();
const batches = new WeakMap<THREE.InstancedMesh, ModelDetail>();
export const detailOf = (mesh: THREE.InstancedMesh) => batches.get(mesh);

export function bindDetail(mesh: THREE.InstancedMesh, name: string, library?: Library) {
  const record = library?.table[name], source = mesh.geometry;
  if (!library || !record?.levels.length || source.index?.count !== record.indices ||
      source.getAttribute("position").count !== record.vertices || mesh.instanceColor) return;
  const levels = [{ geometry: source, error: 0 }];
  for (const { offset, length, error } of record.levels) {
    if (!(error > 0) || !Number.isInteger(offset) || offset < 0 || !length || length % 3 ||
        offset + length > library.data.length) return;
    const indices = library.data.subarray(offset, offset + length);
    for (const i of indices) if (i >= record.vertices) return;
    const geometry = new THREE.BufferGeometry();
    for (const [key, value] of Object.entries(source.attributes)) geometry.setAttribute(key, value);
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.boundingSphere = source.boundingSphere;
    geometry.boundingBox = source.boundingBox;
    levels.push({ geometry, error });
  }
  batches.set(mesh, new ModelDetail(mesh, levels));
}

// The source still owns visibility, all transforms and the full-detail sun
// caster. Only split its colour prefix after culling, independently for each
// view. Children are plain draws, never part of the forest/shadow inventory.
export class ModelDetail {
  private readonly draws;
  private readonly source: THREE.InstancedMesh;
  constructor(source: THREE.InstancedMesh, levels: { geometry: THREE.BufferGeometry; error: number }[]) {
    this.source = source;
    if (!source.geometry.boundingSphere) source.geometry.computeBoundingSphere();
    this.draws = levels.map(({ geometry, error }) => {
      const draw = new THREE.InstancedMesh(geometry, source.material, source.instanceMatrix.count);
      draw.matrixAutoUpdate = draw.frustumCulled = draw.visible = false;
      draw.receiveShadow = source.receiveShadow;
      draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      source.add(draw);
      return { draw, error, changed: false };
    });
  }

  get smallest() { return this.draws[this.draws.length - 1]!.draw.geometry; }

  hide() {
    for (const item of this.draws) item.draw.visible = false;
  }

  select(camera: THREE.Camera, height: number, count: number) {
    const { source, draws } = this;
    const sphere = source.geometry.boundingSphere!, view = camera.matrixWorldInverse.elements;
    const focal = .5 * height * camera.projectionMatrix.elements[5]!;
    for (const item of draws) {
      item.draw.count = 0;
      item.changed = false;
    }
    for (let i = 0; i < count; i++) {
      source.getMatrixAt(i, model);
      centre.copy(sphere.center).applyMatrix4(model);
      const scale = model.getMaxScaleOnAxis();
      const depth = -(view[2]! * centre.x + view[6]! * centre.y + view[10]! * centre.z + view[14]!);
      // Use the nearest possible surface, not the pivot. Budget less than
      // one pixel of estimated geometric error, including on Retina screens.
      const distance = depth - scale * sphere.radius;
      let j = draws.length - 1;
      while (j > 0 && (distance < 9 || draws[j]!.error * scale * focal > .75 * distance)) j--;
      const item = draws[j]!, attr = item.draw.instanceMatrix, start = item.draw.count++ * 16;
      for (let k = 0; k < 16; k++) {
        if (attr.array[start+k] === model.elements[k]) continue;
        model.toArray(attr.array, start);
        item.changed = true;
        break;
      }
    }
    for (const {draw, changed} of draws) {
      draw.visible = draw.count > 0;
      if (!changed) continue;
      draw.instanceMatrix.clearUpdateRanges();
      draw.instanceMatrix.addUpdateRange(0, draw.count * 16);
      draw.instanceMatrix.needsUpdate = true;
    }
  }
}
