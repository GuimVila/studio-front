// Fruit bushes with real leaves: EZ-Tree (MIT, Daniel Greenheck) bush presets, the same leaf
// textures as the trees, with fruit hung on the outside of the foliage.
// Strawberry tree: a dense, dark, glossy shrub with round, rough red and orange fruit.
// Bramble: a low, tangled bush with blackberries made of little drupelets.
// Wild strawberry: a small rosette of leaves on the ground with small red fruit.
import * as THREE from "three";
import { mergeGeometries, mergeStatic } from "./performance";
import { lightPlant, roundCrown } from "./plantLight";

export type FruitKind = "strawberryTree" | "blackberry" | "strawberry";
type Model = { proto: THREE.Object3D; spots: THREE.Vector3[] };
const models: Partial<Record<FruitKind, Model>> = {};
let preparing: Promise<void> | null = null;

const HEIGHT: Record<FruitKind, number> = { strawberryTree: 1.3, blackberry: 0.75, strawberry: 0.16 };

export function fruitBushesReady() {
  return !!models.strawberryTree;
}

export function prepareFruitBushes(): Promise<void> {
  if (preparing) return preparing;
  preparing = (async () => {
    const { Tree } = await import("@dgreenheck/ez-tree");
    const make = (kind: FruitKind) => {
      const t = new Tree();
      t.loadPreset(kind === "strawberryTree" ? "Bush 3" : kind === "blackberry" ? "Bush 1" : "Bush 2");
      const o = t.options as any;
      o.seed = kind === "strawberryTree" ? 7123 : kind === "blackberry" ? 2207 : 515;
      if (kind === "strawberryTree") { o.leaves.type = "oak"; o.leaves.tint = 0x6f8a58; o.leaves.count = Math.round(o.leaves.count * 1.6); }
      else if (kind === "blackberry") { o.leaves.type = "ash"; o.leaves.tint = 0x86a067; o.leaves.count = Math.round(o.leaves.count * 1.8); o.branch.force.strength = -0.06; }
      o.bark.tint = 0x8a7a6a;
      t.generate();
      roundCrown(t.leavesMesh.geometry);
      lightPlant(t.leavesMesh.material as THREE.MeshPhongMaterial, { leaf: true, grey: 0.35 });
      lightPlant(t.branchesMesh.material as THREE.MeshPhongMaterial, { grey: 0.25 });
      // the wind shader needs a time; a still bush is fine for a pickup
      const box = new THREE.Box3().setFromObject(t);
      const h = box.max.y - box.min.y, w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      const s = HEIGHT[kind] / h;
      const sw = kind === "blackberry" ? 1.5 / w : s; // brambles spread wide and low
      const proto = new THREE.Group();
      t.position.set(-(box.min.x + box.max.x) / 2 * sw, -box.min.y * s, -(box.min.z + box.max.z) / 2 * sw);
      t.scale.set(sw, s, sw);
      // Tree.clone() first creates two empty meshes in the Tree constructor,
      // then appends the two generated ones. Clone a plain, static group instead.
      const bush = new THREE.Group().copy(t, false);
      bush.add(...t.children.slice());
      proto.add(bush);
      proto.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      // fruit hangs on the outer part of the foliage: sample leaf positions far from the centre
      proto.updateMatrixWorld(true);
      const leaves = t.leavesMesh;
      const pos = leaves.geometry.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3(), all: THREE.Vector3[] = [];
      for (let i = 0; i < pos.count; i += 4) { v.fromBufferAttribute(pos, i).applyMatrix4(leaves.matrixWorld); all.push(v.clone()); }
      const cy = kind === "strawberry" ? 0 : HEIGHT[kind] * 0.5;
      all.sort((a, b) => Math.hypot(b.x, b.y - cy, b.z) - Math.hypot(a.x, a.y - cy, a.z));
      const spots = all.slice(0, Math.max(12, Math.floor(all.length * 0.35))).filter((p) => kind === "strawberry" || p.y > HEIGHT[kind] * 0.2);
      models[kind] = { proto, spots };
    };
    make("strawberryTree"); make("blackberry");
    models.strawberry = strawberryPlant();
  })();
  return preparing;
}

