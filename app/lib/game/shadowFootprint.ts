import * as THREE from "three";

// A tree can cast onto a visible point if it lies somewhere on the ray
// from that point towards the sun. The cone spanned by the four corner
// rays AND the sun direction contains all of those rays, even behind us.
export class ShadowFootprint {
  private planes = Array.from({ length: 10 }, () => new THREE.Plane());
  private rays = Array.from({ length: 5 }, () => new THREE.Vector3());
  private eye = new THREE.Vector3();
  private count = 0;
  private valid = false;

  private corners(camera: THREE.PerspectiveCamera, extent: number) {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    for (let i = 0; i < 4; i++) {
      this.rays[i]!.set(i & 1 ? extent : -extent, i & 2 ? extent : -extent, 0)
        .unproject(camera).sub(this.eye).normalize();
    }
  }

  // Keep the normal refresh cadence while moving. A fast turn, teleport
  // or switch to river reflections must never expose an unrendered shadow.
  update(camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, redraw: boolean, reflection: boolean) {
    if (reflection) {
      const refresh = redraw || !this.valid || this.count > 0;
      this.valid = true;
      this.count = 0;
      return refresh;
    }
    if (!redraw && this.valid) {
      if (!this.count) return false;
      this.corners(camera, 1);
      if (this.covered()) return false;
    }
    this.valid = true;
    this.count = 0;
    this.corners(camera, 1.16);
    this.rays[4]!.subVectors(sun.position, sun.target.position).normalize();
    // Any supporting plane has two of the five rays on its boundary.
    // Reject a candidate if other rays lie on opposite sides.
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 5; j++) {
        const plane = this.planes[this.count]!;
        const normal = plane.normal.crossVectors(this.rays[i]!, this.rays[j]!);
        if (normal.lengthSq() < 1e-12) continue;
        normal.normalize();
        let low = 0, high = 0;
        for (const ray of this.rays) {
          const d = ray.dot(normal);
          low = Math.min(low, d);
          high = Math.max(high, d);
        }
        if (low < -1e-7 && high > 1e-7) continue;
        if (low < -1e-7) normal.negate();
        // Two metres for camera motion, plus clearance for normal bias,
        // PCF filtering at the coarsest shadow map and numerical error.
        plane.constant = 3 - normal.dot(this.eye);
        this.count++;
      }
    }
    return true;
  }

  private covered() {
    for (let i = 0; i < this.count; i++) {
      const plane = this.planes[i]!;
      if (plane.distanceToPoint(this.eye) < 1) return false;
      for (let j = 0; j < 4; j++) {
        if (plane.normal.dot(this.rays[j]!) < -1e-7) return false;
      }
    }
    return true;
  }

  intersects(sphere: THREE.Sphere) {
    for (let i = 0; i < this.count; i++) {
      if (this.planes[i]!.distanceToPoint(sphere.center) < -sphere.radius) return false;
    }
    return true;
  }
}
