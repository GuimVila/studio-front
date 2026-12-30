import * as THREE from "three";
import type { TerrainCover } from "./terrainView";

// liveWater samples the reflection within 46 m of the eye and 2.2 m
// of the reflecting plane. Bound the actual triangles, including both
// banks of bends and the fans used for pools.
const reach = 46;
type Strip = { box: THREE.Box3; points: THREE.Vector3[] };
function banks(meshes: THREE.Mesh[]) {
  const groups: { bounds: THREE.Box3; strips: Strip[] }[] = [];
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.getAttribute("position"), index = mesh.geometry.index;
    const count = index?.count ?? position.count;
    for (let begin = 0; begin < count; begin += 6 * 16) {
      const bounds = new THREE.Box3(), strips: Strip[] = [];
      for (let i = begin; i < Math.min(count, begin + 6 * 16); i += 6) {
        const box = new THREE.Box3(), points: THREE.Vector3[] = [];
        for (let j = i; j < Math.min(i + 6, count); j++) {
          const point = new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(mesh.matrixWorld);
          points.push(point);
          box.expandByPoint(point);
        }
        strips.push({ box: box.expandByScalar(.05), points });
        bounds.union(box);
      }
      groups.push({ bounds, strips });
    }
  }
  return groups;
}

function reaches(box: THREE.Box3, eye: THREE.Vector3, y: number, view: THREE.Frustum) {
  return box.min.y <= y + 2.2 && box.max.y >= y - 2.2 &&
    box.distanceToPoint(eye) <= reach && view.intersectsBox(box);
}

// A bend can straddle the camera while only a narrow part of it is
// visible. Clip actual water triangles in world space before projecting
// onto the level mirror. A convex triangle gains at most one vertex per
// clipping plane: six frustum planes, two height limits and one tangent.
function polygon() {
  return Array.from({ length: 3 + 6 + 2 + 1 }, () => new THREE.Vector3());
}

function clip(input: THREE.Vector3[], count: number, output: THREE.Vector3[], plane: THREE.Plane) {
  let prev = input[count - 1]!, from = plane.distanceToPoint(prev) + .05, n = 0;
  for (let i = 0; i < count; i++) {
    const next = input[i]!, to = plane.distanceToPoint(next) + .05;
    if ((from < 0) !== (to < 0)) output[n++]!.lerpVectors(prev, next, from / (from - to));
    if (to >= 0) output[n++]!.copy(next);
    prev = next;
    from = to;
  }
  return n;
}

// Only clip when the corner farthest outside a half-space is negative.
function needsClip(plane: THREE.Plane, { min, max }: THREE.Box3) {
  const { x, y, z } = plane.normal;
  return x * (x < 0 ? max.x : min.x) + y * (y < 0 ? max.y : min.y) +
    z * (z < 0 ? max.z : min.z) + plane.constant < 0;
}

// On the reflector plane Three's virtual eye maps x to -x and keeps y.
export class RiverView {
  private readonly groups: ReturnType<typeof banks>;
  private readonly current = new THREE.Matrix4();
  private readonly previous = new THREE.Matrix4();
  private readonly view = new THREE.Frustum();
  private readonly planes = [...this.view.planes,
    new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Plane(new THREE.Vector3(0, -1, 0))];
  private readonly cuts: THREE.Plane[] = [];
  private readonly tangent = new THREE.Plane();
  private readonly a = polygon();
  private readonly b = polygon();
  private readonly corner = new THREE.Vector4();
  private readonly clippedWater = new THREE.Box3();
  private readonly size: number;
  readonly rect = new THREE.Vector4();
  private plane = NaN;
  private cover?: TerrainCover;
  private revision = -1;

  constructor(meshes: THREE.Mesh[], size: number) {
    this.size = size;
    this.groups = banks(meshes);
  }

