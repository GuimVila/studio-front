import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "./performance";

type Point = [number, number, number];
type Part = { geo: THREE.BufferGeometry; matrix: THREE.Matrix4; tint: THREE.Color };
type Kit = "field" | "modular";

const iron = 0x262a30,
  ebony = 0x16161b,
  enamel = 0x275958,
  brass = 0xe7ae5d;
const nickel = 0xced1ca,
  ivory = 0xf3dbab,
  walnut = 0x80472f,
  cherry = 0xbd6736;
const vermilion = 0xea4730,
  cyan = 0x65efda;

// The two workshops share the room and the table. Build only on first
// entry. Leave cached meshes on the room so normal scene disposal owns them.
export function soundBench(room: THREE.Group, scale: number, candle: THREE.Group) {
  const kits = new Map<Kit, THREE.Group>();
  let shown: THREE.Group | undefined;
  return (id: string) => {
    const key = id === "disseny-de-so/3" ? "field" : id === "disseny-de-so/8" ? "modular" : undefined;
    if (shown) shown.visible = false;
    shown = undefined;
    // Clear the patch leads and keep the flame beside the open book.
    candle.position.set(key ? 0.36 : 0, 0, key ? 0.22 : 0);
    if (!key) return false;
    let kit = kits.get(key);
    if (!kit) {
      kit = buildKit(key);
      // The room is stretched horizontally, the tools are in world metres.
      kit.position.set(-1.85, 0.83 * 0.8, -0.08);
      kit.scale.set(1 / scale, 1, 1 / scale);
      room.add(kit);
      kits.set(key, kit);
    }
    shown = kit;
    kit.visible = true;
    return true;
  };
}

