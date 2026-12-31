import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Catch } from "./challenges";

// The hook is at (0,0,-.18) for all three profiles. z, half width, half
// depth and height of the centre line are in millimetres.
const profiles = {
  Truita: [
    [-180, 1, 1, 0],
    [-169, 13, 16, 2],
    [-143, 24, 31, 5],
    [-102, 32, 45, 5],
    [-45, 36, 52, 4],
    [12, 33, 49, 2],
    [80, 25, 36, 1],
    [135, 13, 19, 0],
    [162, 10, 14, 0],
    [180, 2, 9, 0],
  ],
  Barb: [
    [-180, 1, 1, 0],
    [-172, 14, 10, 5],
    [-145, 21, 23, 11],
    [-100, 27, 34, 10],
    [-35, 30, 44, 9],
    [30, 27, 38, 5],
    [89, 19, 26, 3],
    [140, 12, 16, 3],
    [168, 10, 13, 4],
    [180, 1, 8, 4],
  ],
  Bagra: [
    [-180, 2, 2, 0],
    [-171, 18, 22, 1],
    [-143, 27, 35, 3],
    [-110, 32, 44, 0],
    [-46, 39, 59, -1],
    [16, 38, 60, -2],
    [78, 27, 44, 0],
    [135, 14, 21, 0],
    [162, 10, 17, 0],
    [180, 1, 10, 0],
  ],
};
const palette = {
  Truita: ["#203738", "#606448", "#d3a85e", "#f4e3bf", "#b85929"],
  Barb: ["#29302b", "#706239", "#c79542", "#fff0cb", "#9a612e"],
  Bagra: ["#1a333d", "#41645c", "#afc6b7", "#fff8df", "#c84f28"],
};

