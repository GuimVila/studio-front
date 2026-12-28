// Distances are in world metres until the IK solve, which works in model space.
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (t: number) => t * t * (3 - 2 * t);
export function strideFor(speed: number, hip: number) {
  const running = smooth(clamp((speed / hip - 2.4) / 3.9));
  // Faster gaits spend more of the cycle off the ground instead of stretching
  // a planted leg beyond its reach.
  const length = Math.max(hip * (1.15 + 2.38 * running), speed / 3.15);
  return {
    length,
    duty: Math.min(0.61 - running * 0.32, (hip * 0.77) / length),
    running,
  };
}

export function hoofPath(phase: number, duty: number, stride: number, hip: number, run: number) {
  const t = phase - Math.floor(phase);
  const stroke = stride * duty;
  if (t <= duty) return { forward: stride * (duty * 0.5 - t), lift: 0, swing: 0 };
  const u = (t - duty) / (1 - duty);
  const swing = Math.sin(Math.PI * u);
  return {
    forward: stroke * (smooth(u) - 0.5) - swing * Math.cos(Math.PI * u) * hip * (0.11 + 0.29 * run),
    lift: hip * (0.17 + 0.28 * run) * swing * swing,
    swing,
  };
}

// A Three.js limb extends down its local -Y axis, +Z is the nose.
// Aim the pastern first. Then solve the two links above it analytically,
// with opposite bend directions for elbows and stifles.
export function solveLeg(len: readonly number[], down: number, forward: number, rear: boolean, fold: number) {
  const [a, b, c] = len as [number, number, number];
  const toe = Math.atan2(-forward, down) + (rear ? -0.18 : 0.065) + fold * (rear ? -0.69 : 1.18);
  let y = down - c * Math.cos(toe);
  const z = forward + c * Math.sin(toe);
  const maxY = Math.sqrt(Math.max(0, (a + b - 0.0001) ** 2 - z * z));
  const drop = Math.max(0, y - maxY);
  y -= drop;
  const r = Math.max(0.0001, Math.hypot(y, z));
  const angle = Math.atan2(-z, y);
  const bend = rear ? -1 : 1;
  const top = angle + bend * Math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1));
  const mid = angle - bend * Math.acos(clamp((b * b + r * r - a * a) / (2 * b * r), -1, 1));
  return { top, knee: mid - top, ankle: toe - mid, foot: -toe, drop };
}

export function advanceGait() {
  let phase = 0,
    x = NaN,
    z = NaN,
    time = NaN,
    speed = 0,
    impact = 0,
    wasAir = false;
  return (now: number, px: number, pz: number, height: number, airborne: boolean) => {
    const dt = now - time,
      distance = Math.hypot(px - x, pz - z);
    const step = dt > 0 && dt < 0.25 && distance < Math.max(1, dt * 25) ? distance : 0;
    x = px;
    z = pz;
    time = now;
    speed = step > 0.0001 ? speed + (step / dt - speed) * (1 - Math.exp(-dt * 15)) : 0;
    const stride = strideFor(speed, height);
    if (!airborne) phase = (phase + step / stride.length) % 1;
    impact = wasAir && !airborne ? 1 : impact * Math.exp(-Math.max(0, dt || 0) * 13);
    wasAir = airborne;
    return { phase, speed, impact, ...stride };
  };
}

// The little walker has no shins. Its furry paws take short bounds. During
// stance move the paw back exactly as far as the body travels in world space.
export function pawGait() {
  let phase=0;
  const paws=[{forward:0,lift:0},{forward:0,lift:0}];
  const gait={paws,strike:-1,angle:0,advance};
  function advance(distance:number, running:boolean) {
    const cycle=running ? 3.46 : 2.48, reach=running ? .255 : .265;
    const support=2*reach/cycle;
    const next=phase+distance/cycle;
    gait.strike=Math.floor(next*2)>Math.floor(phase*2) ? (next>=1 ? 0 : 1) : -1;
    phase=next%1;
    gait.angle=(phase-support*.5)*2*Math.PI;
    for(let i=0;i<2;i++) {
      const t=(phase+i*.5)%1, paw=paws[i]!;
      if(t<support) {
        paw.forward=reach-cycle*t;
        paw.lift=0;
      } else {
        const u=(t-support)/(1-support);
        paw.forward=reach*(2*u*u*(3-2*u)-1);
        paw.lift=Math.sin(Math.PI*u)**2;
      }
    }
  }
  return gait;
}