// --- wild strawberry: a rosette of three-leaflet leaves, close to the ground ----------------
function leafletTexture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 128;
  const x = c.getContext("2d")!;
  x.translate(64, 120);
  x.beginPath(); // oval leaflet with a toothed edge
  for (let k = 0; k <= 60; k++) {
    const t = (k / 60) * Math.PI * 2;
    const tooth = 1 + 0.07 * Math.abs(Math.sin(t * 11));
    const px = Math.sin(t) * 40 * tooth, py = -(1 - Math.cos(t)) * 56 * tooth;
    if (k === 0) x.moveTo(px, py); else x.lineTo(px, py);
  }
  const g = x.createLinearGradient(0, 0, 0, -112);
  g.addColorStop(0, "#3a5a22"); g.addColorStop(1, "#557a30");
  x.fillStyle = g; x.fill();
  x.strokeStyle = "rgba(200,230,150,0.55)"; x.lineWidth = 2; // midrib and veins
  x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -106); x.stroke();
  x.lineWidth = 1.2;
  for (let k = 1; k < 8; k++) { const y = -k * 13; x.beginPath(); x.moveTo(0, y); x.lineTo(-30, y - 14); x.moveTo(0, y); x.lineTo(30, y - 14); x.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function strawberryPlant(): Model {
  const proto = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ map: leafletTexture(), alphaTest: 0.25, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7 });
  const stalkMat = new THREE.MeshStandardMaterial({ color: "#6d7f3a", roughness: 0.8 });
  const leaflet = new THREE.PlaneGeometry(0.06, 0.06).translate(0, 0.03, 0);
  const spots: THREE.Vector3[] = [];
  for (let k = 0; k < 9; k++) {
    const a = k * 2.399, lean = 0.75 + (k % 3) * 0.2, len = 0.08 + (k % 4) * 0.02;
    const leaf = new THREE.Group();
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.003, len, 4).translate(0, len / 2, 0), stalkMat);
    leaf.add(stalk);
    // the leaf lies almost flat, cupped a little; its three leaflets fan out in that plane
    const blade = new THREE.Group();
    blade.position.y = len;
    blade.rotation.x = Math.PI / 2 - lean - 0.25;
    for (let j = 0; j < 3; j++) {
      const l = new THREE.Mesh(leaflet, leafMat);
      l.rotation.z = (j - 1) * 0.85;
      blade.add(l);
    }
    leaf.add(blade);
    leaf.rotation.set(lean, a, 0, "YXZ");
    proto.add(leaf);
    spots.push(new THREE.Vector3(Math.sin(a) * 0.09, 0.03, Math.cos(a) * 0.09));
  }
  proto.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  // All nine stalks and 27 leaflets stay fixed relative to the rosette.
  // Bake them once before cloning, retaining both original materials.
  mergeStatic(proto, Infinity);
  for (const leaf of proto.children.slice()) if (leaf instanceof THREE.Group) proto.remove(leaf);
  return { proto, spots };
}

