// Building, Medieval Dynasty style: you pick a blueprint, a ghost of it appears on the ground and it
// fills up piece by piece with the materials you carry. Each piece costs real materials.
// Sizes are real: the character is about 1.6 m tall and 1.5 m wide, so doors are 1.8 m wide.
import * as THREE from "three";
import { lumpyGeometry } from "~/lib/game/world3d";

export type Material = "branch" | "stone" | "log";
export type BlueprintId = "campfire" | "shelter" | "wall" | "porch" | "cabin" | "house" | "bed" | "table" | "bench" | "shelf" | "hearth";
export type Blueprint = {
  id: BlueprintId;
  name: string; // visible to the player
  what: string; // visible to the player: what it is for
  radius: number; // footprint, for placement and collisions
  shelters: boolean; // when complete, the Erasers can't reach you inside
  furniture?: boolean; // goes inside a finished cabin or house
  home?: { w: number; d: number }; // inside size, for furniture
  plinth?: boolean; // sits at the highest ground point, on a stone base that reaches down the slope
};
export const BLUEPRINTS: Blueprint[] = [
  { id: "campfire", name: "Foguera", what: "Un foc a l'aire lliure, on vulguis, per escalfar-te i torrar castanyes. La pluja forta l'apaga.", radius: 1.8, shelters: false },
  { id: "shelter", name: "Refugi de branques", what: "Un recer amb foc on hi caps dret. Els Erasers no hi entren.", radius: 2.8, shelters: true },
  { id: "wall", name: "Mur de pedra seca", what: "Un tram de marge de pedra, com els dels camps.", radius: 2.5, shelters: false },
  { id: "porch", name: "Porxo de fusta", what: "Un cobert obert per guardar-hi llenya o seure a l'ombra.", radius: 3.2, shelters: false },
  { id: "cabin", name: "Cabana de troncs", what: "Una cabana de 5 per 6 metres per viure-hi. Els Erasers no hi entren.", radius: 4.1, shelters: true, home: { w: 5, d: 6 } },
  { id: "house", plinth: true, name: "Casa de pedra", what: "Una casa gran de 7 per 8 metres, amb finestres i terra de fusta. Els Erasers no hi entren.", radius: 5.5, shelters: true, home: { w: 7, d: 8 } },
  { id: "bed", name: "Llit", what: "Per dormir a casa teva.", radius: 1.1, shelters: false, furniture: true },
  { id: "table", name: "Taula", what: "Una taula de fusta.", radius: 0.9, shelters: false, furniture: true },
  { id: "bench", name: "Banc", what: "Per seure.", radius: 0.8, shelters: false, furniture: true },
  { id: "shelf", name: "Prestatge", what: "Per tenir-hi les coses a mà.", radius: 0.8, shelters: false, furniture: true },
  { id: "hearth", name: "Foc a terra", what: "Un rotlle de pedres amb foc per escalfar-te i torrar castanyes.", radius: 0.8, shelters: false, furniture: true },
];
export const blueprintById = Object.fromEntries(BLUEPRINTS.map((b) => [b.id, b])) as Record<BlueprintId, Blueprint>;

export const MATERIAL_NAME: Record<Material, [string, string]> = { branch: ["branca", "branques"], stone: ["pedra", "pedres"], log: ["tronc", "troncs"] };

export type BuildMaterials = { wood: THREE.Material; rock: THREE.Material; leaf: THREE.Material; masonry: THREE.Material; planks: THREE.Material };
export function defaultBuildMaterials(): BuildMaterials {
  return {
    wood: new THREE.MeshStandardMaterial({ color: "#7d5b3e", roughness: 0.95 }),
    rock: new THREE.MeshStandardMaterial({ color: "#8a847a", roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ color: "#56703f", roughness: 1, side: THREE.DoubleSide }),
    masonry: new THREE.MeshStandardMaterial({ color: "#9c9286", roughness: 0.95 }),
    planks: new THREE.MeshStandardMaterial({ color: "#8a6a4a", roughness: 0.9 }),
  };
}

