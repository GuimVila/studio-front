// Scanned rocks from Poly Haven (CC0) for the realistic style. The nearest ones are drawn with the
// full model (instanced); far ones aren't needed: loose rocks are small and can't be seen from afar.
import * as THREE from "three";
import { bindDetail, modelLibrary } from "./modelDetail";
import { spatialIndex } from "./spatial";
import { boundScenery } from "./frameScenery";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { surfaceHeight, riverCourses, builtNear, pathDistance, type RockSite } from "./world3d";
import { riverShingle, stoneWeather } from "./riverShingle";
import { fixedDielectric } from "./surfacePbr";

const MODELS = ["rock_moss_set_01", "rock_moss_set_02"];
const VISIBLE_RADIUS = 140;

export type RealRocks = { group: THREE.Group; update: (x: number, z: number) => void; treeStump: () => THREE.Object3D | null };

type Variant = { size: number; im: THREE.InstancedMesh };

export async function createRealRocks(rocks: RockSite[]): Promise<RealRocks> {
  const loader = new GLTFLoader();
  const group = new THREE.Group();
  const [sets, stumpG, library] = await Promise.all([
    Promise.all(MODELS.map((m) => loader.loadAsync(`/game/models/${m}/${m}.gltf`))),
    loader.loadAsync("/game/models/tree_stump_01/tree_stump_01.gltf"),
    modelLibrary(),
  ]);
  const variants: Variant[] = [];
  const scans: THREE.Mesh[] = [];
  const materials = new Set<THREE.Material>();
  for (const g of sets) {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) scans.push(m);
    });
  }
  // An instance can only belong to one scan. Allocate its transform
  // once per level, not once for every other rock in the valley.
  const capacities = scans.map(() => 0);
  const choices = rocks.map(([x, z, , seed]) => {
    const v = (seed * 7 + Math.floor(Math.abs(x * 13 + z * 7))) % scans.length;
    capacities[v]!++;
    return v;
  });
  for (const [index, m] of scans.entries()) {
    // each game piece is a different rock: we centre it at the origin, with its base on the ground
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    const size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    const im = new THREE.InstancedMesh(geo, m.material as THREE.Material, Math.max(1, capacities[index]!));
    const material = m.material as THREE.Material;
    if (!materials.has(material)) {
      fixedDielectric(material);
      stoneWeather(material);
      materials.add(material);
    }
    im.count = 0;
    im.castShadow = im.receiveShadow = true;
    im.userData.fixedShadow = true;
    boundScenery(im);
    im.frustumCulled = false;
    bindDetail(im, m.name, library);
    group.add(im);
    variants.push({ size, im });
  }
  const bars = riverShingle(group, variants, riverCourses(), surfaceHeight,
    (x, z) => builtNear(x, z) || pathDistance(x, z) < 2);
  // each rock in the world always has the same variant and the same rotation
  const assignment = rocks.map(([x, z, r, seed, y], i) => {
    const v = choices[i]!;
    const turn = ((seed * 2.399) % (Math.PI * 2));
    const scl = (r * 2.1) / variants[v]!.size;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y - r * 0.25, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
      new THREE.Vector3(scl, scl, scl),
    );
    return { v, m, x, z };
  });
  const locations = spatialIndex(rocks.length, i => rocks[i]![0], i => rocks[i]![1], 64);
  let ux = Infinity, uz = Infinity;
  function update(x: number, z: number) {
    if (Math.hypot(x - ux, z - uz) < 8) return;
    ux = x; uz = z;
    bars(x, z);
    const n = variants.map(() => 0);
    locations.near(x, z, VISIBLE_RADIUS, i => {
      const a = assignment[i]!;
      if (Math.abs(a.x - x) > VISIBLE_RADIUS || Math.abs(a.z - z) > VISIBLE_RADIUS) return;
      const v = variants[a.v]!;
      v.im.setMatrixAt(n[a.v]!++, a.m);
    });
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
