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

// A sustained head-on encounter should end with the animal stepping aside.
// Inspect both shoulders once on contact. Do not send it over a bank, into
// a wall or out into deep water. Keep collision response active as it moves.
export function passingSpot(x: number, z: number, dx: number, dz: number, side: number,
  height: (x: number,z: number)=>number, clear: (x: number,z: number,y: number)=>boolean): [number,number] | null {
  const len=Math.hypot(dx,dz);
  if(len<.0001)return null;
  const u=dx/len, v=dz/len;
  const preferred=side<0 ? -1 : 1;
  for(const ahead of [.32,0,.68]) {
    for(const dir of [preferred,-preferred]) {
      const sx=(dir*v+ahead*u)*.25, sz=(-dir*u+ahead*v)*.25;
      let y=height(x,z);
      for(let i=1;i<=11;i++) {
        const a=x+i*sx, b=z+i*sz, h=height(a,b);
        if(Math.abs(h-y)>.28 || h>=90 || !clear(a,b,h))break;
        if(i===11)return [a,b];
        y=h;
      }
    }
  }
  return null;
}