// solid: a wall segment in local coordinates [x1, z1, x2, z2] (or several, for a curved wall) that blocks walking once this piece is built
export type Segment = [number, number, number, number];
export type Piece = { obj: THREE.Object3D; needs: Material; qty: number; solid?: Segment | Segment[] };
export type Structure = { group: THREE.Group; pieces: Piece[] };

// a log lying along X, centred on (x, y, z)
function log(m: BuildMaterials, len: number, r: number, x: number, y: number, z: number, alongZ = false) {
  const g = new THREE.CylinderGeometry(r * 0.94, r, len, 10, 1);
  g.rotateZ(Math.PI / 2);
  if (alongZ) g.rotateY(Math.PI / 2);
  const mesh = new THREE.Mesh(g, m.wood);
  mesh.position.set(x, y, z);
  return mesh;
}
function post(m: BuildMaterials, h: number, r: number, x: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 10), m.wood);
  mesh.position.set(x, h / 2, z);
  return mesh;
}
function stone(m: BuildMaterials, r: number, x: number, y: number, z: number, seed: number) {
  const mesh = new THREE.Mesh(lumpyGeometry(r, 0.22, 2, 0.7, seed), m.rock);
  mesh.position.set(x, y, z);
  mesh.rotation.y = seed;
  return mesh;
}
function box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}
// a pitched roof strip of branches with leaves, hinged at the ridge; side −1 or 1
function roofStrip(m: BuildMaterials, side: number, ridgeY: number, slope: number, ang: number, z: number, len: number) {
  const pivot = new THREE.Group();
  pivot.position.set(0, ridgeY, z);
  pivot.rotation.z = side * -ang;
  for (let k = 0; k < 6; k++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, slope + 0.2, 6), m.wood);
    b.rotation.z = Math.PI / 2;
    b.position.set(side * (slope / 2), -0.05, -len / 2 + (k + 0.5) * (len / 6));
    pivot.add(b);
  }
  const thatch = new THREE.Mesh(new THREE.BoxGeometry(slope + 0.3, 0.12, len + 0.04), m.leaf);
  thatch.position.set(side * (slope / 2), 0.05, 0);
  pivot.add(thatch);
  const strip = new THREE.Group();
  strip.add(pivot);
  strip.userData.roof = true;
  return strip;
}
// a triangle prism closing a gable, in the plane z = zz
function gableStone(mat: THREE.Material, half: number, h: number, base: number, zz: number, t: number) {
  const sh = new THREE.Shape();
  sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(0, h); sh.lineTo(-half, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false });
  geo.translate(0, base, zz - t / 2);
  return new THREE.Mesh(geo, mat);
}

