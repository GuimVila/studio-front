import { Vector3, type BufferGeometry } from "three";
import type { Station } from "./world3d";

type Species = "beech" | "holmOak" | "fir";

// Only reshape the bole below the first fork. The upper ring is left
// untouched, so the generator's continuation still fits exactly.
function shapeStem(geometry: BufferGeometry, sections: number, sides: number, species: Species, variant: number) {
  const pos = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const stride = sides + 1;
  const phase = variant * 2.37;
  const strength = species === "holmOak" ? .105 : species === "fir" ? .042 : .069;
  const center = new Vector3(), offset = new Vector3();
  for (let row = 0; row < sections; row++) {
    const first = row * stride;
    const t = row / sections;
    const foot = Math.exp(-t * 15);
    center.setScalar(0);
    for (let i = 0; i < sides; i++) center.add(offset.fromBufferAttribute(pos, first + i));
    center.divideScalar(sides);
    for (let i = 0; i <= sides; i++) {
      const a = i * 2 * Math.PI / sides;
      const rib = .5 + .5 * Math.cos(5 * a + phase + t * 2.1);
      const oval = Math.cos(2 * a + phase - t * 3.5) + .43 * Math.cos(3 * a - phase + t * 5);
      const factor = 1 + strength * oval * (1 - t) + foot * (.105 + .32 * rib ** 2);
      offset.fromBufferAttribute(pos, first + i).sub(center).multiplyScalar(factor).add(center);
      pos.setXYZ(first + i, offset.x, offset.y, offset.z);
    }
  }
  // Estimate the normal across the repeated UV seam, including the taper.
  const along = new Vector3();
  for (let row = 0; row < sections; row++) {
    const first = row * stride;
    for (let i = 0; i <= sides; i++) {
      offset.fromBufferAttribute(pos, first + (i + 1) % sides)
        .sub(center.fromBufferAttribute(pos, first + (i + sides - 1) % sides));
      along.fromBufferAttribute(pos, first + i + stride)
        .sub(center.fromBufferAttribute(pos, first + i - (row ? stride : 0)));
      along.cross(offset).normalize();
      normal.setXYZ(first + i, along.x, along.y, along.z);
    }
  }
  geometry.computeBoundingSphere();
}

// The offline geometry compiler and the game must generate identical vertices.
export function treeModel(Tree: typeof import("@dgreenheck/ez-tree").Tree, speciesKey: Species, variant: number, station: Station) {
  const t = new Tree();
  t.loadPreset(speciesKey === "beech" ? "Oak Medium" : speciesKey === "holmOak" ? "Oak Small" : "Pine Medium");
  const o = t.options as any;
  o.seed = speciesKey === "beech" ? 4211 : speciesKey === "holmOak" ? 977 : 31;
  // Pair upright and spreading growth habits. Keep the saved tree index
  // independent of the model so that an old stump stays a stump.
  if (variant) {
    o.seed += 751;
    const pine = speciesKey === "fir";
    o.branch.length[0] *= pine ? 1.18 : .86;
    o.branch.length[1] *= pine ? .84 : 1.19;
    o.branch.radius[0] *= pine ? .92 : 1.21;
    o.branch.start[1] *= pine ? 1.12 : .78;
  }
  if (speciesKey === "beech") {
    o.bark.tint = 0xe7ebef;
    o.bark.type = "willow";
    o.branch.start[1] = variant ? .54 : .62;
    o.branch.force.strength = .015; // ascending limbs, with headroom below the crown
    o.leaves.type = "aspen";
    o.leaves.size *= variant ? 1.24 : 1.16;
    if (station === "winter") { o.leaves.count = Math.round(o.leaves.count * 0.55); o.leaves.tint = variant ? 0xb58960 : 0xb57843; } // in winter the beech keeps part of its dry, copper leaves
    else o.leaves.tint = station === "autumn" ? 0xe0a050 : 0xb8d890;
  } else if (speciesKey === "holmOak") {
    o.leaves.tint = 0x7f9a66; // small, dark, evergreen leaf
    o.leaves.count = Math.round(o.leaves.count * 2.1); // a full, closed crown
    o.leaves.size *= variant ? 1.07 : .98;
  } else {
    o.leaves.tint = station === "winter" ? 0x9fb3a4 : 0xc6d8c0;
  }
  // Structural boughs fork into progressively finer, irregular twigs.
  // The generator calls them cylinders, but a twig should not be as
  // thick as the branch carrying it.
  if (speciesKey !== "fir") {
    const beech = speciesKey === "beech";
    o.branch.radius[1] = beech ? .72 : .81;
    o.branch.radius[2] = .56;
    o.branch.radius[3] = .49;
    o.branch.taper[1] = .64;
    o.branch.taper[2] = .73;
    o.branch.angle[1] = beech ? (variant ? 51 : 41) : (variant ? 63 : 56);
    o.branch.gnarliness[1] = beech ? .078 : .128;
    o.branch.gnarliness[2] = .144;
    o.branch.start[3] = .22;
    o.branch.length[3] *= beech ? .89 : .8;
    // A beech forks high. Oaks spread on shorter, crooked scaffolds.
    o.branch.gnarliness[0] = beech ? .018 : .073;
    o.branch.twist[0] = beech ? .036 : -.084;
    o.branch.length[2] *= variant ? 1.09 : .94;
    o.branch.angle[2] = beech ? 46 : 59;
    o.branch.sections[3] = 2;
    if (beech) {
      o.leaves.start = .24;
      o.leaves.count = Math.round(o.leaves.count * 1.18);
      o.leaves.size *= .89;
      o.branch.length[1] *= variant ? 1.11 : 1.18;
      o.leaves.sizeVariance = .46;
    } else {
      o.branch.length[1] *= variant ? 1.34 : 1.27;
      o.branch.start[1] = variant ? .41 : .5;
      o.branch.force.strength = .013;
      o.branch.length[2] *= 1.16;
      o.leaves.size *= 1.14;
      o.leaves.sizeVariance = .5;
    }
  } else {
    o.branch.sections[1] = 6;
    o.branch.segments[1] = 4;
    o.branch.angle[1] = variant ? 109 : 101;
    o.branch.gnarliness[1] = .047;
  }
  o.branch.segments[0] = speciesKey === "fir" ? 14 : 18;
  o.branch.sections[0] = Math.max(12, o.branch.sections[0]);
  t.generate();
  shapeStem(t.branchesMesh.geometry, o.branch.sections[0], o.branch.segments[0], speciesKey, variant);

  return t;
}
