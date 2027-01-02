import * as T from "three";
import type { Textile } from "./weaves";

// One coloured mesh for the bridle, four bowed panels, edging, line and
// fluttering tail. Unit lengths are scaled around the knot at the post.
export function makeKite(design: Textile) {
  const pos: number[] = [],
    shades: number[] = [],
    triangles: number[] = [];
  const palette = design.palette.map((hex) => new T.Color(hex));
  const cream = new T.Color("#ffe8b7"),
    dark = new T.Color("#5f3926"),
    red = new T.Color("#d44325");
  function vertex(x: number, y: number, z: number, c: T.Color, value = 1) {
    pos.push(x, y, z);
    shades.push(c.r * value, c.g * value, c.b * value);
    return pos.length / 3 - 1;
  }
  function strip(i: number) {
    triangles.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }
  const corners = [
    [0, 1.08],
    [1, 0],
    [0, -1.55],
    [-1, 0],
  ] as const;
  const colors = [palette[1]!, palette[0]!, palette[3]!, palette[2]!];
  for (let i = 0; i < 4; i++) {
    const [x, y] = corners[i]!,
      [u, v] = corners[(i + 1) % 4]!;
    const ink = colors[i]!;
    const center = vertex(0, 0, 0.015, ink, 0.68);
    for (let k = 0; k <= 8; k++) {
      const f = k / 8,
        bow = Math.sin(f * Math.PI);
      const a = x + (u - x) * f,
        b = y + (v - y) * f;
      const j = vertex(a * 0.88, b * 0.88, -0.14 * bow, ink, 0.68 + 0.31 * bow);
      if (k) triangles.push(center, j - 1, j);
    }
    for (let k = 0; k <= 8; k++) {
      const f = k / 8,
        a = x + (u - x) * f,
        b = y + (v - y) * f;
      const j = vertex(a * 0.88, b * 0.88, -0.14 * Math.sin(f * Math.PI), cream);
      vertex(a, b, 0, i % 2 ? red : dark);
      if (k) strip(j);
    }
  }
  // Slim spine and cross spar, with a bright stitched diamond at the crossing.
  for (const [w, h] of [
    [0.018, 1],
    [0.83, 0.018],
  ] as const) {
    const j = vertex(-w, -h, 0.026, dark);
    vertex(w, -h, 0.026, dark);
    vertex(-w, h, 0.026, dark);
    vertex(w, h, 0.026, dark);
    strip(j + 2);
  }
  const knot = vertex(0, 0.27, 0.03, cream);
  vertex(0.19, 0, 0.03, cream);
  vertex(0, -0.32, 0.03, cream);
  vertex(-0.19, 0, 0.03, cream);
  triangles.push(knot, knot + 1, knot + 2, knot, knot + 2, knot + 3);
  const local = new Float32Array(pos);
  const line = pos.length / 3;
  for (let k = 0; k <= 12; k++) {
    const j = vertex(0, 0, 0, cream);
    vertex(0, 0, 0, cream);
    if (k) strip(j);
  }
  const tail = pos.length / 3;
  for (let k = 0; k <= 24; k++) {
    const j = vertex(0, 0, 0, k % 8 < 4 ? red : cream);
    vertex(0, 0, 0, k % 8 < 4 ? red : cream);
    if (k) strip(j);
  }
  const bows = pos.length / 3;
  for (let i = 0; i < 5; i++) {
    const j = vertex(0, 0, 0, cream);
    for (let k = 0; k < 4; k++) vertex(0, 0, 0, i % 2 ? red : colors[0]!);
    triangles.push(j, j + 1, j + 2, j, j + 3, j + 4);
  }
  const geometry = new T.BufferGeometry();
  const p = new T.Float32BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", p);
  geometry.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
  geometry.setIndex(triangles);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 5, 0), 9);
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.name = "Estel de la vall";
  mesh.userData.noAO = true;
  const rotation = new T.Euler(),
    matrix = new T.Matrix4(),
    v = new T.Vector3();
  function update(t: number, flight = 1) {
    const sway = Math.sin(t * 0.79),
      gust = Math.sin(t * 1.72 + 0.35 * Math.cos(t));
    const x = (1.34 * sway + 0.24 * gust) * flight,
      z = (3.25 + 0.51 * gust) * flight;
    // Swing along an arc around a nearly taut eight-metre line.
    const y = Math.sqrt(Math.max(0, 64 * flight * flight - x * x - z * z));
    rotation.set(0.27 + 0.1 * gust, 0.42 + 0.45 * Math.sin(t * 0.51), -0.22 * sway + 0.07 * gust);
    matrix.makeRotationFromEuler(rotation).setPosition(x, y, z);
    for (let k = 0; k < local.length; k += 3) {
      v.fromArray(local, k).applyMatrix4(matrix);
      p.setXYZ(k / 3, v.x, v.y, v.z);
    }
    for (let k = 0; k <= 12; k++) {
      const f = k / 12,
        drag = f * (1 - f);
      p.setXYZ(line + 2 * k, x * f - 0.009, y * f - 0.31 * drag, z * f + 0.36 * drag);
      p.setXYZ(line + 2 * k + 1, x * f + 0.009, y * f - 0.31 * drag, z * f + 0.36 * drag);
    }
    const root = v.set(0, -1.55, 0).applyMatrix4(matrix);
    for (let k = 0; k <= 24; k++) {
      const f = k / 24;
      const a = root.x + f * (0.81 * Math.sin(t * 2.85 - 8 * f) + sway);
      const b = root.y - 2.85 * f + 0.21 * f * Math.cos(t * 2.2 - 6 * f);
      const c = root.z + 1.6 * f + 0.21 * f * Math.sin(6 * f - t * 3);
      p.setXYZ(tail + 2 * k, a - 0.033, b, c);
      p.setXYZ(tail + 2 * k + 1, a + 0.033, b, c);
      if (k > 0 && k % 4 === 0 && k < 24) {
        const j = bows + 5 * (k / 4 - 1),
          tilt = 0.083 * Math.sin(t * 3 - 8 * f);
        p.setXYZ(j, a, b, c);
        for (const side of [-1, 1]) {
          p.setXYZ(j + 2 + side, a + 0.21 * side, b + 0.105 + tilt * side, c + 0.03);
          p.setXYZ(j + 3 + side, a + 0.21 * side, b - 0.105 + tilt * side, c - 0.03);
        }
      }
    }
    p.needsUpdate = true;
  }
  update(0);
  return {
    mesh,
    update,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      mesh.material.dispose();
    },
  };
}
