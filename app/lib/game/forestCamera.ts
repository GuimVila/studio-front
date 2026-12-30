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
type View = { score: number; reach: number; clear?: boolean };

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

// Always probe the player's chosen view, even when looking from below
// the branches. Otherwise every clear frame sends the lens back into them.
export class ForestCamera {
  private x = Infinity;
  private z = Infinity;
  private delay = 0;
  private dirty = true;
  private blocked = false;
  private hold = 0;
  private manual = false;
  // Turns retain the selected distance in reserve. A closer zoom
  // owns the framing until the player walks away.
  private settle: number | null = null;
  private amount = 0;
  private reach = UNDER_BRANCHES;
  private target = UNDER_BRANCHES;

  distance(chosen: number) { return Math.min(chosen, this.reach); }

  private obstructed(probe: () => View | number, threshold: number) {
    const view = probe();
    if (typeof view === "number") return view > threshold;
    // At a turn, a modest cluster can still hide the whole player.
    // Intervene earlier only if the alternate sightline is clear.
    if (view.score <= (view.clear ? Math.min(8, threshold) : threshold)) return false;
    this.target = view.reach;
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
    this.blocked = false;
    this.hold = this.clearFor = 0;
  }

  update(p: Point, dt: number, enabled: boolean, probe: () => View | number, reduced = false) {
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
    if (!enabled) return 0;
    if (this.manual) {
      if (this.settle === null) return 0;
      // Every actual drag delta resets settle in steer(). A held button
      // or a stationary finger should not leave the lens buried forever.
      this.settle = Math.max(0, this.settle - dt);
      if (this.settle > 0) return this.amount;
      if (this.dirty) {
        this.dirty = false;
        this.wanted = this.obstructed(probe, 11);
      }
      return this.ease(dt, reduced);
    }
    // A stationary view can reuse the same result until the forest changes.
    this.delay -= dt;
    if (this.dirty || (this.delay <= 0 && travel >= .03 ** 2)) {
      this.dirty = false;
      this.delay = .09;
      this.x = p.x;
      this.z = p.z;
      this.blocked = this.obstructed(probe, this.wanted ? 2 : 5);
    }
    // Let isolated boughs pass. Hold the low view across narrow gaps.
    this.hold = this.blocked ? this.hold + dt : 0;
    this.clearFor = this.blocked ? 0 : this.clearFor + dt;
    if (this.hold >= .14) this.wanted = true;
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
        THREE.MathUtils.clamp(this.target, this.reach - 3*dt, this.reach + 2*dt);
    }
    this.amount = reduced ? Number(this.wanted) : this.wanted
      ? Math.min(1, this.amount + dt / .42)
      : Math.max(0, this.amount - dt / .65);
    return this.amount;
  }
}
