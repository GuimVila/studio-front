import * as T from "three";

// The distant sprays span a unit square. Keep the same dimensions, with
// a denser centre and short, bowed outer shoots rather than vertical cards.
export function meadowClump(kind: "grass" | "oats" | "thicket", dry: boolean) {
  const bush = kind === "thicket";
  let seed = bush ? 459 : kind === "oats" ? 912 : 711;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const green = new T.Color(
    bush ? (dry ? 0x757038 : 0x5d762b) : dry ? 0x999451 : 0x839447,
  );
  const straw = new T.Color(dry ? 0xbfa564 : 0xa39d59);
  const gold = new T.Color(0xe1cc88);
  const wood = new T.Color(0x714a2b);
  function point(
    x: number,
    y: number,
    z: number,
    color: T.Color,
    value: number,
  ) {
    pos.push(x, y, z);
    rgb.push(color.r * value, color.g * value, color.b * value);
  }
  function blade(
    x: number,
    y: number,
    z: number,
    a: number,
    reach: number,
    rise: number,
    width: number,
    bend: number,
    color: T.Color,
    light: number,
  ) {
    const first = pos.length / 3,
      u = Math.cos(a),
      v = Math.sin(a);
    // Two pairs of edges preserve the four-triangle budget, with a
    // longer curved outline than a single diamond with a central crease.
    const bow = Math.min(reach, rise) * (bush ? .07 : .24);
    const section = (t: number, w: number, twist: number) => {
      const curve = 4 * t * (1 - t);
      const d = reach * t * (.45 + .55 * t);
      const mx = x + d * u - bow * curve * v;
      const my = y + rise * t + bow * curve;
      const mz = z + d * v + bow * curve * u;
      point(mx - width * w * v, my + bend * twist, mz + width * w * u, color, light * (.65 + t * .6));
      point(mx + width * w * v, my - bend * twist, mz - width * w * u, color, light * (.54 + t * .47));
    };
    point(x, y, z, color, light * .52);
    section(.31, .98, -.13);
    section(.76, bush || color === gold ? .84 : .61, .19);
    point(x + u * reach, y + rise, z + v * reach, color, light * 1.18);
    indices.push(first, first+1, first+2, first+1, first+3, first+2,
      first+2, first+3, first+4, first+3, first+5, first+4);
  }
  const shoots = bush ? 16 : 54;
  for (let i = 0; i < shoots; i++) {
    const r = Math.sqrt(i / shoots),
      a = i * 2.4 + random() * 0.4;
    const u = Math.cos(a),
      v = Math.sin(a);
    const reach = r * (.31 + .15 * random()),
      // Woody shrubs branch from the centre. Meadow stems keep an open,
      // irregular skyline with a few tall seed heads among shorter leaves.
      h = (0.7 + 0.31 * random()) * (bush ? 1 - .5*r*r : .84 + .14*u - .24*r*r + .13*v);
    const start = reach * (bush ? 0.14 : 0.55);
    const tone = 0.64 + 0.48 * random();
    blade(
      u * start,
      -0.085,
      v * start,
      a,
      reach - start,
      h,
      bush ? .017 : .006 + .007 * random(),
      bush ? .025 : .015,
      bush ? wood : random() < 0.32 ? straw : green,
      tone,
    );
    if (bush) {
      for (let j = 0; j < 7; j++) {
        const f = 0.24 + j * 0.118,
          d = start + (reach - start) * f;
        blade(
          d * u,
          h * f - 0.087,
          d * v,
          a + j * 2.39,
          0.12 + 0.043 * random(),
          0.08 + random() * 0.13,
          0.052,
          0.029,
          green,
          tone * (0.57 + f * 0.52),
        );
      }
    } else if (kind === "oats" && i % 4 === 1) {
      // Paired grainlets hang from opposite sides of the fine panicle.
      for (let j = 0; j < 4; j++) {
        const f = j / 4;
        blade((reach + f * .038) * u, h - .085 + f * .16, (reach + f * .038) * v,
          a + (j % 2 ? 1.27 : -1.27), .038 - .018 * f, .024, .012, .008, gold, tone);
      }
      blade(
        reach * u,
        h - 0.1,
        reach * v,
        a,
        0.038,
        0.16,
        0.006,
        0.004,
        gold,
        tone,
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
