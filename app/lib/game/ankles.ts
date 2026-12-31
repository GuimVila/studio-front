import { CapsuleGeometry, Vector3, type Object3D } from "three";

const up = new Vector3(0, 1, 0);
const radius = .148;
const shaft = .58;
const span = shaft + radius * 2;

// The two rounded ends land inside the paw and the body respectively.
// A wider cuff tapers into the heel. Only the length changes on steps.
export function ankleShape() {
  const geo = new CapsuleGeometry(radius, shaft, 4, 12);
  geo.translate(0, span / 2, 0);
  const p = geo.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const width = .86 + .33 * p.getY(i) / span;
    p.setX(i, p.getX(i) * width);
    p.setZ(i, p.getZ(i) * width);
  }
  geo.computeVertexNormals();
  return geo;
}

// Feet are siblings of the animated torso. Resolve the joints in the
// character's own frame so a lean, a landing or crouching cannot apply
// the parent transform twice. Never pull the sole off its contact point.
export function ankleRig(torso: Object3D, feet: Object3D[], legs: Object3D[]) {
  const axis = new Vector3();
  return function fitAnkles(enabled = true) {
    for (let i = 0; i < feet.length; i++) {
      const foot = feet[i]!, leg = legs[i]!;
      leg.visible = enabled && foot.visible;
      if (!leg.visible) continue;
      leg.position.copy(foot.position);
      axis.set(i ? .29 : -.29, .68, .09)
        .multiply(torso.scale).applyQuaternion(torso.quaternion)
        .add(torso.position).sub(leg.position);
      const length = axis.length();
      // Fully tucked, the paw itself intersects the body.
      if (length < .12) { leg.visible = false; continue; }
      leg.scale.y = length / span;
      leg.quaternion.setFromUnitVectors(up, axis.multiplyScalar(1 / length));
    }
  };
}
