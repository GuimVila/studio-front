import * as THREE from "three";

export type LooseWood = "branch" | "trunk";
type Ring = [x: number, y: number, z: number, radius: number];
type Ground = (x: number, z: number) => number;

// X runs along the grain. Each broken end uses the exact outline of
// the last bark ring, including splinters and the swell at a fork.
export function woodShape(kind: LooseWood, variant: number) {
  const log = kind === "trunk";
  const bark: number[] = [],
    colour: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  const face: number[] = [],
    endUv: number[] = [],
    caps: number[] = [];
  const seams: [number, number][] = [];
  const tau = Math.PI * 2;
  const phase = variant * 2.39;
  const up = new THREE.Vector3(0, 1, 0);

  function limb(path: Ring[], sides: number, sawn = false) {
    const centres = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const tangent = new THREE.Vector3(),
      b = new THREE.Vector3(),
      n = up.clone();
    const grain = path[0]![3] * tau;
    let length = 0;
    for (let j = 0; j < path.length; j++) {
      const centre = centres[j]!,
        radius = path[j]![3];
      const first = j === 0,
        last = j === path.length - 1;
      if (!first) length += centre.distanceTo(centres[j - 1]!);
      tangent.subVectors(centres[j + 1] ?? centre, centres[j - 1] ?? centre).normalize();
      b.crossVectors(tangent, n).normalize();
      n.crossVectors(b, tangent);
      const row = bark.length / 3,
        cap = face.length / 3;
      const end = last || (first && path.length > 3);
      if (end) {
        face.push(...centre.toArray());
        endUv.push(0.5, 0.5);
      }
      for (let i = 0; i <= sides; i++) {
        const a = Math.PI + (tau * (i % sides)) / sides,
          u = Math.cos(a),
          v = Math.sin(a);
        const ridge = 0.5 + 0.5 * Math.cos(a * 7 + phase + j * 0.19);
        const rad = radius * (0.977 + 0.05 * ridge + 0.035 * Math.sin(3 * a + phase + j * 0.24));
        const cut = end ? (sawn ? 0.009 : radius * 0.47) * Math.sin(11 * a + phase + 1.6 * j) : 0;
        const vertex = centre
          .clone()
          .addScaledVector(n, rad * u)
          .addScaledVector(b, rad * v)
          .addScaledVector(tangent, cut);
        bark.push(...vertex.toArray());
        // Keep the bark grain running along the branch, including at the forks.
        uv.push((i / sides) * grain * (sawn ? 0.92 : 2.25), (length + cut) * (sawn ? 1.1 : 2.25) + variant * 0.37);
        const light = (0.83 + 0.24 * ridge + 0.08 * u) * (sawn ? 1.08 : 1.32);
        colour.push(light, light * 0.93, light * 0.8);
        if (end) {
          face.push(...vertex.toArray());
          endUv.push(0.5 + 0.5 * u, 0.5 + 0.5 * v);
          if (i) {
            if (last) caps.push(cap, cap + i, cap + i + 1);
            else caps.push(cap, cap + i + 1, cap + i);
          }
        }
        if (!first && i < sides) {
          const k = row + i,
            prev = k - sides - 1;
          triangles.push(prev, prev + 1, k, k, prev + 1, k + 1);
        }
      }
      seams.push([row, row + sides]);
    }
  }

  const bend = Math.sin(phase + 0.9),
    flip = variant % 2 ? 1 : -1;
  if (log) {
    limb(
      [
        [-0.65, 0, 0, 0.235],
        [-0.59, 0.002, 0, 0.23],
        [-0.38, 0.009, bend * 0.012, 0.225],
        [-0.14, 0.017, bend * 0.025, 0.231],
        [0.06, 0.02, bend * 0.027, 0.226],
        [0.27, 0.016, bend * 0.017, 0.218],
        [0.58, 0.005, 0, 0.209],
        [0.65, 0, 0, 0.208],
      ],
      24,
      true,
    );
    limb(
      [
        [-0.18, 0.15, 0, 0.094],
        [-0.14, 0.21, 0.03, 0.072],
        [-0.11, 0.255, 0.057, 0.046],
      ],
      12,
    );
    limb(
      [
        [0.29, 0.04, -0.15, 0.066],
        [0.345, 0.055, -0.205, 0.05],
        [0.39, 0.06, -0.236, 0.034],
      ],
      10,
    );
  } else {
    const l = 0.82 + 0.17 * Math.sin(phase + 0.45);
    limb(
      [
        [-l, 0.01, 0, 0.066],
        [-l * 0.86, 0.019, 0, 0.073],
        [-l * 0.61, 0.029, 0.048 * flip, 0.069],
        [-l * 0.36, 0.012, 0.066 * flip, 0.061],
        [-l * 0.12, 0.008, 0.036 * flip, 0.064],
        [l * 0.09, 0.019, 0.016 * flip, 0.071],
        [l * 0.21, 0.014, 0.028 * flip, 0.053],
        [l * 0.47, 0.004, 0.046 * flip, 0.048],
        [l * 0.74, 0.024, 0.021 * flip, 0.034],
        [l, 0.04, -0.089 * flip, 0.021],
      ],
      12,
    );
    limb(
      [
        [l * 0.04, 0.018, 0.02 * flip, 0.049],
        [l * 0.16, 0.071, -0.059 * flip, 0.046],
        [l * 0.3, 0.102, -0.18 * flip, 0.032],
        [l * 0.49, 0.125, -0.24 * flip, 0.025],
        [l * 0.66, 0.14, -0.34 * flip, 0.013],
      ],
      9,
    );
    limb(
      [
        [l * 0.3, 0.1, -0.18 * flip, 0.022],
        [l * 0.38, 0.126, -0.28 * flip, 0.013],
        [l * 0.39, 0.17, -0.37 * flip, 0.009],
      ],
      7,
    );
    limb(
      [
        [-l * 0.38, 0.025, 0.063 * flip, 0.043],
        [-l * 0.32, 0.085, 0.081 * flip, 0.027],
        [-l * 0.3, 0.154, 0.103 * flip, 0.019],
      ],
      8,
    );
    limb(
      [
        [l * 0.69, 0.019, 0.027 * flip, 0.026],
        [l * 0.74, 0.046, 0.09 * flip, 0.016],
        [l * 0.85, 0.058, 0.13 * flip, 0.01],
      ],
      7,
    );
  }

  function surface(vertices: number[], coords: number[], index: number[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(coords, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  const shell = surface(bark, uv, triangles),
    ends = surface(face, endUv, caps);
  shell.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  const normals = shell.getAttribute("normal");
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (const [i, j] of seams) {
    a.fromBufferAttribute(normals, i).add(b.fromBufferAttribute(normals, j)).normalize();
    normals.setXYZ(i, a.x, a.y, a.z);
    normals.setXYZ(j, a.x, a.y, a.z);
  }
  return { shell, ends };
}

/** Settle the actual bark on the triangulated ground. Runs once on drop.
 * Keep the sawing direction in plan. Roll follows the cross slope, then
 * balance the highest support on either side of the centre along the grain.
 * A log can bridge a dip, but neither end should be driven into the bank.
 */
export function restWood(body: THREE.Mesh, x: number, z: number, yaw: number, height: Ground) {
  const pos = body.geometry.getAttribute("position");
  const alongX = Math.cos(yaw),
    alongZ = -Math.sin(yaw);
  const reach = body.geometry.boundingSphere!.radius * 0.82;
  const cross = (height(x - alongZ * 0.3, z + alongX * 0.3) - height(x + alongZ * 0.3, z - alongX * 0.3)) / 0.6;
  const rise = height(x + alongX * reach, z + alongZ * reach) - height(x - alongX * reach, z - alongZ * reach);
  let pitch = Math.atan2(rise, 2 * reach);
  const v = new THREE.Vector3();
  for (let pass = 0; pass < 4; pass++) {
    body.rotation.set(-Math.atan(cross * Math.cos(pitch)), yaw, pitch, "YZX");
    let left = -Infinity,
      right = -Infinity,
      lx = 0,
      rx = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyQuaternion(body.quaternion);
      const lift = height(x + v.x, z + v.z) - v.y;
      const arm = v.x * alongX + v.z * alongZ;
      if (arm < 0) {
        if (lift > left) {
          left = lift;
          lx = arm;
        }
      } else if (lift > right) {
        right = lift;
        rx = arm;
      }
    }
    body.position.set(x, Math.max(left, right) - 0.004, z);
    if (Math.abs(right - left) < 0.006 || rx - lx < 0.14) break;
    pitch += THREE.MathUtils.clamp(((right - left) * Math.cos(pitch) ** 2) / (rx - lx), -0.18, 0.18);
    pitch = THREE.MathUtils.clamp(pitch, -1.47, 1.47);
  }
}

// A single shared slice for all cut ends. The eccentric rings tighten
// towards the bark, with dark rays and checks starting at the outer edge.
function endGrain() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#69412c";
  g.fillRect(0, 0, 256, 256);
  const tau = Math.PI * 2;
  for (let i = 22; i > 0; i--) {
    const k = (i + 0.18 * Math.sin(i * 3.1)) / 22;
    const r = 121 * k ** 0.78;
    g.beginPath();
    for (let j = 0; j <= 96; j++) {
      const t = (j * tau) / 96;
      const d = r * (1 + 0.017 * Math.sin(5 * t + k) + 0.02 * Math.sin(3 * t - k) + 0.007 * Math.cos(t * 9 + 2 * k));
      g.lineTo(128 + 11 * (1 - k) + d * Math.cos(t), 128 - 7 * (1 - k) + d * Math.sin(t));
    }
    const shade = 12 * Math.sin(i * 7) + 33 * k;
    g.fillStyle = i === 22 ? "#ebce93" : "rgb(" + (183 + shade) + "," + (128 + shade) + "," + (78 + 0.76 * shade) + ")";
    g.fill();
    g.lineWidth = i === 22 ? 2 : 1.6;
    g.strokeStyle = "rgba(90,45,19,.49)";
    g.stroke();
  }
  for (const a of [0.2, 1.43, 3.8, 4.7, 5.1]) {
    g.save();
    g.translate(128, 128);
    g.rotate(a);
    g.beginPath();
    g.moveTo(124, -2);
    g.lineTo(98, 0);
    g.lineTo(90, -2);
    g.lineTo(59 + 26 * Math.cos(a * 4), 3);
    g.lineTo(91, 0.5);
    g.lineTo(98, 2);
    g.lineTo(124, 3);
    g.fillStyle = "#744428";
    g.fill();
    g.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Each pickup moves independently. Only the six small mesh pairs and
// three materials below live for the lifetime of the scene.
export function woodpile() {
  const shapes = new Map<string, ReturnType<typeof woodShape>>();
  const bark = new THREE.MeshStandardMaterial({ color: "#71503a", roughness: 0.96, vertexColors: true });
  const lit = bark.clone(),
    cut = new THREE.MeshStandardMaterial({ roughness: 0.87 });
  function surface(source?: THREE.Material) {
    if (source instanceof THREE.MeshStandardMaterial) bark.copy(source);
    lit.copy(bark);
    lit.emissive.set("#57331a");
    bark.needsUpdate = lit.needsUpdate = true;
  }
  surface();
  return {
    surface,
    make(kind: LooseWood, variant = 0) {
      const id = kind + (variant % 3);
      if (!shapes.has(id)) shapes.set(id, woodShape(kind, variant % 3));
      const { shell, ends } = shapes.get(id)!;
      cut.map ??= endGrain();
      const mesh = new THREE.Mesh(shell, bark),
        faces = new THREE.Mesh(ends, cut);
      mesh.name = kind === "branch" ? "Fallen branch" : "Sawn log";
      mesh.receiveShadow = faces.receiveShadow = true;
      mesh.add(faces);
      return mesh;
    },
    focus(body: THREE.Object3D, active: boolean) {
      if (body instanceof THREE.Mesh) body.material = active ? lit : bark;
    },
    dispose() {
      for (const { shell, ends } of shapes.values()) {
        shell.dispose();
        ends.dispose();
      }
      shapes.clear();
      cut.map?.dispose();
      cut.dispose();
      bark.dispose();
      lit.dispose();
    },
  };
}
