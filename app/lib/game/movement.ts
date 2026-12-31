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

// A second jump redirects the boost. It never inherits a previous boost
// when the next take-off is already buffered before touching down.
export function jumpBoost(direction: number) {
  return { vx: Math.sin(direction) * 4.5, vz: Math.cos(direction) * 4.5 };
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

// A mount extends well beyond the rider's centre. Probe from its forefeet
// to the muzzle in the direction of travel so it can still back away from
// a cliff, even when resuming an old save right against the wall.
export function mountedStep(x:number, z:number, nx:number, nz:number, feet:number, height:Surface): [number,number] {
  const [tx,tz] = terrainStep(x,z,nx,nz,feet,height);
  const distance = Math.hypot(tx-x,tz-z);
  if (distance < 1e-6) return [x,z];
  const dx = (tx-x)/distance, dz = (tz-z)/distance;
  // At low frame rates the last stride can be almost a metre. Stop
  // within the same margin as a normal sprint frame, even on a hitch.
  const steps = Math.ceil(distance / .23);
  for (let i=1;i<=steps;i++) {
    const t = i/steps;
    if (!roomForMount(x+t*(tx-x), z+t*(tz-z), dx, dz, feet, height)) {
      const last = (i-1)/steps;
      return [x+last*(tx-x),z+last*(tz-z)];
    }
  }
  return [tx,tz];
}

function roomForMount(tx:number, tz:number, dx:number, dz:number, feet:number, height:Surface) {
  // Check the final 45 cm separately. A boar carries its head low and
  // would bury its snout even with an easy average slope from the saddle.
  let base = Math.max(feet,height(tx,tz)), previous = 0;
  for (const reach of mountProbes) {
    const ground = height(tx+reach*dx,tz+reach*dz);
    if (ground > base + (reach-previous)*MAX_GRADE + 1e-6) return false;
    base = Math.max(feet,ground);
    previous = reach;
  }
  return true;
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
export function landingDamage(speed: number) {
  return Math.round(Math.min(65, Math.max(0, -speed - 18) * 1.65));
}
