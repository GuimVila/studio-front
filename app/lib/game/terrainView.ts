import * as THREE from "three";
import type { FarmOcclusion } from "./farmOcclusion";
import type { RiverCrop } from "./riverView";

// Use the triangles actually loaded around the eye, including their
// two-metre sampling. A procedural height between vertices is not proof
// that the drawn surface blocks a ray.
export class TerrainCover {
  river?: RiverCrop;
  viewCamera?: THREE.Camera;
  private projection = new THREE.Matrix4();
  private view = new THREE.Frustum();
  private eye = new THREE.Vector3();
  private object = new THREE.Box3();
  private centre = new THREE.Vector3();
  private extent = new THREE.Vector3();
  private grid?: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  private gridX = 0;
  private gridZ = 0;
  private row = 0;
  private step = 0;
  // Three corners plus the nine possible clipping planes in RiverView.
  private readonly side = new Float64Array(12);
  private readonly rise = new Float64Array(12);
  private readonly inverse = new Float64Array(12);
  private nearRadius = 0;
  private farm?: FarmOcclusion;
  private farmRevision = -1;
  private tile?: THREE.BufferGeometry;
  revision = 0;

  update(camera: THREE.PerspectiveCamera, tile?: THREE.BufferGeometry, farm?: FarmOcclusion) {
    this.viewCamera = camera;
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.view.setFromProjectionMatrix(this.projection);
    const m = camera.projectionMatrix.elements;
    const radius = camera.near * Math.hypot(1, (1+Math.abs(m[8]))/m[0], (1+Math.abs(m[9]))/m[5]) + .05;
    if (this.revision && this.nearRadius === radius && this.tile === tile && this.eye.equals(camera.position) &&
        this.farm === farm && this.farmRevision === (farm?.revision ?? -1)) return;
    this.nearRadius = radius;
    this.tile = tile;
    this.farm = farm;
    this.farmRevision = farm?.revision ?? -1;
    this.revision++;
    const eye = this.eye.copy(camera.position);
    this.grid = undefined;
    if (!tile) return;
    const pos = tile.getAttribute("position"), row = Math.sqrt(tile.userData.surface);
    if (!Number.isInteger(row) || row < 2) return;
    const step = pos.getX(1) - pos.getX(0);
    const x = eye.x - pos.getX(0), z = eye.z - pos.getZ(0);
    // The entire near plane must start in air, inside this one continuous tile.
    if (radius >= 4*step || Math.min(x,z) <= radius || Math.max(x,z) + radius >= (row-1)*step) return;
    for (let j = Math.floor((z-radius)/step); j <= Math.ceil((z+radius)/step); j++) {
      for (let i = Math.floor((x-radius)/step); i <= Math.ceil((x+radius)/step); i++) {
        if (pos.getY(j*row+i) >= eye.y-radius) return;
      }
    }
    this.gridX = x / step;
    this.gridZ = z / step;
    this.grid = pos;
    this.row = row;
    this.step = step;
  }

  // The river mirror has a different eye and clipping plane.
  matches(view: THREE.Frustum) {
    return this.revision > 0 && view.planes.every((p, i) => p.equals(this.view.planes[i]!));
  }

  hidesSphere(bound: THREE.Sphere, box?: THREE.Box3, matrix?: THREE.Matrix4) {
    if (this.farm?.hidesSphere(bound)) return true;
    const { center, radius } = bound;
    const distance = Math.max(Math.abs(center.x - this.eye.x), Math.abs(center.z - this.eye.z));
    if (!box || !matrix) {
      return !!this.grid && distance >= 12 + radius && this.behindRidge(bound.getBoundingBox(this.object));
    }
    if (!this.farm?.enabled && (!this.grid || distance + radius < 12)) return false;
    // Narrow the sphere to the rotated, wind-expanded plant. Transform
    // its centre and three half-axes, avoiding eight corners per instance.
    const { centre, extent, object } = this, e = matrix.elements;
    box.getCenter(centre).applyMatrix4(matrix);
    const { x, y, z } = box.getSize(extent).multiplyScalar(.5);
    extent.set(
      Math.abs(e[0])*x + Math.abs(e[4])*y + Math.abs(e[8])*z + .04,
      Math.abs(e[1])*x + Math.abs(e[5])*y + Math.abs(e[9])*z + .04,
      Math.abs(e[2])*x + Math.abs(e[6])*y + Math.abs(e[10])*z + .04,
    );
    object.min.subVectors(centre, extent);
    object.max.addVectors(centre, extent);
    return this.hides(object, true);
  }

