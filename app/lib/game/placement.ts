// do two turned rectangles overlap (with a margin between them; negative lets them touch)?
export function boxesOverlap(
  ax: number,
  az: number,
  ar: number,
  ah: [number, number],
  bx: number,
  bz: number,
  br: number,
  bh: [number, number],
  margin: number,
) {
  const axes = [
    [Math.cos(ar), -Math.sin(ar)],
    [Math.sin(ar), Math.cos(ar)],
    [Math.cos(br), -Math.sin(br)],
    [Math.sin(br), Math.cos(br)],
  ] as const;
  const dx = bx - ax,
    dz = bz - az;
  for (const [ux, uz] of axes) {
    const ra = ah[0] * Math.abs(ux * axes[0][0] + uz * axes[0][1]) + ah[1] * Math.abs(ux * axes[1][0] + uz * axes[1][1]);
    const rb = bh[0] * Math.abs(ux * axes[2][0] + uz * axes[2][1]) + bh[1] * Math.abs(ux * axes[3][0] + uz * axes[3][1]);
    if (Math.abs(dx * ux + dz * uz) > ra + rb + margin) return false;
  }
  return true;
}

type Pose = { x: number; z: number; rot: number };
type Size = [number, number];

// Shorten the horizontal camera arm only when the line of sight crosses
// a nearby wall. The caller converts the lost reach to camera height.
export function roomArm(room: Pose, size: { w: number; d: number }, x: number, z: number, azimuth: number) {
  const c = Math.cos(room.rot), s = Math.sin(room.rot);
  const dx = x - room.x, dz = z - room.z;
  const angle = azimuth - room.rot;
  const wall = (local: number, direction: number, width: number) =>
    Math.abs(direction) < 1e-6 ? Infinity : (width / 2 - Math.sign(direction) * local) / Math.abs(direction);
  const gap = Math.min(
    wall(c * dx - s * dz, Math.sin(angle), size.w),
    wall(s * dx + c * dz, Math.cos(angle), size.d),
  );
  // Allow for the thickness of the logs and keep the view off the vertical.
  return Math.max(.30, Math.min(1, (gap - .18) / 3.45));
}

// The room's origin and axes are also the furniture editor's axes.
export function fitRoom(room: Pose, size: { w: number; d: number }, target: Pose, half: Size, snap: boolean) {
  const c = Math.cos(room.rot),
    s = Math.sin(room.rot);
  const a = target.rot - room.rot,
    u = Math.abs(Math.cos(a)),
    v = Math.abs(Math.sin(a));
  const dx = target.x - room.x,
    dz = target.z - room.z;
  const x = c * dx - s * dz,
    z = s * dx + c * dz;
  // Include the inside face of the logs/stonework and the window trim.
  const limitX = size.w / 2 - 0.31 - u * half[0] - v * half[1];
  const limitZ = size.d / 2 - 0.31 - v * half[0] - u * half[1];
  if (limitX < 0 || limitZ < 0) return null;
  const edge = (n: number, limit: number) => (Math.abs(n) > limit - (snap ? 0.19 : 0) ? Math.sign(n) * limit : n);
  const lx = edge(x, limitX),
    lz = edge(z, limitZ);
  return { x: room.x + c * lx + s * lz, z: room.z - s * lx + c * lz, held: lx !== x || lz !== z, lx, lz };
}
