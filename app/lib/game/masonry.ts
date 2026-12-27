import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

type Add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => THREE.Mesh;

// The lean-to follows the main house's west wall. Close its triangular
// ends under the tiles, leaving the jambs clear of the player's path.
export function farmhouseWalls(
  add: Add,
  stone: THREE.Material,
  trim: THREE.Material,
  wood: THREE.Material,
  shutter: THREE.Material,
  glass: THREE.Material,
  iron: THREE.Material,
) {
  const box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) =>
    add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const end = new THREE.Shape();
  end.moveTo(-11.1, 3.28);
  end.lineTo(-11.1, 3.33);
  end.lineTo(-6.5, 4.745);
  end.lineTo(-6.5, 3.28);
  end.closePath();
  add(new THREE.ExtrudeGeometry(end, { depth: 6.99, bevelEnabled: false }), stone, 0, 0, -4.495);
  for (const s of [-1, 1]) {
    const x = -8.8 + s * 0.544;
    box(trim, -8.8 + s * 1.23, 1.21, 2.52, 0.265, 2.42, 0.23);
    for (let i = -2; i <= 2; i++) box(wood, x + i * 0.213, 1.21, 2.58, 0.204, 2.36, 0.084);
    box(wood, x, 1.18, 2.638, 0.105, 1.75, 0.071).rotation.z = s * 0.536;
    for (const y of [0.42, 1.88]) box(iron, x, y, 2.69, 1.059, 0.092, 0.032);
    add(new THREE.TorusGeometry(0.081, 0.014, 5, 14), iron, -8.8 + s * 0.142, 1.13, 2.698);
    box(wood, -8.8 + s * 1.4, 2.91, 2.685, 0.13, 0.8, 0.13).rotation.z = s * 0.77;
    for (let i = 0; i < 10; i++)
      box(wood, s * 6.79, 6.12, -4.96 + i * 1.11, 0.68, 0.155, 0.137).rotation.z = -s * 0.348;
    // Return the sill, stone reveals and muntins along both side elevations.
    for (const z of [-3.34, 0, 3.34])
      for (const y of s === 1 ? [2.17, 4.99] : [5.29]) {
        box(glass, 6.53 * s, y, z, 0.055, 1.1, 0.89);
        for (const sign of [-1, 1]) {
          box(trim, s * 6.566, y, z + sign * 0.533, 0.168, 1.14, 0.176);
          box(trim, s * 6.604, y + sign * 0.645, z, 0.227, 0.183, 1.31);
        }
        box(wood, 6.595 * s, y, z, 0.073, 1.12, 0.06);
        box(wood, 6.595 * s, y + 0.086, z, 0.073, 0.046, 0.89);
        if (y > 3) for (const sign of [-1, 1]) box(shutter, s * 6.573, y, z + sign * 0.879, 0.079, 1.115, 0.431);
      }
    for (const x of [1.73, 4.27]) {
      box(glass, s * x, 4.85, -5.526, 0.91, 1.21, 0.066);
      box(wood, s * x, 4.85, -5.591, 0.064, 1.21, 0.065);
      for (const sign of [-1, 1]) {
        box(trim, s * x, 4.85 + sign * 0.69, -5.58, 1.44, 0.181, 0.235);
        box(trim, s * x + sign * 0.55, 4.85, -5.55, 0.18, 1.21, 0.16);
      }
    }
  }
  box(wood, -8.8, 2.56, 2.62, 3.03, 0.22, 0.38);
  box(wood, -8.8, 3.198, 2.65, 4.64, 0.177, 0.23);
  for (let i = 0; i < 12; i++) {
    const x = -10.89 + i * 0.38;
    box(wood, x, 3.91 + (x + 8.9) * 0.309, 2.724, 0.134, 0.172, 0.56);
  }
  box(wood, -8.9, 3.985, 2.963, 5.48, 0.168, 0.135).rotation.z = 0.3;
}

// A shallow wrought-iron balcony above the main arch. The centre planter
// sits on the rail and the two stone brackets straddle the keystone.
export function gallery(
  yard: THREE.Group,
  stone: THREE.Material,
  wood: THREE.Material,
  iron: THREE.Material,
  brass: THREE.Material,
) {
  const place = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const part = new THREE.Mesh(geo, m);
    part.position.set(x, y, z);
    part.castShadow = part.receiveShadow = true;
    yard.add(part);
    return part;
  };
  const beam = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) =>
    place(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  place(new RoundedBoxGeometry(2.84, 0.147, 1.04, 1, 0.026), stone, 0, 4.592, 5.911);
  beam(stone, 0, 4.508, 5.934, 2.73, 0.064, 0.884);
  const bracket = new THREE.Shape();
  bracket.moveTo(0, 0);
  bracket.lineTo(0.9, 0);
  bracket.lineTo(0.9, -0.115);
  bracket.bezierCurveTo(0.26, -0.103, 0.62, -0.54, 0, -0.55);
  bracket.closePath();
  for (const s of [-1, 1]) {
    place(
      new THREE.ExtrudeGeometry(bracket, { depth: 0.194, bevelThickness: 0.012, bevelSize: 0.014, bevelSegments: 1 }),
      stone,
      s * 1.039 + 0.097,
      4.51,
      5.48,
    ).rotation.y = -Math.PI / 2;
    for (const y of [4.76, 5.41, 5.52]) beam(iron, s * 1.31, y, 5.91, 0.042, 0.044, 0.88);
    for (let i = 0; i < 5; i++) beam(iron, s * 1.31, 5.094, 5.63 + i * 0.157, 0.027, 0.864, 0.026);
    beam(wood, s * 1.31, 5.565, 5.929, 0.074, 0.058, 0.911);
    place(new THREE.SphereGeometry(0.057, 12, 8), brass, s * 1.31, 5.624, 6.361);
  }
  for (const y of [4.76, 5.41, 5.52]) beam(iron, 0, y, 6.355, 2.65, 0.042, 0.05);
  beam(wood, 0, 5.565, 6.355, 2.71, 0.058, 0.085);
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.164;
    beam(iron, x, 5.1, 6.35, 0.028, 0.88, 0.03);
    if (i % 2 === 0) {
      place(new THREE.TorusGeometry(0.121, 0.014, 5, 18), iron, x, 5.099, 6.362).scale.set(0.8, 1.68, 1);
      for (const y of [4.883, 5.31]) place(new THREE.CylinderGeometry(0.032, 0.032, 0.045, 8), brass, x, y, 6.35);
    }
    if (i < 8) place(new THREE.TorusGeometry(0.041, 0.009, 5, 10), iron, x + 0.082, 5.465, 6.355);
  }
}
