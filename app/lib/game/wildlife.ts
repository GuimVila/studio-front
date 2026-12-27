import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const V = THREE.Vector3;
type Point = [number, number, number];
const bronze = "#c18a48";

// Batch the smaller pieces per articulated body part. Every shape retains
// its own colours without a separate draw call for every tooth or buckle.
function details(parent: THREE.Object3D) {
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: string) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    const c = new THREE.Color(color),
      attr = g.getAttribute("position");
    const values = new THREE.Float32BufferAttribute(new Float32Array(attr.count * 3), 3);
    for (let i = 0; i < attr.count; i++) values.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute("color", values);
    parts.push(g);
  }
  function line(points: Point[], start: number, end: number, color: string) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new V(...p))),
      n = points.length * 3;
    const geo = new THREE.TubeGeometry(path, n, 1, 7, false),
      p = geo.attributes.position!;
    const vec = new V();
    for (let i = 0; i <= n; i++) {
      const origin = path.getPointAt(i / n);
      const radius = THREE.MathUtils.lerp(start, end, i / n);
      for (let j = 0; j <= 7; j++) {
        const k = i * 8 + j;
        vec.fromBufferAttribute(p, k).sub(origin).multiplyScalar(radius).add(origin);
        p.setXYZ(k, vec.x, vec.y, vec.z);
      }
    }
    add(geo, color);
  }
  function oval(at: Point, scale: Point, color: string) {
    add(new THREE.SphereGeometry(1, 12, 8).scale(...scale).translate(...at), color);
  }
  function finish(name: string) {
    const mesh = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    );
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { add, line, oval, finish };
}

export function faceDetails(head: THREE.Group, deer: boolean) {
  const { oval, line, finish } = details(head);
  for (const s of [-1, 1]) {
    if (deer) {
      // Swept rose, beam and three tines. Keep the brow clear of the ears.
      line(
        [
          [s * 0.029, 0.051, 0.035],
          [s * 0.049, 0.124, 0.006],
          [s * 0.082, 0.22, -0.051],
          [s * 0.083, 0.298, -0.018],
          [s * 0.07, 0.343, 0.023],
        ],
        0.017,
        0.002,
        "#957558",
      );
      line(
        [
          [s * 0.054, 0.14, -0.005],
          [s * 0.062, 0.172, 0.028],
          [s * 0.067, 0.216, 0.063],
        ],
        0.011,
        0.0015,
        "#b39770",
      );
      line(
        [
          [s * 0.081, 0.216, -0.047],
          [s * 0.098, 0.249, -0.096],
          [s * 0.114, 0.291, -0.117],
        ],
        0.012,
        0.0013,
        "#a3845c",
      );
      for (let j = 0; j < 3; j++)
        oval([s * (0.035 + 0.003 * j), 0.075 + 0.008 * j, 0.026 - 0.004 * j], [0.021, 0.006, 0.02], "#705137");
      line(
        [
          [s * 0.065, 0.044, 0.061],
          [s * 0.062, 0.058, 0.081],
          [s * 0.048, 0.045, 0.134],
        ],
        0.009,
        0.003,
        "#dfbc8e",
      );
      line(
        [
          [s * 0.062, 0.02, 0.081],
          [s * 0.057, 0.018, 0.112],
          [s * 0.047, 0.001, 0.153],
        ],
        0.006,
        0.002,
        "#5d3828",
      );
      oval([s * 0.018, -0.015, 0.263], [0.01, 0.006, 0.008], "#100f11");
      line(
        [
          [s * 0.034, -0.045, 0.203],
          [s * 0.031, -0.04, 0.235],
          [s * 0.011, -0.042, 0.265],
        ],
        0.004,
        0.003,
        "#39211b",
      );
    } else {
      line(
        [
          [s * 0.078, -0.069, 0.399],
          [s * 0.115, -0.046, 0.438],
          [s * 0.136, 0.008, 0.454],
          [s * 0.14, 0.072, 0.427],
        ],
        0.024,
        0.002,
        "#f0d7a2",
      );
      line(
        [
          [s * 0.13, 0.13, 0.104],
          [s * 0.137, 0.116, 0.176],
          [s * 0.119, 0.089, 0.23],
        ],
        0.021,
        0.009,
        "#94775b",
      );
      line(
        [
          [s * 0.12, -0.07, 0.31],
          [s * 0.091, -0.073, 0.432],
          [s * 0.062, -0.058, 0.529],
        ],
        0.009,
        0.004,
        "#211714",
      );
      line(
        [
          [s * 0.12, 0.008, 0.24],
          [s * 0.115, -0.003, 0.295],
          [s * 0.086, -0.005, 0.412],
        ],
        0.011,
        0.001,
        "#ad8c68",
      );
    }
  }
  finish(deer ? "Roe antlers and facial markings" : "Tusks and brows");
}

