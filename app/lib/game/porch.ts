import * as THREE from "three";
import { gallery } from "./masonry";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// A curved clay cap has a dark underside and overlaps the mouth of the
// previous one. Build all the cap tiles into a single coloured mesh.
function roofTrim() {
  const pos: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const clay = new THREE.Color();
  function course(x: number, y: number, z: number, axis: THREE.Vector3, count: number, run: number, radius: number) {
    const across = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(across, axis);
    const p = new THREE.Vector3(),
      step = run / count,
      sections = radius > .15 ? 9 : 5;
    for (let i = 0; i < count; i++) {
      const n = Math.sin(i * 9.34 + x * 18 + y + z * 47.5);
      clay.setHSL(0.044 + 0.009 * n, 0.49 + 0.04 * n, 0.37 + 0.049 * Math.sin(i * 21.35 + z), THREE.SRGBColorSpace);
      for (let j = 0; j <= sections; j++) {
        const a = (Math.PI * j) / sections;
        const k = pos.length / 3;
        for (const [offset, width, shade] of [
          [-0.052, 0.8, 0.67],
          [step, 1, 1],
          [step, 0.845, 0.63],
          [-0.052, 0.68, 0.44],
        ] as const) {
          const r = radius * (width + 0.027 * n);
          p.set(x, y + 0.008 * n, z)
            .addScaledVector(axis, i * step + offset)
            .addScaledVector(across, r * Math.cos(a))
            .addScaledVector(up, r * Math.sin(a));
          pos.push(p.x, p.y, p.z);
          colors.push(clay.r * shade, clay.g * shade, clay.b * shade);
        }
        if (j > 0) for (let f = 0; f < 3; f++) index.push(k + f - 4, k + f, k + f + 1, k + f - 4, k + f + 1, k + f - 3);
      }
    }
  }
  for (const s of [-1, 1]) {
    const axis = new THREE.Vector3(s, -2.35 / 6.5, 0).normalize();
    for (let row = 0; row < 41; row++) {
      const edge = row===0 || row===40;
      course(0, 8.862, 6.08 - row * .302, axis, 20, 7.69, edge ? .157 : .123);
    }
  }
  const lean = new THREE.Vector3(-Math.cos(.3), -Math.sin(.3), 0);
  for (let row=0; row<26; row++) course(-6.34,4.924,2.88-row*.309,lean,14,5.48,.127);
  course(0, 8.92, -6.18, new THREE.Vector3(0, 0, 1), 33, 12.61, 0.216);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const caps = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ roughness: 0.89, vertexColors: true, side: THREE.DoubleSide }),
  );
  caps.castShadow = caps.receiveShadow = true;
  return caps;
}

