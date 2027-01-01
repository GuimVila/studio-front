import * as T from "three";

type Palette = Record<"stone" | "ashlar" | "render" | "wood" | "tile" | "iron" | "dark", T.Material>;
const tau = Math.PI * 2;
const sails = 6;
const span = 5.59;

// Six cut pieces of linen on a single moving mesh. The cloth bows out
// between battens, with a tighter fold on the luff and a loose trailing hem.
function linen() {
  const pos: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const widths = [0, 0.045, 0.09, 0.19, 0.3, 0.44, 0.55, 0.68, 0.78, 0.87, 0.94, 0.98, 1];
  const rows = 30;
  const flax = new T.Color("#eddbb6"),
    ochre = new T.Color("#a65131");
  for (let k = 0; k < sails; k++) {
    const a = (k * tau) / sails,
      c = Math.cos(a),
      s = Math.sin(a);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        length = 1.39 + 4.08 * t;
      for (let i = 0; i < widths.length; i++) {
        const f = widths[i]!,
          bow = Math.sin(f * Math.PI);
        const fold = Math.sin(t * 5 * Math.PI) ** 2;
        const x = 0.33 + bow * (0.13 + 0.095 * fold) + 0.022 * Math.sin(9 * t + f * 16) * bow;
        const y = length + 0.12 * f - 0.12 * bow * (1 - t);
        const z = 0.045 + f * (0.65 + 0.54 * t - 0.058 * fold);
        const n = pos.length / 3,
          next = n + widths.length;
        pos.push(x, y * c - z * s, z * c + y * s);
        const dye = j === rows - 2 || j === rows - 3 || j === 1 ? ochre : flax;
        const light =
          (i === 0 || i === widths.length - 1 ? 0.68 : 1) * (0.78 + 0.18 * fold + 0.04 * Math.cos(f * 34 + t));
        rgb.push(dye.r * light, dye.g * light, dye.b * light);
        uv.push(f, t);
        if (j < rows && i < widths.length - 1) idx.push(n, next, n + 1, n + 1, next, next + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export function windmill(g: T.Group, m: Palette) {
  function put(parent: T.Group, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
    const piece = new T.Mesh(geo, mat);
    piece.position.set(x, y, z);
    if (mat.userData.realKind) piece.userData.kind = mat.userData.realKind;
    piece.castShadow = piece.receiveShadow = true;
    parent.add(piece);
    return piece;
  }
  function course(mat: T.Material, base: number, top: number, y: number, h: number) {
    put(g, new T.CylinderGeometry(top, base, h, 40), mat, 0, y + h / 2);
  }
  const timber = m.wood.clone();
  timber.userData.realKind = "movingWood";
  const pine = m.wood.clone();
  pine.userData.realKind = "shutter0";
  const upright = new T.Vector3(0, 1, 0);
  function strut(parent: T.Group, mat: T.Material, from: number[], to: number[], radius: number, end = radius) {
    const p = new T.Vector3().fromArray(from),
      d = new T.Vector3().fromArray(to).sub(p);
    const part = put(parent, new T.CylinderGeometry(end, radius, d.length(), 7), mat);
    part.position.copy(p).addScaledVector(d, 0.5);
    part.quaternion.setFromUnitVectors(upright, d.normalize());
  }
  // The dressed sill sits over a deep stone footing. Narrower plaster
  // courses leave enough room for the cap and the sweep of the sails.
  course(m.stone, 3.28, 3.1, -0.58, 2.38);
  course(m.ashlar, 3.16, 3.1, 1.8, 0.17);
  course(m.render, 3.03, 2.47, 1.97, 6.41);
  course(m.stone, 2.51, 2.58, 7.99, 0.29);
  course(m.ashlar, 2.59, 2.72, 8.28, 0.19);
  course(m.wood, 2.68, 2.68, 8.47, 0.24);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    const rafter = put(g, new T.BoxGeometry(0.15, 0.19, 0.65), m.wood, 2.7 * Math.sin(a), 8.56, 2.7 * Math.cos(a));
    rafter.rotation.y = a;
  }
  // Overlapping courses, hips and a copper-coloured ridge cap.
  for (let j = 0; j < 6; j++) {
    const r = 3.08 - 0.48 * j;
    course(m.tile, r, r - 0.51, 8.65 + j * 0.405, 0.44);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12,
      x = Math.sin(a),
      z = Math.cos(a);
    strut(g, m.tile, [3.06 * x, 8.68, 3.06 * z], [0.16 * x, 11.12, 0.16 * z], 0.073, 0.046);
  }
  course(m.iron, 0.26, 0.055, 11.04, 0.46);
  put(g, new T.SphereGeometry(0.115, 10, 7), m.iron, 0, 11.54);
  // Recesses with wedge-shaped voussoirs, sills and open louvred shutters.
  for (const [a, y] of [
    [0, 4.7],
    [1.57, 3.55],
    [3.14, 4.7],
    [-1.57, 3.55],
    [0.79, 6.76],
    [-2.35, 6.76],
  ] as const) {
    const frame = new T.Group();
    g.add(frame);
    frame.rotation.y = a;
    const r = 3.03 - (y - 1.97) * 0.087;
    frame.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    const box = (mat: T.Material, w: number, h: number, d: number, x: number, b: number, z: number) =>
      put(frame, new T.BoxGeometry(w, h, d), mat, x, b, z);
    box(m.dark, 0.76, 1.03, 0.22, 0, -0.04, 0.019);
    put(frame, new T.CircleGeometry(0.38, 15, 0, Math.PI), m.dark, 0, 0.47, 0.13);
    for (let i = 0; i < 7; i++) {
      const t = (Math.PI * (i + 0.5)) / 7;
      box(m.ashlar, 0.228, 0.226, 0.41, 0.49 * Math.cos(t), 0.47 + 0.49 * Math.sin(t), 0.019).rotation.z = t;
    }
    box(m.ashlar, 1.41, 0.15, 0.63, 0, -0.62, 0.08);
    box(m.wood, 0.046, 1.38, 0.05, 0, 0.14, 0.15);
    box(m.wood, 0.76, 0.045, 0.05, 0, 0.42, 0.15);
    for (const sign of [-1, 1]) {
      box(m.ashlar, 0.2, 1.025, 0.43, 0.48 * sign, -0.04, 0.014);
      if (y > 6) continue;
      box(pine, 0.385, 1.08, 0.07, 0.8 * sign, -0.03, 0.127);
      for (const b of [-0.4, 0.31]) box(m.iron, 0.414, 0.061, 0.041, 0.79 * sign, b, 0.174);
    }
  }
  // A fixed bearing and lintel on the east wall. Everything beyond
  // the bearing is batched in axle space by mergeStatic.
  put(g, new T.BoxGeometry(0.6, 1.14, 1.23), m.ashlar, 2.48, 7);
  put(g, new T.BoxGeometry(0.68, 0.16, 1.52), m.wood, 2.49, 7.62);
  const rotor = new T.Group();
  rotor.name = "blades";
  rotor.position.set(3.21, 7, 0);
  g.userData.blades = rotor;
  g.add(rotor);
  const axle = (material: T.Material, r: number, len: number, x: number) =>
    put(rotor, new T.CylinderGeometry(r, r, len, 16).rotateZ(Math.PI / 2), material, x);
  axle(timber, 0.255, 1.67, -0.1);
  axle(timber, 0.47, 0.48, 0.28);
  for (const x of [0.052, 0.51]) axle(m.iron, 0.485, 0.08, x);
  axle(m.iron, 0.287, 0.12, 0.733);
  axle(timber, 0.176, 0.09, 0.823);
  const cloth = put(
    rotor,
    linen(),
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.96 }),
  );
  cloth.name = "Linen sails";
  for (let k = 0; k < sails; k++) {
    const arm = new T.Group();
    arm.rotation.x = (k * tau) / sails;
    rotor.add(arm);
    strut(arm, timber, [0.24, 0.36, 0], [0.24, span, 0], 0.118, 0.052);
    strut(arm, timber, [0.25, 1.35, 0.72], [0.25, span, 1.27], 0.034, 0.029);
    for (let j = 0; j <= 5; j++) {
      const y = 1.39 + 0.816 * j;
      strut(arm, timber, [0.25, y, -0.19], [0.25, y + 0.124, 0.8 + j * 0.111], 0.034, 0.026);
    }
    // Shrouds link the mast tips and take the pull back to the boss.
    strut(arm, m.iron, [0.84, 0, 0], [0.24, span, 0], 0.016);
    strut(arm, m.iron, [0.24, span, 0], [0.24, span * Math.cos(tau / sails), span * Math.sin(tau / sails)], 0.013);
  }
  return rotor;
}
