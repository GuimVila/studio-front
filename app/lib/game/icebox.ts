import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BuildMaterials } from "./building";

type Stock = { strawberry: number; honey: number; sorbet: number };
export const canChurn = (bag: Stock) => bag.strawberry >= 2 && bag.honey >= 1;
export function churn(bag: Stock) {
  if (!canChurn(bag)) return false;
  bag.strawberry -= 2;
  bag.honey -= 1;
  bag.sorbet++;
  return true;
}

const painted = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.74,
});
const ice = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 });
const steel = 0x383c3b,
  brass = 0xd7a557;
const tau = 2 * Math.PI;

// Merge painted parts by moving assembly. All the previews use the same
// geometry as the object on the ground, including the hinges and rosette.
function batch() {
  const parts: T.BufferGeometry[] = [];
  function add(
    shape: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
  ) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (g !== shape) shape.dispose();
    const c = new T.Color(color);
    const pos = g.getAttribute("position");
    const rgb = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) c.toArray(rgb, 3 * i);
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    parts.push(g.translate(x, y, z));
  }
  function block(
    w: number,
    h: number,
    d: number,
    tint: number,
    x: number,
    y: number,
    z: number,
    turn = 0,
  ) {
    add(new T.BoxGeometry(w, h, d).rotateZ(turn), tint, x, y, z);
  }
  function mesh(mat: T.Material = painted) {
    const out = new T.Mesh(mergeGeometries(parts), mat);
    for (const p of parts) p.dispose();
    return out;
  }
  return { add, block, mesh };
}

