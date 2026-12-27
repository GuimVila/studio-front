import * as THREE from "three";
import { groundLook } from "./groundLook";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { buildStructure } from "./building";
import { heightAt, surfaceHeight, MASIA } from "./world3d";

const tau = Math.PI * 2;
const V = THREE.Vector3;
type Materials = Parameters<typeof buildStructure>[1];

/** One folded mesh for all the leaves, stems and geraniums of the farmhouse. */
function garden() {
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const vertex = (p: THREE.Vector3, c: THREE.Color, light: number) => {
    pos.push(p.x, p.y, p.z);
    rgb.push(c.r * light, c.g * light, c.b * light);
  };
  // The side lobes turn away from the raised midrib, so each blade catches light at a different angle.
  function leaf(
    p: THREE.Vector3,
    length: number,
    angle: number,
    tilt: number,
    roll: number,
    tint: THREE.Color,
    petal = false,
  ) {
    const rot = new THREE.Euler(tilt, roll, angle, "ZXY");
    const start = pos.length / 3;
    const add = (x: number, y: number, z: number, l: number) =>
      vertex(new V(x, y, z).applyEuler(rot).multiplyScalar(length).add(p), tint, l);
    add(0, -0.38, 0.16, 1.05);
    add(0, 0, 0, 0.48);
    for (const sign of [-1, 1]) {
      const first = pos.length / 3;
      add(0.36 * sign, 0.04, -0.04, 0.6);
      add(0.23 * sign, -0.24, 0.05, 0.86);
      add(0.52 * sign, -0.47, -0.04, 1.01);
      add(0.19 * sign, -0.52, 0.07, 0.88);
      add(0, -1, 0.02, 1.22);
      for (let i = 0; i < 5; i++) {
        const a = i ? first + i - 1 : start + 1,
          b = first + i;
        indices.push(start, sign < 0 ? a : b, sign < 0 ? b : a);
      }
    }
    if (petal) return;
    add(-0.013, -0.11, 0.053, 1.53);
    add(0.013, -0.11, 0.053, 1.53);
    add(0, -0.85, 0.075, 1.28);
    indices.push(start + 12, start + 13, start + 14);
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    const canopy = new THREE.Mesh(geo, mat);
    canopy.castShadow = canopy.receiveShadow = true;
    return canopy;
  }
  return { leaf, finish };
}

