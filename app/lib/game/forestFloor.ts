// The forest floor: ferns and bushes under the trees. Like the grass, a fixed number of plants is laid out
// around the character and laid out again as they move; where each plant stands depends only on the place,
// so the same fern is always in the same spot.
import * as THREE from "three";
import { heightAt, waterSurfaceAt, woodedAt, type Station } from "./world3d";
import { lightPlant } from "./plantLight";

const FERNS = 1500, FERN_CELL = 1.7, FERN_R = 46;
const BUSHES = 170, BUSH_CELL = 4.6, BUSH_R = 60;

export type ForestFloor = { group: THREE.Group; update: (x: number, z: number, time: number) => void };

const hash = (x: number, y: number, k: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
let seed = 5;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// one frond painted on a canvas: a stem with leaflets getting shorter towards the tip
function frondTexture(station: Station) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 512;
  const g = c.getContext("2d")!;
  const dry = station === "winter" ? 0.3 : station === "autumn" ? 0.2 : 0;
  g.translate(64, 500);
  for (let i = 0; i < 46; i++) {
    const t = i / 46, y = -t * 480, len = 58 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)) * (1 - t * 0.35) + 3;
    for (const s of [-1, 1]) {
      const brown = rnd() < dry;
      g.fillStyle = brown ? `hsl(${34 + rnd() * 10}, ${26 + rnd() * 10}%, ${14 + t * 6 + rnd() * 4}%)` : `hsl(${92 + rnd() * 16}, ${30 + rnd() * 12}%, ${11 + t * 7 + rnd() * 4}%)`;
      g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * len * 0.55, y - 13, s * len, y - 4); g.quadraticCurveTo(s * len * 0.5, y + 3, 0, y + 5); g.fill();
    }
  }
  g.fillStyle = "#5a6b2a"; g.fillRect(-1.3, -480, 2.6, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// a whole fern: fronds arching out from the middle
function fernGeometry() {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  const FRONDS = 9, SEG = 5;
  for (let f = 0; f < FRONDS; f++) {
    const ang = (f / FRONDS) * 6.2832 + rnd() * 0.4, L = 0.85 + rnd() * 0.35, W = 0.19, droop = 0.6 + rnd() * 0.5, base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, out = L * t * 0.95, up = L * (0.75 * Math.sin(t * 1.9) - droop * t * t * 0.55);
      for (const s of [-1, 1]) {
        pos.push(Math.cos(ang) * out - Math.sin(ang) * s * W, up + 0.02, Math.sin(ang) * out + Math.cos(ang) * s * W);
        uv.push(s * 0.5 + 0.5, t);
        nor.push(Math.cos(ang) * 0.35, 1, Math.sin(ang) * 0.35);
      }
    }
    for (let i = 0; i < SEG; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}

export async function createForestFloor(station: Station): Promise<ForestFloor> {
  const group = new THREE.Group();

  const fernMat = new THREE.MeshPhongMaterial({ map: frondTexture(station), alphaTest: 0.45, side: THREE.DoubleSide });
  lightPlant(fernMat, { leaf: true });
  const ferns = new THREE.InstancedMesh(fernGeometry(), fernMat, FERNS);
  ferns.count = 0; ferns.frustumCulled = false; ferns.receiveShadow = true; ferns.castShadow = true;
  ferns.userData.noAO = true;
  group.add(ferns);

  // bushes: one generated shrub, many copies
  const { Tree } = await import("@dgreenheck/ez-tree");
  const shrub = new Tree();
  shrub.loadPreset("Bush 2");
  const o = shrub.options as any;
  o.seed = 9; o.leaves.type = "ash"; o.leaves.billboard = "single"; o.leaves.count = Math.round(o.leaves.count * 1.6); o.leaves.size *= 1.25;
  o.leaves.tint = station === "winter" ? 0x7c8c58 : station === "autumn" ? 0xa89c50 : 0x88a84e;
  for (const i of [0, 1, 2, 3]) { if (o.branch.sections?.[i]) o.branch.sections[i] = Math.max(3, Math.round(o.branch.sections[i] * 0.6)); if (o.branch.segments?.[i]) o.branch.segments[i] = Math.max(3, Math.round(o.branch.segments[i] * 0.6)); }
  shrub.generate();
  shrub.branchesMesh.geometry.computeBoundingBox();
  const box = shrub.branchesMesh.geometry.boundingBox!, shrubScale = 2.1 / Math.max(1, box.max.y - box.min.y);
  const leafMat = shrub.leavesMesh.material as THREE.MeshPhongMaterial;
  leafMat.alphaTest = 0.25;
  const original = leafMat.onBeforeCompile.bind(leafMat);
  leafMat.onBeforeCompile = (sh, r) => {
    original(sh, r);
    // the library's wind shader forgets that each copy has its own place
    sh.vertexShader = sh.vertexShader.replace("mvPosition = modelViewMatrix * mvPosition;", "#ifdef USE_INSTANCING\n mvPosition = instanceMatrix * mvPosition;\n#endif\n mvPosition = modelViewMatrix * mvPosition;");
  };
  leafMat.customProgramCacheKey = () => "shrub-leaves";
  lightPlant(leafMat, { leaf: true, grey: 0.2 });
  lightPlant(shrub.branchesMesh.material as THREE.MeshPhongMaterial, { grey: 0.25 });
  const twigs = new THREE.InstancedMesh(shrub.branchesMesh.geometry, shrub.branchesMesh.material as THREE.Material, BUSHES);
  const leaves = new THREE.InstancedMesh(shrub.leavesMesh.geometry, leafMat, BUSHES);
  leaves.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMat.map, alphaTest: 0.5 });
  for (const im of [twigs, leaves]) { im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.userData.noAO = true; group.add(im); }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let lastX = Infinity, lastZ = Infinity;

  // lays one kind of plant around (x, z): one candidate per cell of a grid, kept or not by the place itself
  function lay(x: number, z: number, cell: number, radius: number, max: number, keep: number, k: number, put: (i: number, px: number, pz: number, size: number, turn: number) => void) {
    const cx = Math.round(x / cell), cz = Math.round(z / cell), n = Math.ceil(radius / cell);
    let count = 0;
    for (let i = -n; i <= n && count < max; i++) for (let j = -n; j <= n && count < max; j++) {
      const gx = cx + i, gz = cz + j;
      if (hash(gx, gz, k) > keep) continue;
      const px = (gx + hash(gx, gz, k + 1) - 0.5) * cell, pz = (gz + hash(gx, gz, k + 2) - 0.5) * cell;
      const d = Math.hypot(px - x, pz - z);
      if (d > radius) continue;
      const wood = woodedAt(px, pz);
      if (wood < 0.25 || hash(gx, gz, k + 3) > wood) continue;
      const water = waterSurfaceAt(px, pz);
      if (water !== null && heightAt(px, pz) < water + 0.05) continue; // not in the water
      // plants shrink towards the edge of the laid-out circle, so they do not pop in at full size
      const edge = Math.min(1, (radius - d) / 9);
      put(count++, px, pz, (0.45 + hash(gx, gz, k + 4) * 0.5) * (0.35 + 0.65 * edge), hash(gx, gz, k + 5) * 6.2832);
    }
    return count;
  }

  function update(x: number, z: number, time: number) {
    shrub.update(time); // wind in the bush leaves
    if (Math.hypot(x - lastX, z - lastZ) < 7) return;
    lastX = x; lastZ = z;
    ferns.count = lay(x, z, FERN_CELL, FERN_R, FERNS, 0.62, 1, (i, px, pz, size, turn) => {
      ferns.setMatrixAt(i, m.compose(v.set(px, heightAt(px, pz), pz), q.setFromAxisAngle(up, turn), s.set(size, size, size)));
    });
    const n = lay(x, z, BUSH_CELL, BUSH_R, BUSHES, 0.5, 11, (i, px, pz, size, turn) => {
      const k = size * 1.7 * shrubScale;
      m.compose(v.set(px, heightAt(px, pz) - 0.1, pz), q.setFromAxisAngle(up, turn), s.set(k, k, k));
      twigs.setMatrixAt(i, m); leaves.setMatrixAt(i, m);
    });
    twigs.count = leaves.count = n;
    ferns.instanceMatrix.needsUpdate = twigs.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
