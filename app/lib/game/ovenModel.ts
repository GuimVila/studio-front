import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BuildMaterials } from "./building";
import { sheaves, golden, goldenFrom } from "./oven";

const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
const embers = new T.MeshBasicMaterial({ vertexColors: true });

// Keep each construction stage in a single draw. Paint the bricks and
// their lower edges in linear colour, before joining the vertices.
function paintedParts() {
  const parts: T.BufferGeometry[] = [];
  function add(shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const c = new T.Color(color);
    const p = shape.getAttribute("position"),
      normals = shape.getAttribute("normal");
    const rgb = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const light = 0.9 + 0.1 * normals.getY(i);
      rgb[3 * i] = c.r * light;
      rgb[3 * i + 1] = c.g * light;
      rgb[3 * i + 2] = c.b * light;
    }
    shape.setAttribute("color", new T.BufferAttribute(rgb, 3));
    parts.push(shape.translate(x, y, z));
  }
  function block(
    w: number,
    h: number,
    d: number,
    tint: number,
    x: number,
    y: number,
    z: number,
    angle = 0,
    round = 0.014,
  ) {
    const geo = round ? new RoundedBoxGeometry(w, h, d, 1, round) : new T.BoxGeometry(w, h, d);
    add(geo.rotateZ(angle), tint, x, y, z);
  }
  function finish(material: T.Material = matte) {
    const geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { add, block, finish };
}

// The straw leans out above and below the twine. Keep enough negative
// space around the ears for the bundles to read from the footpath.
export function millWheat() {
  const b = paintedParts();
  for (const [x, z, height, tilt] of [
    [-0.35, -0.21, 1.58, 0.13],
    [0.28, -0.26, 1.85, -0.13],
    [0.02, 0.3, 1.29, 0.07],
  ] as const) {
    const waist = height * 0.42;
    const axis = new T.Vector3(0, 1, 0);
    for (let k = 0; k < 23; k++) {
      const a = k * 2.4,
        r = 0.14 + (0.16 * ((k * 17) % 23)) / 23;
      const dx = Math.cos(a) * r,
        dz = Math.sin(a) * r;
      const root = new T.Vector3(x + dx, -0.07, z + dz);
      const knot = new T.Vector3(x + dx * 0.38 + tilt, waist, z + dz * 0.38);
      const head = new T.Vector3(
        x + dx * 1.22 + tilt * 1.6,
        height * (0.76 + 0.15 * Math.sin(13 * k)),
        z + dz * 1.22,
      );
      function stalk(p: T.Vector3, q: T.Vector3, width: number, tip: number, tint: number) {
        const d = q.clone().sub(p);
        const mid = p.clone().lerp(q, 0.5);
        b.add(
          new T.CylinderGeometry(tip, width, d.length(), 5, 1, true).applyQuaternion(
            new T.Quaternion().setFromUnitVectors(axis, d.normalize()),
          ),
          tint,
          mid.x,
          mid.y,
          mid.z,
        );
      }
      const gold = [0xbf802f, 0xebbb52, 0xffd878, 0xd5973d][k % 4]!;
      stalk(root, knot, 0.036, 0.022, gold);
      stalk(knot, head, 0.022, 0.013, gold);
      // A slender rachis with overlapping kernels on alternate sides.
      // Keep every ear in the same static mesh as the straw and ties.
      const tip = new T.Vector3(dx * 0.39, 0.24 + 0.03 * Math.cos(a), dz * 0.39);
      stalk(head, head.clone().add(tip), 0.013, 0.002, gold);
      for (let j = 0; j < 6; j++) {
        const angle = a + j * 2.92;
        const outward = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const kernel = head
          .clone()
          .addScaledVector(tip, 0.07 + j * 0.146)
          .addScaledVector(outward, 0.014);
        const dir = tip.clone().addScaledVector(outward, 0.129).normalize();
        const radius = 0.026 - 0.0015 * j;
        const hull = new T.SphereGeometry(1, 5, 3)
          .scale(radius, 0.051, radius)
          .applyQuaternion(new T.Quaternion().setFromUnitVectors(axis, dir));
        b.add(hull, (j + k) % 3 ? 0xf2bd55 : 0xe59a33, kernel.x, kernel.y, kernel.z);
      }
    }
    for (const dy of [-0.045, 0, 0.045])
      b.add(
        new T.TorusGeometry(0.144, 0.028, 5, 14).rotateX(Math.PI / 2),
        dy ? 0x932c1b : 0xe26230,
        x + tilt,
        waist + dy,
        z,
      );
    for (const side of [-1, 1])
      b.block(0.078, 0.39, 0.036, 0xb33d22, x + tilt + side * 0.082, waist - 0.14, z + 0.166, side * 0.4, 0);
  }
  const wheat = b.finish();
  wheat.name = "Mill sheaves";
  wheat.position.set(sheaves.x, 0, sheaves.z);
  return wheat;
}