export function dressFarm(yard: THREE.Group, materials: Materials, origin: [number, number]) {
  const [ox, oz] = origin,
    floor = heightAt(ox, oz),
    front = MASIA.frontZ;
  let seed = 913;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const jitter = (amount: number) => (rand() * 2 - 1) * amount;
  const mat = (color: string, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness: metalness ? 0.53 : 0.92 });
  const iron = mat("#372f27", 0.64),
    rust = mat("#76513a", 0.35),
    earth = mat("#47311d");
  const clay = mat("#9d5031"),
    rim = mat("#bf754d"),
    wood = materials.planks;
  const { leaf, finish } = garden();
  function add(geo: THREE.BufferGeometry, surface: THREE.Material, x: number, y: number, z: number, parent = yard) {
    const obj = new THREE.Mesh(geo, surface);
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function flowerBed(x: number, y: number, z: number, span: number) {
    const greens = ["#324319", "#566024", "#536b31", "#738237"].map((c) => new THREE.Color(c));
    for (let i = 0; i < 100; i++) {
      const a = rand() * tau;
      const base = new V(x + jitter(span), y + jitter(0.09), z + jitter(0.12));
      leaf(base, 0.085 + rand() * 0.16, a, jitter(1.05), jitter(0.8), greens[i % 4]!);
      if (i % 5) continue;
      const flower = base.clone().add(new V(0, 0.12 + rand() * 0.07, 0.04));
      const red = new THREE.Color(i % 3 ? "#cd3320" : "#981b16");
      for (let k = 0; k < 7; k++)
        leaf(flower, 0.05 + rand() * 0.045, (k * tau) / 7, jitter(0.76), jitter(0.64), red, true);
    }
  }
  // Clay troughs sit just below the window sills on wrought iron brackets.
  for (const x of [-4.2, 4.2, 0]) {
    const y = x === 0 ? 5.26 : 4.64,
      z = front + (x === 0 ? 1.04 : 0.32);
    add(new RoundedBoxGeometry(1.36, 0.23, 0.33, 1, 0.024), clay, x, y, z);
    add(new RoundedBoxGeometry(1.42, 0.061, 0.39, 1, 0.015), rim, x, y + 0.1, z);
    for (const side of [-0.49, 0.49]) {
      add(new THREE.BoxGeometry(0.045, 0.31, 0.043), iron, x + side, y - 0.12, z + 0.175);
      add(new THREE.BoxGeometry(0.052, 0.035, 0.56), iron, x + side, y - 0.14, z - 0.08);
      add(new THREE.TorusGeometry(0.117, 0.017, 5, 16).rotateY(1.57), iron, x + side, y - 0.27, z - 0.14);
    }
    flowerBed(x, y + 0.21, z, 0.61);
  }
  for (const [x, z, k] of [
    [-3.1, 6.27, 1],
    [-2.58, 6.58, 0.65],
    [5.35, 6.51, 0.94],
  ] as const) {
    const section = [
      [0.13, 0],
      [0.17, 0.032],
      [0.23, 0.32],
      [0.225, 0.4],
      [0.26, 0.412],
      [0.26, 0.46],
      [0.215, 0.46],
      [0.21, 0.4],
    ];
    add(
      new THREE.LatheGeometry(
        section.map(([r, y]) => new THREE.Vector2(r! * k, y! * k)),
        28,
      ),
      clay,
      x,
      0,
      z,
    );
    add(new THREE.CylinderGeometry(0.216 * k, 0.2 * k, 0.025, 20), earth, x, 0.412 * k, z);
    flowerBed(x, 0.47 * k, z, 0.16 * k);
  }

  // The creeper follows the corners and the eave. Strands trail over the stonework.
  const ivy = ["#2b3818", "#3f4b24", "#4c5c24", "#52672b", "#758039", "#46581e"].map((c) => new THREE.Color(c));
  function vine(path: THREE.Vector3[], width: number) {
    const curve = new THREE.CatmullRomCurve3(path),
      length = curve.getLength();
    add(new THREE.TubeGeometry(curve, Math.ceil(length * 5), 0.012, 4), earth, 0, 0, 0);
    for (let i = 0; i < length * 95; i++) {
      const t = rand(),
        p = curve.getPoint(t),
        spread = width * (0.32 + 0.68 * (1 - t));
      p.x += jitter(spread);
      p.y += jitter(0.13);
      p.z += jitter(0.085);
      leaf(
        p,
        (0.11 + rand() * 0.165) * (1 - 0.4 * t),
        jitter(1.6),
        jitter(0.84),
        jitter(1.14),
        ivy[Math.floor(rand() * ivy.length)]!,
      );
    }
  }
  for (const s of [-1, 1]) {
    const corner = s * 6.19;
    const point = (x: number, y: number) => new V(s * x, y, front + 0.23 + jitter(0.035));
    vine(
      [new V(corner, 0.07, front + 0.21), point(5.94, 1.9), point(6.26, 3.8), point(6.07, 5.6), point(5.88, 6.58)],
      0.38,
    );
    const reach = s === -1 ? 4.6 : 1.95;
    const roof = (k: number) => 6.24 + k * 0.362;
    vine([point(6.24, 5.65), point(6.08, 6.21), point(5.2, 6.58), point(6.15 - reach, roof(reach))], 0.29);
    for (let i = 0; i < reach * 4; i++) {
      const k = rand() * reach,
        x = 6.16 - k,
        y = roof(k),
        d = 0.25 + rand() ** 2 * 1.22;
      vine([point(x, y), point(x + 0.06, y - d * 0.5), point(x + jitter(0.15), y - d)], 0.12);
    }
    vine([point(6.13, 2.4), point(5.64, 3.22), point(4.5, 3.62), point(s > 0 ? 3.28 : 4.06, 3.51)], 0.21);
    for (let i = 0; i < 6; i++)
      vine([point(5.95, 1.95), point(5.98 - i * 0.12, 1.34), point(5.98 - i * 0.19, 0.68 + jitter(0.35))], 0.18);
  }
  yard.add(finish());

  // A coopered cask with individually curved staves, iron bands and rivets.
  const bx = 6.36,
    bz = 6.14;
  for (let i = 0; i < 18; i++) {
    const profile = Array.from(
      { length: 7 },
      (_, k) => new THREE.Vector2(0.379 + 0.068 * Math.sin((k * Math.PI) / 6), k * 0.176),
    );
    add(new THREE.LatheGeometry(profile, 2, (tau * i) / 18, tau / 18 - 0.009), wood, bx, 0, bz);
  }
  add(new THREE.CylinderGeometry(0.38, 0.38, 1.02, 36), wood, bx, 0.51, bz);
  for (const h of [0.075, 0.26, 0.81, 1]) {
    const r = 0.389 + 0.068 * Math.sin((h * Math.PI) / 1.055);
    add(new THREE.CylinderGeometry(r, r, 0.065, 36, 1, true), iron, bx, h, bz);
    for (let i = 0; i < 9; i++)
      add(
        new THREE.SphereGeometry(0.014, 6, 4),
        rust,
        bx + Math.cos((i * tau) / 9) * r,
        h,
        bz + Math.sin((i * tau) / 9) * r,
      );
  }
  const wheel = new THREE.Group();
  wheel.position.set(6.99, 0.64, 6.37);
  wheel.rotation.set(-0.25, 0.25, -0.11);
  yard.add(wheel);
  add(new THREE.TorusGeometry(0.606, 0.053, 7, 48), wood, 0, 0, 0, wheel);
  add(new THREE.CylinderGeometry(0.664, 0.664, 0.092, 48, 1, true).rotateX(Math.PI / 2), iron, 0, 0, 0, wheel);
  add(new THREE.CylinderGeometry(0.108, 0.129, 0.25, 14).rotateX(Math.PI / 2), wood, 0, 0, 0, wheel);
  add(new THREE.CylinderGeometry(0.061, 0.061, 0.27, 12).rotateX(Math.PI / 2), iron, 0, 0, 0, wheel);
  for (let i = 0; i < 6; i++)
    add(new THREE.CylinderGeometry(0.025, 0.034, 1.19, 7), wood, 0, 0, 0, wheel).rotation.z = (i * Math.PI) / 6;

  // Rounded stones set into the earth. Stagger the joints, then let the paving break up towards the path.
  const slate = ["#89755d", "#786d60", "#6c5e51", "#827360"].map((color) => {
    const m = (materials.paving as THREE.MeshStandardMaterial).clone();
    m.color.set(color);
    m.map = (materials.rock as THREE.MeshStandardMaterial).map;
    m.normalScale.set(0.56, 0.56);
    // Warm weathered slate, with mineral flecks and rain-polished faces.
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uRain = groundLook.rain;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uRain;")
        .replace(
          "#include <map_fragment>",
          `
        #ifdef USE_MAP
        vec3 vein = texture2D(map, vMapUv).rgb;
        float grain = dot(vein,vec3(.31,.59,.10));
        diffuseColor.rgb *= (.44 + grain*2.52) * vec3(1.,1.05,1.13) * (1.-.33*uRain);
        #endif`,
        )
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = .88 - .59 * uRain;");
    };
    m.customProgramCacheKey = () => "worn-pavers";
    m.polygonOffset = false;
    return m;
  });
  for (let row = 0; row < 18; row++) {
    const z = 6.62 + row * 0.43;
    for (let j = -3; j <= 3; j++) {
      if (rand() < Math.max(0, (row - 3) * 0.039 + Math.abs(j) * 0.071)) continue;
      const x = (j + ((row % 2) - 0.5) * 0.51) * 0.65 + Math.pow(row / 17, 1.44) * 4.23 + jitter(0.05);
      const dz = z + jitter(0.04),
        h = surfaceHeight(ox + x, oz + dz) - floor;
      const geo = new RoundedBoxGeometry(0.59 + jitter(0.067), 0.14, 0.383 + jitter(0.05), 2, 0.067);
      const pos = geo.getAttribute("position");
      const yaw = jitter(0.16),
        cos = Math.cos(yaw),
        sin = Math.sin(yaw);
      for (let i = 0; i < pos.count; i++) {
        const a = pos.getX(i),
          b = pos.getZ(i);
        const u = a + 0.061 * Math.sin(7 * b + 11 * a + x);
        const v = b + 0.032 * Math.sin(11 * a + 9 * b + z);
        const ground = surfaceHeight(ox + x + u * cos + v * sin, oz + dz + v * cos - u * sin);
        geo.getAttribute("uv").setXY(i, (x + u) * 0.63, (dz + v + pos.getY(i) * 0.56) * 0.63);
        pos.setXYZ(i, u, pos.getY(i) + ground - floor - h + 0.012 * Math.sin(10 * a + 9 * b), v);
      }
      geo.computeVertexNormals();
      const p = add(geo, slate[Math.floor(rand() * 4)]!, x, h - 0.048 + jitter(0.011), dz);
      p.rotation.y = yaw;
    }
  }
}
