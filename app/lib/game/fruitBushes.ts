import * as THREE from "three";
import { mergeGeometries } from "./performance";
import { growCanes, type FruitKind } from "./berryCanes";

const models: Partial<Record<FruitKind, ReturnType<typeof growCanes>>> = {};

export function prepareFruitBushes() {
  models.strawberryTree ??= growCanes("strawberryTree");
  models.blackberry ??= growCanes("blackberry");
  models.strawberry ??= growCanes("strawberry");
}

// --- fruit ---------------------------------------------------------------------------
// The origin of each berry is its point of attachment, even at a
// different size or ripeness. Per-instance color keeps one draw per crop.
const arbutusMat = new THREE.MeshStandardMaterial({ roughness: 0.57, vertexColors: true });
const blackberryMat = new THREE.MeshStandardMaterial({ roughness: 0.31 });
const strawberryMat = new THREE.MeshStandardMaterial({ roughness: 0.42, vertexColors: true });

function tint(geo: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color),
    attr = geo.attributes.position!;
  const rgb = new THREE.BufferAttribute(new Float32Array(attr.count * 3), 3);
  for (let i = 0; i < attr.count; i++) rgb.setXYZ(i, c.r, c.g, c.b);
  geo.setAttribute("color", rgb);
  return geo;
}

const arbutusGeo = (() => {
  const g = tint(new THREE.SphereGeometry(0.034, 14, 10), 0xffffff);
  const p = g.attributes.position!,
    rgb = g.attributes.color!,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    // Match up the seam and the two poles.
    const row = Math.floor(i / 15),
      column = i % 15;
    const raised = row > 0 && row < 10 && (column + row) % 2 === 0;
    v.fromBufferAttribute(p, i).multiplyScalar(raised ? 1.095 : 1);
    p.setXYZ(i, v.x, v.y - 0.032, v.z);
    if (!raised) rgb.setXYZ(i, 0.75, 0.54, 0.45);
  }
  g.computeVertexNormals();
  return g;
})();