export function breadOven(m: BuildMaterials) {
  const base = new T.Group();
  const plinth = new T.Mesh(new T.BoxGeometry(1.72, 1.03, 1.51), m.masonry);
  plinth.position.set(0, -0.335, -0.08);
  const stone = paintedParts(),
    vault = paintedParts(),
    logs = paintedParts();
  const ash = [0xaa9173, 0xc0ad8e, 0xcbb798, 0xb8a489];
  const brick = [0xa34b2c, 0xbd5f38, 0xc77448, 0xb95836, 0x96422d];
  // Dry split wood below the hearth, with stone cheeks bearing the slab.
  stone.block(1.65, 0.57, 1.21, 0x44332a, 0, 0.427, -0.189, 0, 0);
  for (const s of [-1, 1])
    for (let row = 0; row < 3; row++) {
      stone.block(0.35, 0.188, 1.56, ash[row + (s > 0 ? 1 : 0)]!, s * 0.69, 0.238 + row * 0.19, -0.033);
    }
  stone.block(1.87, 0.14, 1.79, 0xd1bb95, 0, 0.768, 0.026, 0, 0.025);
  for (let row = 0; row < 3; row++)
    for (let j = 0; j < 6 - row; j++) {
      const x = (j - (5 - row) * 0.5) * 0.167,
        y = 0.247 + row * 0.143,
        z = 0.535 + 0.034 * Math.cos(4 * j + row);
      logs.add(new T.CylinderGeometry(0.082, 0.08, 0.37, 8).rotateX(Math.PI / 2), 0x533625, x, y, z);
      logs.add(new T.CircleGeometry(0.069, 8).rotateZ(j), j % 2 ? 0xc8894c : 0xe1b073, x, y, z + 0.186);
    }
  base.add(plinth, stone.finish());
  // A brick barrel vault with an open front, deep reveals and a firebrick floor.
  vault.block(1.54, 0.87, 0.17, 0x35231b, 0, 1.19, -0.65, 0, 0);
  vault.add(new T.CircleGeometry(0.693, 22, 0, Math.PI), 0x251912, 0, 1.11, -0.54);
  vault.block(1.34, 0.04, 1.45, 0x7b4430, 0, 0.853, 0, 0, 0);
  for (const s of [-1, 1]) {
    vault.block(0.24, 0.31, 1.46, 0x99432b, s * 0.704, 0.983, -0.02, 0, 0);
    vault.block(0.32, 0.33, 0.31, 0xb9a080, s * 0.622, 0.99, 0.61);
  }
  const spring = 1.135;
  for (let row = 0; row < 5; row++) {
    const n = row % 2 ? 16 : 15;
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) * Math.PI) / n;
      vault.block(
        0.215,
        1.51 * Math.sin(Math.PI / (2 * n)),
        0.264,
        brick[(j + row * 2) % 5]!,
        0.716 * Math.cos(a),
        spring + 0.716 * Math.sin(a),
        -0.615 + 0.266 * row,
        a,
        0.009,
      );
    }
  }
  // Individually tapered voussoirs around the mouth.
  for (let j = 0; j < 11; j++) {
    const a = (j * Math.PI) / 11 + 0.006;
    const end = ((j + 1) * Math.PI) / 11 - 0.006;
    const profile = new T.Shape();
    profile.absarc(0, 0, j === 5 ? 0.837 : 0.782, a, end, false);
    profile.absarc(0, 0, 0.467, end, a, true);
    profile.closePath();
    vault.add(
      new T.ExtrudeGeometry(profile, {
        depth: 0.304,
        bevelSegments: 1,
        bevelSize: 0.004,
        bevelThickness: 0.006,
        curveSegments: 2,
      }),
      ash[j % 4]!,
      0,
      spring,
      0.49,
    );
  }
  // Flue, stone cap and blackened opening.
  for (let i = 0; i < 4; i++) vault.block(0.373, 0.125, 0.4, brick[i]!, 0, 1.916 + i * 0.119, 0.266);
  vault.block(0.466, 0.095, 0.493, 0xd0b28a, 0, 2.382, 0.266);
  vault.block(0.261, 0.017, 0.282, 0x271815, 0, 2.432, 0.266, 0, 0);
  const chamber = new T.Group();
  chamber.add(vault.finish());
  const fire = paintedParts();
  fire.add(new T.CircleGeometry(0.554, 16, 0, Math.PI), 0xba370f, 0, 1.12, -0.51);
  fire.block(1.07, 0.27, 0.03, 0xea5312, 0, 1, -0.505, 0, 0);
  for (let i = 0; i < 13; i++)
    fire.add(
      new T.IcosahedronGeometry(0.076).scale(1, 0.66, 1),
      i % 2 ? 0xff8125 : 0xffcc53,
      (i - 6) * 0.081,
      0.927,
      -0.37 + 0.024 * Math.cos(i),
    );
  const heat = fire.finish(embers);
  heat.visible = false;
  heat.name = "Oven heat";
  chamber.add(heat);
  const dough = paintedParts();
  for (const s of [-1, 1]) {
    dough.add(new T.SphereGeometry(0.18, 20, 12).scale(1.11, 0.69, 0.97), 0xed9b3b, s * 0.224, 0.077, 0);
    for (const x of [-0.08, 0, 0.08])
      dough.add(
        new T.SphereGeometry(0.015, 8, 6).scale(1, 0.76, 6.8).rotateY(0.31),
        0xffdc87,
        s * 0.224 + x,
        x ? 0.18 : 0.199,
        0,
      );
  }
  const bread = dough.finish();
  bread.position.set(0, 0.881, 0.58);
  bread.name = "Oven bread";
  bread.visible = false;
  chamber.add(bread);
  return { base, chamber, wood: logs.finish() };
}

export function ovenAnimation(root: T.Object3D) {
  const bread = root.getObjectByName("Oven bread")!;
  const heat = root.getObjectByName("Oven heat")!;
  return (t: number) => {
    bread.visible = heat.visible = t > 0;
    bread.position.z =
      0.664 - 0.45 * T.MathUtils.smoothstep(t, 0, 0.18) + 0.45 * T.MathUtils.smoothstep(t, 0.42, goldenFrom);
    bread.scale.y = 0.35 + 0.65 * T.MathUtils.smoothstep(t, 0.14, goldenFrom);
    heat.scale.y = 1 + 0.022 * Math.sin(t * 84);
    heat.position.y = 1 - heat.scale.y;
    heat.position.z = golden(t) ? 0.26 : 0;
  };
}
