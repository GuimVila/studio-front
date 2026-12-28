import * as THREE from "three";

// The main block of the farmhouse is a solid extrusion even behind its
// inset windows. Project a smaller rectangle inside it from the eye. Only
// discard a bound entirely beyond the wall and inside all four side planes.
export class FarmOcclusion {
  private planes = Array.from({ length: 5 }, () => new THREE.Plane());
  private corners = Array.from({ length: 4 }, () => new THREE.Vector3());
  private centre = new THREE.Vector3();
  private corner = new THREE.Vector3();
  private ready = false;
  get enabled() { return this.ready; }
  private eye = new THREE.Vector3();
  private house = new THREE.Vector3();
  private active = false;
  revision = 0;

  update(eye: THREE.Vector3, house?: THREE.Vector3) {
    if (!house || eye.distanceToSquared(house) > 90 * 90) {
      if (this.active) this.revision++;
      this.active = this.ready = false;
      return;
    }
    if (this.active && this.eye.equals(eye) && this.house.equals(house)) return;
    this.active = true;
    this.revision++;
    this.eye.copy(eye);
    this.house.copy(house);
    this.ready = false;
    const dx = eye.x - house.x, dz = eye.z - house.z;
    const side = Math.abs(dx) / 6.25 > Math.abs(dz) / 4.8;
    const sign = Math.sign(side ? dx : dz);
    if (Math.abs(side ? dx : dz) < (side ? 6.65 : 5.65)) return;
    this.centre.copy(house);
    this.centre.y += 3.2;
    this.centre[side ? "x" : "z"] += sign * (side ? 6.25 : 4.8);
    for (let i = 0; i < 4; i++) {
      const p = this.corners[i]!.copy(this.centre);
      p[side ? "z" : "x"] += (i === 0 || i === 3 ? -1 : 1) * (side ? 4.8 : 6.25);
      p.y += i < 2 ? -3.1 : 3.1;
    }
    const back = this.planes[4]!;
    back.normal.set(side ? -sign : 0, 0, side ? 0 : -sign);
    back.constant = -back.normal.dot(this.centre);
    for (let i = 0; i < 4; i++) {
      const plane = this.planes[i]!.setFromCoplanarPoints(eye, this.corners[i]!, this.corners[(i + 1) % 4]!);
      if (plane.distanceToPoint(this.centre) < 0) plane.negate();
    }
    this.ready = true;
  }

  hidesSphere(bound: THREE.Sphere) {
    if (!this.ready) return false;
    for (const plane of this.planes) if (plane.distanceToPoint(bound.center) <= bound.radius) return false;
    return true;
  }

  hidesBox(box: THREE.Box3) {
    if (!this.ready) return false;
    for (const plane of this.planes) {
      const n = plane.normal;
      this.corner.set(n.x > 0 ? box.min.x : box.max.x, n.y > 0 ? box.min.y : box.max.y, n.z > 0 ? box.min.z : box.max.z);
      if (plane.distanceToPoint(this.corner) <= 0) return false;
    }
    return true;
  }
}
