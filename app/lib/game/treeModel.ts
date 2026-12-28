import type { Station } from "./world3d";

type Species = "beech" | "holmOak" | "fir";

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
    o.bark.tint = 0xaaa79d;
    o.bark.type = "birch";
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
    o.branch.segments[0] = 10;
    o.branch.sections[3] = 2;
    if (beech) {
      o.leaves.start = .24;
      o.leaves.count = Math.round(o.leaves.count * 1.18);
      o.leaves.size *= .82;
      o.leaves.sizeVariance = .46;
    } else {
      o.branch.length[1] *= 1.25;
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
  t.generate();

  return t;
}
