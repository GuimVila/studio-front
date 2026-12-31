// Dimensions in local model space, before crouch and character scaling.
export const footRadius = .237;
export const footHeight = .75;
export const footLength = 1.39;
export const footRest = .20;

// Vertical distance from the local terrain plane to the centre of an
// ellipsoid touching it. Transform the plane normal by (scale * Rx * Rz)^T
// and use the support function along that normal. The fur compresses at
// contact, leaving about half the length of the fibres outside the mesh.
export function soleHeight(across: number, along: number, pitch: number, roll: number, scale: number, sy: number) {
  const x = -across * scale, z = -along * scale;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const up = cp * sy + sp * z;
  const side = cr * x + sr * up;
  const vertical = footHeight * (cr * up - sr * x);
  const toe = footLength * (cp * z - sp * sy);
  const extent = footRadius * Math.sqrt(side * side + vertical * vertical + toe * toe);
  const fur = .036 * Math.sqrt(x*x + sy*sy + z*z);
  return extent + fur;
}

type Step = { x: number; z: number };
type Root = Step & { y: number };
type Surface = (x: number, z: number) => number;

// The gait supplies a preferred local position. When it reaches a steep
// bank, shorten the uphill part of the stride and keep the sideways part
// along the contour. Reuse one contact record for both feet every frame.
export function pawContact(terrain: Surface, floor: Surface) {
  const hit = { x: 0, z: 0, y: 0, deck: false };
  function sample(x: number, z: number) {
    hit.x = x;
    hit.z = z;
    const h = terrain(x, z), level = floor(x, z);
    hit.deck = level > h;
    hit.y = Math.max(h, level);
    return hit.y;
  }
  return function plant(paw: Step, root: Root, cs: number, sn: number, scale: number) {
    const u = paw.x, v = paw.z;
    const dx = scale * (cs*u + sn*v), dz = scale * (cs*v - sn*u);
    const rise = sample(root.x + dx, root.z + dz) - root.y;
    const height = Math.abs(rise);
    if (height <= .18) return hit;

    // Ease beyond an ordinary step. On a single terrain triangle one
    // extra lateral probe resolves both components of the gradient.
    const extra = height - .18;
    const target = (.18 + .09 * extra / (.09 + extra)) * Math.sign(rise);
    if (Math.abs(u) > .01 && Math.abs(v) > .01) {
      const side = sample(root.x + scale*cs*u, root.z - scale*sn*u) - root.y;
      const gx = side/u, gz = (rise-side)/v;
      const correction = (rise-target)/(gx*gx + gz*gz);
      const x = u - correction*gx, z = v - correction*gz;
      // Do not cross the legs. A triangle edge or a stair can also put
      // the new position off this plane, so verify it against the mesh.
      if (x*u > 0 && Math.abs(sample(root.x + scale*(cs*x + sn*z),
          root.z + scale*(cs*z - sn*x)) - root.y - target) <= .03) {
        paw.x = x;
        paw.z = z;
        return hit;
      }
    }

    // Broken terrain. Stay on the same side and work back towards the
    // player's support, with a bounded number of probes at a ledge.
    let reach = target / rise;
    for (let i = 0; i < 4; i++) {
      const delta = Math.abs(sample(root.x + dx*reach, root.z + dz*reach) - root.y);
      if (delta <= .3) {
        paw.x = u*reach;
        paw.z = v*reach;
        return hit;
      }
      reach *= Math.min(.75, .26/delta);
    }
    paw.x = paw.z = 0;
    sample(root.x, root.z);
    return hit;
  };
}