// These small parts have the same shape and placement on every fruit.
// Bake only local offsets here. The bush supplies each fruit's final pose.
function repeatPart(part: THREE.BufferGeometry, n: number, offset: (index: number) => THREE.Matrix4) {
  const shape = mergeGeometries(Array.from({ length: n }, (_, i) => ({ geo: part, matrix: offset(i) })));
  part.dispose();
  return shape;
}
const blackberryGeo = repeatPart(new THREE.SphereGeometry(0.011, 6, 4), 19, (k) => {
  const y = (k / 18) * 2 - 1,
    r = Math.sqrt(1 - y * y),
    a = k * 2.399;
  return new THREE.Matrix4().makeTranslation(Math.cos(a) * r * 0.019, y * 0.024 - 0.031, Math.sin(a) * r * 0.019);
});
const strawberryGeo = (() => {
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 9; k++) {
    const t = k / 9;
    pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * 0.022 * (1 - 0.45 * t), -t * 0.05));
  }
  return new THREE.LatheGeometry(pts.reverse(), 12);
})();
const seeds = repeatPart(new THREE.SphereGeometry(0.0013, 4, 2), 20, (k) => {
  const t = 0.15 + (k / 20) * 0.7,
    a = k * 2.399;
  const r = Math.sin(t * Math.PI) * 0.022 * (1 - 0.45 * t);
  return new THREE.Matrix4().makeTranslation(Math.cos(a) * r, -t * 0.05, Math.sin(a) * r);
});
// Five curved sepals hug the shoulder of each strawberry.
const sepal = new THREE.BufferGeometry();
sepal.setAttribute(
  "position",
  new THREE.Float32BufferAttribute(
    [0, 0.002, 0, -0.006, -0.004, 0.012, 0, -0.002, 0.013, 0.006, -0.004, 0.012, 0, -0.014, 0.02],
    3,
  ),
);
sepal.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
sepal.computeVertexNormals();
const cap = repeatPart(sepal, 5, (i) => new THREE.Matrix4().makeRotationY(i * Math.PI * 0.4));
const wildGeo = (() => {
  const parts = [tint(strawberryGeo, 0xcc1723), tint(seeds, 0xf3c979), tint(cap, 0x52792b)];
  const geo = mergeGeometries(parts.map((geo) => ({ geo, matrix: new THREE.Matrix4() })));
  const colors = new Float32Array(geo.attributes.position!.count * 3);
  let offset = 0;
  for (const part of parts) {
    colors.set(part.attributes.color!.array, offset);
    offset += part.attributes.color!.array.length;
    part.dispose();
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
})();

// Beyond 20 m these 5–7 cm fruit only span a few pixels. Preserve every
// stalk, silhouette, tint and shadow, omitting only the individual seeds,
// drupelets and bumps. Both versions hang from the same origin.
const crops = {
  strawberryTree: {
    shape: arbutusGeo,
    distant: tint(new THREE.IcosahedronGeometry(0.035).translate(0, -0.032, 0), 0xecc0b0),
    mat: arbutusMat,
    colors: [0xd3301a, 0xe0661d, 0xc21d1b, 0xe8892a, 0xb8191a],
  },
  blackberry: {
    shape: blackberryGeo,
    distant: new THREE.IcosahedronGeometry(0.031).scale(1, 1.18, 1).translate(0, -0.031, 0),
    mat: blackberryMat,
    colors: [0x691b30, 0x211425, 0x25122a, 0x150b18],
  },
  strawberry: {
    shape: wildGeo,
    distant: tint(new THREE.IcosahedronGeometry(0.02).scale(0.92, 1.25, 0.92).translate(0, -0.025, 0), 0xcc1723),
    mat: strawberryMat,
    colors: [0xffe6be, 0xffffff, 0xefbbc8],
  },
};
const clusters = new WeakMap<THREE.Object3D, THREE.InstancedMesh>();

// Winter starts can have no arbutus in the initial patch. Prepare the real
// leaf, stem and fruit materials without creating a collectible or consuming
// the random choices used for its pose and crop. The stage is never drawn.
export function fruitBushWarmup() {
  prepareFruitBushes();
  const stage = new THREE.Group();
  const maps = new Set<THREE.Texture>();
  const samples = (Object.keys(crops) as FruitKind[]).map(kind => {
    const canes = models[kind]!.proto.clone();
    canes.traverse(o => {
      if (o instanceof THREE.Mesh && o.material.map) maps.add(o.material.map);
    });
    const { shape, mat } = crops[kind];
    const sample = new THREE.InstancedMesh(shape, mat, 1);
    // USE_INSTANCING_COLOR changes the linked program.
    sample.setColorAt(0, new THREE.Color(0xffffff));
    stage.add(canes, sample);
    return sample;
  });
  return { stage, maps, dispose() {
    // All geometry and materials belong to the shared crop library.
    for (const sample of samples) sample.dispose();
    stage.clear();
  } };
}

export function fruitBush(kind: FruitKind) {
  const model = (models[kind] ??= growCanes(kind));
  const g = new THREE.Group();
  const bush = model.proto.clone();
  bush.rotation.y = Math.random() * Math.PI * 2;
  bush.scale.setScalar(0.85 + Math.random() * 0.3);
  const { shape, mat, colors } = crops[kind];
  const fruit = new THREE.InstancedMesh(shape, mat, model.spots.length);
  fruit.rotation.copy(bush.rotation);
  fruit.scale.copy(bush.scale);
  const pose = new THREE.Matrix4(),
    color = new THREE.Color();
  model.spots.forEach((spot, i) => {
    const size = 0.78 + Math.random() * 0.34;
    pose.makeRotationY(Math.random() * Math.PI * 2).scale(new THREE.Vector3(size, size, size));
    fruit.setMatrixAt(i, pose.setPosition(spot));
    fruit.setColorAt(i, color.setHex(colors[Math.floor(Math.random() * colors.length)]!));
  });
  fruit.castShadow = fruit.receiveShadow = true;
  g.add(bush, fruit);
  clusters.set(g, fruit);
  g.addEventListener("removed", () => fruit.dispose());
  return g;
}

export function fruitDetail(root: THREE.Object3D, kind: FruitKind, distance: number) {
  const mesh = clusters.get(root);
  if (!mesh?.visible) return;
  const crop = crops[kind];
  if (distance > 22) mesh.geometry = crop.distant;
  if (distance < 19) mesh.geometry = crop.shape;
}

// Leave the canes rooted. Only the picked fruit travels to the bag.
export function harvestBush(root: THREE.Object3D) {
  const fruit = clusters.get(root);
  if (!fruit?.visible) return;
  const pose = new THREE.Matrix4();
  fruit.getMatrixAt(0, pose);
  fruit.updateWorldMatrix(true, false);
  pose.premultiply(fruit.matrixWorld);
  const color = new THREE.Color();
  fruit.getColorAt(0, color);
  const mat = (fruit.material as THREE.MeshStandardMaterial).clone();
  mat.color.copy(color);
  const berry = new THREE.Mesh(fruit.geometry, mat);
  berry.position.setFromMatrixPosition(pose);
  berry.addEventListener("removed", () => mat.dispose());
  fruit.visible = false;
  return berry;
}

// The picked berry in flight shares the wild berries' seed and calyx detail.
export function looseStrawberry() {
  return new THREE.Mesh(crops.strawberry.shape,crops.strawberry.mat);
}
