// Roots, fallen leaves and undergrowth sample the same two-metre grid.
// Keep only a 128 m window of vertex heights, tagged in world coordinates
// so revisits, negative coordinates and train journeys cannot alias.
export function surfaceGrid(heightAt: (x: number, z: number) => number) {
  const size = 64, mask = size - 1;
  const xs = new Int32Array(size * size).fill(-2147483648);
  const zs = new Int32Array(size * size);
  const heights = new Float64Array(size * size);
  function vertex(x: number, z: number) {
    const i = ((z >> 1) & mask) * size + ((x >> 1) & mask);
    if (xs[i] !== x || zs[i] !== z) {
      heights[i] = heightAt(x, z);
      xs[i] = x;
      zs[i] = z;
    }
    return heights[i]!;
  }
  // Match the exact diagonal and interpolation order of the detailed terrain.
  return (x: number, z: number, face?: { slopeSquared: number }) => {
    const x0 = Math.floor(x / 2) * 2, z0 = Math.floor(z / 2) * 2;
    const u = (x - x0) * .5, v = (z - z0) * .5;
    const b = vertex(x0 + 2, z0), c = vertex(x0, z0 + 2);
    const lower = u + v <= 1;
    const a = lower ? vertex(x0, z0) : vertex(x0 + 2, z0 + 2);
    // Both legs of the right triangle are two metres long. Report its
    // slope to the rock scatterer without doing a second terrain survey.
    if (face) face.slopeSquared = ((b - a) ** 2 + (c - a) ** 2) * .25;
    return lower
      ? (1 - u - v) * a + u * b + v * c
      : (u + v - 1) * a + (1 - v) * b + (1 - u) * c;
  };
}

type Position={ x:number; y:number; z:number };
// The detailed surface is piecewise linear. The highest apparent slope
// must occur at an edge of a cell or at its diagonal. No fixed-step ray
// march and no scene traversal. This deliberately leaves foliage alone.
export function clearTerrain(camera:Position, player:Position, height:(x:number,z:number)=>number, maxLength=Infinity) {
  const x=player.x,z=player.z,dx=camera.x-x,dz=camera.z-z;
  const d2=dx*dx+dz*dz;
  if (d2<.01) return;
  const eye=player.y+.42;
  let rise=camera.y-eye;
  for(let k=0;k<3;k++){
    const a=k===0 ? x : k===1 ? z : x+z;
    const change=k===0 ? dx : k===1 ? dz : dx+dz;
    if(Math.abs(change)<1e-6) continue;
    const step=change>0 ? 2 : -2;
    const offset=step*(Math.floor(a/step)+1)-a;
    for(let t=offset/change;t<1;t+=step/change){
      const h=height(x+t*dx,z+t*dz)+.18;
      if(h>eye+t*rise) rise=(h-eye)/t;
    }
  }
  const arm2=d2+(camera.y-eye)**2;
  if(eye+rise<=camera.y+1e-5 && arm2<=maxLength*maxLength) return;
  // Pivot the boom rather than lifting it tens of metres above a steep face.
  const length=Math.sqrt(Math.min(arm2,maxLength*maxLength)/(d2+rise*rise));
  camera.x=x+dx*length;
  camera.z=z+dz*length;
  camera.y=Math.max(eye+rise*length,height(camera.x,camera.z)+.4);
}

// Even a clear centre ray can leave the corners of the near plane
// inside a cliff. At the foot of a wall the normal orbit would be
// almost vertical. Look out from the player's side until the arm clears.
// Check the actual, eased arm. Walking off a ledge must not trigger it.
export function cliffLens(eye:Position, player:Position, height:(x:number,z:number)=>number, wasClose:boolean, clearance=0) {
  const dx=eye.x-player.x, dz=eye.z-player.z, rise=eye.y-player.y;
  const length=Math.hypot(dx,dz);
  if (length<.01 || rise<length*(wasClose ? 1.95 : 2.45)) return false;
  // On a mount the camera starts a body length farther from the wall.
  const probe=((wasClose ? 3 : 2.5)+clearance)/length;
  if (height(player.x+dx*probe,player.z+dz*probe)<player.y+4) return false;
  eye.x=player.x;
  eye.z=player.z;
  eye.y=player.y+1.57;
  return true;
}

// Keep the camera inside a narrow shelter when its boom crosses
// the side or rear. The open doorway still frames the landscape.
export function clearWalls(walls: readonly [number,number,number,number?][], px:number,pz:number,dx:number,dz:number,limit:number) {
  for(const [wx,wz,r] of walls) {
    const vx=wx-px,vz=wz-pz;
    const along=vx*dx+vz*dz;
    if(along<=0 || along>limit+r+.37)continue;
    const chord=(r+.37)**2-(vx*dz-vz*dx)**2;
    if(chord>0) limit=Math.min(limit,Math.max(.05,along-Math.sqrt(chord)));
  }
  return limit;
}
