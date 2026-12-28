import * as THREE from "three";
import { lightPlant } from "./plantLight";

export type FruitKind = "strawberryTree" | "blackberry" | "strawberry";
const V = THREE.Vector3;
const tau = Math.PI * 2;
const golden = 2.399963;
function polar(a: number, radius: number, y: number) {
  return new V(Math.sin(a) * radius, y, Math.cos(a) * radius);
}

// Draw only the fine teeth and venation here. Each blade bends in two
// directions in the mesh, so its highlights move as the camera turns.
function bladeMap(kind: FruitKind) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const x = c.getContext("2d")!;
  const narrow = kind === "strawberryTree",
    round = kind === "strawberry";
  const teeth = narrow ? 22 : round ? 10 : 14;
  const width = (t: number) =>
    61 *
    Math.pow(Math.sin(t * Math.PI), round ? 0.58 : 0.89) *
    (1 + (t - 0.5) * (round ? 0.86 : narrow ? 0.51 : -0.42));
  const mid = (t: number) => 62 + Math.sin(t * 3.8) * 2;
  x.beginPath();
  x.moveTo(62, 256);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < teeth; i++) {
      const t = sign > 0 ? 1 - i / teeth : i / teeth;
      const tip = t - (sign * 0.55) / teeth;
      x.lineTo(mid(t) + sign * width(t) * (narrow ? 0.94 : 0.85), 256 * (1 - t));
      x.lineTo(mid(tip) + sign * width(tip), 256 * (1 - tip) - 4);
    }
    x.lineTo(sign < 0 ? mid(1) : 62, sign < 0 ? 0 : 256);
  }
  const shade = x.createLinearGradient(0, 0, 122, 18);
  shade.addColorStop(0, "#e5e9b7");
  shade.addColorStop(0.45, "#85a386");
  shade.addColorStop(0.54, "#adc09a");
  shade.addColorStop(1, "#f7f4bd");
  x.fillStyle = shade;
  x.fill();
  x.strokeStyle = "#fffbb594";
  for (let i = 1; i < teeth; i++) {
    const t = i / teeth;
    for (const sign of [-1, 1]) {
      const y = 256 * (1 - t);
      x.lineWidth = round ? 3.8 : 2.1;
      x.beginPath();
      x.moveTo(mid(t), y + 22);
      x.lineTo(mid(t) + sign * width(t) * 0.53, y + 13);
      x.lineTo(mid(t) + sign * width(t) * 0.84, y);
      x.stroke();
    }
  }
  x.beginPath();
  x.lineWidth = 3.6;
  for (let i = 0; i <= 20; i++) x.lineTo(mid(i / 20), 256 - i * 12.8);
  x.stroke();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function surface() {
  const pos: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function add(p: THREE.Vector3, color: THREE.Color, light: number, u = 0, v = 0) {
    pos.push(p.x, p.y, p.z);
    rgb.push(color.r * light, color.g * light, color.b * light);
    uv.push(u, v);
    return pos.length / 3 - 1;
  }
  function finish(map?: THREE.Texture) {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    if (map) geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const material = new THREE.MeshPhongMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      ...(map && { map, alphaTest: 0.39, alphaToCoverage: true }),
    });
    lightPlant(material, { leaf: !!map });
    if (map) {
      material.specular.setHex(0x151b12);
      material.shininess = 21;
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { add, indices, finish };
}

