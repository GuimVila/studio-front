import * as T from "three";
import type { CropStage } from "./strawberries";

const turn = Math.PI * 2;
const V = T.Vector3;

// Two rooted plants per metre. The stem, folded leaves, bracts, two
// staggered whorls of ray florets and seed disk share one indexed mesh.
export function sunflowerStand(stage: CropStage) {
  const pos: number[] = [],
    rgb: number[] = [],
    idx: number[] = [];
  const c = new T.Color();
  const vertex = (p: T.Vector3, color: number, light: number) => {
    pos.push(p.x, p.y, p.z);
    c.setHex(color).multiplyScalar(light);
    rgb.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  function blade(
    start: T.Vector3,
    axis: T.Vector3,
    side: T.Vector3,
    up: T.Vector3,
    width: number,
    bow: number,
    tint: number,
    petal = false,
  ) {
    const n = petal ? 3 : 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        wave = Math.sin(t * Math.PI);
      const w =
        width *
        (0.032 +
          Math.pow(wave, petal ? 0.62 : 0.87) *
            (petal ? 0.72 + t * 0.55 : 1.28 - 0.74 * t));
      const p = start
        .clone()
        .addScaledVector(axis, t)
        .addScaledVector(up, bow * wave);
      const k = vertex(
        p.clone().addScaledVector(side, -w),
        tint,
        0.56 + t * 0.56,
      );
      vertex(p.clone().addScaledVector(up, w * 0.32), tint, 0.8 + t * 0.59);
      vertex(p.clone().addScaledVector(side, w), tint, 0.45 + t * 0.61);
      if (i)
        idx.push(
          k - 3,
          k,
          k - 2,
          k - 2,
          k,
          k + 1,
          k - 2,
          k + 1,
          k - 1,
          k - 1,
          k + 1,
          k + 2,
        );
    }
  }
  for (const sign of [-1, 1]) {
    const blooming = stage === "ripe",
      sprout = stage === "flower";
    const h = (sprout ? 0.28 : blooming ? 1.46 : 0.95) * (1 + sign * 0.103);
    const yaw = sign * 0.55 - 0.2,
      pitch = blooming ? 0.08 - 0.22 * sign : 0.72;
    const forward = new V(Math.sin(yaw), 0, Math.cos(yaw));
    const stem = (t: number) =>
      new V(sign * 0.239, t * h, 0.094 * sign).addScaledVector(
        forward,
        0.082 * t * t * h,
      );
    for (let i = 0; i <= 5; i++) {
      const p = stem(i / 5);
      for (let j = 0; j < 6; j++) {
        const a = (turn * j) / 6,
          r = (sprout ? 0.011 : 0.019) * (1 - (0.38 * i) / 5);
        const k = vertex(
          new V(p.x + r * Math.sin(a), p.y, p.z + r * Math.cos(a)),
          0x91a339,
          0.62 + 0.08 * i,
        );
        const next = k + (j === 5 ? -5 : 1);
        if (i) idx.push(k - 6, next - 6, k, k, next - 6, next);
      }
    }
    const leaves = sprout ? 5 : 10;
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4 + sign * 1.6,
        t = 0.09 + (0.78 * i) / leaves;
      const l = (sprout ? 0.135 : 0.31) * (0.65 + 0.4 * Math.sin(Math.PI * t));
      const u = new V(Math.cos(a), 0, Math.sin(a));
      const axis = u
        .clone()
        .multiplyScalar(l)
        .setY(l * (t * 0.75 - 0.43));
      blade(
        stem(t),
        axis,
        new V(-u.z, 0, u.x),
        new V(0, 1, 0),
        l * 0.34,
        l * 0.34,
        [0x547625, 0x729731, 0x3e651d, 0x739030][i % 4]!,
      );
    }
    if (sprout) continue;
    const centre = stem(1),
      right = new V(forward.z, 0, -forward.x);
    const normal = forward
      .multiplyScalar(Math.cos(pitch))
      .setY(Math.sin(pitch));
    const up = normal.clone().cross(right);
    const radius = (blooming ? 0.096 : 0.048) * (1 + 0.09 * sign);
    const vector = (a: number) =>
      right
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(up, Math.sin(a));
    const rings = 6,
      slices = 23;
    for (let i = 0; i <= rings; i++) {
      const r = i / rings;
      for (let j = 0; j < slices; j++) {
        const a = (turn * (j + i * 0.38)) / slices;
        const p = centre
          .clone()
          .addScaledVector(vector(a), radius * r)
          .addScaledVector(
            normal,
            radius * (0.42 - r * r * 0.34 + (j % 2) * 0.028),
          );
        const k = vertex(
          p,
          blooming
            ? [
                0x301709, 0x452211, 0x592910, 0x542408, 0x743709, 0x994d08,
                0xcb820c,
              ][i]!
            : 0x80952e,
          i ? 0.72 + (0.56 * ((j * 7 + i * 3) % 11)) / 10 : 1,
        );
        const next = k + (j === slices - 1 ? 1 - slices : 1);
        if (i) idx.push(k - slices, k, next, next, next - slices, k - slices);
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * turn) / 12;
      blade(
        centre.clone().addScaledVector(normal, -radius * 0.35),
        vector(a)
          .multiplyScalar(radius * 1.33)
          .addScaledVector(normal, radius * 0.6),
        vector(a + Math.PI / 2),
        normal,
        radius * 0.37,
        -radius * 0.2,
        0x57812b,
        true,
      );
    }
    if (blooming)
      for (let i = 0; i < 33; i++) {
        const a = (turn * i) / 33 + 0.047 * Math.sin(13 * i);
        const dir = vector(a);
        const reach =
          radius * (i % 2 ? 0.91 : 1.22) * (0.93 + 0.12 * Math.sin(i * 7));
        blade(
          centre
            .clone()
            .addScaledVector(dir, radius * 0.83)
            .addScaledVector(normal, radius * 0.09),
          dir
            .multiplyScalar(reach)
            .addScaledVector(normal, radius * (i % 2 ? 0.24 : -0.18)),
          vector(a + Math.PI / 2),
          normal,
          0.023,
          0.013,
          [0xffb400, 0xffd326, 0xffc408, 0xffdf39][i % 4]!,
          true,
        );
      }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// A handful for the backpack preview. The pale stripe follows the hull.
export function sunflowerSeeds() {
  const root = new T.Group();
  for (let i = 0; i < 9; i++) {
    const g = new T.SphereGeometry(0.052, 32, 20);
    const p = g.attributes.position!,
      colors: number[] = [];
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / 0.052;
      const a = Math.atan2(p.getZ(k), p.getX(k));
      const bright =
        Math.abs(Math.sin(a)) < 0.17 || Math.abs(Math.cos(a * 2.5)) < 0.13;
      const c = new T.Color(bright ? 0xeed6aa : i % 2 ? 0x574538 : 0x322921);
      colors.push(c.r, c.g, c.b);
      const taper = 1 - t * 0.46;
      p.setXYZ(k, p.getX(k) * taper, p.getY(k) * 2.1, p.getZ(k) * taper * 0.61);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(
      g,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }),
    );
    m.rotation.set(0.65 + 0.26 * Math.cos(i), 0.2 * i, 2.4 * i);
    m.position.set(
      0.128 * Math.cos(i * 2.4),
      i * 0.015,
      0.097 * Math.sin(i * 2.4),
    );
    root.add(m);
  }
  return root;
}
