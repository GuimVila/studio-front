// Scanned rocks from Poly Haven (CC0) for the realistic style. The nearest ones are drawn with the
// full model (instanced); far ones aren't needed: loose rocks are small and can't be seen from afar.
import * as THREE from "three";
import { boundScenery } from "./frameScenery";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { surfaceHeight } from "./world3d";
import { fixedDielectric } from "./surfacePbr";

const MODELS = ["rock_moss_set_01", "rock_moss_set_02"];
const VISIBLE_RADIUS = 140;

export type RealRocks = { group: THREE.Group; update: (x: number, z: number) => void; treeStump: () => THREE.Object3D | null };

type Variant = { geo: THREE.BufferGeometry; mat: THREE.Material; size: number; im: THREE.InstancedMesh };

export async function createRealRocks(rocks: [number, number, number][]): Promise<RealRocks> {
  const loader = new GLTFLoader();
  const group = new THREE.Group();
  const [sets, stumpG] = await Promise.all([
    Promise.all(MODELS.map((m) => loader.loadAsync(`/game/models/${m}/${m}.gltf`))),
    loader.loadAsync("/game/models/tree_stump_01/tree_stump_01.gltf"),
  ]);
  const variants: Variant[] = [];
  for (const g of sets) {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // each game piece is a different rock: we centre it at the origin, with its base on the ground
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      const size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      const im = new THREE.InstancedMesh(geo, m.material as THREE.Material, rocks.length);
      fixedDielectric(m.material as THREE.Material);
      im.count = 0;
      im.castShadow = im.receiveShadow = true;
      im.userData.fixedShadow = true;
      boundScenery(im);
      im.frustumCulled = false;
      group.add(im);
      variants.push({ geo, mat: m.material as THREE.Material, size, im });
    });
  }
  // each rock in the world always has the same variant and the same rotation
  const assignment = rocks.map(([x, z, r], i) => {
    const v = (i * 7 + Math.floor(Math.abs(x * 13 + z * 7))) % variants.length;
    const turn = ((i * 2.399) % (Math.PI * 2));
    const scl = (r * 2.1) / variants[v]!.size;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, surfaceHeight(x, z) - r * 0.25, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
      new THREE.Vector3(scl, scl, scl),
    );
    return { v, m, x, z };
  });
  let ux = Infinity, uz = Infinity;
  function update(x: number, z: number) {
    if (Math.hypot(x - ux, z - uz) < 8) return;
    ux = x; uz = z;
    const n = variants.map(() => 0);
    for (const a of assignment) {
      if (Math.abs(a.x - x) > VISIBLE_RADIUS || Math.abs(a.z - z) > VISIBLE_RADIUS) continue;
      const v = variants[a.v]!;
      v.im.setMatrixAt(n[a.v]!++, a.m);
    }
    variants.forEach((v, i) => { v.im.count = n[i]!; v.im.instanceMatrix.needsUpdate = true; });
  }
  // real stump for chopped trees
  const stumpBase = stumpG.scene;
  stumpBase.updateMatrixWorld(true);
  const bs = new THREE.Box3().setFromObject(stumpBase);
  const scS = 0.9 / Math.max(bs.max.x - bs.min.x, bs.max.z - bs.min.z);
  function treeStump() {
    const s = stumpBase.clone();
    s.scale.setScalar(scS);
    s.position.y = -bs.min.y * scS;
    const g = new THREE.Group();
    g.add(s);
    g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    return g;
  }
  return { group, update, treeStump };
}
