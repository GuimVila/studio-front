// Keeping the game smooth: static scenery is merged into a few meshes, the terrain is cut into chunks so that
// what is behind you isn't drawn, and a governor lowers the quality when the device can't keep up.
import * as THREE from "three";

const NEVER_MERGE = new Set(["orb", "note"]);

/** Two materials that draw the same: each house makes its own copies of the same few. */
function signature(m: THREE.Material): string {
  const s = m as THREE.MeshPhysicalMaterial;
  if (Object.prototype.hasOwnProperty.call(m, "onBeforeCompile") || s.map || s.normalMap || s.alphaMap || s.emissiveMap) return m.uuid;
  return [m.type, s.color?.getHexString(), s.roughness, s.metalness, s.clearcoat, s.flatShading, s.emissive?.getHexString(), s.emissiveIntensity, m.side, m.transparent, m.opacity, m.vertexColors].join("|");
}

export function mergeGeometries(parts: { geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const { geo } of parts) { const c = geo.attributes.position!.count; nv += c; ni += geo.index ? geo.index.count : c; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  // WebGL2 reserves index 0xffff for primitive restart. Use the same
  // triangles with half-width indices wherever every vertex fits.
  const idx = nv <= 65535 ? new Uint16Array(ni) : new Uint32Array(ni);
  const nm = new THREE.Matrix3();
  let o = 0, k = 0;
  for (const { geo, matrix } of parts) {
    const p = geo.attributes.position!, n = geo.attributes.normal, t = geo.attributes.uv;
    const m = matrix.elements, q = nm.getNormalMatrix(matrix).elements;
    for (let i = 0, j = o * 3; i < p.count; i++, j += 3) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      pos[j] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
      pos[j + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
      pos[j + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
      if (n) {
        const a = n.getX(i), b = n.getY(i), c = n.getZ(i);
        const d = q[0]! * a + q[3]! * b + q[6]! * c, e = q[1]! * a + q[4]! * b + q[7]! * c, f = q[2]! * a + q[5]! * b + q[8]! * c;
        const l = Math.sqrt(d * d + e * e + f * f) || 1;
        nor[j] = d / l; nor[j + 1] = e / l; nor[j + 2] = f / l;
      }
      if (t) { uv[(o + i) * 2] = t.getX(i); uv[(o + i) * 2 + 1] = t.getY(i); }
    }
    const mirrored = matrix.determinant() < 0, count = geo.index ? geo.index.count : p.count;
    const at = (i: number) => o + (geo.index ? geo.index.getX(i) : i);
    for (let i = 0; i < count; i += 3) {
      idx[k++] = at(i); idx[k++] = at(mirrored ? i + 2 : i + 1); idx[k++] = at(mirrored ? i + 1 : i + 2);
    }
    o += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

const mergeable = (o: THREE.Object3D): o is THREE.Mesh => {
  const m = o as THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
  return !!m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !Array.isArray(m.material) && m.visible
    && (m.material as THREE.Material).visible && !(m.material as THREE.Material).vertexColors && !m.geometry.morphAttributes.position
    && !NEVER_MERGE.has(m.name) && m.userData.kind !== "ground" && m.userData.kind !== "water" && !m.userData.chunk && m.children.length === 0;
};

/** Merges everything that never moves in `root` into one mesh per material and per square of `cell` metres. */
export function mergeStatic(root: THREE.Object3D, cell = 130, sharedOwner?: THREE.Object3D) {
  const merged: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert();
  const bins = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; parts: { geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]; from: THREE.Mesh[] }>();
  const visit = (o: THREE.Object3D) => {
    if (NEVER_MERGE.has(o.name) || !o.visible) return;
    if (o !== root && o.name === "blades" && o instanceof THREE.Group) {
      // The windmill rotates as one rigid unit. Batch its timber and
      // canvas in the hub's local space, never into the landscape or
      // the list of static shadow casters returned to the caller.
      mergeStatic(o, Infinity, sharedOwner);
      return;
    }
    if (mergeable(o)) {
      const material = o.material as THREE.Material, e = o.matrixWorld.elements;
      const key = [signature(material), o.castShadow, o.receiveShadow, Math.floor(e[12]! / cell), Math.floor(e[14]! / cell)].join("#");
      let b = bins.get(key);
      if (!b) bins.set(key, (b = { material, cast: o.castShadow, receive: o.receiveShadow, parts: [], from: [] }));
      b.parts.push({ geo: o.geometry, matrix: back.clone().multiply(o.matrixWorld) });
      b.from.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  for (const b of bins.values()) {
    if (b.parts.length < 2) continue;
    const mesh = new THREE.Mesh(mergeGeometries(b.parts), b.material);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
    mesh.matrixAutoUpdate = false;
    for (const m of b.from) {
      m.removeFromParent();
      if (!sharedOwner) m.geometry.dispose();
    }
    sharedOwner?.addEventListener("removed", () => mesh.geometry.dispose());
    root.add(mesh);
    merged.push(mesh);
  }
  return merged;
}

/** Cuts a grid terrain into square chunks that share its vertices, so only the ones in view are drawn. */
export function chunkTerrain(ground: THREE.Mesh, n = 10): void {
  const geo = ground.geometry, index = geo.index, parent = ground.parent;
  if (!index || !parent) return;
  const pos = geo.attributes.position!;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  const lists: number[][] = Array.from({ length: n * n }, () => []);
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const ix = Math.min(n - 1, Math.floor(((pos.getX(a) - min.x) / (max.x - min.x)) * n));
    const iz = Math.min(n - 1, Math.floor(((pos.getZ(a) - min.z) / (max.z - min.z)) * n));
    lists[iz * n + ix]!.push(a, b, c);
  }
  const v = new THREE.Vector3();
  for (const list of lists) {
    if (!list.length) continue;
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geo.attributes)) g.setAttribute(name, attribute);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1));
    const box = new THREE.Box3();
    for (const i of list) box.expandByPoint(v.fromBufferAttribute(pos, i));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, ground.material);
    m.receiveShadow = ground.receiveShadow;
    m.userData.chunk = true;
    m.matrixAutoUpdate = false;
    parent.add(m);
  }
  // the whole one stays, undrawn: other code reads its vertices
  ground.visible = false;
}

