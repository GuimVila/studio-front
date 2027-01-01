// Steering and facing have different time scales. Filtering the velocity
// in world space keeps a reversal on its line, even halfway through a turn.
export function steerStep(v:{x:number; z:number}, x:number,z:number, dt:number, instant=false) {
  const size=Math.hypot(x,z);
  if(size>1){ x/=size; z/=size; }
  const ease=instant ? 1 : -Math.expm1(-(size>0 ? 10 : 16)*dt);
  v.x+=(x-v.x)*ease;
  v.z+=(z-v.z)*ease;
  if (!size && v.x*v.x+v.z*v.z<.0009) v.x=v.z=0;
}

// A quick pivot for a reversal, a smooth approach for small corrections.
export function turnTowards(yaw:number,x:number,z:number,dt:number,instant=false) {
  const delta=Math.atan2(x,z)-yaw;
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
  if(instant)return yaw+turn;
  const limit=dt*12;
  return yaw+Math.max(-limit,Math.min(limit,turn*-Math.expm1(-13*dt)));
}

// All costs are per second except for take-off. A quiet pause restores enough
// stamina to keep exploring. Meals and sleeping can still fill the whole bar.
export const REST_LIMIT = 75;
export const RUN_MINIMUM = 12;

// The HUD uses whole points. Don't consume a meal while it shows two full bars.
export function metersFull(energy: number, health: number) {
  return Math.round(energy) >= 100 && health >= 100;
}

export function stamina(
  value: number,
  dt: number,
  moving: boolean,
  running: boolean,
  chopping: boolean,
  swimming: boolean,
) {
  const drain = (moving && running ? 0.19 : 0) + (chopping ? 0.48 : 0) + (swimming ? 0.12 : 0);
  if (drain) return Math.max(0, value - drain * dt);
  if (moving || value >= REST_LIMIT) return value;
  return Math.min(REST_LIMIT, value + dt * 1.15);
}

export function makeJump() {
  let buffer = 0,
    grace = 0;
  const clear = () => {
    buffer = grace = 0;
  };
  return {
    clear,
    // Use one press once. The second impulse requires another press in mid-air.
    step(dt: number, pressed: boolean, grounded: boolean, allowed: boolean, canSpin: boolean) {
      if (!allowed) {
        clear();
        return null;
      }
      grace = grounded ? 0.14 : Math.max(0, grace - dt);
      buffer = pressed ? 0.14 : Math.max(0, buffer - dt);
      if (buffer && grace) {
        clear();
        return "launch";
      }
      if (pressed && !grounded && canSpin) {
        clear();
        return "spin";
      }
      return null;
    },
  };
}

export function takeOff(actor: { grounded: boolean; vy: number }, rampSpeed?: number) {
  actor.grounded = false;
  actor.vy = rampSpeed === undefined ? 9.2 : 11 + Math.min(5, Math.max(0, rampSpeed) * 0.5);
}

export function restoreMeter(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 100;
}

// Benefits are in game points. Cooking at a shelter is useful even with a full energy bar.
export const meals = {
  strawberry: [4, 1],
  blackberry: [5, 1],
  strawberryTree: [6, 2],
  chestnut: [6, 2],
  hazelnut: [7, 2],
  mushroom: [8, 3],
  roastedChestnuts: [16, 7],
  trout: [6, 2],
  grilledTrout: [22, 12],
  bread: [18, 5],
  honey: [14, 2],
  pips: [9, 2],
  sorbet: [28, 9],
} as const;
type Food = keyof typeof meals;
export function serving(food: Food, energy: number, health: number) {
  const [fuel, healing] = meals[food];
  return { energy: Math.min(fuel, 100 - energy), health: Math.min(healing, 100 - health) };
}

// Pick the best effective gain. On a tie keep the bigger portion for later.
export function chooseMeal(pantry: Partial<Record<Food, number>>, energy: number, health: number) {
  if (metersFull(energy, health)) return null;
  let selected: Food | null = null,
    best = 0,
    leastWaste = Infinity;
  for (const food of Object.keys(meals) as Food[]) {
    if (!(Number(pantry[food]) > 0)) continue;
    const gain = serving(food, energy, health);
    const score = gain.energy + gain.health;
    const waste = meals[food][0] + meals[food][1] - score;
    if (score > 0 && (score > best || (score === best && waste < leastWaste))) {
      selected = food;
      best = score;
      leastWaste = waste;
    }
  }
  return selected;
}

