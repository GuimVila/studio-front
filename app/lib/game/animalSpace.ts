// Torso capsule along the spine. The two rounded ends let the player
// brush past a flank without getting stuck in an invisible rectangle.
const sizes: Record<string, [number, number, number]> = {
  boar: [.58, .62, 1.48], roeDeer: [.52, .43, 1.92], goat: [.39, .36, 1.4],
  fox: [.32, .24, .81], badger: [.29, .26, .6], genet: [.23, .18, .54], squirrel: [.1, .14, .4],
};
export function animalSpace(species: string, yaw: number, x: number, z: number, lift: number,
  radius: number, oldX: number, oldZ: number): [number, number] | null {
  const size = sizes[species];
  if (!size || lift >= size[2] || lift < -1.9) return null;
  const [length, width] = size;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  let offset = Math.max(-length, Math.min(length, x * sx + z * sz));
  let dx = x - sx * offset, dz = z - sz * offset;
  let d = Math.hypot(dx, dz);
  if (d >= width + radius) return null;
  if (d < .0001) {
    offset = Math.max(-length, Math.min(length, oldX * sx + oldZ * sz));
    dx = oldX - sx * offset; dz = oldZ - sz * offset;
    d = Math.hypot(dx, dz);
    if (d < .0001) { dx = sz; dz = -sx; d = 1; }
  }
  return [sx * offset + dx * (width + radius) / d, sz * offset + dz * (width + radius) / d];
}
