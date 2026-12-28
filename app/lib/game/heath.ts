import * as THREE from "three";
import type { Heath } from "./plantPatches";
import type { Station } from "./world3d";

// Two low, wind-exposed growth habits. Share one mesh per habit across
// the valley. Keep the seed stream independent of the flowering season.
export function heathShrub(kind: Heath, season: Station) {
  const broom = kind === "broom",
    winter = season === "winter";
  const bloom = broom ? season === "spring" || season === "summer" : season === "summer" || season === "autumn";
  const stem = new THREE.Color(broom ? (winter ? 0x7d803b : 0x687629) : winter ? 0x7b4935 : 0x4d5426);
  const foliage = new THREE.Color(broom ? (winter ? 0x788047 : 0x758635) : winter ? 0x934e39 : 0x667033);
  const flower = new THREE.Color(broom ? 0xffc526 : 0xcd77ac);
  const calyx = new THREE.Color(broom ? 0xaea064 : 0xb37c6c);
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  let seed = broom ? 826 : 350;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function vertex(p: THREE.Vector3, c: THREE.Color, light: number) {
    pos.push(p.x, p.y, p.z);
    colors.push(c.r * light, c.g * light, c.b * light);
    return pos.length / 3 - 1;
  }
  const V = THREE.Vector3;
  // A pair of folded faces catches light along each slender shoot. The
  // terminal bells flare outwards, the small leaves point up the stem.
  function spray(
    p: THREE.Vector3,
    a: number,
    reach: number,
    rise: number,
    width: number,
    tint: THREE.Color,
    brightness: number,
  ) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const mid = new V(dx * reach * 0.69, rise * 0.57, dz * reach * 0.69).add(p);
    const b = vertex(p, tint, brightness * 0.48);
    vertex(mid.clone().add(new V(-dz * width, 0, dx * width)), tint, brightness * 0.81);
    vertex(mid.clone().add(new V(dz * width, 0, -dx * width)), tint, brightness * 0.67);
    vertex(p.clone().add(new V(dx * reach, rise, dz * reach)), tint, brightness * 1.41);
    indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  const count = broom ? 17 : 14;
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + rand() * 0.28,
      r = Math.sqrt(i / count);
    const height = (broom ? 0.69 - 0.33 * r * r : 0.51 - 0.18 * r) * (0.85 + 0.28 * rand());
    const reach = (broom ? 0.51 : 0.34) * r * (0.8 + rand() * 0.36);
    const lean = (rand() - 0.5) * 0.51;
    const point = (t: number) => {
      const angle = a + lean * t;
      const d = reach * (0.15 + 0.89 * t * (2 - t));
      return new V(Math.cos(angle) * d, height * t - 0.047, Math.sin(angle) * d);
    };
    for (let n = 0; n <= 2; n++) {
      const p = point(n / 2);
      for (let j = 0; j < 3; j++) {
        const angle = (j * 2 * Math.PI) / 3,
          radius = (broom ? 0.015 : 0.012) - n * 0.004;
        const id = vertex(
          p.clone().add(new V(radius * Math.cos(angle), 0, radius * Math.sin(angle))),
          stem,
          0.58 + n * 0.15,
        );
        const next = j === 2 ? id - 2 : id + 1;
        if (n) indices.push(id - 3, id, next, next, next - 3, id - 3);
      }
    }
    const tone = 0.65 + rand() * 0.45;
    for (let k = 0; k < 5; k++) {
      const t = 0.16 + 0.126 * k;
      const length = (0.18 - 0.077 * t) * (0.81 + 0.33 * rand());
      const angle = a + k * 1.54;
      for (const dir of [angle, angle + Math.PI]) {
        spray(
          point(t),
          dir,
          length * (0.48 + rand() * 0.54),
          length * (broom ? 1.24 : 0.96),
          broom ? 0.017 : 0.024,
          foliage,
          tone,
        );
      }
    }
    // Rounded green broom with scattered yellow wings. Heather has
    // narrower spikes, with the old bronze calyces persisting in winter.
    for (let k = 0; k < (broom ? 3 : 6); k++) {
      const p = point(1 - k * (broom ? 0.124 : 0.049)),
        angle = a + k * 2.38;
      const vivid = rand() > 0.21 && bloom;
      const color = vivid ? flower : broom ? foliage : calyx;
      const size = (0.78 + rand() * 0.42) * (broom ? 1 : 0.73);
      spray(p, angle, 0.047 * size, 0.039 * size, 0.029 * size, color, 0.78 + rand() * 0.42);
      if (broom || k % 2 === 0)
        spray(p, angle + (broom ? 0.97 : Math.PI), 0.034 * size, 0.054 * size, 0.021 * size, color, 1.08);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
