import * as THREE from "three";

// A tree template has pairs of crossed quads. Their opposite corners
// describe the centre and half diagonal of each spray of leaves. Cache
// these once per model, independently of the changing draw lists.
const sprays = new WeakMap<THREE.BufferGeometry, Float32Array>();
function leafSprays(geometry: THREE.BufferGeometry) {
  let data = sprays.get(geometry);
  if (!data) {
    const pos = geometry.getAttribute("position");
    data = new Float32Array(Math.floor(pos.count / 8) * 4);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < data.length; i += 4) {
      a.fromBufferAttribute(pos, i * 2);
      b.fromBufferAttribute(pos, i * 2 + 2);
      data[i+3] = a.distanceTo(b) * .5;
      a.lerp(b, .5).toArray(data, i);
    }
    sprays.set(geometry, data);
  }
  return data;
}

const inverse = new THREE.Matrix4(), start = new THREE.Vector3(), ray = new THREE.Vector3();
const segment = new THREE.Box3();

// Estimate how many layers of foliage fill the centre of the frame.
// The 48 cm soft margin covers the face and absorbs small wind movement.
// Do not raycast thousands of triangles or change the leaves themselves.
export function crownCover(geometry: THREE.BufferGeometry, tree: THREE.Matrix4, base: THREE.Matrix4,
  from: THREE.Vector3, to: THREE.Vector3) {
  inverse.multiplyMatrices(tree, base);
  const scale = inverse.getMaxScaleOnAxis();
  if (!scale) return 0;
  inverse.invert();
  start.copy(from).applyMatrix4(inverse);
  ray.copy(to).applyMatrix4(inverse);
  const pad = .48 / scale;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  segment.makeEmpty().expandByPoint(start).expandByPoint(ray).expandByScalar(pad);
  if (!segment.intersectsBox(geometry.boundingBox!)) return 0;
  ray.sub(start);
  const length = ray.length();
  if (!length) return 0;
  ray.multiplyScalar(1 / length);
  const data = leafSprays(geometry);
  let score = 0;
  for (let i = 0; i < data.length; i += 4) {
    const x = data[i]! - start.x, y = data[i+1]! - start.y, z = data[i+2]! - start.z;
    const depth = ray.x*x + ray.y*y + ray.z*z;
    if (depth < .6 / scale || depth > length + .1 / scale) continue;
    const offset2 = x*x + y*y + z*z - depth*depth;
    const radius = data[i+3]!, width2 = (radius + pad) ** 2;
    if (offset2 < width2) score += (1 - offset2 / width2) * radius*radius / width2;
  }
  return score;
}

type Point = { x: number; z: number };
export const UNDER_BRANCHES = 4.85;
type View = { score: number; reach: number; clear?: boolean; yaw?: number };

// When a low branch cuts both straight arms, try a short orbit. Prefer
// the previous side to avoid oscillating, and never steer into a trunk.
export function shoulderView(view: View, high:number, low:number, previous:number,
  sample:(reach:number,yaw:number)=>number, resting=false): View {
  if(view.clear || high<1.2 || low<.8) return view;
  const sign=previous<0 ? -1 : 1;
  const reach=Math.min(view.reach,3.8);
  const target=resting ? Math.min(.72,Math.min(low,high)*.6) : Math.min(.48,Math.min(low,high)*.35);
  for(const angle of [.32,-.32,.56,-.56]) {
    const yaw=angle*sign;
    if(sample(reach,yaw)<target) return {score:12,reach,yaw,clear:true};
  }
  // A leaf close to the face can fill the centre even at low scores.
  // Hold a demonstrably clearer straight arm when the walker stops.
  if(resting && low<high*.8 && low<1.6) return {score:12,reach:view.reach};
  return view;
}
type Probe = (dx?: number, dz?: number, moving?: boolean) => View | number;

// Only trunks large enough to fill the centre of a moving shot need
// clearance. A tree beside the walker stays in the foreground naturally.
export function trunkLimit(x: number, z: number, sx: number, sz: number, riding = false) {
  const depth = x*sx + z*sz;
  return depth >= 2.85 && depth < UNDER_BRANCHES + .85 && Math.abs(x*sz-z*sx) < .85
    ? Math.max(riding ? 2.45 : 2.85,depth-1.08) : Infinity;
}