// Light from a recess behind small panes. The two sides of the drawn curtains
// meet at the rail and open at the foot of the window.
function glassTexture() {
  const c = document.createElement("canvas");
  c.width = 192;
  c.height = 256;
  const g = c.getContext("2d")!,
    img = g.createImageData(c.width, c.height);
  for (let j = 0; j < c.height; j++)
    for (let i = 0; i < c.width; i++) {
      const u = i / c.width,
        v = j / c.height,
        k = (j * c.width + i) * 4;
      const edge = Math.min(u, 1 - u),
        bound = 0.107 + 0.16 * Math.abs(v - 0.54) ** 0.63;
      const seam = Math.min(edge, v, 1 - v);
      let lamp = 0.37 + 0.95 * Math.exp(-((u - 0.61) ** 2 * 10 + (v - 0.66) ** 2 * 6));
      if (edge < bound) lamp *= 0.49 + 0.26 * Math.cos((edge / bound) * 22.2);
      lamp *= THREE.MathUtils.smoothstep(seam, 0, 0.07);
      img.data[k] = Math.min(255, lamp * 243);
      img.data[k + 1] = Math.min(255, lamp * 199);
      img.data[k + 2] = Math.min(255, lamp * 154);
      img.data[k + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function halo() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!,
    grad = g.createRadialGradient(64, 64, 1, 64, 64, 64);
  for (const [stop, alpha] of [
    [0, 1],
    [0.12, 0.66],
    [0.28, 0.25],
    [0.56, 0.075],
    [1, 0],
  ] as const)
    grad.addColorStop(stop, `rgba(255,255,255,${alpha})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const light = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c),
      color: "#ffab50",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  return light;
}

export function fitPorch(root: THREE.Group, yard: THREE.Group, wood: THREE.Material, front: number) {
  const iron = new THREE.MeshStandardMaterial({ color: "#322d26", metalness: 0.73, roughness: 0.45 });
  const copper = new THREE.MeshStandardMaterial({ color: "#ac6d36", metalness: 0.78, roughness: 0.38 });
  const brass = new THREE.MeshStandardMaterial({ color: "#d4a25a", metalness: 0.72, roughness: 0.31 });
  const oak = new THREE.MeshStandardMaterial({ color: "#493426", roughness: 0.78 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, group = yard) => {
    const part = new THREE.Mesh(geo, m);
    part.position.set(x, y, z);
    part.receiveShadow = part.castShadow = true;
    group.add(part);
    return part;
  };
  const beam = (x: number, y: number, z: number, w: number, h: number, d: number, mat = wood) =>
    add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const stud = (x: number, y: number, z: number, r = 0.022, mat = brass) =>
    add(new THREE.SphereGeometry(r, 9, 6), mat, x, y, z);
  const sweep = (points: number[][], r: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    return add(new THREE.TubeGeometry(curve, points.length * 3, r, 6, false), mat, 0, 0, 0);
  };
  gallery(yard, new THREE.MeshStandardMaterial({ color: "#bcaa8f", roughness: .91 }), wood, iron, brass);
  yard.add(roofTrim());
  const slope = Math.atan(2.35 / 6.5);
  for (const side of [-1, 1]) {
    // Carved bargeboards, with a moulding just under the cap tiles.
    for (const [y, d, h] of [
      [8.71, 0.14, 0.204],
      [8.61, 0.19, 0.034],
      [8.8, 0.18, 0.035],
    ] as const) {
      beam(side * 3.59, y - (3.59 * 2.35) / 6.5, 6.137, 7.64, h, d).rotation.z = -side * slope;
    }
    for (let i = 0; i < 6; i++) {
      const x = side * (i + 0.45) * 1.16,
        y = 8.75 - (Math.abs(x) * 2.35) / 6.5;
      beam(x, y - 0.265, 5.94, 0.235, 0.123, 0.45);
      beam(x, y - 0.39, 5.74, 0.146, 0.15, 0.57).rotation.x = -0.69;
      stud(x, y - 0.255, 6.17, 0.029, copper);
    }
    // Iron straps taper into a pair of turned finials. Individual brass studs
    // are still visible from the path, where a flat door loses its silhouette.
    for (const y of [0.46, 1.94]) {
      for (let i = 0; i < 6; i++) stud(side * (0.42 + 0.143 * i), y, front - 0.209);
      for (const flip of [-1, 1]) {
        const z = front - 0.213;
        sweep(
          [
            [side * 0.63, y, z],
            [side * 0.48, y + 0.036 * flip, z],
            [side * 0.38, y + 0.133 * flip, z],
            [side * 0.3, y + 0.112 * flip, z],
            [side * 0.3, y + 0.06 * flip, z],
          ],
          0.018,
          iron,
        );
        stud(side * 0.3, y + 0.061 * flip, z, 0.026, copper);
      }
    }
    const cx = side * 0.22;
    const plate = add(
      new THREE.CylinderGeometry(0.13, 0.13, 0.025, 8).rotateX(Math.PI / 2),
      iron,
      cx,
      1.37,
      front - 0.248,
    );
    plate.scale.y = 1.46;
    stud(cx, 1.48, front - 0.23, 0.028);
    stud(cx, 1.345, front - 0.204, 0.049, copper);
    add(new THREE.TorusGeometry(0.102, 0.019, 8, 28), copper, cx, 1.25, front - 0.193).rotation.x = 0.18;
  }
  const paneMap = glassTexture();
  const windows = [0, 1, 2].map(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#13232c",
        roughness: 0.2,
        metalness: 0.41,
        emissive: "#ffad5c",
        emissiveMap: paneMap,
        emissiveIntensity: 0,
        envMapIntensity: 1.75,
      }),
  );
  for (const [x, y, w, h, room] of [
    [-4.2, 1.5, 0.8, 1, 0],
    [4.2, 1.5, 0.8, 1, 2],
    [-4.2, 4.75, 1.1, 1.4, 1],
    [0, 4.75, 1.1, 1.4, 1],
    [4.2, 4.75, 1.1, 1.4, 1],
    [0, 7.3, 0.65, 0.75, 2],
  ] as const) {
    const z = front - 0.336;
    add(new THREE.PlaneGeometry(w, h), windows[room]!, x, y + h / 2, z).castShadow = false;
    for (const side of [-1, 1]) {
      beam(x + side * (w / 2 - 0.022), y + h / 2, z + 0.034, 0.052, h, 0.084, oak);
      beam(x, y + h / 2 + side * (h / 2 - 0.02), z + 0.035, w, 0.045, 0.086, oak);
      if (h > 1) beam(x + side * w * 0.256, y + h / 2, z + 0.025, 0.018, h, 0.036, oak);
    }
    beam(x, y + h * 0.32, z + 0.025, w, 0.025, 0.048, oak);
    if (h <= 1) beam(x, y + h * 0.68, z + 0.025, w, 0.025, 0.048, oak);
  }
  // An independent doorway sconce. The quest's movable post and the
  // light in the upper rooms still belong to the bell restoration.
  const x = 2.76,
    y = 2.76,
    z = front + 0.62;
  beam(x, y + 0.305, front + 0.05, 0.135, 0.49, 0.09, iron);
  sweep(
    [
      [x, y + 0.19, front + 0.07],
      [x, y + 0.535, front + 0.32],
      [x, y + 0.565, z],
      [x, y + 0.425, z + 0.043],
      [x, y + 0.41, z],
    ],
    0.029,
    iron,
  );
  add(new THREE.TorusGeometry(0.074, 0.016, 7, 18).rotateY(1.57), copper, x, y + 0.351, z);
  add(new THREE.CylinderGeometry(0.063, 0.282, 0.18, 6), copper, x, y + 0.262, z);
  add(new THREE.CylinderGeometry(0.222, 0.137, 0.096, 6), iron, x, y - 0.25, z);
  for (const sign of [-1, 1]) add(new THREE.CylinderGeometry(0.227, 0.227, 0.028, 6), brass, x, y + 0.19 * sign, z);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    add(new THREE.CylinderGeometry(0.015, 0.015, 0.39, 6), iron, x + Math.sin(a) * 0.207, y, z + Math.cos(a) * 0.207);
  }
  stud(x, y - 0.337, z, 0.049, copper);
  const ember = new THREE.MeshStandardMaterial({
    color: "#9d682e",
    roughness: 0.34,
    emissive: "#ffb453",
    emissiveIntensity: 0,
  });
  const lamp = add(new THREE.CylinderGeometry(0.194, 0.18, 0.368, 6), ember, x, y, z);
  lamp.castShadow = false;
  const bloom = halo();
  bloom.position.set(x, y, z + 0.23);
  bloom.scale.setScalar(2.95);
  root.add(bloom);
  const spill = new THREE.PointLight("#ffb666", 0, 6.25, 1.76);
  spill.position.set(x - 0.12, y - 0.2, z + 0.18);
  function update(sun: number, time: number, quiet: boolean, repaired: boolean) {
    const evening = 1 - THREE.MathUtils.smoothstep(sun, 0.14, 0.94);
    const wick = evening * (quiet ? 1 : 1 + 0.018 * Math.sin(time * 4.8) + 0.026 * Math.sin(time * 8.15));
    spill.intensity = wick * 8.8;
    bloom.visible = wick > 0.005;
    bloom.material.opacity = 0.55 * wick;
    ember.emissiveIntensity = 0.08 + wick * 4.4;
    windows[0]!.emissiveIntensity = 0.04 + wick * 2.05;
    windows[1]!.emissiveIntensity = repaired ? 0.24 + evening * 3.5 : 0;
    windows[2]!.emissiveIntensity = 0.03 + evening * 0.67;
  }
  return { spill, update };
}
