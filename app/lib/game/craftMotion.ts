import * as THREE from "three";

export type Stock = "branch" | "stone" | "log";
export const CONTACT = .6;
const smooth = (x: number) => x * x * (3 - 2 * x);

// A tap commits a single stroke. Long presses chain after the recovery.
// Normalized time keeps the impact at the same pose on slow devices.
export function strokeDuration(stock: Stock) {
  return stock === "stone" ? .79 : stock === "log" ? .69 : .55;
}
export function swing(phase: number) {
  const p = Math.min(1, Math.max(0, phase));
  const wind = smooth(Math.min(1, p / .345));
  const strike = Math.max(0, Math.min(1, (p - .345) / (CONTACT - .345)));
  const release = Math.max(0, (p - CONTACT) / (1 - CONTACT));
  const recoil = Math.sin(release * Math.PI * 2) * (1 - release) ** 2;
  const raise = wind * (1 - strike ** 2.45);
  const drive = strike ** 2 * (1 - smooth(release));
  return { raise, drive, recoil };
}

// Translate in the parent frame. Never rescale a wall, a gate hinge
// or a planter about the origin of the entire building.
export function fitPiece(obj: THREE.Object3D, stock: Stock, side: number) {
  const origin = obj.position.clone();
  const stone = stock === "stone", log = stock === "log";
  const height = stone ? .18 : log ? .24 : .095;
  const drift = (stone ? .035 : log ? .155 : .08) * side;
  return (phase: number) => {
    const p = Math.max(0, Math.min(1, phase));
    obj.position.copy(origin);
    if (p === 0 || p === 1 || p === CONTACT) return;
    if (p < CONTACT) {
      const t = p / CONTACT;
      const lift = t < .58 ? smooth(t / .58) : 1 - ((t - .58) / .42) ** 2;
      obj.position.y += lift * height;
      obj.position.x += drift * Math.sin(t * Math.PI);
      obj.position.z -= lift * drift * .55;
    } else {
      const t = (p - CONTACT) / (1 - CONTACT);
      obj.position.y += height * (stone ? .054 : .14) * Math.sin(t * Math.PI) * (1 - t) ** 2;
    }
  };
}

export function mallet() {
  const group = new THREE.Group();
  const oak = new THREE.MeshStandardMaterial({ color: "#b47b42", roughness: .68 });
  const iron = new THREE.MeshStandardMaterial({ color: "#57606a", metalness: .64, roughness: .42 });
  const end = new THREE.MeshStandardMaterial({ color: "#d7ad75", roughness: .69 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.048, .036, .87, 12), oak);
  handle.position.y = -.31;
  group.add(handle);
  function head(material: THREE.Material, x: number, length: number, radius: number) {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
    part.rotation.z = Math.PI / 2;
    part.position.set(x, -.63, 0);
    group.add(part);
  }
  head(oak, 0, .47, .144);
  for (const sign of [-1,1]) {
    head(iron, sign*.175, .058, .151);
    head(end, sign*.237, .007, .134);
  }
  for (const part of group.children) part.castShadow = true;
  group.visible = false;
  return group;
}