function buildKit(key: Kit) {
  const group = new THREE.Group();
  group.name = "Sound bench " + key;
  const surfaces: Part[] = [],
    lights: Part[] = [];
  const half = Math.PI / 2;
  function add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, lit = false) {
    (lit ? lights : surfaces).push({
      geo,
      matrix: new THREE.Matrix4().makeTranslation(x, y, z),
      tint: new THREE.Color(color),
    });
    return geo;
  }
  function block(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    lit = false,
  ) {
    return add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), color, x, y, z, lit);
  }
  function dial(color: number, x: number, y: number, z: number, r: number, d: number, lit = false) {
    add(new THREE.CylinderGeometry(r, r, d, 12).rotateX(half), color, x, y, z, lit);
  }
  function rod(color: number, a: Point, b: Point, r: number) {
    const p = new THREE.Vector3(...a),
      q = new THREE.Vector3(...b);
    const geo = new THREE.CylinderGeometry(r, r, p.distanceTo(q), 10);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()));
    add(geo, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  function lead(color: number, points: Point[], r = 0.009) {
    const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(line, points.length * 5, r, 6, false), color, 0, 0, 0);
  }

  if (key === "field") {
    // Boom and shock mount on a folding stand.
    const head: Point = [-0.21, 0.58, -0.012];
    for (let i = 0; i < 3; i++) {
      const t = (i * Math.PI * 2) / 3 + 0.28;
      const foot: Point = [head[0] + 0.29 * Math.sin(t), 0.016, head[2] + 0.29 * Math.cos(t)];
      rod(iron, [-0.21, 0.307, -0.012], foot, 0.015);
      rod(nickel, [-0.21, 0.105, -0.012], [(foot[0] - 0.21) / 2, 0.155, (foot[2] - 0.012) / 2], 0.006);
      add(new THREE.CylinderGeometry(0.019, 0.024, 0.032, 10), ebony, ...foot);
    }
    rod(nickel, [-0.21, 0.105, -0.012], head, 0.015);
    for (const y of [0.105, 0.29, 0.45, 0.555])
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.041, 12), iron, -0.21, y, -0.012);
    dial(brass, -0.21, 0.572, 0.018, 0.036, 0.065);
    const axis = (t: number): Point => [-0.21 + t * 0.977, 0.69 + t * 0.213, -0.012];
    rod(iron, axis(-0.343), axis(0.21), 0.041);
    for (const t of [-0.316, -0.286, -0.124, 0.016]) rod(brass, axis(t), axis(t + 0.012), 0.043);
    for (const t of [-0.086, 0.034]) {
      add(new THREE.TorusGeometry(0.076, 0.009, 6, 20).rotateY(half).rotateZ(0.215), iron, ...axis(t));
      for (const side of [-1, 1]) {
        const [x, y, z] = axis(t);
        rod(vermilion, [x, y - 0.052, z - side * 0.052], [x, y + 0.05, z + side * 0.053], 0.005);
        rod(iron, head, [x, y - 0.04, z + side * 0.056], 0.009);
      }
    }
    // A mottled wool windscreen with a raised, irregular pile.
    // Extra rings along the barrel stop the fibres stretching end to end.
    const profile: THREE.Vector2[] = [];
    for (let i = -6; i <= 18; i++) {
      const a = ((i - Math.max(0, Math.min(i, 12))) * half) / 6;
      profile.push(
        new THREE.Vector2(
          0.124 * Math.cos(a),
          0.326 * (Math.max(0, Math.min(i, 12)) / 12 - 0.5) + 0.124 * Math.sin(a),
        ),
      );
    }
    const fleece = new THREE.LatheGeometry(profile, 52);
    const pos = fleece.getAttribute("position"),
      norm = fleece.getAttribute("normal");
    const pile = new THREE.BufferAttribute(new Float32Array(pos.count), 1);
    for (let i = 0; i < pos.count; i++) {
      const n =
        Math.round(pos.getX(i) * 500) + Math.round(pos.getY(i) * 500) * 83 + Math.round(pos.getZ(i) * 500) * 59;
      const tuft = Math.sin(n * 0.737) * 0.6 + Math.sin(n * 0.39) * 0.4;
      const loft = 0.011 * tuft;
      pos.setXYZ(
        i,
        pos.getX(i) + loft * norm.getX(i),
        pos.getY(i) + loft * norm.getY(i),
        pos.getZ(i) + loft * norm.getZ(i),
      );
      pile.setX(i, 0.63 + tuft * 0.37);
    }
    fleece.setAttribute("pile", pile);
    fleece.computeVertexNormals();
    add(fleece.rotateZ(-half + 0.215), 0x949ba3, ...axis(0.354));
    // Break the silhouette with tapered wisps swept along the boom.
    // The fibres and the underlying wool share the opaque surface batch.
    const tips = fleece.toNonIndexed();
    const points = tips.getAttribute("position"),
      normals = tips.getAttribute("normal");
    const shades = tips.getAttribute("pile");
    for (let i = 0; i < points.count; i += 3) {
      const a = i + 1,
        b = i + 2;
      const len = 0.015 + 0.009 * Math.sin(i * 1.717);
      const x = points.getX(a),
        y = points.getY(a),
        z = points.getZ(a);
      points.setXYZ(
        i,
        0.46 * points.getX(i) + 0.54 * x,
        0.46 * points.getY(i) + 0.54 * y,
        0.46 * points.getZ(i) + 0.54 * z,
      );
      points.setXYZ(
        b,
        0.75 * x + 0.25 * points.getX(b) + normals.getX(b) * len + 0.014,
        0.75 * y + 0.25 * points.getY(b) + normals.getY(b) * len,
        0.75 * z + 0.25 * points.getZ(b) + normals.getZ(b) * len,
      );
      shades.setX(b, 0.84 + 0.16 * Math.cos(i));
    }
    add(tips, 0xc0c6c8, ...axis(0.354));
    // A portable stereo recorder in its leather case. Meter bars are
    // unlit geometry so they stay legible in the firelight.
    const x = 0.353;
    block(walnut, x, 0.201, 0.003, 0.382, 0.402, 0.294, 0.028);
    block(iron, x, 0.207, 0.144, 0.343, 0.353, 0.054, 0.014);
    block(ebony, x, 0.286, 0.175, 0.297, 0.129, 0.012, 0.006);
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 11 - j * 3; i++)
        block(i < 9 ? cyan : brass, x - 0.117 + i * 0.022, 0.307 - j * 0.044, 0.184, 0.016, 0.024, 0.005, 0, true);
      dial(nickel, x + (j ? -0.112 : 0.112), 0.136, 0.186, 0.047, 0.03);
      dial(ebony, x + (j ? -0.112 : 0.112), 0.136, 0.208, 0.037, 0.023);
      block(ivory, x + (j ? -0.121 : 0.121), 0.15, 0.221, 0.005, 0.028, 0.004).rotateZ(j ? 0.57 : -0.57);
    }
    for (const side of [-1, 1])
      for (const row of [-1, 1]) dial(nickel, x + side * 0.151, 0.205 + row * 0.155, 0.174, 0.008, 0.008);
    dial(iron, x, 0.13, 0.184, 0.052, 0.025);
    dial(vermilion, x, 0.13, 0.201, 0.037, 0.019);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.024, 0.027, 0.039, 10), nickel, x + s * 0.101, 0.413, 0.023);
      block(cherry, x + s * 0.14, 0.21, -0.055, 0.028, 0.42, 0.302, 0.008);
    }
    lead(
      ebony,
      [
        axis(-0.343),
        [-0.59, 0.523, -0.052],
        [-0.59, 0.145, -0.101],
        [-0.46, 0.055, -0.148],
        [0.04, 0.052, -0.163],
        [0.123, 0.266, -0.068],
        [0.172, 0.488, 0.018],
        [0.252, 0.478, 0.023],
        [0.252, 0.426, 0.023],
      ],
      0.012,
    );
    // Foley props at the near edge, with the striker resting on wood.
    for (let i = 0; i < 3; i++)
      block(i === 1 ? walnut : cherry, -0.409, 0.049, 0.4 + i * 0.109, 0.443, 0.098, 0.101, 0.012);
    rod(ivory, [-0.585, 0.112, 0.391], [-0.291, 0.113, 0.615], 0.014);
    add(new THREE.SphereGeometry(0.042, 12, 8), brass, -0.27, 0.138, 0.631);
  } else {
    // A wooden case, four modules and a patch bay. Leads terminate in
    // actual jacks at both ends, with slack above the tabletop.
    block(walnut, 0, 0.343, -0.092, 1.08, 0.686, 0.251, 0.022);
    for (const side of [-1, 1]) {
      block(cherry, 0.552 * side, 0.36, -0.067, 0.056, 0.72, 0.345, 0.015);
      block(brass, 0, 0.345 + side * 0.307, 0.077, 1.055, 0.025, 0.022);
    }
    const panel = [enamel, 0x434047, 0xe5cfaa, iron];
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.259;
      block(panel[i]!, x, 0.344, 0.049, 0.253, 0.591, 0.05, 0.005);
      for (const row of [-1, 1])
        for (const side of [-1, 1]) {
          dial(nickel, x + 0.098 * side, 0.345 + row * 0.276, 0.078, 0.009, 0.009);
        }
      for (const row of [0, 1])
        for (const side of [-1, 1]) {
          const u = x + 0.06 * side,
            y = 0.525 - row * 0.139;
          dial(i === 2 ? iron : brass, u, y, 0.082, 0.046, 0.017);
          dial(i === 0 || i === 3 ? ivory : ebony, u, y, 0.117, 0.037, 0.061);
          for (let mark = -3; mark <= 3; mark++) {
            const a = mark * 0.69;
            block(
              i === 2 ? iron : ivory,
              u - 0.054 * Math.sin(a),
              y + 0.054 * Math.cos(a),
              0.076,
              0.003,
              0.009,
              0.003,
            ).rotateZ(a);
          }
          const t = (i + side * 2 + row * 3) * 1.21;
          block(
            i === 0 || i === 3 ? ebony : ivory,
            u - 0.017 * Math.sin(t),
            y + 0.017 * Math.cos(t),
            0.149,
            0.005,
            0.032,
            0.004,
          ).rotateZ(t);
          const v = x + side * 0.059,
            j = 0.157 + row * 0.079;
          dial(nickel, v, j, 0.083, 0.027, 0.022);
          dial(ebony, v, j, 0.097, 0.015, 0.008);
        }
      for (let k = 0; k < 4; k++)
        dial(k === i ? vermilion : cyan, x + (k - 1.5) * 0.036, 0.313, 0.08, 0.008, 0.012, true);
    }
    for (const [i, j, row, color, drop] of [
      [0, 2, 1, vermilion, 0.122],
      [1, 3, 0, 0x51b9b6, 0.113],
      [0, 1, 0, brass, 0.066],
      [2, 3, 1, 0xd78e50, 0.114],
    ] as const) {
      const x = (i - 1.5) * 0.259 + 0.059,
        end = (j - 1.5) * 0.259 - 0.059;
      const y = 0.157 + row * 0.079,
        z = 0.225 + 0.052 * i + 0.05 * row;
      for (const u of [x, end]) dial(iron, u, y, 0.131, 0.021, 0.082);
      lead(
        color,
        [
          [x, y, 0.17],
          [x, y, 0.196],
          [x + 0.038, y - drop * 0.5, z],
          [(x + end) / 2, y - drop, z + 0.032],
          [end - 0.027, y - drop * 0.6, z],
          [end, y, 0.196],
          [end, y, 0.17],
        ],
        0.011,
      );
    }
    // Hollow soundbox with a bridge and a fan of metal tongues.
    block(cherry, -0.395, 0.064, 0.62, 0.433, 0.128, 0.39, 0.02);
    block(0xe4ae6e, -0.395, 0.13, 0.62, 0.433, 0.018, 0.39, 0.008);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.003, 22), ebony, -0.395, 0.14, 0.715);
    add(new THREE.TorusGeometry(0.068, 0.005, 5, 24).rotateX(half), walnut, -0.395, 0.142, 0.715);
    for (const z of [0.478, 0.547]) block(walnut, -0.395, 0.152, z, 0.401, 0.026, 0.018);
    for (let k = -5; k <= 5; k++) {
      const len = 0.21 - 0.02 * Math.abs(k);
      block(nickel, -0.395 + k * 0.032, 0.169, 0.45 + len / 2, 0.021, 0.008, len);
    }
  }

  // One draw for all matte surfaces and one for the small lamps.
  for (const parts of [surfaces, lights]) {
    const geometry = mergeGeometries(parts);
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3), 3);
    let offset = 0;
    for (const { geo, tint } of parts) {
      const count = geo.getAttribute("position").count;
      const pile = geo.getAttribute("pile");
      for (let i = 0; i < count; i++) {
        const shade = pile ? pile.getX(i) : 1;
        colors.setXYZ(offset++, tint.r * shade, tint.g * shade, tint.b * shade);
      }
      geo.dispose();
    }
    geometry.setAttribute("color", colors);
    const lit = parts === lights;
    const material = lit
      ? new THREE.MeshBasicMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.18 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = !lit;
    group.add(mesh);
  }
  return group;
}