// Shorten the boom only if a second, lower branch is still in the way.
// Keep the widest clear composition. The fallback views are probed only
// in dense cover, and never require a change of heading.
export function canopyView(high: number, low: number, reach: number, sample: (distance: number)=>number): View {
  if (high > 5 && low > 1.3) {
    for (const candidate of [4.25, 3.4, 2.85]) {
      if (reach <= candidate) continue;
      // Reserve a close-up for a second dense screen at arm's length.
      if (candidate < 3 && low < 3) break;
      const score = sample(candidate);
      if (score < low * .75) {
        low = score;
        reach = candidate;
        if (low <= 1.3) break;
      }
    }
  }
  return { score: low < high * .7 ? high : 0, reach, clear: low < .35 };
}

// On a bank the ground lifts the long arm into a crown, while a short
// arm can stay below it. A small screen at that angle can still cover
// the face. Only intervene if coming in removes most of the obstruction.
export function slopeView(high: number, low: number, lift: number, reach: number,
  sample: (distance: number) => number): View {
  // A low branch can cut BOTH the full length and the normal short
  // arm. Compare the inner arm as well, even if it is only one spray.
  // Never pull inward if that still leaves a screen across the face.
  if (high>2 && low>1.3 && reach>3.4) {
    for (const distance of [3.4,2.85]) {
      const cover=sample(distance);
      if (cover<.35 && cover<.15*Math.min(high,low))
        return {score:12,reach:distance,clear:true};
    }
  }
  const view = canopyView(high, low, reach, sample);
  if (lift > .65 && high > 3 && low < high * .45) {
    // Includes the higher threshold after a manual orbit. The normal
    // entry delay, easing and explicit zoom override still apply.
    view.score = Math.max(12, view.score);
  }
  return view;
}

export const SADDLE_LENS = 1.08;

// A rider sits well above the walking probe. A trunk that fills the
// centre of the frame stays there after the animal has come to a stop.
// Return to the regular assist only when both the lens and trunk are clear.
export function riderView(view: View, trunk: number): View {
  if (!Number.isFinite(trunk)) return view;
  return { score: Math.max(view.score, 12), reach: Math.min(view.reach, trunk) };
}

export function riderOffset(heading: number, azimuth: number, narrow: number) {
  // The saddle is behind the centre of the animal's silhouette. Looking
  // along its back needs no correction and must not change the orbit.
  return .38 * narrow * Math.sin(heading - azimuth);
}

// Preserve vertical room for the hooves and the rider's head when the
// boom shortens. In portrait, allow more room for the animal broadside.
export function riderFov(distance: number, narrow: number) {
  const ordinary = 50 + 5 * narrow;
  const halfHeight = 1.94 + narrow * 2.30;
  return Math.max(ordinary, Math.min(120, 2 * THREE.MathUtils.radToDeg(Math.atan2(halfHeight, distance))));
}

// Always probe the player's chosen view, even when looking from below
// the branches. Otherwise every clear frame sends the lens back into them.
export class ForestCamera {
  private x = Infinity;
  private z = Infinity;
  private delay = 0;
  private dirty = true;
  private predicted = false;
  private aheadX = 0;
  private aheadZ = 0;
  private blocked = false;
  private hold = 0;
  private manual = false;
  // Turns retain the selected distance in reserve. A closer zoom
  // owns the framing until the player walks away.
  private settle: number | null = null;
  private amount = 0;
  private reach = UNDER_BRANCHES;
  private target = UNDER_BRANCHES;
  private swing=0;
  private bearing=0;
  get offset() { return this.swing*this.amount; }

  distance(chosen: number) { return Math.min(chosen, this.reach); }

  private obstructed(view: View | number, threshold: number) {
    if (typeof view === "number") return view > threshold;
    // Several overlapping sprays can hide the face even in a thin crown.
    // Only use the lower threshold for a verified clear alternative.
    if (view.score <= (view.clear ? Math.min(3, threshold) : threshold)) return false;
    this.target = view.reach;
    this.bearing = view.yaw ?? 0;
    return true;
  }
  private wanted = false;
  private clearFor = 0;

  // Preserve the vertical space above the touch controls during a
  // manual pan, even though the user now controls zoom and tilt.
  get framing() { return this.amount; }

  // Adopt the current visible framing on the first input. Subsequent
  // deltas in this gesture must never be rescaled.
  steer(p: Point, allowClearance = false) {
    const temporary = this.settle !== null;
    const turn = allowClearance && (temporary || (!this.manual && this.amount === 0));
    const start = turn || (this.manual && !temporary) ? 0 : this.amount;
    this.settle = turn ? .22 : null;
    this.x = p.x;
    this.z = p.z;
    this.manual = true;
    this.invalidate();
    this.wanted = false;
    return start;
  }

