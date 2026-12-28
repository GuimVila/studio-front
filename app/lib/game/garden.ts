import * as THREE from "three";
const V = THREE.Vector3;

/** One folded mesh for all the leaves, stems and geraniums of a site. */
export function garden() {
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const vertex = (p: THREE.Vector3, c: THREE.Color, light: number) => {
    pos.push(p.x, p.y, p.z);
    rgb.push(c.r * light, c.g * light, c.b * light);
  };
  // The side lobes turn away from the raised midrib, so each blade catches light at a different angle.
  function leaf(
    p: THREE.Vector3,
    length: number,
    angle: number,
    tilt: number,
    roll: number,
    tint: THREE.Color,
    petal = false,
  ) {
    const rot = new THREE.Euler(tilt, roll, angle, "ZXY");
    const start = pos.length / 3;
    const add = (x: number, y: number, z: number, l: number) =>
      vertex(new V(x, y, z).applyEuler(rot).multiplyScalar(length).add(p), tint, l);
    add(0, -0.38, 0.16, 1.05);
    add(0, 0, 0, 0.48);
    for (const sign of [-1, 1]) {
      const first = pos.length / 3;
      add(0.36 * sign, 0.04, -0.04, 0.6);
      add(0.23 * sign, -0.24, 0.05, 0.86);
      add(0.52 * sign, -0.47, -0.04, 1.01);
      add(0.19 * sign, -0.52, 0.07, 0.88);
      add(0, -1, 0.02, 1.22);
      for (let i = 0; i < 5; i++) {
        const a = i ? first + i - 1 : start + 1,
          b = first + i;
        indices.push(start, sign < 0 ? a : b, sign < 0 ? b : a);
      }
    }
    if (petal) return;
    add(-0.013, -0.11, 0.053, 1.53);
    add(0.013, -0.11, 0.053, 1.53);
    add(0, -0.85, 0.075, 1.28);
    indices.push(start + 12, start + 13, start + 14);
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    const canopy = new THREE.Mesh(geo, mat);
    canopy.castShadow = canopy.receiveShadow = true;
    return canopy;
  }
  return { leaf, finish };
}