// A stride is 2.48 m walking and 3.46 m running (pawGait).
// Around 145 and 220 footfalls/minute, respectively.
export const WALK_SPEED = 3;
export const RUN_SPEED = 6.4;

// Slow drawing must not slow a sustained walk. Never repay a pause,
// a freshly pressed direction or time spent airborne with a long stride.
export function strideTime(elapsed: number, sustained: boolean) {
  return sustained && elapsed <= .21 ? elapsed : Math.min(.066, elapsed);
}

// A glancing impact can skip once. A slow roll or a steep plunge just
// breaks the surface. The roll is consumed in both cases.
export function skimWater(vx: number, vz: number, vy: number) {
  const speed = Math.hypot(vx, vz);
  if (speed < 7 || vy < -Math.min(10, speed * .9)) return null;
  const scale = Math.min(.52, 5.8 / speed);
  return { vx: vx * scale, vz: vz * scale, vy: Math.min(5.5, 3.8 + (speed - 7) * .17) };
}

export function pace(current: number, target: number, dt: number) {
  // A mode change while moving cannot inject a frame of full sprint.
  const limit = dt * (target > current ? 14 : 19);
  return current + Math.max(-limit, Math.min(limit, target - current));
}

export function wantsRun(shift: boolean, pad: boolean, stick: boolean, toggle: boolean, energy: number) {
  return energy >= RUN_MINIMUM && (shift || pad || stick || toggle);
}

// Add the energy of a 1.56 m jump, irrespective of how soon the
// second press arrives. Air steering uses the ordinary movement input.
export function spinSpeed(vertical: number) {
  return Math.hypot(Math.max(0, vertical), 10);
}

type Surface = (x: number, z: number) => number;
const MAX_GRADE = 1.12;
export const MOUNT_REACH = 2.15;
const mountProbes = [.7, 1.7, MOUNT_REACH];

// Sample the same triangles that are drawn under the player. A fixed "step"
// per frame turns a wall into a staircase at high FPS. Limit rise per metre
// instead, and allow existing clearance above a bank, e.g. on a bridge.
export function traversable(x: number, z: number, nx: number, nz: number, feet: number, height: Surface) {
  const dx = nx - x, dz = nz - z, distance = Math.hypot(dx, dz);
  if (!distance) return true;
  const steps = Math.ceil(distance / .38), rise = MAX_GRADE * distance / steps;
  let previous = height(x, z);
  for (let i = 1; i <= steps; i++) {
    const next = height(x + dx * i / steps, z + dz * i / steps);
    if (next > previous + rise + 1e-6 && next > feet + 1e-6) return false;
    previous = next;
  }
  return true;
}

export function terrainStep(x: number, z: number, nx: number, nz: number, feet: number, height: Surface): [number, number] {
  if (traversable(x, z, nx, nz, feet, height)) return [nx, nz];
  // Slide along the contour without gaining altitude by pressing diagonally.
  const a = height(nx + .22, nz) - height(nx - .22, nz);
  const b = height(nx, nz + .22) - height(nx, nz - .22);
  const normal = ((nx - x) * a + (nz - z) * b) / (a * a + b * b || 1);
  if (normal <= 0) return [x, z];
  const sx = nx - normal * a, sz = nz - normal * b;
  return traversable(x, z, sx, sz, feet, height) ? [sx, sz] : [x, z];
}

// The walker has a round body, not a single contact at the feet. Check a
// horizontal cross-section just below the scarf. On steep faces project the
// input onto the contour. A player already intersecting the bank (old save,
// end of a climb) can always step out without being pushed uphill.
const shoulders = Array.from({length: 12}, (_,i) => {
  const turn=i*Math.PI/6;
  return [.84*Math.cos(turn),.84*Math.sin(turn)] as const;
});
function wallDepth(x: number,z: number,feet: number,height: Surface) {
  let depth=0, angle=-1;
  for (let i=0;i<shoulders.length;i++) {
    const [dx,dz]=shoulders[i]!;
    const d=height(x+dx,z+dz)-feet-1.11;
    if (d>depth) { depth=d; angle=i; }
  }
  return {depth,angle};
}