export type Quality = { pixels: number; samples: number; bloom: boolean; grass: number; shadow: number; shadowEvery: number; trees: number };
// The picture never goes below one pixel per point nor loses its antialiasing: a slow device saves on shadows,
// on how far trees are drawn and on some grass, never on sharpness.
export const QUALITIES: Quality[] = [
  { pixels: 1.5, samples: 4, bloom: true, grass: 0.7, shadow: 2048, shadowEvery: 2, trees: 70 },
  { pixels: 1.2, samples: 4, bloom: true, grass: 0.55, shadow: 2048, shadowEvery: 2, trees: 55 },
  { pixels: 1, samples: 4, bloom: false, grass: 0.45, shadow: 1024, shadowEvery: 3, trees: 42 },
  { pixels: 1, samples: 2, bloom: false, grass: 0.35, shadow: 1024, shadowEvery: 5, trees: 30 },
  { pixels: 1, samples: 2, bloom: false, grass: 0.28, shadow: 512, shadowEvery: 8, trees: 22 },
];

/** Watches the frame time and asks for a lower level when the game doesn't run smoothly. It can go back up once. */
export function createGovernor(start: number, apply: (level: number) => void) {
  let level = start, frames: number[] = [], slow = 0, smoothSince = 0, retries = 1, quiet = performance.now() + 4000;
  apply(level);
  return {
    level: () => level,
    set(next: number) { level = next; frames = []; slow = 0; quiet = performance.now() + 2500; apply(level); },
    frame(now: number, ms: number) {
      if (now < quiet || ms > 1000) return; // just after a change, or coming back from another tab
      frames.push(ms);
      if (frames.length < 45) return;
      const median = frames.sort((a, b) => a - b)[frames.length >> 1]!;
      frames = [];
      if (median > 24) { slow++; smoothSince = 0; } else { slow = 0; smoothSince ||= now; }
      // very slow: go straight down; a little slow: make sure first
      if ((slow >= 2 || median > 45) && level < QUALITIES.length - 1) {
        if (import.meta.dev) console.info("[governor] down from", level, "median", Math.round(median), "ms at", Math.round(now / 1000), "s");
        level += median > 60 && level < QUALITIES.length - 2 ? 2 : 1;
        slow = 0; quiet = now + 2500; apply(level);
      } else if (smoothSince && now - smoothSince > 40000 && level > 0 && retries > 0) {
        retries--; level--; smoothSince = 0; quiet = now + 2500; apply(level);
      }
    },
  };
}
