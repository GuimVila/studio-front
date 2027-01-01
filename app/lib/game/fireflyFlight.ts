import * as T from "three";

type Ground = { x: number; z: number };
type Spot = Ground & { y: number };
export const FLIGHT_SECONDS = 45;
export function readFlight(ms: unknown) {
  return typeof ms === "number" &&
    Number.isSafeInteger(ms) &&
    ms > 0 &&
    ms <= FLIGHT_SECONDS * 1000
    ? ms
    : 0;
}
export function flightTime(ms: number) {
  return (ms / 1000).toFixed(2).replace(".", ",") + " s";
}

// Keep the finish at the start. If a new house covers a swarm, shift it
// within the meadow before the trial, never while someone is racing.
export function glowCircuit(
  center: Ground,
  ground: (x: number, z: number) => number | null,
) {
  const path: Spot[] = [];
  for (const [u, v] of [
    [0, 0],
    [1, -19],
    [19, -24],
    [23, -2],
  ] as const) {
    let target: Spot | undefined;
    for (let i = 0; i < 33; i++) {
      const radius = i ? 2 * Math.ceil(i / 8) : 0;
      const x = center.x + u + radius * Math.cos((i * Math.PI) / 4);
      const z = center.z + v + radius * Math.sin((i * Math.PI) / 4);
      if (path.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 100)) continue;
      const y = ground(x, z);
      if (y !== null && Number.isFinite(y)) {
        target = { x, y, z };
        break;
      }
    }
    if (!target) return [];
    path.push(target);
  }
  path.push(path[0]!);
  return path;
}
export function inSwarm(pos: Spot, spot: Spot) {
  return (
    Math.abs(pos.y - spot.y) < 2.6 &&
    (pos.x - spot.x) ** 2 + (pos.z - spot.z) ** 2 <= 3.1 ** 2
  );
}
export function nextSwarm(
  path: Spot[],
  target: number,
  elapsed: number,
  player: Spot,
) {
  if (elapsed > FLIGHT_SECONDS || elapsed < 0 || !path[target]) return -1;
  return inSwarm(player, path[target]!) ? target + 1 : target;
}

// A single point batch. Only upload new coordinates when the target changes.
// The tail runs close to the meadow, the tips spiral over the next landing.
export function glowTrail(height: (x: number, z: number) => number) {
  const count = 218,
    head = 138,
    positions = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const phase = new T.BufferAttribute(new Float32Array(count * 2), 2);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", positions);
  geo.setAttribute("flight", phase);
  for (let i = 0; i < count; i++)
    phase.setXY(i, i < head ? -1 : (i - head) / (count - head), i * 2.399963);
  const material = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, fade: { value: 0 }, quiet: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec2 flight;
      uniform float clock,quiet;
      varying vec3 tint;
      void main(){
        float a=flight.y;
        vec3 p=position;
        float speed=1.0-quiet;
        float flow=fract(flight.x-clock*.48);
        float pulse=mix(.37,1.,smoothstep(.48,.97,flow));
        if(flight.x<0.){
          p+=vec3(cos(a+clock),sin(a*1.6+clock*1.3),sin(a+clock))*.27*speed;
          pulse=.7+.3*sin(a*3.+clock*2.);
          tint=mix(vec3(.26,1.,.84),vec3(.92,1.,.55),.5+.5*sin(a*1.4));
        }else{
          p.y+=.16*sin(a+clock*3.)*speed;
          tint=vec3(1.,.73,.19);
        }
        tint*=mix(pulse,.9,quiet);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(460./max(1.,-mv.z),5.,32.);
      }`,
    fragmentShader: `
      uniform float fade;
      varying vec3 tint;
      void main(){
        vec2 uv=2.*gl_PointCoord-1.;
        float d=dot(uv,uv);
        float shine=exp(-d*29.)+.23*exp(-d*5.);
        gl_FragColor=vec4(tint,fade*shine);
      }`,
  });
  const points = new T.Points(geo, material);
  points.name = "Firefly trail";
  points.visible = false;
  // Positioned in world space but only drawn within the clearing.
  points.frustumCulled = false;
  let previous: Spot | undefined, goal: Spot | undefined;
  function show(
    from: Spot,
    to: Spot,
    t: number,
    alpha: number,
    quiet: boolean,
  ) {
    points.visible = alpha > 0;
    material.uniforms.clock!.value = quiet ? 0 : t;
    material.uniforms.quiet!.value = quiet ? 1 : 0;
    material.uniforms.fade!.value = alpha;
    if (previous === from && goal === to) return;
    previous = from;
    goal = to;
    for (let i = 0; i < head; i++) {
      const u = i / head,
        a = u * Math.PI * 5 + (i % 2) * Math.PI + Math.sin(i * 31) * 0.31;
      const r =
        (0.35 + 0.91 * Math.sin(Math.PI * u)) *
        (0.82 + 0.24 * Math.cos(i * 13.8));
      positions.setXYZ(
        i,
        to.x + Math.sin(a) * r,
        to.y + 0.19 + 3.45 * u + 0.16 * Math.cos(i * 3.1),
        to.z + Math.cos(a) * r,
      );
    }
    if (from !== to) {
      for (let i = head; i < count; i++) {
        const f = phase.getX(i);
        const x = from.x + (to.x - from.x) * f + 0.31 * Math.cos(i * 7.7);
        const z = from.z + (to.z - from.z) * f + 0.31 * Math.sin(i * 17.4);
        positions.setXYZ(
          i,
          x,
          height(x, z) + 0.71 + 0.31 * Math.sin(i * 3.87),
          z,
        );
      }
    }
    geo.setDrawRange(0, from === to ? head : count);
    positions.needsUpdate = true;
    geo.boundingSphere = null;
  }
  return {
    points,
    show,
    dispose() {
      points.removeFromParent();
      geo.dispose();
      material.dispose();
    },
  };
}