  hides(box: THREE.Box3, everyLine = false) {
    return !!this.farm?.hidesBox(box) || this.behindRidge(box, everyLine);
  }

  // A diagonal bend may still span several metres after frustum clipping.
  // Its bounding box reaches closer and higher than the actual water.
  // Only for the mirror, narrow that last test to the polygon we can sample.
  hidesWater(box: THREE.Box3, polygon?: readonly THREE.Vector3[], count = 0) {
    if (this.hides(box, true)) return true;
    if (!polygon || !this.grid || count < 3 || count > polygon.length || count > this.side.length) return false;
    const { min, max } = box, { eye, step, row, grid, side, rise, inverse } = this;
    const dx = min.x + max.x - 2*eye.x, dz = min.z + max.z - 2*eye.z;
    const acrossX = Math.abs(dx) > Math.abs(dz);
    const sign = (acrossX ? dx : dz) > 0 ? 1 : -1;
    let left = Infinity, right = -Infinity;
    for (let i=0; i<count; i++) {
      const p = polygon[i]!;
      const depth = sign*(acrossX ? p.x-eye.x : p.z-eye.z);
      if (!(depth >= 4)) return false;
      const x = (acrossX ? p.z-eye.z : p.x-eye.x) / depth;
      side[i] = x;
      rise[i] = (p.y-eye.y) / depth;
      inverse[i] = 1 / depth;
      left = Math.min(left,x);
      right = Math.max(right,x);
    }
    const start = acrossX ? this.gridX : this.gridZ;
    const centre = acrossX ? this.gridZ : this.gridX;
    const stride = acrossX ? row : 1;
    const first = Math.round(start);
    // Projected height and inverse depth vary linearly along every edge.
    // Bound both at the vertices and every cut. Each band may be hidden
    // by a different bank, but it must be hidden across its entire width.
    const bands = right-left < .008 ? 1 : 4;
    for (let band=0; band<bands; band++) {
      const low = left + (right-left)*band/bands;
      const high = band === bands-1 ? right : left + (right-left)*(band+1)/bands;
      let top = -Infinity, nearest = 0;
      for (let i=0; i<count; i++) {
        const j = i === 0 ? count-1 : i-1;
        const a = side[j]!, b = side[i]!;
        if (b >= low && b <= high) {
          top = Math.max(top,rise[i]!);
          nearest = Math.max(nearest,inverse[i]!);
        }
        if (Math.max(a,b) <= low || Math.min(a,b) >= high || a === b) continue;
        for (let k=0; k<2; k++) {
          const t = ((k ? high : low)-a)/(b-a);
          if (t <= 0 || t >= 1) continue;
          top = Math.max(top, rise[j]! + (rise[i]!-rise[j]!)*t);
          nearest = Math.max(nearest, inverse[j]! + (inverse[i]!-inverse[j]!)*t);
        }
      }
      if (!nearest) return false;
      const limit = 1/nearest - .1;
      let blocked = false;
      for (let line=first+sign; line>=0 && line<row; line+=sign) {
        const distance = Math.abs(line-start)*step;
        if (distance >= limit) break;
        if (distance <= this.nearRadius) continue;
        const l = centre + low*distance/step - .015;
        const r = centre + high*distance/step + .015;
        if (l<0 || r>=row-1) break;
        const base = acrossX ? line : line*row;
        const y = eye.y + top*distance + .06;
        // The rendered edge is piecewise linear. Test the two fractional
        // endpoints as well as every grid vertex strictly between them.
        let i = Math.floor(l);
        const j = Math.floor(r);
        const y0 = grid.getY(base+i*stride);
        if (y0 + (l-i)*(grid.getY(base+(i+1)*stride)-y0) <= y) continue;
        i++;
        while (i<=j && grid.getY(base+i*stride)>y) i++;
        if (i<=j) continue;
        const y1 = grid.getY(base+j*stride);
        if (y1 + (r-j)*(grid.getY(base+(j+1)*stride)-y1) > y) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return false;
    }
    return true;
  }
  private behindRidge(box: THREE.Box3, everyLine = false) {
    const pos = this.grid;
    if (!pos) return false;
    const { min, max } = box, { eye, step, row } = this;
    const acrossX = Math.abs(min.x + max.x - 2*eye.x) > Math.abs(min.z + max.z - 2*eye.z);
    // Reading Vector3 with a variable axis boxes each coordinate in V8.
    // Keep the numbers scalar and reuse the eye's fractional grid position.
    const low = acrossX ? min.x : min.z, high = acrossX ? max.x : max.z;
    const origin = acrossX ? eye.x : eye.z;
    const sign = low > origin ? 1 : -1;
    const near = sign > 0 ? low - origin : origin - high;
    if (near < (everyLine ? 3 : 12)) return false;
    const far = near + high - low;
    const start = acrossX ? this.gridX : this.gridZ;
    const centre = acrossX ? this.gridZ : this.gridX;
    const lo = acrossX ? min.z - eye.z : min.x - eye.x;
    const hi = acrossX ? max.z - eye.z : max.x - eye.x;
    const height = max.y - eye.y;
    const first = Math.round(start), stride = acrossX ? row : 1;
    // Project the whole box onto a few grid lines. If the highest ray
    // lies below every vertex spanning the interval, every ray has hit
    // the ground already. At gaps and tile edges keep the patch.
    for (let offset = everyLine ? 2 : 5; offset < row; offset = everyLine ? offset + 1 : offset * 2) {
      const line = first + sign*offset;
      const distance = Math.abs(line-start)*step;
      if (line < 0 || line >= row || distance >= near-.1) break;
      if (distance <= this.nearRadius) continue;
      const l = Math.floor(centre + lo*distance/(lo < 0 ? near : far)/step - .01);
      const r = Math.ceil(centre + hi*distance/(hi > 0 ? near : far)/step + .01);
      if (l < 0 || r >= row) break;
      const top = eye.y + height * distance / (height > 0 ? near : far) + .1;
      const base = acrossX ? line : line*row;
      let i = l;
      while (i <= r && pos.getY(base+i*stride) > top) i++;
      if (i > r) return true;
    }
    return false;
  }
}

// A fine tile spans 200 m. Test smaller patches without splitting the
// material into dozens of draws or changing any vertex or edge. Each patch
// is a contiguous range in the tile's original index, including its skirt.
export function terrainView(geometry: THREE.BufferGeometry, blocks: number[], cover?: TerrainCover) {
  geometry.computeBoundingBox();
  const tile = geometry.boundingBox!;
  if (blocks.length === 0) return (view: THREE.Frustum) => {
    view = cover?.river?.apply(view) ?? view;
    return view.intersectsBox(tile) && !(cover?.matches(view) && cover.hides(tile));
  };
  // The main and reflected cameras alternate every few milliseconds.
  // Reserve two independent index ranges on fine tiles so a mirror draw
  // cannot evict the player's patches. All vertex data is shared.
  const source = geometry.getIndex()!.array;
  const index = new THREE.BufferAttribute(source instanceof Uint32Array
    ? new Uint32Array(2 * source.length) : new Uint16Array(2 * source.length), 1);
  index.setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const pos = geometry.getAttribute("position");
  const vertex = new THREE.Vector3();
  const visible = new Uint8Array(blocks.length);
  let start = 0;
  const boxes = blocks.map(end => {
    const box = new THREE.Box3();
    for (; start < end; start++) box.expandByPoint(vertex.fromBufferAttribute(pos, source[start]!));
    return box.expandByScalar(.02);
  });
  // The surface and the skirts each have equal-size patches. Retain
  // surviving patches in their slots and fill holes from the end. Changing
  // one edge of the view then costs a few patches, not an entire tile.
  const runs: { first: number; end: number; size: number; base: number }[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const size = blocks[i]! - (blocks[i - 1] ?? 0);
    const last = runs[runs.length - 1];
    if (last && last.size === size) last.end++;
    else runs.push({ first: i, end: i + 1, size, base: -1 });
  }
  const makeView = (offset: number) => ({
    offset, runs: runs.map(run => ({ ...run })),
    packed: new Int32Array(blocks.length).fill(-1),
    previous: new THREE.Frustum(), revision: -2, count: 0,
  });
  const primary = makeView(0), mirror = makeView(source.length);
  return (view: THREE.Frustum) => {
    view = cover?.river?.apply(view) ?? view;
    if (!view.intersectsBox(tile)) return false;
    const active = cover?.matches(view) ? cover : undefined;
    const state = !cover || active ? primary : mirror;
    const { previous, packed, offset } = state;
    const revision = active?.revision ?? -1;
    // Three reuses the frustum object, so cache its planes and reselect
    // the range even when there is nothing new to upload.
    if (state.revision === revision && view.planes.every((p, i) => p.equals(previous.planes[i]!))) {
      geometry.setDrawRange(offset, state.count);
      return state.count !== 0;
    }
    state.revision = revision;
    previous.copy(view);
    let count = 0, dirty = false;
    for (const run of state.runs) {
      const { first, end, size } = run;
      let limit = first;
      for (let i = first; i < end; i++) {
        const draw = view.intersectsBox(boxes[i]!) && !active?.hides(boxes[i]!);
        visible[i] = +draw;
        if (draw) limit++;
      }
      const moved = count !== run.base;
      run.base = count;
      // Mark retained patches before filling holes, so no patch is repeated.
      if (!moved && limit !== end) {
        for (let slot = first; slot < limit; slot++) {
          const id = packed[slot]!;
          if (visible[id]) visible[id] = 2;
        }
      }
      let next = first;
      for (let slot = first; slot < limit; slot++, count += size) {
        const was = packed[slot]!;
        if (!moved && visible[was] === 2) continue;
        while (visible[next] !== 1) next++;
        const id = next++;
        if (moved || was !== id) {
          packed[slot] = id;
          const stop = blocks[id]!;
          index.array.set(source.subarray(stop - size, stop), offset + count);
          index.addUpdateRange(offset + count, size);
          dirty = true;
        }
      }
      packed.fill(-1, limit, end);
    }
    state.count = count;
    geometry.setDrawRange(offset, count);
    if (dirty) index.needsUpdate = true;
    return count !== 0;
  };
}

// A static material batch can span several buildings. Trim its invisible
// ends without reordering triangles or replacing its GPU buffers. A single
// contiguous draw also keeps the original depth order at touching surfaces.
export function landscapeRanges(meshes: THREE.Mesh[], scene: { terrain?: TerrainCover }) {
  const identity = new THREE.Matrix4(), vertex = new THREE.Vector3();
  for (const mesh of meshes) {
    const geo = mesh.geometry, index = geo.index, material = mesh.material;
    // The river is a fixed, transparent strip. Keep the order of every
    // overlapping bend and use the same range for both sides of the water.
    const water = mesh.userData.kind === "water";
    if (!index || index.count < 384 || Array.isArray(material) || (material.transparent && !water) ||
        ("displacementMap" in material && material.displacementMap) || geo.drawRange.start || geo.drawRange.count !== Infinity) continue;
    const pos = geo.getAttribute("position"), boxes: THREE.Box3[] = [];
    const step = 3 * (water ? 32 : 128);
    for (let begin = 0; begin < index.count; begin += step) {
      const box = new THREE.Box3();
      const end = Math.min(begin + step, index.count);
      for (let i = begin; i < end; i++) box.expandByPoint(vertex.fromBufferAttribute(pos, index.getX(i)));
      boxes.push(box.expandByScalar(.04));
    }

    let target: THREE.Camera | undefined, start = 0, count = 0;
    mesh.intersectsFrustum = view => {
      if (!view.intersectsObject(mesh)) return false;
      const cover = scene.terrain;
      if (!cover || !(view instanceof THREE.Frustum) || !mesh.matrixWorld.equals(identity)) return true;
      const main = cover.matches(view);
      const visible = main ? view : cover.river?.viewFor(view);
      // Three also asks the source mesh about shadow cameras. Leave the
      // colour range pending and let the sun use the complete geometry.
      if (!visible) return true;
      let first = 0, last = boxes.length - 1;
      while (first <= last && (!visible.intersectsBox(boxes[first]!) || (main && cover.hides(boxes[first]!, water)))) first++;
      if (first > last) return false;
      while (last > first && (!visible.intersectsBox(boxes[last]!) || (main && cover.hides(boxes[last]!, water)))) last--;
      target = main ? cover.viewCamera : cover.river?.viewCamera;
      start = first * step;
      count = Math.min(index.count, (last + 1) * step) - start;
      return true;
    };
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      if (camera === target) geo.setDrawRange(start, count);
    };
    mesh.onAfterRender = () => {
      geo.setDrawRange(0, Infinity);
      target = undefined;
    };
  }
}
