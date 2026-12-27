import * as THREE from "three";

// liveWater samples the reflection within 46 m of the eye and 2.2 m
// of the reflecting plane. Bound the actual triangles, including both
// banks of bends and the fans used for pools.
function banks(meshes: THREE.Mesh[]) {
  const groups: { bounds: THREE.Box3; strips: THREE.Box3[] }[] = [];
  const point = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.getAttribute("position"), index = mesh.geometry.index;
    const count = index?.count ?? position.count;
    for (let begin = 0; begin < count; begin += 6 * 16) {
      const bounds = new THREE.Box3(), strips: THREE.Box3[] = [];
      for (let i = begin; i < Math.min(count, begin + 6 * 16); i += 6) {
        const box = new THREE.Box3();
        for (let j = i; j < Math.min(i + 6, count); j++) {
          point.fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(mesh.matrixWorld);
          box.expandByPoint(point);
        }
        strips.push(box.expandByScalar(.05));
        bounds.union(box);
      }
      groups.push({ bounds, strips });
    }
  }
  return groups;
}

function reaches(box: THREE.Box3, eye: THREE.Vector3, y: number, view: THREE.Frustum) {
  return box.min.y <= y + 2.2 && box.max.y >= y - 2.2 &&
    box.distanceToPoint(eye) <= 46 && view.intersectsBox(box);
}

// On the reflector plane Three's virtual eye maps x to -x and keeps
// y. Project the four corners at the shader's plane height, even when
// the actual water slopes. Fall back to the full target at the eye.
export class RiverView {
  private readonly groups: ReturnType<typeof banks>;
  private readonly current = new THREE.Matrix4();
  private readonly previous = new THREE.Matrix4();
  private readonly view = new THREE.Frustum();
  private readonly corner = new THREE.Vector4();
  private readonly size: number;
  readonly rect = new THREE.Vector4();
  private plane = NaN;

  constructor(meshes: THREE.Mesh[], size: number) {
    this.size = size;
    this.groups = banks(meshes);
  }

  // On intervening frames the shader still uses the previous matrix.
  // Reuse it only if every newly visible sample also fits in its crop.
  select(camera: THREE.Camera, y: number, reuse = false) {
    this.current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (y === this.plane && this.current.equals(this.previous)) return reuse ? "reuse" : "draw";
    this.view.setFromProjectionMatrix(this.current);
    const projection = reuse ? this.previous : this.current;
    const { size, rect, corner } = this;
    let left = 1, right = 0, bottom = 1, top = 0, visible = false;
    scan: for (const { bounds, strips } of this.groups) {
      if (!reaches(bounds, camera.position, y, this.view)) continue;
      for (const box of strips) {
        if (!reaches(box, camera.position, y, this.view)) continue;
        visible = true;
        const { min, max } = box;
        for (let i = 0; i < 4; i++) {
          corner.set(i & 1 ? min.x : max.x, y, i & 2 ? min.z : max.z, 1).applyMatrix4(projection);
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
    this.previous.copy(this.current);
    rect.set(x, bottomPixel, endX - x, endY - bottomPixel);
    this.plane = y;
    return "draw";
  }
}

// Restrict CPU visibility to the scissor of the reflected eye. Keep the
// projection used by the GPU, the oblique water clip and every sample intact.
export class RiverCrop {
  private camera?: THREE.Camera;
  private readonly crop = new THREE.Matrix4();
  private readonly projection = new THREE.Matrix4();
  private readonly full = new THREE.Frustum();
  private readonly clipped = new THREE.Frustum();
  private ready = false;

  prepare(camera: THREE.Camera, rect: THREE.Vector4, size: number) {
    // Reflector finishes updating its camera inside onBeforeRender.
    // Wait until Three queries the first mesh to read that projection.
    this.ready = false;
    this.camera = camera;
    const x = Math.max(0, rect.x - 1), y = Math.max(0, rect.y - 1);
    const w = Math.min(size, rect.x + rect.z + 1) - x;
    const h = Math.min(size, rect.y + rect.w + 1) - y;
    this.crop.set(
      size / w, 0, 0, (size - 2 * x - w) / w,
      0, size / h, 0, (size - 2 * y - h) / h,
      0, 0, 1, 0,
      0, 0, 0, 1,
    );
  }

  apply(view: THREE.Frustum) {
    if (!this.camera) return view;
    if (!this.ready) {
      this.projection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      this.full.setFromProjectionMatrix(this.projection);
      this.clipped.setFromProjectionMatrix(this.projection.premultiply(this.crop));
      this.ready = true;
    }
    // A shadow or a nested camera must never inherit the river's crop.
    for (let i = 0; i < 6; i++) {
      if (!view.planes[i]!.equals(this.full.planes[i]!)) return view;
    }
    return this.clipped;
  }
}
