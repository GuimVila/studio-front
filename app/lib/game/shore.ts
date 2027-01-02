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

// Water and terrain do not change between HUD polls. Keep an exact
// pose key so a step, a jump or a turn always invalidates a hit or miss.
export function shoreProbe(water:Water, ground:Ground) {
  let x=NaN,y=NaN,z=NaN,yaw=NaN,available=false;
  return (from:Point,azimuth:number)=>{
    if (from.x!==x || from.y!==y || from.z!==z || azimuth!==yaw) {
      ({x,y,z}=from);
      yaw=azimuth;
      available=skipTarget(from,azimuth,water,ground)!==null;
    }
    return available;
  };
}

export const maxSkips=7;
export const skipStep=1/120;

// Keep the winning run. Replaying a second prediction for the rings
// used to cost a full extra set of terrain and water samples.
export function stonePlan(from:Point, azimuth:number, water:Water, ground:Ground, clear?:(point:Point)=>boolean) {
  let best: {target:NonNullable<ReturnType<typeof skipTarget>>; contacts:Point[]} | null = null;
  let score=-1;
  for (const side of [-1,1,0]) {
    const hand={ x:from.x+side*1.08*Math.cos(azimuth), y:from.y, z:from.z-side*1.08*Math.sin(azimuth) };
    const t=skipTarget(hand,azimuth-side*.105,water,ground);
    if (!t) continue;
    const contacts:Point[]=[];
    const run=previewSkips(t,from.y,water,ground,p=>contacts.push({...p}),maxSkips);
    if(!run)continue;
    const visible=side!==0 && (!clear || clear(t));
    if (run===maxSkips && visible) return {target:t,contacts};
    // Once a visible lane can earn the prize, two more contacts
    // hidden behind a trunk or the player do not justify switching sides.
    const rank=run*2+Number(visible)+(visible && run>=skipBudget(sweetSpot) ? maxSkips : 0);
    if (rank>score) { best={target:t,contacts}; score=rank; }
  }
  return best;
}

export function skipLane(...args:Parameters<typeof stonePlan>) {
  return stonePlan(...args)?.target ?? null;
}

export function skippable(from: Point, azimuth: number, water: Water, ground: Ground) {
  return skipTarget(from,azimuth,water,ground)!==null;
}

export function skipBudget(power:number) {
  return Math.min(maxSkips,Math.floor(power*5/sweetSpot)+(power>.96 ? 1 : 0));
}

// Bounded substeps keep a low bounce from crossing an entire bank on
// a slow frame. Ordinary thrown rocks follow the same collision checks.
export function flyStone(p:Point, v:Point, dt:number, remaining:number,
  water:Water, ground:Ground, impact?:(point:Point)=>void, previous=0) {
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
      // Spin buys more contacts without moving the earlier marked ones.
      v.y=Math.max(1.7,2.6-previous*.15);
      // Continue testing the rest of the frame against the opposite bank.
      // Even at the game's maximum step the next bounce is a later frame.
      bounced=true;
      impact?.(p);
    }
    if (p.y < floor) return "ground";
  }
  return bounced ? "bounce" : "air";
}

// A fixed simulation step keeps the markings and the contacts in sync
// at any refresh rate, particularly on the shallow far side of the river.
export function previewSkips(target:NonNullable<ReturnType<typeof skipTarget>>, fromY:number,
  water:Water, ground:Ground, mark?:(p:Point,index:number)=>void, goal=skipBudget(sweetSpot)) {
  const p={ x:target.startX,y:fromY+release.up,z:target.startZ };
  const v={ x:target.dx*target.speed,y:target.lift,z:target.dz*target.speed };
  let count=0;
  const bounce=(point:Point)=>{ mark?.(point,count); count++; };
  for(let i=0;i<3/skipStep && count<goal;i++) {
    const hit=flyStone(p,v,skipStep,goal-count,water,ground,bounce,count);
    if(hit==="sunk" || hit==="ground") break;
  }
  return count;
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

// A rod reaches much farther than a bucket. The floral marker generator and
// the actual pickup both check for ground obstructions and a low waterline.
export function lowBank(from: Point, bank: Point) {
  return Math.abs(bank.y - from.y) < .85 && (bank.x - from.x) ** 2 + (bank.z - from.z) ** 2 <= 2.25 ** 2;
}

export function bucketReach(from: Point, bank: Point | null, water: Water, ground: Ground) {
  return !!bank && lowBank(from, bank) && reachableBank(from, bank, water, ground);
}