// A slightly dished saddle and a curved, woven saddlecloth. Both move
// with the thorax, and the rider's pivot is a child of the same assembly.
export function fitSaddle(parent: THREE.Group, deer: boolean) {
  const saddle = new THREE.Group(),
    seat = new THREE.Object3D();
  saddle.name = "Saddle";
  saddle.position.set(0, deer ? 0.761 : 0.807, deer ? -0.064 : -0.095);
  seat.position.y = 0.058;
  saddle.add(seat);
  parent.add(saddle);
  const { line, oval, add, finish } = details(saddle);
  const w = deer ? 0.187 : 0.302,
    h = deer ? 0.18 : 0.268;
  const half = deer ? 0.213 : 0.268;
  const path = (a: number, z: number): Point => [
    w * Math.sin(a),
    h * (Math.cos(a) - 1) + z * 0.049 + 0.01 * Math.sin(z * 45),
    z,
  ];
  const pos: number[] = [],
    idx: number[] = [],
    rgb: number[] = [];
  const palette = ["#164348", "#256468", "#d2a261", "#903e2a", "#ead2a0"].map((c) => new THREE.Color(c));
  const nu = 48,
    nv = 32;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const k = i * (nv + 1) + j,
        edge = Math.min(i, nu - i, j, nv - j);
      pos.push(...path((i / nu - 0.5) * 3.94, half * ((2 * j) / nv - 1)));
      const c =
        palette[
          edge === 0
            ? 0
            : edge === 1
              ? 2
              : edge === 2
                ? 3
                : edge === 3
                  ? 4
                  : Math.abs(i - nu / 2) > 14 && (i + j) % 6 === 0
                    ? 2
                    : (i + j) % 2
        ]!;
      rgb.push(c.r, c.g, c.b);
      if (i && j) idx.push(k - nv - 2, k - nv - 1, k, k - nv - 2, k, k - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.96,
    }),
  );
  cloth.receiveShadow = true;
  saddle.add(cloth);
  oval([0, 0.012, 0], [w * 0.84, 0.046, half * 0.89], "#6c3720");
  for (const s of [-1, 1]) {
    oval([0, 0.043, half * s * 0.77], [w * 0.77, 0.054, 0.047], "#58321e");
    line(
      [
        [s * w * 0.49, 0.04, 0.04],
        [s * w, -h * 0.43, 0.056],
        [s * (w + 0.014), -h * 1.1, 0.063],
      ],
      0.021,
      0.017,
      "#572d18",
    );
    line(
      [
        [s * w, -h, 0.054],
        [s * (w + 0.034), -h - 0.072, 0.064],
        [s * (w + 0.083), -h - 0.07, 0.065],
        [s * (w + 0.061), -h, 0.067],
        [s * w, -h, 0.054],
      ],
      0.008,
      0.008,
      bronze,
    );
    for (let i = -2; i <= 2; i++)
      add(new THREE.SphereGeometry(0.009, 7, 5).translate(s * w, -h * 0.89, i * 0.058), bronze);
  }
  finish("Leather, stirrups and studs");
  return { saddle, seat };
}