  // Classify both bank triangles together. A plane whose most negative
  // corner is inside cannot cut either triangle, even after other cuts.
  private stripCuts(box: THREE.Box3, eye: THREE.Vector3) {
    const { min, max } = box, { cuts, tangent } = this;
    let count = 0;
    for (const plane of this.planes) {
      if (needsClip(plane, box)) cuts[count++] = plane;
    }
    const dx = Math.max(eye.x - min.x, max.x - eye.x);
    const dy = Math.max(eye.y - min.y, max.y - eye.y);
    const dz = Math.max(eye.z - min.z, max.z - eye.z);
    if (dx * dx + dy * dy + dz * dz <= reach * reach) return count;
    // At long bends the strip can cross the shader's cutoff and extend
    // far beyond it. The entire sphere is on the inside of its tangent,
    // so clipping here preserves every possible sample, including waves.
    const n = box.getCenter(tangent.normal).sub(eye).negate().normalize();
    tangent.constant = reach - n.dot(eye);
    if (needsClip(tangent, box)) cuts[count++] = tangent;
    return count;
  }

  // On intervening frames the shader still uses the previous matrix.
  // Reuse it only if every newly visible sample also fits in its crop.
  select(camera: THREE.Camera, y: number, reuse = false, cover?: TerrainCover) {
    this.current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const revision = cover?.revision ?? -1;
    if (y === this.plane && this.current.equals(this.previous) &&
        this.cover === cover && revision === this.revision) return reuse ? "reuse" : "draw";
    this.view.setFromProjectionMatrix(this.current);
    this.planes[6]!.constant = 2.2 - y;
    this.planes[7]!.constant = 2.2 + y;
    const projection = reuse ? this.previous : this.current;
    const { size, rect, corner } = this;
    let left = 1, right = 0, bottom = 1, top = 0, visible = false;
    scan: for (const { bounds, strips } of this.groups) {
      if (!reaches(bounds, camera.position, y, this.view)) continue;
      for (const { box, points } of strips) {
        if (!reaches(box, camera.position, y, this.view) || cover?.hidesWater(box)) continue;
        const cuts = this.stripCuts(box, camera.position);
        for (let t = 0; t + 2 < points.length; t += 3) {
          let count = 3, input = this.a, output = this.b;
          for (let i = 0; i < 3; i++) input[i]!.copy(points[t + i]!);
          for (let j = 0; j < cuts; j++) {
            count = clip(input, count, output, this.cuts[j]!);
            if (count === 0) break;
            const temp = input;
            input = output;
            output = temp;
          }
          if (count === 0) continue;
          // A strip spans both banks and many bends. Test the much
          // tighter visible polygon before scheduling a second world pass.
          if (cover) {
            const piece = this.clippedWater.makeEmpty();
            for (let i = 0; i < count; i++) piece.expandByPoint(input[i]!);
            if (piece.distanceToPoint(camera.position) > reach || cover.hidesWater(piece.expandByScalar(.05), input, count)) continue;
          }
          visible = true;
          for (let i = 0; i < count; i++) {
            const point = input[i]!;
            corner.set(point.x, y, point.z, 1).applyMatrix4(projection);
            if (corner.w <= .001) {
              left = bottom = 0;
              right = top = 1;
              break scan;
            }
            const u = .5 - .5 * corner.x / corner.w, v = .5 + .5 * corner.y / corner.w;
            left = Math.min(left, u);
            right = Math.max(right, u);
            bottom = Math.min(bottom, v);
            top = Math.max(top, v);
          }
        }
      }
    }
    if (!visible) return "off";
    // Both normals range over [-1,1]. Allow for bilinear taps,
    // clamping at the edge, and a margin for walking on the next frame.
    const pad = Math.ceil(2 * .35 * .06 * size) + (reuse ? 3 : 10);
    const x = Math.max(0, Math.floor(left * size) - pad);
    const bottomPixel = Math.max(0, Math.floor(bottom * size) - pad);
    const endX = Math.min(size, Math.ceil(right * size) + pad);
    const endY = Math.min(size, Math.ceil(top * size) + pad);
    if (reuse) return x >= rect.x && bottomPixel >= rect.y && endX <= rect.x + rect.z && endY <= rect.y + rect.w
      ? "reuse" : "refresh";
    this.cover = cover;
    this.revision = revision;
    this.previous.copy(this.current);
    rect.set(x, bottomPixel, endX - x, endY - bottomPixel);
    this.plane = y;
    return "draw";
  }
}