export function buildStructure(id: BlueprintId, m: BuildMaterials): Structure {
  const g = new THREE.Group();
  const pieces: Piece[] = [];
  const add = (obj: THREE.Object3D, needs: Material, qty = 1, solid?: Piece["solid"]) => { g.add(obj); pieces.push({ obj, needs, qty, solid }); };

  if (id === "shelter") {
    // tall enough to stand in (4 m at the top, 5 m across), open at the front; fire ring outside the door
    const R = 2.5, H = 4.2, gap = 1.1; // the opening faces +Z
    for (let k = 0; k < 3; k++) {
      const ring = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const a = ((k * 3 + j) / 9) * Math.PI * 2;
        ring.add(stone(m, 0.17, Math.cos(a) * 0.5, 0.09, R + 1.6 + Math.sin(a) * 0.5, k * 3 + j));
      }
      add(ring, "stone");
    }
    const poles: number[] = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < gap * 0.5) continue; // leave the door free
      poles.push(a);
    }
    for (let k = 0; k < poles.length; k += 2) {
      const pair = new THREE.Group();
      for (const a of poles.slice(k, k + 2)) {
        const len = Math.hypot(R, H) + 0.5;
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, len, 12), m.wood);
        b.position.set(Math.cos(a) * R * 0.5, H * 0.5, Math.sin(a) * R * 0.5);
        b.lookAt(0, H + 0.4, 0);
        b.rotateX(Math.PI / 2);
        pair.add(b);
      }
      add(pair, "branch");
    }
    // cover in three parts, leaving the door open (the cone's seam is turned to the front)
    for (let k = 0; k < 3; k++) {
      const span = (Math.PI * 2 - gap * 1.3) / 3;
      const from = Math.PI + gap * 0.65 + k * span;
      const cover = new THREE.Mesh(new THREE.ConeGeometry(R + 0.1, H, 36, 4, true, from, span), m.leaf);
      cover.position.y = H / 2;
      // once covered, that stretch of the base is a wall: you go in and out only through the door
      // (the cone puts angle θ at x = r·sin θ, z = r·cos θ; short chords follow the curve)
      const wall: Segment[] = [];
      const steps = Math.ceil(span / 0.3);
      for (let j = 0; j < steps; j++) {
        const a1 = from + (span * j) / steps, a2 = from + (span * (j + 1)) / steps, r = R - 0.05;
        wall.push([Math.sin(a1) * r, Math.cos(a1) * r, Math.sin(a2) * r, Math.cos(a2) * r]);
      }
      add(cover, "branch", 2, wall);
    }
  }

  if (id === "wall") {
    // dry-stone wall, 4.8 m long and about a metre high: four courses of flat stones, two faces
    const L = 4.8, h = 0.23;
    for (let row = 0; row < 4; row++) {
      for (const side of [-1, 1]) {
        const half = new THREE.Group();
        for (let k = 0; k < 8; k++) {
          const x = side * (0.17 + k * 0.32 + (row % 2) * 0.16);
          if (Math.abs(x) > L / 2 - 0.1) continue;
          for (const face of [-1, 1]) {
            const seed = row * 60 + k * 4 + (side > 0 ? 2 : 0) + (face > 0 ? 1 : 0);
            const st = stone(m, 0.2, x, 0.13 + row * h, face * (0.16 - row * 0.02), seed);
            st.scale.set(1.0 + (seed % 3) * 0.12, 0.62, 0.85); // flat stones, laid lengthwise
            half.add(st);
          }
        }
        add(half, "stone", 3, row === 0 ? [0, 0, side * L / 2, 0] : undefined);
      }
    }
  }

  if (id === "porch") {
    // open shed: six posts, two beams and a lean-to roof, 5 by 3.6 m, 2.8 m high at the front
    const W = 5, D = 3.6;
    for (const [x, z] of [[-W / 2, -D / 2], [0, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [0, D / 2], [W / 2, D / 2]] as [number, number][]) {
      add(post(m, z < 0 ? 2.4 : 2.8, 0.14, x, z), "log");
    }
    add(log(m, W + 0.6, 0.13, 0, 2.4, -D / 2), "log");
    add(log(m, W + 0.6, 0.13, 0, 2.8, D / 2), "log");
    const slope = Math.hypot(D + 0.8, 0.4), ang = Math.atan2(0.4, D + 0.8);
    for (let s = 0; s < 3; s++) {
      const len = (W + 0.8) / 3, x = -(W + 0.8) / 2 + len * (s + 0.5);
      const strip = new THREE.Group();
      const pivot = new THREE.Group();
      pivot.position.set(x, 2.95, D / 2 + 0.4);
      pivot.rotation.x = -ang;
      const thatch = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.12, slope), m.leaf);
      thatch.position.z = -slope / 2;
      pivot.add(thatch);
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, slope + 0.2, 6), m.wood);
        b.rotation.x = Math.PI / 2;
        b.position.set(-len / 2 + (k + 0.5) * (len / 4), -0.1, -slope / 2);
        pivot.add(b);
      }
      strip.add(pivot);
      add(strip, "branch", 2);
    }
  }

  if (id === "cabin") {
    // log cabin, 5 by 6 m, door (1.8 m wide, 2.3 m high) towards +Z; four levels of two logs, gables and a branch roof
    const W = 5, D = 6, r = 0.17, step = r * 2, door = 1.8;
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [-W / 2, 0], [W / 2, 0]] as [number, number][]) {
      add(stone(m, 0.36, x, 0.12, z, x * 7 + z), "stone");
    }
    const side = (W + 0.6 - door) / 2, edge = door / 2 + side;
    for (let level = 0; level < 4; level++) {
      const back = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group(), frontL = new THREE.Group(), frontR = new THREE.Group();
      // logs along Z sit half a log higher, so the corners interlock
      for (const k of [0, 1]) {
        const y = 0.3 + (level * 2 + k) * step;
        back.add(log(m, W + 0.6, r, 0, y, -D / 2));
        left.add(log(m, D + 0.6, r, -W / 2, y + r, 0, true));
        right.add(log(m, D + 0.6, r, W / 2, y + r, 0, true));
        if (level < 3) {
          frontL.add(log(m, side, r, -(door / 2 + side / 2), y, D / 2));
          frontR.add(log(m, side, r, door / 2 + side / 2, y, D / 2));
        } else frontL.add(log(m, W + 0.6, r, 0, y, D / 2)); // the top level runs over the door
      }
      const first = level === 0;
      add(back, "log", 1, first ? [-W / 2, -D / 2, W / 2, -D / 2] : undefined);
      add(left, "log", 1, first ? [-W / 2, -D / 2, -W / 2, D / 2] : undefined);
      add(right, "log", 1, first ? [W / 2, -D / 2, W / 2, D / 2] : undefined);
      add(frontL, "log", 1, first ? [-edge, D / 2, -door / 2 - 0.05, D / 2] : undefined);
      if (level < 3) add(frontR, "log", 1, first ? [door / 2 + 0.05, D / 2, edge, D / 2] : undefined);
    }
    const top = 0.3 + 8 * step, ridge = 1.9, half = W / 2 + 0.55;
    for (const zz of [-D / 2, D / 2]) {
      const gable = new THREE.Group();
      for (let k = 0; ; k++) {
        const y = top + r + k * step;
        const hl = half * (1 - (y + r - top) / ridge) - 0.05;
        if (hl < 0.25) break;
        gable.add(log(m, hl * 2, r, 0, y, zz));
      }
      gable.userData.roof = true;
      add(gable, "log", 2);
    }
    const slope = Math.hypot(half, ridge), ang = Math.atan2(ridge, half);
    for (const sd of [-1, 1]) for (let s = 0; s < 4; s++) {
      const len = (D + 1) / 4;
      add(roofStrip(m, sd, top + ridge, slope, ang, -(D + 1) / 2 + len * (s + 0.5), len), "branch", 2);
    }
  }

  if (id === "house") {
    // stone house, 7 by 8 m inside walls half a metre thick, 3.2 m high, two windows a side, plank floor
    const W = 7, D = 8, t = 0.5, ch = 0.8, door = 1.8, win = 1.3;
    const wall = m.masonry;
    // plinth: the house sits on the highest point of the ground; the stone base reaches 2 m down the slope
    add(box(wall, W + t * 2 + 0.3, 2.2, t + 0.3, 0, -1.0, -D / 2), "stone", 2);
    add(box(wall, W + t * 2 + 0.3, 2.2, t + 0.3, 0, -1.0, D / 2), "stone", 2);
    add(box(wall, t + 0.3, 2.2, D, -W / 2, -1.0, 0), "stone", 2);
    add(box(wall, t + 0.3, 2.2, D, W / 2, -1.0, 0), "stone", 2);
    const floor = new THREE.Group();
    floor.add(box(m.planks, W - 0.1, 0.1, D - 0.1, 0, 0.12, 0));
    floor.add(box(wall, door + 0.4, 0.17, 0.7, 0, 0.0, D / 2 + 0.55)); // doorstep
    add(floor, "log", 4);
    const sideW = (W + t - door) / 2, edge = door / 2 + sideW;
    for (let c = 0; c < 4; c++) {
      const y = ch * c + ch / 2 + 0.15;
      const first = c === 0;
      add(box(wall, W + t * 2, ch, t, 0, y, -D / 2), "stone", 2, first ? [-W / 2, -D / 2, W / 2, -D / 2] : undefined);
      for (const sx of [-1, 1]) {
        // windows on the side walls, on the second and third courses
        if (c === 1 || c === 2) {
          const seg = new THREE.Group();
          const a = (D - win * 2) / 3;
          for (const [z0, len] of [[-D / 2, a], [-D / 2 + a + win, a], [D / 2 - a, a]] as [number, number][]) seg.add(box(wall, t, ch, len, sx * W / 2, y, z0 + len / 2));
          add(seg, "stone", 2);
        } else add(box(wall, t, ch, D, sx * W / 2, y, 0), "stone", 2, first ? [sx * W / 2, -D / 2, sx * W / 2, D / 2] : undefined);
      }
      if (c < 3) {
        add(box(wall, sideW, ch, t, -(door / 2 + sideW / 2), y, D / 2), "stone", 2, first ? [-edge, D / 2, -door / 2 - 0.05, D / 2] : undefined);
        add(box(wall, sideW, ch, t, door / 2 + sideW / 2, y, D / 2), "stone", 2, first ? [door / 2 + 0.05, D / 2, edge, D / 2] : undefined);
      } else {
        const over = new THREE.Group();
        over.add(box(wall, W + t * 2, ch, t, 0, y, D / 2));
        over.add(log(m, door + 0.6, 0.14, 0, y - ch / 2 - 0.05, D / 2 + t / 2)); // timber lintel
        add(over, "stone", 2);
      }
    }
    const top = ch * 4 + 0.15, ridge = 2.4, half = W / 2 + t + 0.6;
    for (const zz of [-D / 2, D / 2]) {
      const gs = gableStone(wall, W / 2 + t, ridge - 0.15, top, zz, t);
      gs.userData.roof = true;
      add(gs, "stone", 3);
    }
    const beams = new THREE.Group();
    beams.add(log(m, D + 1.6, 0.16, 0, top + ridge - 0.12, 0, true));
    for (const sx of [-1, 1]) beams.add(log(m, D + 1.6, 0.13, sx * (W / 4 + 0.2), top + ridge / 2 - 0.1, 0, true));
    beams.userData.roof = true;
    add(beams, "log", 3);
    const slope = Math.hypot(half, ridge), ang = Math.atan2(ridge, half);
    for (const sd of [-1, 1]) for (let s = 0; s < 4; s++) {
      const len = (D + 1.4) / 4;
      add(roofStrip(m, sd, top + ridge, slope, ang, -(D + 1.4) / 2 + len * (s + 0.5), len), "branch", 3);
    }
  }

  /* furniture: built in one or two pieces inside a finished home */
  if (id === "bed") {
    const frame = new THREE.Group();
    frame.add(box(m.planks, 1.3, 0.12, 2.2, 0, 0.42, 0));
    for (const [x, z] of [[-0.6, -1.05], [0.6, -1.05], [-0.6, 1.05], [0.6, 1.05]] as [number, number][]) frame.add(box(m.planks, 0.12, 0.42, 0.12, x, 0.21, z));
    frame.add(box(m.planks, 1.3, 0.5, 0.1, 0, 0.7, -1.1)); // headboard
    add(frame, "log", 2);
    const mattress = new THREE.Group();
    const straw = box(m.leaf, 1.2, 0.18, 2.0, 0, 0.57, 0.05);
    mattress.add(straw);
    const pillow = box(new THREE.MeshStandardMaterial({ color: "#e9e0cc", roughness: 1 }), 0.8, 0.14, 0.4, 0, 0.72, -0.75);
    mattress.add(pillow);
    add(mattress, "branch", 3);
  }
  if (id === "table") {
    const t = new THREE.Group();
    t.add(box(m.planks, 1.6, 0.08, 0.9, 0, 0.78, 0));
    for (const [x, z] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]] as [number, number][]) t.add(box(m.planks, 0.09, 0.76, 0.09, x, 0.38, z));
    add(t, "log", 2);
  }
  if (id === "bench") {
    const b = new THREE.Group();
    b.add(log(m, 1.4, 0.16, 0, 0.42, 0));
    for (const x of [-0.5, 0.5]) b.add(box(m.planks, 0.12, 0.34, 0.3, x, 0.17, 0));
    add(b, "log");
  }
  if (id === "shelf") {
    const s2 = new THREE.Group();
    for (const x of [-0.55, 0.55]) s2.add(box(m.planks, 0.06, 1.6, 0.32, x, 0.8, 0));
    for (const y of [0.3, 0.8, 1.3]) s2.add(box(m.planks, 1.16, 0.05, 0.32, 0, y, 0));
    add(s2, "log", 2);
  }
  if (id === "campfire") {
    // a wide ring of field stones, a teepee of branches and two logs to sit on
    const ring = new THREE.Group();
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      ring.add(stone(m, 0.25, Math.cos(a) * 0.66, 0.15, Math.sin(a) * 0.66, k + 11));
    }
    add(ring, "stone", 6);
    const wood = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const l2 = log(m, 0.85, 0.05, 0, 0.22, 0);
      l2.rotation.set(0, (k / 6) * Math.PI * 2, 0.75);
      wood.add(l2);
    }
    add(wood, "branch", 4);
    const seats = new THREE.Group();
    seats.add(log(m, 1.5, 0.17, 0, 0.17, 1.55));
    const s3 = log(m, 1.5, 0.17, -1.5, 0.17, 0, true);
    seats.add(s3);
    add(seats, "log", 2);
  }
  if (id === "hearth") {
    const ring = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      ring.add(stone(m, 0.16, Math.cos(a) * 0.45, 0.08, Math.sin(a) * 0.45, k + 3));
    }
    add(ring, "stone", 4);
    const wood = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const l2 = log(m, 0.6, 0.05, 0, 0.12, 0);
      l2.rotation.set(0, (k / 4) * Math.PI * 2, 0.5);
      wood.add(l2);
    }
    add(wood, "branch", 2);
  }

  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.real = mesh.material; }
  });
  return { group: g, pieces };
}

