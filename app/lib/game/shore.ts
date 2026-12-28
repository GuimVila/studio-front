type Point = { x: number; y: number; z: number };
type Ground = (x: number, z: number) => number;
type Water = (x: number, z: number) => number | null;

export const release = { forward: .6, up: 1.1, lift: 1.6, gravity: 22 };
export const launchSpeed = (power: number) => 13 + 15 * power * power;

// Test plausible launch arcs only after finding water in reach. A pond
// projected just below a cliff used to enable skipping from the summit.
export function skippable(from: Point, azimuth: number, water: Water, ground: Ground) {
  const dx = -Math.sin(azimuth), dz = -Math.cos(azimuth);
  const { forward, up, lift, gravity } = release;
  for (let d = 4; d <= 18; d += 1) {
    const y = water(from.x + dx*d, from.z + dz*d);
    if (y === null || y > from.y + .95 || y < from.y - 2.2) continue;
    const flight = (lift + Math.sqrt(lift*lift + 2*gravity*(from.y + up - y))) / gravity;
    const speed = (d - forward) / flight;
    if (speed <= 14 || speed > launchSpeed(1)) continue;
    let blocked = false;
    for (let r = forward; r < d; r += .5) {
      const t = (r - forward) / speed;
      if (ground(from.x + r*dx, from.z + r*dz) > from.y + up + t*(lift - gravity*t*.5)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) return true;
  }
  return false;
}

export function reachableBank(from: Point, to: Point, water: Water, ground: Ground) {
  if (Math.abs(to.y - from.y) > 2.2 || water(to.x,to.z) === null) return false;
  const dx = to.x - from.x, dz = to.z - from.z;
  const distance = Math.hypot(dx,dz);
  if (distance > 6.6) return false;
  const steps = Math.ceil(distance*2);
  for (let i=1; i<steps; i++) {
    const t = i/steps;
    if (ground(from.x+t*dx, from.z+t*dz) > from.y+(to.y-from.y)*t+.8) return false;
  }
  return true;
}