export function walkStep(x:number,z:number,nx:number,nz:number,feet:number,height:Surface):[number,number] {
  const count=Math.max(1,Math.ceil(Math.hypot(nx-x,nz-z)/.105));
  const dx=(nx-x)/count, dz=(nz-z)/count;
  let u=x,v=z;
  for (let i=0;i<count;i++) {
    const [a,b]=terrainStep(u,v,u+dx,v+dz,feet,height);
    if (a===u && b===v) break;
    const hit=wallDepth(a,b,Math.max(feet,height(a,b)),height);
    if (hit.angle<0) { u=a; v=b; continue; }
    const before=wallDepth(u,v,Math.max(feet,height(u,v)),height).depth;
    if (hit.depth<=before+1e-6) { u=a; v=b; continue; }
    const [ox,oz]=shoulders[hit.angle]!, cx=a+ox, cz=b+oz;
    const gx=height(cx+.12,cz)-height(cx-.12,cz), gz=height(cx,cz+.12)-height(cx,cz-.12);
    const into=(a-u)*gx+(b-v)*gz;
    if (into<=0) break;
    const normal=into/(gx*gx+gz*gz);
    const sx=a-normal*gx,sz=b-normal*gz;
    if (!traversable(u,v,sx,sz,feet,height) ||
      wallDepth(sx,sz,Math.max(feet,height(sx,sz)),height).depth>before+1e-6) break;
    u=sx; v=sz;
  }
  return [u,v];
}

// A blocked snout can still follow the contour. Keep only the component
// of the stride parallel to the slope and test that shorter stride too.
export function mountedStep(
  x: number,
  z: number,
  nx: number,
  nz: number,
  feet: number,
  height: Surface,
  lowHead = false,
): [number, number] {
  const [tx, tz] = terrainStep(x, z, nx, nz, feet, height);
  const distance = Math.hypot(tx - x, tz - z);
  if (distance < 1e-6) return [x, z];
  const dx = (tx - x) / distance,
    dz = (tz - z) / distance;
  const steps = Math.ceil(distance / 0.23);
  let u = x,
    v = z;
  for (let i = 1; i <= steps; i++) {
    const px = x + (i * (tx - x)) / steps,
      pz = z + (i * (tz - z)) / steps;
    const hit = blockedAt(px, pz, dx, dz, feet, height, lowHead);
    if (!hit) {
      u = px;
      v = pz;
      continue;
    }

    const { x: cx, z: cz } = hit;
    const a = height(cx + 0.16, cz) - height(cx - 0.16, cz);
    const b = height(cx, cz + 0.16) - height(cx, cz - 0.16);
    const into = dx * a + dz * b;
    if (into <= 0) return [u, v];
    const sx = dx - (a * into) / (a * a + b * b),
      sz = dz - (b * into) / (a * a + b * b);
    const along = Math.hypot(sx, sz);
    // A head-on hit must stop, even on slightly uneven triangles.
    if (along < 0.24) return [u, v];
    const step = distance / steps;
    for (let j = i; j <= steps; j++) {
      const fx = u + sx * step,
        fz = v + sz * step;
      if (
        !traversable(u, v, fx, fz, feet, height) ||
        blockedAt(fx, fz, sx / along, sz / along, feet, height, lowHead)
      )
        break;
      u = fx;
      v = fz;
    }
    return [u, v];
  }
  return [tx, tz];
}

// Input, velocity and the animal's yaw do not turn at the same rate.
// Even when translation has stopped, a pivot sweeps the muzzle in an arc.
// Measure at the final position, after pushes from other solid objects.
export function mountedTurn(
  x: number,
  z: number,
  from: number,
  to: number,
  feet: number,
  height: Surface,
  lowHead = false,
) {
  const clear = (yaw: number) => !blockedAt(x, z, Math.sin(yaw), Math.cos(yaw), feet, height, lowHead);
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const steps = Math.max(1, Math.ceil((Math.abs(delta) * MOUNT_REACH) / 0.24));
  for (let i = 1; i <= steps; i++) {
    if (clear(from + (delta * i) / steps)) continue;
    if (i > 1) return from + (delta * (i - 1)) / steps;
    if (clear(from)) return from;
    // A landing, a collision or an old save may start inside the slope.
    // Prefer the closest clear direction. Never force the rider forward.
    if (clear(to)) return to;
    for (let j = 1; j <= 16; j++) {
      const side = (j * Math.PI) / 16;
      if (clear(from + side)) return from + side;
      if (clear(from - side)) return from - side;
    }
    return from;
  }
  return to;
}