export function icebox(m: BuildMaterials) {
  const feet = batch(),
    body = batch(),
    bands = batch(),
    boards = batch(),
    fittings = batch(),
    cold = batch();
  for (let i = 0; i < 4; i++) {
    feet.add(
      new RoundedBoxGeometry(0.45, 0.94, 0.99, 1, 0.038),
      0xc9bbab,
      -0.69 + 0.46 * i,
      -0.284,
      0,
    );
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      body.block(
        0.18,
        0.76,
        0.072,
        0xffffff,
        -0.748 + 0.187 * i,
        0.573,
        0.418 * sign,
      );
    for (let i = 0; i < 5; i++)
      body.block(
        0.072,
        0.76,
        0.158,
        0xffffff,
        0.865 * sign,
        0.573,
        -0.33 + 0.165 * i,
      );
    for (const y of [0.242, 0.884]) {
      bands.block(1.84, 0.086, 0.024, steel, 0, y, 0.457 * sign);
      bands.block(0.024, 0.086, 0.922, steel, 0.905 * sign, y, 0);
      for (let j = 0; j < 7; j++)
        bands.add(
          new T.SphereGeometry(0.017, 6, 4),
          brass,
          -0.81 + 0.27 * j,
          y,
          0.471 * sign,
        );
    }
    for (const dz of [-1, 1]) {
      bands.block(0.073, 0.72, 0.066, steel, 0.855 * sign, 0.57, 0.423 * dz);
      if (dz === 1)
        fittings.block(0.106, 0.028, 0.97, steel, 0.68 * sign, 0.135, 0.45);
      fittings.block(
        0.106,
        0.115,
        0.028,
        steel,
        0.68 * sign,
        0.071,
        0.45 + 0.471 * dz,
      );
    }
    // A forged drop handle on each end.
    bands.add(
      new T.TorusGeometry(0.117, 0.017, 6, 16).rotateY(Math.PI / 2),
      brass,
      0.931 * sign,
      0.537,
      0,
    );
    bands.block(0.072, 0.061, 0.14, steel, 0.912 * sign, 0.641, 0);
    fittings.add(
      new T.CylinderGeometry(0.036, 0.036, 0.25, 10).rotateZ(Math.PI / 2),
      steel,
      0.68 * sign,
      0.01,
      0,
    );
  }
  // The tub sits inside a bed of blue ice, not on the lid.
  cold.block(1.66, 0.08, 0.78, 0x729baa, 0, 0.717, 0);
  for (let i = 0; i < 36; i++) {
    const a = 2.4 * i,
      r = 0.48 + (0.45 * (i % 4)) / 3;
    cold.add(
      new T.DodecahedronGeometry(0.125).scale(1.3, 0.77, 1).rotateY(i),
      [0xc4e6ed, 0xf5ffff, 0x9ac4d3][i % 3]!,
      Math.cos(a) * r * 0.76,
      0.808 + 0.019 * Math.cos(i),
      Math.sin(a) * r * 0.33,
    );
  }
  cold.add(
    new T.CylinderGeometry(0.224, 0.17, 0.23, 24),
    0x6b6660,
    0,
    0.819,
    0,
  );
  cold.add(new T.CylinderGeometry(0.2, 0.2, 0.007, 24), 0xbe4346, 0, 0.939, 0);
  for (let i = 0; i < 5; i++)
    boards.block(1.88, 0.123, 0.188, 0xffffff, 0, 0.061, 0.065 + i * 0.193);
  fittings.block(0.126, 0.219, 0.037, brass, 0, 0.018, 0.945);
  fittings.block(0.038, 0.076, 0.02, steel, 0, -0.013, 0.968);
  bands.add(
    new T.CylinderGeometry(0.205, 0.205, 0.034, 12).rotateX(Math.PI / 2),
    0x246177,
    0,
    0.551,
    0.47,
  );
  bands.add(new T.TorusGeometry(0.2, 0.014, 5, 24), brass, 0, 0.551, 0.49);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    bands.block(
      0.158,
      0.018,
      0.014,
      0xf7eed4,
      0.079 * Math.cos(a),
      0.551 + 0.079 * Math.sin(a),
      0.498,
      a,
    );
    for (const s of [-1, 1]) {
      const t = a + s * 0.82;
      bands.block(
        0.057,
        0.014,
        0.013,
        0xf7eed4,
        0.081 * Math.cos(a) + 0.027 * Math.cos(t),
        0.551 + 0.081 * Math.sin(a) + 0.027 * Math.sin(t),
        0.498,
        t,
      );
    }
  }
  const base = feet.mesh(m.masonry);
  const chest = new T.Group();
  const lid = new T.Group();
  lid.name = "Icebox lid";
  lid.position.set(0, 0.957, -0.45);
  lid.add(boards.mesh(m.planks), fittings.mesh());
  chest.add(body.mesh(m.planks), bands.mesh(), cold.mesh(ice), lid);
  return { base, chest };
}

export function sorbetCup() {
  const b = batch();
  const profile = [
    [0, 0],
    [0.087, 0],
    [0.092, 0.014],
    [0.056, 0.026],
    [0.093, 0.052],
    [0.124, 0.092],
    [0.133, 0.148],
    [0.118, 0.148],
    [0.11, 0.1],
    [0, 0.055],
  ];
  b.add(
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      24,
    ),
    0x216275,
    0,
    0,
    0,
  );
  for (const y of [0.108, 0.14])
    b.add(
      new T.TorusGeometry(y === 0.14 ? 0.132 : 0.127, 0.004, 5, 24).rotateX(
        Math.PI / 2,
      ),
      brass,
      0,
      y,
      0,
    );
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    b.add(
      new T.IcosahedronGeometry(0.085, 2),
      [0xd23348, 0xe55c66, 0xff8a91][i]!,
      Math.cos(a) * 0.06,
      0.139 + i * 0.018,
      Math.sin(a) * 0.052,
    );
  }
  for (const s of [-1, 1])
    b.add(
      new T.SphereGeometry(0.052, 10, 6).scale(1, 0.21, 0.56).rotateZ(s * 0.6),
      0x6d9d38,
      s * 0.039,
      0.242,
      0,
    );
  b.add(
    new T.CylinderGeometry(0.007, 0.005, 0.23, 8).rotateZ(-0.46),
    brass,
    0.109,
    0.233,
    -0.06,
  );
  return b.mesh();
}
