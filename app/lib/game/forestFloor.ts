// The forest floor: ferns and bushes under the trees. Like the grass, a fixed number of plants is laid out
// around the character and laid out again as they move; where each plant stands depends only on the place,
// so the same fern is always in the same spot.
import * as THREE from "three";
import { builtNear, heightAt, riverDistance, waterSurfaceAt, woodedAt, type Station } from "./world3d";
import { understory } from "./understory";
import { woodlandDebris } from "./woodlandDebris";
import { lightPlant, roundCrown } from "./plantLight";

const FERNS = 1500, FERN_CELL = 1.7, FERN_R = 46;
const BUSHES = 170, BUSH_CELL = 4.6, BUSH_R = 60;
const REEDS = 2600, REED_CELL = 0.8, REED_R = 44;

export type ForestFloor = ReturnType<typeof understory> & { group: THREE.Group };

const hash = (x: number, y: number, k: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
let seed = 5;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// one frond painted on a canvas: a stem with leaflets getting shorter towards the tip
function frondTexture(station: Station) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 512;
  const g = c.getContext("2d")!;
  const dry = station === "winter" ? 0.3 : station === "autumn" ? 0.2 : 0;
  g.translate(64, 505);
  for (let i = 0; i < 31; i++) {
    const t = i / 31, y = -42 - t * 443;
    const spread = 58 * Math.pow(Math.sin(Math.PI * Math.pow(t + .014, .73)), .66);
    for (const side of [-1, 1]) {
      const brown = rnd() < dry, len = spread * (.81 + rnd() * .23);
      const lift = 9 + 12 * t + rnd() * 9;
      const shade = g.createLinearGradient(0, y, side * len, y - lift);
      const hue = brown ? 39 : 86 + rnd() * 16;
      shade.addColorStop(0, `hsl(${hue}, 39%, ${13 + t * 7}%)`);
      shade.addColorStop(.8, `hsl(${hue}, 42%, ${22 + t * 10 + rnd() * 6}%)`);
      shade.addColorStop(1, `hsl(${hue - 9}, 43%, 37%)`);
      g.fillStyle = shade;
      g.beginPath();
      for (const edge of [-1, 1]) for (let k = 0; k <= 22; k++) {
        const u = edge < 0 ? k / 22 : 1 - k / 22;
        const w = Math.sin(Math.PI * Math.pow(u, .7)) * (k % 2 ? 6.7 : 4.7);
        g.lineTo(side * u * len, y + side * 3 - lift * u * u - 4 * u + edge * w);
      }
      g.fill();
    }
  }
  g.fillStyle = "#829245";
  g.beginPath(); g.moveTo(-2, 0); g.lineTo(0, -504); g.lineTo(2, 0); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

const noise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, 0), b = hash(xi + 1, yi, 0), c = hash(xi, yi + 1, 0), d = hash(xi + 1, yi + 1, 0);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
};

