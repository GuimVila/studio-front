type Point = { x: number; y: number; z: number };
type Ground = (x: number, z: number) => number;
type Water = (x: number, z: number) => number | null;

export const release = { forward: .6, up: 1.1, gravity: 22 };
export const sweetSpot = .78;
export function skipPower(elapsed: number) {
  const phase = (elapsed / .95) % 2;
  return 1-Math.abs(1-phase);
}

// Choose the first usable patch along the view. Power sets spin, not
// first-contact distance: a good throw cannot overshoot a narrow river.
export function skipTarget(from: Point, azimuth: number, water: Water, ground: Ground) {
  const dx = -Math.sin(azimuth), dz = -Math.cos(azimuth);
  const {forward,up,gravity} = release;
  for (let d=3;d<=17;d+=.5) {
    const x=from.x+dx*d,z=from.z+dz*d;
    const y=water(x,z);
    if (y===null || y>from.y+.95 || y<from.y-2.2 || ground(x,z)>y-.03) continue;
    // Leave room for a visible splash past the near bank.
    if (water(x+.35*dx,z+.35*dz)===null) continue;
    const duration=Math.max(.24,(d-forward)/24);
    const speed=(d-forward)/duration;
    const lift=(y-from.y-up)/duration + .5*gravity*duration;
    let blocked=false;
    for (let r=forward;r<d-.01;r+=.25) {
      const t=(r-forward)/speed;
      if (ground(from.x+r*dx,from.z+r*dz)>from.y+up+t*(lift-gravity*t*.5)) {
        blocked=true;
        break;
      }
    }
    if (!blocked) return { x,y,z,dx,dz,speed,lift, startX:from.x+dx*forward, startZ:from.z+dz*forward };
  }
  return null;
}

// Release beside the scarf, so the first ripple is visible past the
// character. Prefer the side with room for a run of bounces. This extra
// check only runs when a throw starts, not on every HUD update.
export function skipLane(from:Point, azimuth:number, water:Water, ground:Ground) {
  let best: ReturnType<typeof skipTarget> = null;
  let length=-1;
  for (const side of [-1,1,0]) {
    const hand={ x:from.x+side*.96*Math.cos(azimuth), y:from.y, z:from.z-side*.96*Math.sin(azimuth) };
    const t=skipTarget(hand,azimuth-side*.24,water,ground);
    if (!t) continue;
    let run=0;
    for (;run<6;run++) {
      const d=(run+1)*t.speed*.1;
      const x=t.x+t.dx*d,z=t.z+t.dz*d;
      const y=water(x,z);
      if (y===null || ground(x,z)>=y) break;
    }
    if (run>length) { best=t; length=run; }
    if (length===6) break;
  }
  return best;
}

export function skippable(from: Point, azimuth: number, water: Water, ground: Ground) {
  return skipTarget(from,azimuth,water,ground)!==null;
}

export function skipBudget(power:number) {
  return Math.min(7,Math.floor(power*5/sweetSpot)+(power>.96 ? 1 : 0));
}

// Bounded substeps keep a low bounce from crossing an entire bank on
// a slow frame. Ordinary thrown rocks follow the same collision checks.
export function flyStone(p:Point, v:Point, dt:number, remaining:number,
  water:Water, ground:Ground, impact?:(point:Point)=>void) {
  const steps=Math.max(1,Math.ceil(dt*100)), step=dt/steps;
  let bounced=false;
  for(let i=0;i<steps;i++){
    p.x+=v.x*step;
    p.z+=v.z*step;
    p.y+=(v.y-release.gravity*step*.5)*step;
    v.y-=release.gravity*step;
    const y=water(p.x,p.z);
    const floor=ground(p.x,p.z);
    if (y!==null && floor<y && p.y<=y && v.y<0) {
      p.y=y+.02;
      if (remaining<=0) return "sunk";
      v.x*=.8; v.z*=.8;
      v.y=1.85+Math.min(.95,remaining*.15);
      // Continue testing the rest of the frame against the opposite bank.
      // Even at the game's maximum step the next bounce is a later frame.
      bounced=true;
      impact?.(p);
    }
    if (p.y < floor) return "ground";
  }
  return bounced ? "bounce" : "air";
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
