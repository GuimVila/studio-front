import * as THREE from "three";

// In the building overview keep the actual trunk and roots where the player
// may have to work around them. Only section the part between plot and eye.
export function abovePlot(dx: number, dz: number, sx: number, sz: number, radius: number) {
  const along = Math.max(0, Math.min(7, dx * sx + dz * sz));
  return (dx - along * sx) ** 2 + (dz - along * sz) ** 2 < (radius + 2.4) ** 2;
}

// EZ-Tree puts the stem first, with one repeated vertex at every ring seam.
// Copy a few full rings and close the cut. The standing tree's buffers and
// texture coordinates are shared by other instances and must stay intact.
export function trunkSection(source: THREE.BufferGeometry, metres: number, sections: number) {
  const pos = source.getAttribute("position"), uv = source.getAttribute("uv");
  let stride = 1;
  while (stride < uv.count && uv.getX(stride) !== 0) stride++;
  let rings = 1;
  while (rings < sections && pos.getY(rings * stride) * metres < 1.35) rings++;
  const top = rings * stride, count = top + stride;
  const cut = new THREE.BufferGeometry();
  for (const key of ["position", "normal", "uv"]) {
    const attr = source.getAttribute(key) as THREE.BufferAttribute;
    const a = new THREE.BufferAttribute(new Float32Array((count + stride) * attr.itemSize), attr.itemSize);
    for (let i = 0; i < count; i++) a.copyAt(i, attr, i);
    for (let i = 0; i < stride; i++) {
      if (key === "normal") a.setXYZ(count + i, 0, 1, 0);
      else if (key === "uv") {
        const angle = 2 * Math.PI * i / (stride - 1);
        a.setXY(count + i, .5 + .18 * Math.sin(angle), .5 + .18 * Math.cos(angle));
      } else a.copyAt(count + i, attr, top + i);
    }
    cut.setAttribute(key, a);
  }
  const indices = Array.from(source.index!.array.slice(0, rings * (stride - 1) * 6));
  for (let i = 1; i < stride - 2; i++) indices.push(count, count+i+1, count+i);
  cut.setIndex(indices);
  return cut;
}
