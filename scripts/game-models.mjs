// npm run game:models after editing a tree preset or replacing a scan.
// Only alternate index buffers travel to the player. All levels address
// the original positions, normals, tangents and UVs, including UV seams.
import { readFile, writeFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptSimplifier as simplify } from "meshoptimizer/simplifier";
import { treeModel } from "../app/lib/game/treeModel.ts";

await simplify.ready;
const root = new URL("../public/game/models/", import.meta.url);
const table = {}, chunks = [];
let offset = 0;
function bake(name, geo, bark = false) {
  const pos = geo.getAttribute("position"), normals = geo.getAttribute("normal");
  const source = new Uint32Array(geo.index.array);
  if (pos.count >= 65535 || pos.isInterleavedBufferAttribute || normals.isInterleavedBufferAttribute) throw Error(name);
  const levels = [];
  const scale = simplify.getScale(pos.array, 3);
  const weight = bark ? .0003 : .002;
  for (const [ratio, tolerance] of bark ? [[.30, .0028]] : [[.2, .0065], [.026, .019]]) {
    const [indices, error] = simplify.simplifyWithAttributes(
      source, pos.array, 3, normals.array, 3, [weight, weight, weight], null,
      Math.floor(source.length * ratio / 3) * 3, tolerance, []);
    if (!indices.length || indices.length > .88 * (levels.at(-1)?.length ?? source.length)) continue;
    levels.push({ offset, length: indices.length, error: error * scale });
    chunks.push(Buffer.from(new Uint16Array(indices).buffer));
    offset += indices.length;
  }
  table[name] = { vertices: pos.count, indices: source.length, levels };
  console.log(name, source.length / 3, scale.toFixed(2), ...levels.map(l => [l.length/3, l.error.toFixed(5)]));
}

// GLTFLoader reads the original buffers. No image decoding or DOM required.
globalThis.ProgressEvent ??= class extends Event {};
for (const set of ["rock_moss_set_01", "rock_moss_set_02"]) {
  const dir = new URL(set + "/", root);
  const gltf = JSON.parse(await readFile(new URL(set + ".gltf", dir)));
  for (const buffer of gltf.buffers) {
    const binary = await readFile(new URL(buffer.uri, dir));
    buffer.uri = "data:application/octet-stream;base64," + binary.toString("base64");
  }
  for (const mesh of gltf.meshes) for (const prim of mesh.primitives) delete prim.material;
  const g = await new GLTFLoader().parseAsync(gltf, "");
  g.scene.traverse(o => { if (o.isMesh) bake(o.name, o.geometry); });
}

// EZ-Tree eagerly requests bark and leaf textures. Do not fetch them in Node.
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const { Tree } = await import("@dgreenheck/ez-tree");
for (const species of ["beech", "holmOak", "fir"]) {
  for (const variant of [0, 1]) {
    for (const season of species === "beech" ? ["summer", "winter"] : ["summer"]) {
      const t = treeModel(Tree, species, variant, season);
      bake(species + variant + (season === "winter" ? "-winter" : ""), t.branchesMesh.geometry, true);
    }
  }
}
const header = Buffer.from(JSON.stringify(table));
const head = Buffer.alloc(4 + header.length + header.length % 2);
head.writeUInt32LE(header.length);
header.copy(head, 4);
await writeFile(new URL("detail-v1.bin", root), Buffer.concat([head, ...chunks]));