export function costOf(id: BlueprintId): Record<Material, number> {
  const s = buildStructure(id, defaultBuildMaterials());
  const c: Record<Material, number> = { branch: 0, stone: 0, log: 0 };
  for (const p of s.pieces) c[p.needs] += p.qty;
  s.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  return c;
}

// ghost look: the pieces still to build show as a pale outline; the next one a bit stronger
const ghostMats = {
  ok: new THREE.MeshStandardMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.12, depthWrite: false, roughness: 1 }),
  next: new THREE.MeshStandardMaterial({ color: "#ffe3a3", emissive: "#5a4210", transparent: true, opacity: 0.5, depthWrite: false, roughness: 1 }),
  bad: new THREE.MeshStandardMaterial({ color: "#ff8f7f", transparent: true, opacity: 0.3, depthWrite: false, roughness: 1 }),
};
export function showPieces(s: Structure, built: number, look: "site" | "valid" | "invalid", visibleBuilt = built) {
  s.pieces.forEach((p, i) => {
    // pieces the Erasers took show as a ghost again until you review what you learned
    const isBuilt = i < Math.min(built, visibleBuilt);
    const mat = look === "invalid" ? ghostMats.bad : isBuilt ? null : i === built && look === "site" ? ghostMats.next : ghostMats.ok;
    p.obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = mat || (mesh.userData.real as THREE.Material);
      mesh.castShadow = !mat;
      mesh.userData.noAO = !!mat;
    });
  });
}
