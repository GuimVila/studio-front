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