// A glancing stride can put both the current and requested headings
// inside a corner. Turn in place instead of snapping to an escape angle.
export function steerMount(
  x: number,
  z: number,
  nx: number,
  nz: number,
  from: number,
  to: number,
  feet: number,
  height: Surface,
  lowHead = false,
): [number, number, number] {
  const facing = mountedTurn(nx, nz, from, to, feet, height, lowHead);
  if ((x !== nx || z !== nz) && (facing < Math.min(from, to) - 1e-6 || facing > Math.max(from, to) + 1e-6)) {
    return [x, z, mountedTurn(x, z, from, to, feet, height, lowHead)];
  }
  return [nx, nz, facing];
}

function blockedAt(
  tx: number,
  tz: number,
  dx: number,
  dz: number,
  feet: number,
  height: Surface,
  lowHead: boolean,
) {
  const floor = Math.max(feet, height(tx, tz));
  let base = floor,
    previous = 0,
    incline = 0;
  for (const reach of mountProbes) {
    const x = tx + reach * dx, z = tz + reach * dz;
    const ground = height(x, z);
    if (ground > base + (reach - previous) * MAX_GRADE + 1e-6) return { x, z };
    if (!previous) {
      // The centre line can run along the base of a cliff while the
      // uphill forefoot is already inside it. Allow a regular climb,
      // but slide along the face touched by that hoof on a cross slope.
      const width = lowHead ? .34 : .22;
      // The short-legged boar has less room to fold the uphill leg.
      const limit = Math.max(floor, ground) + width * (lowHead ? .8 : MAX_GRADE);
      for (let sign = -1; sign <= 1; sign += 2) {
        const fx = x + sign * width * dz, fz = z - sign * width * dx;
        if (height(fx, fz) > limit) return { x: fx, z: fz };
      }
    }
    if (lowHead) {
      // The boar carries its nose much lower than the deer. Distinguish a
      // bank under the snout from a continuous climb under the forelegs.
      if (!previous) incline = Math.max(0, (ground - floor) / reach);
      else if (ground > floor + incline * reach + 0.36) return { x, z };
    }
    base = Math.max(feet, ground);
    previous = reach;
  }
  return null;
}

// A climb is explicit. Cap both vertical speed and the energy spent on
// actual ascent, independent of input rate and frame time.
export function climbStep(x: number, z: number, nx: number, nz: number, dt: number, energy: number, height: Surface) {
  const start = height(x,z), limit = Math.min(2.6 * dt, energy / 1.15);
  if (limit <= 0 || height(nx,nz) <= start) return null;
  let lo = 0, hi = 1;
  for (let i = 0; i < 10; i++) {
    const t = (lo + hi) / 2;
    if (height(x + t * (nx - x), z + t * (nz - z)) - start <= limit) lo = t;
    else hi = t;
  }
  const tx = x + lo * (nx - x), tz = z + lo * (nz - z);
  const ascent = height(tx,tz) - start;
  return ascent > 0 ? { x: tx, z: tz, cost: ascent * 1.15 } : null;
}

// Only suggest rolling if there is a continuous run-out ahead. An abrupt
// lip can be just past the initial incline. Sample every half metre.
export function rollingSlope(x:number,z:number,heading:number,surface:Surface) {
  const dx=Math.sin(heading)*.5,dz=Math.cos(heading)*.5,top=surface(x,z);
  if(top-surface(x+6*dx,z+6*dz)<=1.2) return false;
  let previous=top;
  for(let i=1;i<=24;i++) {
    const next=surface(x+i*dx,z+i*dz);
    if(Math.abs(next-previous)>.51) return false;
    previous=next;
  }
  return previous<top-2.5;
}

// Only follow downhill slopes that could also be climbed on foot. The
// tolerance is for floating-point seams, not a fixed step per frame.
export function losesSupport(drop:number,dx:number,dz:number) {
  return drop>0 && drop>MAX_GRADE*Math.hypot(dx,dz)+1e-5;
}

// Never turn a terrain seam or an obstacle correction into launch energy.
export function crestSpeed(rise: number, dt: number, speed: number) {
  return Math.max(-speed, Math.min(5.2, speed * .42, rise / Math.max(dt,.001)));
}
export function landingDamage(speed: number, drop = Infinity) {
  // Only the descent below the take-off surface counts. Cap it at
  // actual impact speed in case the descent was arrested in the air.
  speed = Math.max(speed, -Math.sqrt(64 * Math.max(0, drop)));
  return Math.round(Math.min(65, Math.max(0, -speed - 18) * 1.65));
}
