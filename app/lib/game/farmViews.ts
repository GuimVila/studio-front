// The outer walls are solid. The furnished interior lives elsewhere.
// Test the actual eased camera segment, including when a turn cuts a corner.
type Point = { x:number; y:number; z:number };
type House = { pos: readonly [number,number]; zone:string };
type Block = { x:number; z:number; halfX:number; halfZ:number; top:number };

const house:Block = {x:0, z:0, halfX:6.5, halfZ:5.5, top:8.75};
const shed:Block = {x:-8.8, z:-1, halfX:2.3, halfZ:3.5, top:4.6};
const walls = [house,shed];
const pad = .48;

// Return the first entry along the horizontal arm. The extra margin is
// the near plane and the stone trim. When already within this margin, an
// outward view must remain free, even at the junction of the two blocks.
function entry(block:Block, x:number, z:number, dx:number, dz:number, eyeY:number, rise:number) {
  x -= block.x;
  z -= block.z;
  const w = block.halfX, d = block.halfZ;
  if ((Math.abs(x)>=w-.12 && dx*x>=0) || (Math.abs(z)>=d-.12 && dz*z>=0)) return Infinity;
  const wPad = w+pad, dPad = d+pad;
  if ((!dx && Math.abs(x)>wPad) || (!dz && Math.abs(z)>dPad)) return Infinity;
  const x1 = dx ? (-wPad-x)/dx : -Infinity, x2 = dx ? (wPad-x)/dx : Infinity;
  const z1 = dz ? (-dPad-z)/dz : -Infinity, z2 = dz ? (dPad-z)/dz : Infinity;
  const start = Math.max(0,Math.min(x1,x2),Math.min(z1,z2));
  const end = Math.min(1,Math.max(x1,x2),Math.max(z1,z2));
  if (start>=end || eyeY+rise*(rise<0 ? end : start)>block.top+pad) return Infinity;
  return start;
}

export function farmViews(places:readonly House[]) {
  const farms = places.filter(l=>l.zone==="fonaments");
  return {
    // Restore trapped outdoor saves to the actual porch of the same house.
    // Do not move anyone beside a wall or under a roof overhang.
    restore(player:{x:number; z:number}) {
      for (const {pos} of farms) {
        const x=player.x-pos[0], z=player.z-pos[1];
        if (!walls.some(b=>Math.abs(x-b.x)<b.halfX-.15 && Math.abs(z-b.z)<b.halfZ-.15)) continue;
        player.x=pos[0];
        player.z=pos[1]+house.halfZ+1.6;
        return;
      }
    },
    // Return true for a view from the player's eyes. Otherwise shorten the
    // arm only as much as necessary and keep the normal third-person aim.
    lens(eye:Point, player:Point, height:(x:number,z:number)=>number, wasClose:boolean) {
      const dx=eye.x-player.x, dz=eye.z-player.z;
      const rise=eye.y-player.y-1.57;
      let fraction=1;
      for (const {pos} of farms) {
        const x=player.x-pos[0], z=player.z-pos[1];
        if (Math.abs(x)>12+Math.abs(dx) || Math.abs(z)>6+Math.abs(dz)) continue;
        const eyeY=player.y+1.57-height(pos[0],pos[1]);
        for (const b of walls) fraction=Math.min(fraction,entry(b,x,z,dx,dz,eyeY,rise));
      }
      if (fraction>=1) return false;
      const close=Math.hypot(dx,dz)*fraction<(wasClose ? 2.45 : 2.12);
      if (close) fraction=0;
      eye.x=player.x+fraction*dx;
      eye.z=player.z+fraction*dz;
      eye.y=player.y+1.57+fraction*rise;
      return close;
    },
  };
}