export function growCanes(kind: FruitKind) {
  const tree = kind === "strawberryTree",
    wild = kind === "strawberry";
  let seed = tree ? 7123 : wild ? 515 : 2207;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const leaves = surface(),
    stems = surface();
  const bark = new THREE.Color(tree ? 0x643a2e : wild ? 0x677436 : 0x654333);
  const stalk = new THREE.Color(tree ? 0x9c5e36 : 0x738039);
  const young = new THREE.Color(tree ? 0x96a849 : 0x8fa747);
  const green = new THREE.Color(tree ? 0x244e30 : wild ? 0x365e27 : 0x325428);
  const cream = new THREE.Color(0xfff2d9);
  const spots: THREE.Vector3[] = [];

  // Use the very same endpoints for the branch skin, the leaves and the fruit.
  function stem(p: THREE.Vector3, q: THREE.Vector3, r: number, end: number, color = bark, sides = 4) {
    const axis = q.clone().sub(p).normalize();
    const side = axis
      .clone()
      .cross(Math.abs(axis.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0))
      .normalize();
    const up = axis.clone().cross(side);
    let base = 0;
    for (let i = 0; i < sides; i++) {
      const a = (i * tau) / sides;
      const dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      const b = stems.add(p.clone().addScaledVector(dir, r), color, 0.72 + 0.12 * Math.cos(a));
      if (!i) base = b;
      stems.add(q.clone().addScaledVector(dir, end), color, 1.08);
      const n = i + 1 === sides ? base : b + 2;
      stems.indices.push(b, n, b + 1, n, n + 1, b + 1);
    }
    return q;
  }
  function blade(p: THREE.Vector3, a: number, size: number, pitch: number, growth: number) {
    const color = green.clone().lerp(young, growth * growth * (0.14 + 0.6 * random()));
    const right = polar(a + Math.PI / 2, tree ? 0.22 : wild ? 0.42 : 0.34, (random() - 0.5) * 0.26);
    const dir = polar(a, Math.cos(pitch), Math.sin(pitch));
    const shade = (0.44 + growth * 0.59) * (0.76 + random() * 0.42);
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      const axis = p.clone().addScaledVector(dir, t * size);
      axis.y += size * (0.42 * t - 0.54 * t * t);
      for (let j = -1; j <= 1; j++) {
        const v = axis.clone().addScaledVector(right, j * size);
        v.y += Math.abs(j) * size * 0.078;
        const b = leaves.add(v, color, shade * (0.68 + t * 0.52 + 0.08 * Math.abs(j)), 0.5 + 0.5 * j, t);
        if (i && j > -1) leaves.indices.push(b - 4, b - 1, b - 3, b - 3, b - 1, b);
      }
    }
  }
  function compound(p: THREE.Vector3, a: number, size: number, pitch: number, count: number) {
    for (let j = -count; j <= count; j++)
      blade(p, a + 0.93 * j, size * (1 - 0.16 * Math.abs(j)), pitch - 0.1 * Math.abs(j), random());
  }
  function blossom(p: THREE.Vector3, size: number) {
    const center = new THREE.Color(0xe5a51b);
    const start = stems.add(p, center, 1.2);
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      const b = stems.add(p.clone().add(polar(a - 0.63, size * 0.31, 0.002)), center, 1);
      const petal = (angle: number, radius: number) =>
        stems.add(p.clone().add(polar(angle, size * radius, size * (0.22 + random() * 0.23))), cream, 0.95);
      petal(a - 0.55, 0.76);
      petal(a - 0.24, 1);
      petal(a + 0.24, 1);
      petal(a + 0.55, 0.76);
      const next = i < 4 ? b + 5 : start + 1;
      stems.indices.push(start, b, next, b, b + 1, b + 2, b, b + 2, b + 3, b, b + 3, next, next, b + 3, b + 4);
    }
  }

  if (tree) {
    const foot = stem(new V(0.04, -0.055, 0), new V(-0.025, 0.16, 0), 0.062, 0.044, bark, 7);
    for (let i = 0; i < 9; i++) {
      const a = golden * i + random() * 0.37;
      const spread = 0.17 + 0.35 * (i / 9),
        height = 1.13 - 0.55 * (i / 9) + random() * 0.12;
      const fork = i % 3 ? foot : polar(a, 0.043, -0.055);
      const bend = stem(fork, polar(a - 0.72, spread * 0.25, height * 0.31), 0.028, 0.022, bark, 6);
      const elbow = stem(bend, polar(a - 0.27, spread * 0.49, height * 0.44), 0.022, 0.015, bark, 6);
      const tip = stem(elbow, polar(a, spread, height), 0.016, 0.004, bark, 5);
      for (let j = 0; j < 8; j++) {
        const u = j / 8,
          angle = a + (j % 2 ? 1 : -1) * (0.38 + random());
        const start = elbow.clone().lerp(tip, u);
        const end = stem(
          start,
          start.clone().add(polar(angle, 0.12 + random() * 0.16, 0.07 + random() * 0.12)),
          0.006,
          0.002,
        );
        for (let k = 0; k < 10; k++) {
          const t = (k + 1) / 10;
          blade(
            start.clone().lerp(end, t),
            angle + golden * k,
            0.13 + random() * 0.067,
            -0.56 + 0.75 * t + random() * 0.47,
            t,
          );
        }
        if (j === 5 || j === 2) {
          const p = stem(end, end.clone().add(polar(a, 0.07, -0.04)), 0.003, 0.002, stalk);
          spots.push(stem(p, p.clone().add(polar(a, 0.014, -0.068)), 0.002, 0.002, stalk));
        } else if (j === 6) {
          const spray = stem(end, end.clone().add(polar(a, 0.068, -0.066)), 0.002, 0.001, stalk);
          for (let k = 0; k < 5; k++) {
            const bud = end.clone().lerp(spray, 0.2 + 0.2 * k);
            const top = stem(bud, bud.clone().add(polar(k * golden, 0.018, -0.015)), 0.001, 0.001, stalk, 3);
            const bottom = stem(top, top.clone().setY(top.y - 0.018), 0.005, 0.011, cream, 6);
            stem(bottom, bottom.clone().setY(bottom.y - 0.009), 0.011, 0.005, cream, 6);
          }
        }
      }
    }
  } else if (!wild) {
    for (let i = 0; i < 11; i++) {
      const a = golden * i,
        reach = 0.41 + random() * 0.31,
        height = 0.36 + random() * 0.31;
      let p = polar(a, 0.11 + random() * 0.2, -0.035);
      const shoot = stem(p, polar(a + 0.34, reach * 0.71, 0.12 + 0.14 * random()), 0.005, 0.002);
      compound(shoot, a, 0.125, -0.32, 2);
      compound(shoot, a + 1.62, 0.105, 0.31, 1);
      for (let j = 1; j <= 10; j++) {
        const t = j / 10;
        const q = polar(a + 0.24 * Math.sin(t * 5 + i), reach * (0.32 + 0.68 * t * t), height * Math.sin(2.42 * t));
        stem(p, q, 0.009 - 0.005 * t, 0.0085 - 0.005 * t);
        p = q;
        const angle = a + (j % 2 ? 1 : -1) * 1.3;
        const branch = stem(q, q.clone().add(polar(angle, 0.07, 0.045)), 0.003, 0.002, stalk);
        compound(branch, angle, 0.1 + random() * 0.063, 0.5 - t * 0.72, j % 3 === 0 ? 2 : 1);
        stem(q, q.clone().add(polar(angle + 2, 0.018, -0.008)), 0.005, 0.0001, bark, 3);
        if (j === 8 || j === 10) spots.push(stem(p, p.clone().add(polar(a, 0.074, -0.036)), 0.002, 0.0016, stalk));
        if (i % 2 && j === 6)
          blossom(stem(branch, branch.clone().add(polar(a, 0.05, 0.06)), 0.002, 0.001, stalk), 0.022);
      }
    }
  } else {
    const root = new V(0, -0.012, 0);
    for (let i = 0; i < 3; i++) {
      const heart = stem(root, polar(i * golden, 0.016, 0.105), 0.0025, 0.0015, stalk);
      compound(heart, i * golden, 0.049, 0.94, 1);
    }
    for (let i = 0; i < 12; i++) {
      const a = i * golden;
      const fork = stem(root, polar(a, 0.033 + (0.061 * i) / 12, 0.146 - (0.075 * i) / 12), 0.0025, 0.0015, stalk);
      compound(fork, a, 0.061 + random() * 0.02, 0.58 - (1.08 * i) / 12, 1);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9 + random() * 0.19;
      const elbow = stem(root, polar(a, 0.081, 0.11 + random() * 0.04), 0.0017, 0.0012, stalk);
      if (i % 3 === 1) blossom(stem(elbow, polar(a, 0.106, 0.157), 0.0012, 0.001, stalk), 0.021);
      else spots.push(stem(elbow, polar(a, 0.123, 0.082 + random() * 0.022), 0.0012, 0.001, stalk));
    }
  }
  const proto = new THREE.Group();
  proto.add(stems.finish(), leaves.finish(bladeMap(kind)));
  return { proto, spots };
}