// a whole fern: fronds arching out from the middle. `rise` near 1 is a young upright fern, near 0 an old one lying open
function fernGeometry(FRONDS: number, length: number, rise: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  const SEG = 5;
  for (let f = 0; f < FRONDS; f++) {
    const ang = (f / FRONDS) * 6.2832 + rnd() * 0.7, L = length * (0.7 + rnd() * 0.5), W = (.11 + rnd() * .052) * L, curl = rnd() * .62 - .31, reach = rise * .75 + rnd() * .25, base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, out = L * t * (.3 + .7 * t) * (1.03 - .52 * reach);
      const up = L * ((.44 - .22 * reach) * Math.sin(t * 2.92) + .77 * t * reach);
      const yaw = ang + curl * t;
      for (const s of [-1, 1]) {
        pos.push(Math.cos(yaw) * out - Math.sin(yaw) * s * W, up + s * curl * t * W, Math.sin(yaw) * out + Math.cos(yaw) * s * W);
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
  const scatter = woodlandDebris(group, station);
  const detail = understory(group, station);

  const fernMat = new THREE.MeshPhongMaterial({ map: frondTexture(station), alphaTest: 0.45, side: THREE.DoubleSide });
  lightPlant(fernMat, { leaf: true });
  // three shapes: a big open one, a young upright one and a small low one
  const ferns = [fernGeometry(11, 1.15, 0.25), fernGeometry(9, .88, .7), fernGeometry(6, 0.6, 0.1)].map((geo) => {
    const im = new THREE.InstancedMesh(geo, fernMat, FERNS);
    im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = true;
    im.userData.noAO = true;
    im.userData.fixedShadow = true;
    group.add(im);
    return im;
  });

  // tall grass and rushes along the water: a tuft of narrow blades, dark at the foot
  const reedGeo = (() => {
    const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
    const dry = station === "winter" ? 0.45 : station === "autumn" ? 0.3 : 0.1;
    for (let b = 0; b < 22; b++) {
      const a = rnd() * 6.2832, lean = 0.1 + rnd() * 0.5, h = 0.35 + rnd() * 0.6, w = 0.014 + rnd() * 0.012, off = rnd() * 0.22, base = pos.length / 3;
      const straw = rnd() < dry, tip = straw ? [0.42, 0.36, 0.17] : [0.2 + rnd() * 0.08, 0.3 + rnd() * 0.08, 0.07], foot = [0.07, 0.11, 0.03];
      const dx = Math.cos(a), dz = Math.sin(a);
      for (let i = 0; i <= 3; i++) {
        const k = i / 3, out = off + lean * h * k * k, y = h * k * (1 - 0.18 * lean * k), half = w * (1 - k * 0.9);
        for (const s of [-1, 1]) { pos.push(dx * out - dz * s * half, y, dz * out + dx * s * half); nor.push(0, 1, 0); col.push(foot[0]! + (tip[0]! - foot[0]!) * k, foot[1]! + (tip[1]! - foot[1]!) * k, foot[2]! + (tip[2]! - foot[2]!) * k); }
      }
      for (let i = 0; i < 3; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    return geo;
  })();
  const reeds = new THREE.InstancedMesh(reedGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), REEDS);
  reeds.count = 0; reeds.frustumCulled = false; reeds.receiveShadow = true;
  reeds.userData.noAO = true;
  group.add(reeds);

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
  const box = shrub.branchesMesh.geometry.boundingBox!, shrubScale = 1.54 / Math.max(1, box.max.y - box.min.y);
  const leafMat = shrub.leavesMesh.material as THREE.MeshPhongMaterial;
  leafMat.alphaTest = 0.25;
  leafMat.alphaToCoverage = true;
  roundCrown(shrub.leavesMesh.geometry);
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
  // Wind moves the colour pass only. The existing cutout depth shader
  // depends on the leaf texture and the placement of these instances.
  for (const im of [twigs, leaves]) {
    im.count = 0;
    im.frustumCulled = false;
    im.castShadow = im.receiveShadow = true;
    im.userData.noAO = im.userData.fixedShadow = true;
    group.add(im);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let lastX = Infinity, lastZ = Infinity;

  // lays one kind of plant around (x, z): one candidate per cell of a grid, kept or not by the place itself
  const inWood = (px: number, pz: number) => woodedAt(px, pz);
  // ferns grow in patches, with bare litter between them
  const fernPatch = (px: number, pz: number) => { const w = woodedAt(px, pz); return w < 0.25 ? 0 : w * Math.min(1, Math.max(0, (noise(px * 0.11, pz * 0.11) - 0.34) * 3.2)); };
  // the bank: a strip on both sides of every river, thickest right at the water
  const onBank = (px: number, pz: number) => { const d = riverDistance(px, pz); return d < 1.8 || d > 6.5 ? 0 : 1 - Math.max(0, (d - 3.5) / 3) * 0.85; };
  function lay(x: number, z: number, cell: number, radius: number, max: number, keep: number, k: number, where: (px: number, pz: number) => number, put: (i: number, px: number, pz: number, size: number, turn: number, pick: number) => void) {
    const cx = Math.round(x / cell), cz = Math.round(z / cell), n = Math.ceil(radius / cell);
    let count = 0;
    for (let i = -n; i <= n && count < max; i++) for (let j = -n; j <= n && count < max; j++) {
      const gx = cx + i, gz = cz + j;
      if (hash(gx, gz, k) > keep) continue;
      const px = (gx + hash(gx, gz, k + 1) - 0.5) * cell, pz = (gz + hash(gx, gz, k + 2) - 0.5) * cell;
      const d = Math.hypot(px - x, pz - z);
      if (d > radius) continue;
      const wood = where(px, pz);
      if (wood < 0.2 || hash(gx, gz, k + 3) > wood) continue;
      if (builtNear(px, pz)) continue; // not against a building
      const water = waterSurfaceAt(px, pz);
      if (water !== null && heightAt(px, pz) < water + 0.05) continue; // not in the water
      // plants shrink towards the edge of the laid-out circle, so they do not pop in at full size
      const edge = Math.min(1, (radius - d) / 9);
      put(count++, px, pz, (0.45 + hash(gx, gz, k + 4) * 0.5) * (0.35 + 0.65 * edge), hash(gx, gz, k + 5) * 6.2832, hash(gx, gz, k + 6));
    }
    return count;
  }

  function update(x: number, z: number, time: number) {
    scatter(x, z);
    detail.update(x, z, time);
    shrub.update(time); // wind in the bush leaves
    if (Math.hypot(x - lastX, z - lastZ) < 7) return;
    lastX = x; lastZ = z;
    const counts = [0, 0, 0];
    lay(x, z, FERN_CELL, FERN_R, FERNS, 0.9, 1, fernPatch, (_i, px, pz, size, turn, pick) => {
      const kind = pick < .52 ? 0 : pick < .7 ? 1 : 2, big = size * (.84 + pick * .78);
      ferns[kind]!.setMatrixAt(counts[kind]!++, m.compose(v.set(px, heightAt(px, pz), pz), q.setFromAxisAngle(up, turn), s.set(big, big * (.68 + pick * .26 + .22 * Math.sin(turn)), big * (.9 + .18 * Math.cos(turn)))));
    });
    ferns.forEach((im, k) => { im.count = counts[k]!; im.instanceMatrix.needsUpdate = true; });
    reeds.count = lay(x, z, REED_CELL, REED_R, REEDS, 0.8, 21, onBank, (i, px, pz, size, turn) => {
      const k = size * 1.15;
      reeds.setMatrixAt(i, m.compose(v.set(px, heightAt(px, pz) - 0.03, pz), q.setFromAxisAngle(up, turn), s.set(k, k * 1.15, k)));
    });
    reeds.instanceMatrix.needsUpdate = true;
    const n = lay(x, z, BUSH_CELL, BUSH_R, BUSHES, 0.5, 11, inWood, (i, px, pz, size, turn) => {
      const k = size * 1.7 * shrubScale;
      m.compose(v.set(px, heightAt(px, pz) - 0.1, pz), q.setFromAxisAngle(up, turn), s.set(k, k * (.7 + turn * .09), k * 1.13));
      twigs.setMatrixAt(i, m); leaves.setMatrixAt(i, m);
    });
    twigs.count = leaves.count = n;
    twigs.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true;
  }
  return { group, ...detail, update };
}