function flank(kind: Catch) {
  if (typeof HTMLCanvasElement === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!,
    colors = palette[kind];
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  [0, 0.28, 0.53, 0.86].forEach((at, i) => grad.addColorStop(at, colors[i]!));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);
  // Overlapping scale arcs follow the flank. A fixed seed keeps markings
  // identical on the line, in the catalogue and on the carved replica.
  let seed = 874;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const step = kind === "Bagra" ? 13 : kind === "Barb" ? 10 : 7;
  ctx.lineWidth = 1.25;
  for (let row = 1; row * step < 180; row++) {
    for (let x = 112 + (row % 2) * step * 0.56; x < 512; x += step * 1.1) {
      for (const light of [false, true]) {
        ctx.beginPath();
        ctx.ellipse(x, row * step + (light ? 1.7 : 0), step * 0.72, step * 0.55, 0, -1.34, 1.34);
        ctx.strokeStyle = light ? "rgba(255,244,203,.27)" : "rgba(32,34,27,.36)";
        ctx.stroke();
      }
    }
  }
  if (kind !== "Bagra") {
    for (let i = 0; i < 94; i++) {
      const x = 52 + rand() * 452,
        y = rand() * 116,
        r = 1.6 + rand() * 3.5;
      const red = kind === "Truita" && i % 4 === 0 && y > 53;
      if (kind === "Truita") {
        ctx.fillStyle = "rgba(255,246,199,.63)";
        ctx.beginPath();
        ctx.arc(x, y, r + 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = red ? "#bd3421" : kind === "Barb" ? "rgba(49,34,8,.35)" : "#30251d";
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Operculum, jaw and reflected edge of the lateral line.
  for (const [x, y, a, b, c, d] of [
    [85, 26, 132, 107, 91, 157],
    [0, 97, 26, 124, 56, 112],
    [108, 103, 236, 96, 508, 100],
  ] as const) {
    ctx.lineWidth = x === 108 ? 1.6 : 4;
    for (const light of [false, true]) {
      ctx.strokeStyle = light ? "#fff0bf80" : "#342823b0";
      const shift = light ? 3 : 0;
      ctx.beginPath();
      ctx.moveTo(x, y + shift);
      ctx.quadraticCurveTo(a, b + shift, c, d + shift);
      ctx.stroke();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

const templates = new Map<Catch, T.Group>();
export function riverFish(kind: Catch) {
  let model = templates.get(kind);
  if (!model) {
    model = makeFish(kind);
    templates.set(kind, model);
  }
  return model.clone();
}

function makeFish(kind: Catch) {
  const group = new T.Group();
  group.name = kind;
  const curve = new T.CatmullRomCurve3(profiles[kind].map(([z, w, h]) => new T.Vector3(w, h, z)));
  const axis = new T.CatmullRomCurve3(profiles[kind].map(([z, , , y]) => new T.Vector3(0, y, z)));
  const pos: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  const sides = 24;
  for (let i = 0; i <= 36; i++) {
    const p = curve.getPoint(i / 36),
      y = axis.getPoint(i / 36).y;
    for (let j = 0; j < sides; j++) {
      const a = (2 * Math.PI * j) / sides,
        top = Math.sin(a);
      pos.push(p.x * Math.cos(a) * 0.001, (y + p.y * top) * 0.001, p.z * 0.001);
      uv.push((p.z + 180) / 360, 0.5 + top * 0.499);
      const k = i * sides + j,
        n = i * sides + ((j + 1) % sides);
      if (i) triangles.push(k - sides, n - sides, k, k, n - sides, n);
    }
  }
  for (const off of [0, 36 * sides])
    for (let i = 1; i < sides - 1; i++)
      triangles.push(off, off + i + (off ? 0 : 1), off + i + (off ? 1 : 0));
  const body = new T.BufferGeometry();
  body.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  body.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  body.setIndex(triangles);
  body.computeVertexNormals();
  group.add(
    new T.Mesh(body, new T.MeshStandardMaterial({ map: flank(kind), roughness: 0.31, metalness: 0.09 })),
  );

  // Ray fans, eyes and barbels go into one vertex-coloured buffer.
  const parts: T.BufferGeometry[] = [];
  function paint(geo: T.BufferGeometry, color: string) {
    const c = new T.Color(color),
      attr = geo.getAttribute("position"),
      arr: number[] = [];
    for (let i = 0; i < attr.count; i++) c.toArray(arr, i * 3);
    geo.deleteAttribute("uv");
    geo.setAttribute("color", new T.Float32BufferAttribute(arr, 3));
    parts.push(geo);
  }
  const warm = palette[kind][4]!,
    dark = palette[kind][1]!;
  function fan(base: number[], rim: number[][], color: string) {
    const v = (p: number[]) => new T.Vector3(p[0], p[1], p[2]).multiplyScalar(0.001);
    const edge = new T.CatmullRomCurve3(rim.map(v)),
      root = v(base);
    const pts: number[] = [],
      colors: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= 32; i++) {
      const tip = edge.getPoint(i / 32);
      for (let j = 0; j <= 2; j++) {
        const point = root.clone().lerp(tip, j * 0.5);
        point.x += 0.0012 * (i % 2) * (j / 2);
        point.toArray(pts, pts.length);
        new T.Color(color)
          .multiplyScalar((i % 2 ? 0.76 : 1.12) * (j === 2 ? 1.19 : 0.86))
          .toArray(colors, colors.length);
        const k = i * 3 + j;
        if (i && j) idx.push(k - 4, k - 3, k, k - 4, k, k - 1);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    parts.push(geo);
  }
  const fork = kind === "Barb" ? 198 : kind === "Bagra" ? 216 : 235;
  fan(
    [0, 2, 131],
    [
      [0, 14, 155],
      [0, 58, 242],
      [0, 48, 249],
      [0, 2, fork],
      [0, -49, 249],
      [0, -56, 238],
      [0, -13, 155],
    ],
    kind === "Bagra" ? dark : warm,
  );
  const peak = kind === "Barb" ? -18 : kind === "Bagra" ? 25 : -11;
  fan(
    [0, 23, peak - 33],
    [
      [0, 44, peak - 39],
      [0, 86, peak],
      [0, 80, peak + 14],
      [0, 37, peak + 54],
      [0, 22, peak + 42],
    ],
    dark,
  );
  if (kind === "Truita")
    fan(
      [0, 16, 105],
      [
        [0, 21, 102],
        [0, 33, 119],
        [0, 31, 131],
        [0, 14, 126],
      ],
      warm,
    );
  fan(
    [0, -11, 52],
    [
      [0, -22, 60],
      [0, -53, 93],
      [0, -46, 112],
      [0, -13, 109],
    ],
    warm,
  );
  for (const sign of [-1, 1]) {
    for (const z of [-96, 12]) {
      const y = kind === "Bagra" ? -56 : kind === "Truita" ? -45 : -28;
      fan(
        [sign * 18, y * 0.33, z],
        [
          [sign * 23, y * 0.49, z - 7],
          [sign * 49, y - 5, z + 29],
          [sign * 45, y, z + 47],
          [sign * 22, y * 0.63, z + 25],
        ],
        warm,
      );
    }
    const x = kind === "Bagra" ? 25 : kind === "Barb" ? 19 : 22;
    const y = kind === "Barb" ? 18 : 12;
    for (const [r, offset, c] of [
      [9, 0, "#312821"],
      [7.7, 2, "#f1bd56"],
      [5.6, 5, "#101a1d"],
      [1.9, 9, "#fff9e7"],
    ] as const) {
      paint(
        new T.SphereGeometry(r * 0.001, 12, 8)
          .scale(0.52, 1, 1)
          .translate(sign * (x + offset) * 0.001, (y + (r < 2 ? 2 : 0)) * 0.001, -0.143),
        c,
      );
    }
    if (kind === "Barb")
      for (const z of [-174, -161]) {
        const path = new T.CatmullRomCurve3([
          new T.Vector3(0.01 * sign, 0, z * 0.001),
          new T.Vector3(0.019 * sign, -0.009, z * 0.001 + 0.009),
          new T.Vector3(0.024 * sign, -0.026, z * 0.001 + 0.023),
        ]);
        paint(new T.TubeGeometry(path, 6, 0.0019, 5, false), "#be9555");
      }
  }
  const detail = mergeGeometries(parts)!;
  group.add(
    new T.Mesh(
      detail,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.42 }),
    ),
  );
  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.userData.sharedGeometry = true;
  }
  return group;
}

// Before a species is caught it is an unpainted carving. Recolour the
// underlying finish even while the construction ghost hides the real one.
const unpainted = new T.MeshStandardMaterial({ color: 0xb9844b, roughness: 0.83, side: T.DoubleSide });
export function dressStand(stand: T.Group, specimens: readonly Catch[]) {
  for (const replica of stand.children) {
    const caught = specimens.some((kind) => kind === replica.name);
    for (const mesh of replica.children) {
      if (!(mesh instanceof T.Mesh)) continue;
      const data = mesh.userData;
      data.painted ??= data.real;
      const finish = caught ? data.painted : unpainted;
      if (mesh.material === data.real) mesh.material = finish;
      data.real = finish;
    }
  }
}