// Match visibility to the part of the reflection that water can actually sample.
export class RiverCrop {
  private camera?: THREE.Camera;
  get viewCamera() { return this.camera; }
  private readonly crop = new THREE.Matrix4();
  private readonly projection = new THREE.Matrix4();
  private readonly full = new THREE.Frustum();
  private readonly clipped = new THREE.Frustum();
  private ready = false;
  private projecting = false;
  private readonly viewport = new THREE.Vector4();
  private readonly original = new THREE.Matrix4();
  private readonly inverse = new THREE.Matrix4();
  get pixelHeight() { return this.projecting ? this.viewport.w : undefined; }

  prepare(camera: THREE.Camera, rect: THREE.Vector4, size: number) {
    // Reflector finishes updating its camera inside onBeforeRender.
    // Wait until Three queries the first mesh to read that projection.
    this.ready = false;
    this.camera = camera;
    const x = Math.max(0, rect.x - 1), y = Math.max(0, rect.y - 1);
    const w = Math.min(size, rect.x + rect.z + 1) - x;
    const h = Math.min(size, rect.y + rect.w + 1) - y;
    this.viewport.set(x, y, w, h);
    this.crop.set(
      size / w, 0, 0, (size - 2 * x - w) / w,
      0, size / h, 0, (size - 2 * y - h) / h,
      0, 0, 1, 0,
      0, 0, 0, 1,
    );
  }

  // Reflector builds its texture lookup matrix before scene.onBeforeRender.
  // Narrow the actual camera at that point, before Three visits any object.
  // The matching viewport puts every retained fragment at the same texel.
  // Leave the oblique near plane, shadow camera and texture lookup intact.
  render(scene: THREE.Scene, target: THREE.WebGLRenderTarget, draw: () => void) {
    const eye = this.camera;
    if (!eye || !target.scissorTest) return draw();
    const previous = scene.onBeforeRender;
    const viewport = target.viewport;
    target.viewport = this.viewport;
    scene.onBeforeRender = (...args) => {
      previous.apply(scene, args);
      const [renderer, , camera] = args;
      if (camera !== eye || renderer.getRenderTarget() !== target || this.projecting) return;
      this.original.copy(eye.projectionMatrix);
      this.inverse.copy(eye.projectionMatrixInverse);
      this.projecting = true;
      this.ready = false;
      eye.projectionMatrix.premultiply(this.crop);
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    };
    try { draw(); }
    finally {
      if (this.projecting) {
        eye.projectionMatrix.copy(this.original);
        eye.projectionMatrixInverse.copy(this.inverse);
        this.projecting = false;
        this.ready = false;
      }
      scene.onBeforeRender = previous;
      target.viewport = viewport;
    }
  }

  apply(view: THREE.Frustum) {
    return this.projecting ? view : this.viewFor(view) ?? view;
  }

  // Identity alone cannot distinguish the active cropped camera from a
  // shadow pass. Only return a view when the camera planes actually match.
  viewFor(view: THREE.Frustum): THREE.Frustum | undefined {
    if (!this.camera) return;
    if (!this.ready) {
      this.projection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      this.full.setFromProjectionMatrix(this.projection);
      if (!this.projecting) this.clipped.setFromProjectionMatrix(this.projection.premultiply(this.crop));
      this.ready = true;
    }
    // A shadow or a nested camera must never inherit the river's crop.
    for (let i = 0; i < 6; i++) {
      if (!view.planes[i]!.equals(this.full.planes[i]!)) return;
    }
    return this.projecting ? view : this.clipped;
  }
}
