import * as THREE from "three";

// Curved woody stems, pairs of folded leaves and stacked whorls of flowers.
// The two habits share a single colour pass. All motion is applied in the
// foliage shader, so no per-stem objects or animation tracks are needed.
export function herbs(tall: boolean, dry: boolean) {
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const V = THREE.Vector3;
  let seed = tall ? 88254 : 23959;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const green = new THREE.Color(tall ? "#737f51" : "#717734"),
    stalk = new THREE.Color("#867a3b");
  const flower = new THREE.Color(tall ? (dry ? "#ac87bc" : "#a073c8") : dry ? "#dfbf79" : "#f5e1b4");
  function vertex(v: THREE.Vector3, c: THREE.Color, brightness: number) {
    pos.push(v.x, v.y, v.z);
    colors.push(c.r * brightness, c.g * brightness, c.b * brightness);
    return pos.length / 3 - 1;
  }
  // Three sections and two caps. Leaves arch, twist and narrow at the
  // tip. Blossoms open into a rounded, upturned lip with a pale edge.
  function blade(
    p: THREE.Vector3,
    a: number,
    width: number,
    length: number,
    lift: number,
    hue: THREE.Color,
    k: number,
    bloom = false,
  ) {
    const u = Math.cos(a),
      v = Math.sin(a);
    const b = vertex(p, hue, k * (bloom ? 0.56 : 0.43));
    const point = (t: number, w: number, y: number) =>
      new V(p.x + u * length * t - v * width * w, p.y + lift * y, p.z + v * length * t + u * width * w);
    const section = (t: number, w: number, y: number, twist: number, light: number) => {
      vertex(point(t, w, y + twist), hue, k * light);
      vertex(point(t, -w, y - twist), hue, k * light * 0.86);
    };
    if (bloom) {
      section(0.27, 0.61, 0.32, 0.03, 0.84);
      section(0.71, 1, 0.77, -0.03, 1.18);
      section(0.94, 0.64, 0.94, -0.02, 1.49);
    } else {
      section(0.23, 0.79, 0.45, -0.065, 0.74);
      section(0.55, 1, 0.88, 0.024, 1.03);
      section(0.84, 0.55, 1.03, 0.053, 1.16);
    }
    vertex(point(1, 0.08, 1), hue, k * (bloom ? 1.57 : 1.22));
    indices.push(
      b,
      b + 1,
      b + 2,
      b + 1,
      b + 3,
      b + 2,
      b + 2,
      b + 3,
      b + 4,
      b + 3,
      b + 5,
      b + 4,
      b + 4,
      b + 5,
      b + 6,
      b + 5,
      b + 7,
      b + 6,
    );
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.39996,
      reach = 0.08 + 0.27 * Math.sqrt(i / 18);
    const h = (tall ? 0.72 : 0.49) * (0.86 + 0.31 * rand() - (0.21 * i) / 18);
    const point = (t: number) => {
      const d = reach * (0.15 + 0.93 * t * (2 - t));
      return new V(Math.cos(a) * d, h * t - 0.03, Math.sin(a) * d);
    };
    for (let n = 0; n <= 4; n++) {
      const p = point(n / 4);
      for (let k = 0; k < 3; k++) {
        const dir = (k * Math.PI * 2) / 3,
          r = 0.006 - 0.00069 * n;
        const j = vertex(
          p.clone().add(new V(r * Math.cos(dir), 0, r * Math.sin(dir))),
          stalk,
          0.44 + n * 0.17,
        );
        if (n) {
          const next = k === 2 ? j - 2 : j + 1;
          indices.push(j - 3, j, next, next, next - 3, j - 3);
        }
      }
    }
    for (let n = 1; n < 9; n++) {
      const p = point(0.081 * n + 0.03 * rand()),
        turn = a + n * 1.6;
      const k = (0.084 + 0.062 * rand()) * (1 - n * 0.049);
      for (const dir of [turn, turn + Math.PI])
        blade(p, dir, tall ? 0.014 : 0.023, k, 0.02 + rand() * 0.044, green, 0.37 + n * 0.073);
    }
    if (i % 5 === 1) continue;
    const rows = tall ? 6 : 3;
    for (let j = 0; j < rows; j++) {
      const p = point(1 - j * (tall ? 0.047 : 0.059));
      for (let b = 0; b < 3; b++) {
        const length = (tall ? 0.016 : 0.024) * (0.63 + rand() * 0.37 + j * 0.124);
        blade(
          p,
          a + j * 1.17 + b * 2.0944,
          0.012,
          length,
          0.019 + rand() * 0.012,
          flower,
          0.68 + rand() * 0.42,
          true,
        );
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
