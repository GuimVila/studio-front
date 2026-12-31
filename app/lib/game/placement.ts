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

type Direction = { x: number; y: number; z: number };
type Point = { x: number; z: number };

// Keep the grabbed point on its horizontal plane. Solving for the ray
// distance as a delta also works for a roof level with the camera: cap
// the slope near the horizon instead of jumping to the far bank.
export function grabStructure(centre: Point, ray: Direction, distance: number) {
  const { x, z } = centre, { x: rx, y: ry, z: rz } = ray;
  return (next: Direction, player: Point, reach: number) => {
    const advance = distance * (ry - next.y) / Math.min(-.32, next.y);
    const px = x + distance * (next.x - rx) + advance * next.x;
    const pz = z + distance * (next.z - rz) + advance * next.z;
    const dx = px - player.x, dz = pz - player.z;
    const length = Math.hypot(dx, dz);
    if (length <= reach) return { x: px, z: pz };
    return { x: player.x + dx * reach / length, z: player.z + dz * reach / length };
  };
}

// Only run on an explicit request. Try the nearest locations first and
// preserve the chosen facing when several options work at that distance.
export function* plotCandidates(goal: Pose, bridge: boolean): Generator<Pose> {
  const { x, z, rot } = goal;
  if (bridge) {
    for (let d = .25; d <= 8; d += .25) for (const sign of [-1,1]) {
      yield { x: x + sign*d*Math.sin(rot), z: z + sign*d*Math.cos(rot), rot };
    }
    return;
  }
  for (let d = 0; d <= 6; d += .5) {
    const n = d === 0 ? 1 : Math.ceil(Math.PI * 2 * d / .75);
    for (const q of [0,1,-1,2]) for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      yield { x: x + d*Math.cos(a), z: z + d*Math.sin(a), rot: rot + q*Math.PI/2 };
    }
  }
}

// Ground brackets follow the actual outer walls. Both home models have
// their door on local +Z, so point into that opening from the approach.
export function placementMarks(home: boolean, outline = false) {
  const points: number[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const strip = (w: number, d: number) => {
      const pad = outline ? .014 : 0;
      const a = x * (1 - w - pad), b = z * (1 - d - pad);
      const u = x * (1 + pad), v = z * (1 + pad);
      points.push(u,0,v, a,0,v, a,0,b, u,0,v, a,0,b, u,0,b);
    };
    strip(.30, home ? .025 : .096);
    strip(home ? .031 : .055, home ? .25 : .42);
  }
  if (home && outline) points.push(-.177,0,1.234, .177,0,1.234, 0,0,.976);
  else if (home) points.push(-.13,0,1.21, .13,0,1.21, 0,0,1.025);
  else points.push(-.16,0,1, .16,0,1, 0,0,1.27);
  return points;
}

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

type Item = Pose & { half: Size };

// Both previews and suggestions reserve the same passage at the door.
export function entryBlocked(depth: number, x: number, z: number, angle: number, half: Size) {
  return boxesOverlap(x,z,angle,half,0,depth/2-.65,0,[.92,.65],0);
}

// A one-off search for a preview, never run while dragging. The useful
// candidates are against walls, at the cursor and alongside other items.
// Check the actual rotated boxes before accepting any of them.
export function suggestFurniture(
  room: Pose, size: { w: number; d: number }, goal: Pose, half: Size, items: Item[],
) {
  const c = Math.cos(room.rot), s = Math.sin(room.rot);
  function local(item: Pose) {
    const dx = item.x-room.x, dz = item.z-room.z;
    return { x:c*dx-s*dz, z:s*dx+c*dz, rot:item.rot-room.rot };
  }
  const pos = local(goal);
  const obstacles = items.map(o => ({...local(o),half:o.half}))
    .filter(o => Math.abs(o.x)<size.w/2+2 && Math.abs(o.z)<size.d/2+2);
  function span(angle: number, [w,d]: Size) {
    const u = Math.abs(Math.cos(angle)), v = Math.abs(Math.sin(angle));
    return [w*u+d*v, w*v+d*u] as const;
  }
  for (const rot of [pos.rot, pos.rot+Math.PI/2]) {
    const [w,d] = span(rot,half);
    const xmax = size.w/2-.31-w, zmax = size.d/2-.31-d;
    if (xmax < 0 || zmax < 0) continue;
    const xs = new Set([pos.x,0,-xmax,xmax,-.96-w,.96+w]);
    const zs = new Set([pos.z,0,-zmax,zmax,size.d/2-1.34-d]);
    for (const o of obstacles) {
      const [a,b] = span(o.rot,o.half);
      xs.add(o.x-w-a-.04).add(o.x+w+a+.04);
      zs.add(o.z-d-b-.04).add(o.z+d+b+.04);
    }
    let distance = Infinity, best: Pose | undefined;
    for (const x of xs) for (const z of zs) {
      if (Math.abs(x)>xmax || Math.abs(z)>zmax) continue;
      const score = (pos.x-x)**2 + (pos.z-z)**2;
      if (score >= distance || entryBlocked(size.d,x,z,rot,half)) continue;
      if (obstacles.some(o=>boxesOverlap(x,z,rot,half,o.x,o.z,o.rot,o.half,.016))) continue;
      distance = score;
      best = { x:room.x+c*x+s*z, z:room.z-s*x+c*z, rot:room.rot+rot };
    }
    if (best) return best;
  }
  return null;
}

// Only start revealing a room on the approach to its front door. A
// walk past the back wall or either gable must leave the roof intact.
export function doorwayMix(room: Pose, size: { w:number; d:number }, x:number, z:number) {
  const dx=x-room.x, dz=z-room.z;
  const c=Math.cos(room.rot), s=Math.sin(room.rot);
  const u=Math.abs(c*dx-s*dz), v=s*dx+c*dz;
  const edge=v-size.d/2;
  if (u>size.w/2 || v < -size.d/2 || edge>=2.45) return 0;
  if (edge<=0) return 1;
  const t=Math.max(0, 1-edge/2.45);
  const lane=Math.max(0, Math.min(1,(1.48-u)/.78));
  return t*t*(3-2*t)*lane*lane*(3-2*lane);
}
