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
  function blade(
    p: THREE.Vector3,
    a: number,
    width: number,
    length: number,
    lift: number,
    hue: THREE.Color,
    k: number,
  ) {
    const u = Math.cos(a),
      v = Math.sin(a);
    const middle = p.clone().add(new V(length * u * 0.52, lift * 0.72, length * v * 0.52));
    const b = vertex(p, hue, k * 0.4);
    vertex(middle.clone().add(new V(-v * width, -width * 0.41, u * width)), hue, k * 0.76);
    vertex(middle, hue, k * 1.14);
    vertex(middle.clone().add(new V(v * width, -width * 0.51, -u * width)), hue, k * 0.89);
    vertex(p.clone().add(new V(length * u, lift, length * v)), hue, k * 1.26);
    indices.push(b, b + 1, b + 2, b + 2, b + 1, b + 4, b, b + 2, b + 3, b + 3, b + 2, b + 4);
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
        const j = vertex(p.clone().add(new V(r * Math.cos(dir), 0, r * Math.sin(dir))), stalk, 0.44 + n * 0.17);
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
      for (let b = 0; b < 4; b++) {
        const length = (tall ? 0.016 : 0.024) * (0.63 + rand() * 0.37 + j * 0.124);
        blade(p, a + j + b * 1.57, 0.013, length, 0.021 + rand() * 0.012, flower, 0.67 + rand() * 0.6);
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