// --- fruit ---------------------------------------------------------------------------
const fruitMats: Record<string, THREE.Material> = {};
function mat(color: string, rough: number, coat = 0) {
  const k = color + rough + coat;
  return (fruitMats[k] ||= new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: coat, clearcoatRoughness: 0.25 }));
}
let arbutusGeo: THREE.BufferGeometry | null = null;
function arbutus() {
  // round fruit covered in little bumps
  if (arbutusGeo) return arbutusGeo;
  const g = new THREE.IcosahedronGeometry(0.036, 3);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const bump = 1 + 0.09 * Math.max(0, Math.sin(n.x * 31) * Math.sin(n.y * 29) * Math.sin(n.z * 33));
    p.setXYZ(i, v.x * bump, v.y * bump, v.z * bump);
  }
  g.computeVertexNormals();
  return (arbutusGeo = g);
}
// These small parts have the same shape and placement on every fruit.
// Bake only local offsets here. The bush supplies each fruit's final pose.
function repeatPart(part: THREE.BufferGeometry, n: number, offset: (index: number) => THREE.Matrix4) {
  const shape = mergeGeometries(Array.from({ length: n }, (_, i) => ({ geo: part, matrix: offset(i) })));
  part.dispose();
  return shape;
}
const blackberryGeo = repeatPart(new THREE.SphereGeometry(0.011, 8, 6), 16, k => {
  const y = (k / 15) * 2 - 1, r = Math.sqrt(1 - y * y), a = k * 2.399;
  return new THREE.Matrix4().makeTranslation(Math.cos(a) * r * 0.019, y * 0.025, Math.sin(a) * r * 0.019);
});
const strawberryGeo = (() => {
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * 0.022 * (1 - 0.45 * t), -t * 0.05)); }
  return new THREE.LatheGeometry(pts, 14);
})();
const seeds = repeatPart(new THREE.SphereGeometry(0.0017, 4, 3), 18, k => {
  const t = 0.15 + (k / 18) * 0.7, a = k * 2.399;
  const r = Math.sin(t * Math.PI) * 0.022 * (1 - 0.45 * t);
  return new THREE.Matrix4().makeTranslation(Math.cos(a) * r, -t * 0.05, Math.sin(a) * r);
});
const cap = new THREE.ConeGeometry(0.02, 0.01, 5).translate(0, 0.004, 0);

export function fruitBush(kind: FruitKind): THREE.Object3D | null {
  const md = models[kind];
  if (!md) return null;
  const g = new THREE.Group();
  const bush = md.proto.clone();
  bush.rotation.y = Math.random() * Math.PI * 2;
  bush.scale.setScalar(0.85 + Math.random() * 0.3);
  g.add(bush);
  bush.updateMatrix();
  const n = kind === "strawberry" ? 6 : kind === "blackberry" ? 22 : 18;
  const cluster = new THREE.Group();
  const colours = ["#d3301a", "#e0661d", "#c21d1b", "#e8892a", "#b8191a"]; // strawberry tree fruit ripens from yellow to deep red
  // One draw per finish, as before, but share the detailed geometry
  // across bushes. Only the small array of local poses belongs to this one.
  const parts = new Map<THREE.Material, { geometry: THREE.BufferGeometry; poses: THREE.Matrix4[] }>();
  const add = (geometry: THREE.BufferGeometry, surface: THREE.Material, pose: THREE.Matrix4) => {
    let batch = parts.get(surface);
    if (!batch) parts.set(surface, batch = { geometry, poses: [] });
    batch.poses.push(pose);
  };
  const turn = new THREE.Euler();
  for (let k = 0; k < n; k++) {
    const p = md.spots[Math.floor(Math.random() * md.spots.length)]!.clone().applyMatrix4(bush.matrix);
    if (kind === "strawberry") p.y = 0.05;
    turn.set(Math.random() * 0.6, Math.random() * Math.PI * 2, 0);
    const pose = new THREE.Matrix4().makeRotationFromEuler(turn).setPosition(p);
    if (kind === "strawberryTree") add(arbutus(), mat(colours[k % colours.length]!, 0.55, 0.2), pose);
    else if (kind === "blackberry") {
      const ripe = Math.random();
      add(blackberryGeo, ripe > 0.75 ? mat("#5a1730", 0.3, 0.8) : ripe > 0.3 ? mat("#15090f", 0.25, 1) : mat("#16070c", 0.2, 1), pose);
    } else {
      add(strawberryGeo, mat("#cf1d24", 0.3, 0.9), pose);
      add(seeds, mat("#e3c25a", 0.6), pose);
      add(cap, mat("#3f6b2a", 0.8), pose);
    }
  }
  for (const [surface, { geometry, poses }] of parts) {
    const piece = new THREE.InstancedMesh(geometry, surface, poses.length);
    poses.forEach((pose, i) => piece.setMatrixAt(i, pose));
    piece.castShadow = true;
    cluster.add(piece);
    g.addEventListener("removed", () => piece.dispose());
  }
  g.add(cluster);
  return g;
}
