import * as THREE from "three";

// EZ-Tree builds each spray as two crossed quads. Estimate sky visibility
// from the actual sprays around it, once per prototype. Local gradients
// light branches in clumps instead of giving the canopy one spherical normal.
export function shapeCanopy(geo: THREE.BufferGeometry, pine: boolean, copper: boolean) {
  const pos = geo.getAttribute("position"),
    normal = geo.getAttribute("normal");
  geo.computeBoundingBox();
  const box = geo.boundingBox!,
    centre = box.getCenter(new THREE.Vector3()),
    size = box.getSize(new THREE.Vector3());
  const step = Math.max(size.x, size.y, size.z) / 18 || 1;
  const density = new Float32Array(24 * 24 * 24);
  const at = (x: number, y: number, z: number) => x + 24 * y + 576 * z;
  const sprays: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 8) {
    const c = new THREE.Vector3().fromBufferAttribute(pos, i).lerp(v.fromBufferAttribute(pos, i + 2), 0.5);
    sprays.push(c);
    const x = 3 + Math.floor((c.x - box.min.x) / step),
      y = 3 + Math.floor((c.y - box.min.y) / step),
      z = 3 + Math.floor((c.z - box.min.z) / step);
    for (let dz = -1; dz <= 1; dz++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          density[at(x + dx, y + dy, z + dz)]! += 1 / (1 + dx * dx + dy * dy + dz * dz);
        }
  }
  const shade = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
  const gradient = new THREE.Vector3(),
    radial = new THREE.Vector3();
  for (const [j, c] of sprays.entries()) {
    const x = 3 + Math.floor((c.x - box.min.x) / step),
      y = 3 + Math.floor((c.y - box.min.y) / step),
      z = 3 + Math.floor((c.z - box.min.z) / step);
    const d = (dx: number, dy: number, dz: number) => density[at(x + dx, y + dy, z + dz)]!;
    gradient.set(d(-1, 0, 0) - d(1, 0, 0), d(0, -1, 0) - d(0, 1, 0), d(0, 0, -1) - d(0, 0, 1)).normalize();
    radial.subVectors(c, centre);
    if (pine) radial.y *= 0.24;
    radial.normalize().addScaledVector(gradient, 0.93);
    radial.y += pine ? 0.58 : 0.54;
    radial.normalize();
    let cover = 0;
    for (let k = y + 1; k < 23; k++) {
      const depth = k - y;
      cover +=
        (density[at(x, k, z)]! + 0.36 * (density[at(x - 1, k, z)]! + density[at(x, k, z + 1)]!)) / (0.7 + depth * 0.32);
    }
    const sky = 1 / (1 + 0.17 * cover);
    const hue = Math.sin(0.73 * c.x + 0.45 * c.z + 0.26 * c.y) + 0.54 * Math.sin(j * 95.126);
    // Ambient light reaches the underside through openings to the sides.
    // Use the same density grid as the crown normals, once per spray.
    const sideCover = d(-1,0,0) + d(1,0,0) + d(0,0,-1) + d(0,0,1);
    const bounce = 1 / (1 + .12 * sideCover);
    const energy = (.49 + .52 * sky + .21 * bounce) * (.97 + .13 * Math.cos(j * 73.22));
    for (let corner = 0; corner < 8; corner++) {
      const i = j * 8 + corner;
      const tip = corner % 4 === 0 || corner % 4 === 3;
      v.fromBufferAttribute(pos, i).sub(c).normalize().multiplyScalar(0.34).add(radial).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
      const e = energy * (tip ? 1.17 : 0.76);
      shade.setXYZ(
        i,
        e * (1 + hue * (copper ? 0.18 : 0.125) + .065 * (1 - sky) * bounce),
        e * (1 - hue * (copper ? 0.22 : 0.052)),
        e * (1 - hue * 0.16 + .075 * sky),
      );
    }
  }
  geo.setAttribute("color", shade);
  normal.needsUpdate = true;

  // Beyond the first few rows of trees, keep one slightly wider spray
  // per branch tip. Preserve the attachment point and alternate planes.
  // Keep the referenced vertices consecutively, including the original
  // UVs, colours and normals. The unused half of the source stays near-only.
  const medium = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const dst = new THREE.BufferAttribute(new Float32Array(sprays.length * 4 * attr.itemSize), attr.itemSize);
    for (let j = 0; j < sprays.length; j++) {
      const first = (j * 8 + (j % 2) * 4) * attr.itemSize;
      dst.array.set(attr.array.subarray(first, first + 4 * attr.itemSize), j * 4 * attr.itemSize);
    }
    medium.setAttribute(name, dst);
  }
  const p = medium.getAttribute("position");
  const indices: number[] = [];
  for (let j = 0; j < sprays.length; j++) {
    const i = j * 8 + (j % 2) * 4, base = j * 4;
    for (let k = 0; k < 4; k++) {
      const other = i + 3 - k;
      v.fromBufferAttribute(pos, i + k);
      v.x += 0.15 * (v.x - pos.getX(other));
      v.y += 0.15 * (v.y - pos.getY(other));
      v.z += 0.15 * (v.z - pos.getZ(other));
      p.setXYZ(base + k, v.x, v.y, v.z);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // Fold each pair into its retained spray before swapping index
  // buffers. Identical destinations preserve texture and gust phase.
  const end = new THREE.Float32BufferAttribute(new Float32Array(pos.count*3),3);
  // Only the folding quad needs a second normal. The fourth component
  // distinguishes it from the plane that remains at middle distance.
  const close = new THREE.Int8BufferAttribute(new Int8Array(pos.count*4),4,true);
  const target = medium.getAttribute("normal");
  for (let j = 0; j < sprays.length; j++) for (let k = 0; k < 8; k++) {
    const dst = j * 4 + k % 4;
    end.setXYZ(j*8+k, p.getX(dst), p.getY(dst), p.getZ(dst));
    if (Math.floor(k/4) !== j%2) {
      close.setXYZW(j*8+k,target.getX(dst),target.getY(dst),target.getZ(dst),1);
    }
  }
  geo.setAttribute("sprayEnd", end);
  medium.setAttribute("sprayEnd",p);
  geo.setAttribute("sprayFold",close);
  medium.setAttribute("sprayFold",new THREE.Int8BufferAttribute(new Int8Array(p.count*4),4,true));
  medium.setIndex(indices);
  medium.computeBoundingSphere();
  return medium;
}

// At grazing angles a close leaf card can collapse to an opaque green
// line. Use its geometric plane (including the current wind displacement),
// not the smoothed normal used to light the crown. Leave distant trees
// and the orthographic views used to bake their silhouettes untouched.
export const leafCoverage = `
vec3 sprayPlane = cross(dFdx(vViewPosition), dFdy(vViewPosition));
if (!isOrthographic && vViewPosition.z < 20.) {
  float facing = abs(dot(normalize(sprayPlane), normalize(vViewPosition)));
  float edge = smoothstep(.04, .18, facing);
  diffuseColor.a *= mix(edge, 1., smoothstep(8., 20., vViewPosition.z));
}
#include <alphatest_fragment>`;