  invalidate() {
    this.dirty = true;
    this.predicted = false;
    this.blocked = false;
    this.hold = this.clearFor = 0;
  }

  update(p: Point, dt: number, enabled: boolean, probe: Probe, reduced = false, stepX = 0, stepZ = 0) {
    const travel = (p.x-this.x)**2 + (p.z-this.z)**2;
    const leftSpot = this.manual && travel > (this.settle === null ? 1.8 ** 2 : .35 ** 2);
    if (leftSpot) {
      this.manual = false;
      this.invalidate();
      if (this.settle === null) this.amount = 0;
      this.settle = null;
    }
    if (!enabled || travel > 4 ** 2) {
      this.invalidate();
      this.wanted = false;
      this.amount = 0;
    }
    if (!enabled || travel>16) this.swing=this.bearing=0;
    if (!enabled) return 0;
    if (this.manual) {
      if (this.settle === null) return 0;
      // Every actual drag delta resets settle in steer(). A held button
      // or a stationary finger should not leave the lens buried forever.
      this.settle = Math.max(0, this.settle - dt);
      if (this.settle > 0) return this.amount;
      if (this.dirty) {
        this.dirty = false;
        this.wanted = this.obstructed(probe(), 11);
      }
      return this.ease(dt, reduced);
    }
    // A stationary view can reuse the same result until the forest changes.
    this.delay -= dt;
    const step = Math.hypot(stepX, stepZ);
    const anticipate = !reduced && dt > 0 && step > .5*dt && step < 15*dt;
    if (this.dirty || (this.delay <= 0 && (travel >= .03 ** 2 || this.predicted !== anticipate))) {
      this.dirty = false;
      this.delay = .09;
      this.x = p.x;
      this.z = p.z;
      const blocked = this.obstructed(probe(0,0,anticipate), this.wanted ? 2 : 5);
      this.blocked = blocked;
      if (anticipate) {
        // Allow for the entry delay, the boom motion and the trailing eye.
        // Look along actual travel so a sidestep or a collision works too.
        const lead = Math.min(.60 / dt, 4 / step);
        const here = this.target, bearing=this.bearing;
        const dx = stepX * lead, dz = stepZ * lead;
        const x = p.x + dx, z = p.z + dz;
        // Acceleration can sweep the predicted endpoint across an entire
        // bough between probes. Check the gap only on a miss, while both
        // predictions still lie ahead. A steady walk needs no extra probes.
        let screen = this.obstructed(probe(dx, dz, true), 7);
        if (!screen && !blocked && this.predicted &&
            (x-this.aheadX)**2 + (z-this.aheadZ)**2 > 1 &&
            (this.aheadX-p.x)*dx + (this.aheadZ-p.z)*dz > 0) {
          screen = this.obstructed(probe((dx+this.aheadX-p.x)*.5, (dz+this.aheadZ-p.z)*.5, true), 7);
        }
        this.aheadX = x;
        this.aheadZ = z;
        if (screen) {
          if (blocked) {
            this.target = Math.min(here, this.target);
            this.bearing = bearing;
          }
          this.blocked = true;
        }
      }
      this.predicted = anticipate;
    }
    // Let isolated boughs pass. Hold the low view across narrow gaps.
    this.hold = this.blocked ? this.hold + dt : 0;
    this.clearFor = this.blocked ? 0 : this.clearFor + dt;
    // Let a verified screen engage before the next 90 ms probe.
    if (this.hold >= (this.predicted ? .07 : .14)) this.wanted = true;
    if (this.clearFor >= .45) this.wanted = false;
    return this.ease(dt, reduced);
  }

  private ease(dt: number, reduced: boolean) {
    // Limit boom travel as well as rotation. The terrain guard clamps
    // the smoothed camera to the length of this arm on every frame.
    // A bend can move the best clear position by a metre between probes.
    // Do not jump the lens when changing branches or releasing assistance.
    if (this.wanted) {
      this.reach = reduced || !this.amount ? this.target :
        THREE.MathUtils.clamp(this.target, this.reach - 3*dt, this.reach + (this.predicted ? .85 : 2)*dt);
    }
    const goal=this.wanted ? this.bearing : 0;
    this.swing=reduced ? goal : THREE.MathUtils.clamp(goal,this.swing-1.6*dt,this.swing+1.6*dt);
    this.amount = reduced ? Number(this.wanted) : this.wanted
      ? Math.min(1, this.amount + dt / (this.predicted ? .34 : .42))
      : Math.max(0, this.amount - dt / .65);
    return this.amount;
  }
}
