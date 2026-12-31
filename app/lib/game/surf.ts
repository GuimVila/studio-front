// Riding a river on a wooden board: the current carries you downstream, faster where the river drops,
// you steer across with left/right, paddle or brake with forward/back, and you can jump.
import * as THREE from "three";
import { riverCourses, lumpyGeometry, waterSurfaceAt } from "./world3d";
import { createWake, wakeTexture } from "./surfWake";

export type Surf = {
  r: number; // which river
  i: number; // segment
  t: number; // 0..1 along the segment
  u: number; // metres to the right of the centre line
  v: number; // speed along the river
  fx: number; fz: number; // direction of travel
  x: number; z: number; y: number; // where the board is, y on the water
  halfW: number;
  bump: number; // > 0 just after hitting the bank
};

type Course = ReturnType<typeof riverCourses>[number];
let courses: Course[] | null = null;
const all = () => (courses ||= riverCourses());

// A cast or a surf prompt looks up one cell, even at a confluence. Expand
// by the broad-phase margin so boundary points use exactly the same ordered
// segments (including equal-distance ties) as a full scan.
type Run = { r: number; start: number; end: number };
const cell = 24, indexedReach = 9;
function indexCourses() {
  const regions = new Map<number, Run[]>(), full: Run[] = [];
  const pad = indexedReach + 3;
  all().forEach(({points}, r) => {
    full.push({r,start:0,end:points.length-1});
    for (let i=0;i<points.length-1;i++) {
      const {x,y}=points[i]!;
      for(let cx=Math.floor((x-pad)/cell);cx<=Math.floor((x+pad)/cell);cx++){
        for(let cz=Math.floor((y-pad)/cell);cz<=Math.floor((y+pad)/cell);cz++){
          const key=cx*65536+cz;
          let runs=regions.get(key);
          if(!runs) regions.set(key,runs=[]);
          const last=runs[runs.length-1];
          if(last && last.r===r && last.end===i) last.end++;
          else runs.push({r,start:i,end:i+1});
        }
      }
    }
  });
  return {regions,full};
}
let index: ReturnType<typeof indexCourses> | undefined;

// the nearest point of any river, if it is closer than `reach`
export function nearestRiver(x: number, z: number, reach: number): Surf | null {
  index ??= indexCourses();
  const runs=reach>indexedReach ? index.full : index.regions.get(Math.floor(x/cell)*65536+Math.floor(z/cell));
  if(!runs) return null;
  let best: Surf | null = null, bestD = reach;
  for (const {r,start,end} of runs) {
    const c=all()[r]!, P=c.points;
    for (let i = start; i < end; i += 1) {
      const a = P[i]!, b = P[i + 1]!;
      if (Math.abs(a.x - x) > reach + 3 || Math.abs(a.y - z) > reach + 3) continue;
      const dx = b.x - a.x, dz = b.y - a.y, len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.y) * dz) / len2));
      const px = a.x + dx * t, pz = a.y + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestD) {
        const len = Math.sqrt(len2), fx = dx / len, fz = dz / len;
        const u = (x - px) * -fz + (z - pz) * fx; // right of the flow is (-fz, fx)
        const halfW = c.halfWidth(i);
        if (halfW < 1.32) continue;
        bestD = d;
        best = { r, i, t, u: Math.max(-halfW + 0.6, Math.min(halfW - 0.6, u)), v: 0, fx, fz, x: px, z: pz, y: 0, halfW, bump: 0 };
      }
    }
  }
  if (best) place(best);
  return best;
}

function place(s: Surf) {
  const c = all()[s.r]!, a = c.points[s.i]!, b = c.points[s.i + 1]!;
  const dx = b.x - a.x, dz = b.y - a.y;
  // Interpolate neighbouring tangents. A lateral offset must rotate
  // continuously as the board passes a vertex, especially in a tight bend.
  const prev = c.points[s.i-1] ?? a;
  const mouth = !c.points[s.i+2] && c.outlet;
  const trunk = mouth && all()[mouth.r]!.points;
  const origin = mouth && trunk ? trunk[mouth.i-1]! : a;
  const next = mouth && trunk ? trunk[mouth.i+1]! : c.points[s.i+2] ?? b;
  const tx = THREE.MathUtils.lerp(b.x-prev.x,next.x-origin.x,s.t);
  const tz = THREE.MathUtils.lerp(b.y-prev.y,next.y-origin.y,s.t);
  const scale = 1 / (Math.hypot(tx,tz) || 1);
  s.fx = tx * scale; s.fz = tz * scale;
  s.halfW = THREE.MathUtils.lerp(c.halfWidth(s.i), c.halfWidth(s.i + 1), s.t);
  const reach = Math.max(0, s.halfW - .61);
  s.u = THREE.MathUtils.clamp(s.u, -reach, reach);
  const cx = a.x + dx * s.t, cz = a.y + dz * s.t;
  s.x = cx + -s.fz * s.u; s.z = cz + s.fx * s.u;
  s.y = THREE.MathUtils.lerp(c.alt[s.i]!, c.alt[s.i + 1]!, s.t) - 0.4; // the water surface, as drawn (always downhill)
}

// one step; forward/right are -1..1. Returns false when the river ends (you get off).
export function rideRiver(s: Surf, dt: number, forward: number, right: number, obstacles: SurfHazard[] = [], lift = 0): boolean {
  const c = all()[s.r]!;
  const P = c.points;
  // how steep the river is here, from the bed line a few metres ahead
  const k = Math.min(P.length - 1, s.i + 6);
  const run = Math.max(1, (k - s.i) * 1.5);
  const slope = Math.max(0, (c.alt[s.i]! - c.alt[k]!) / run);
  // the current: from a lazy drift on the flat valley to a fast chute on the steep parts
  // (even the flat valley runs faster than you can run: 12 m/s)
  const current = THREE.MathUtils.clamp(13 + slope * 220, 13, 30);
  const target = Math.max(4, current + forward * 7);
  s.v += (target - s.v) * Math.min(1, dt * (target > s.v ? 1.4 : 0.9));
  // steering across the river: quicker the faster you go
  s.u += right * (4.5 + s.v * 0.12) * dt;
  const edge = Math.max(0, s.halfW - .69);
  if (Math.abs(s.u) > edge) { s.u = Math.sign(s.u) * edge; if (s.bump <= 0) { s.v *= 0.8; s.bump = 0.4; } }
  s.bump = Math.max(0, s.bump - dt);
  // Use travelled distance on the surveyed course. A tight bend must
  // never trigger a hit on the other side of a meander.
  let distance = s.v * dt;
  for (const o of obstacles) {
    if (o.along > o.clearance) continue;
    if (o.lane == null && o.along + distance >= -o.clearance) {
      if (s.u <= o.u0 - .68) o.lane = -1;
      else if (s.u >= o.u1 + .68) o.lane = 1;
      else if (lift >= o.h) o.lane = 0; // board is above the obstacle
      else {
        distance = Math.max(0, -o.clearance - o.along);
        o.lane = Math.sign(exitLane(o, s.u) - s.u);
        o.contact = true;
      }
    }
    // A turn back toward an obstacle should skim its side until
    // the tail clears it, even with a steering key still pressed.
    if (!o.contact && o.lane) {
      s.u = o.lane < 0 ? Math.min(s.u, o.u0 - .68) : Math.max(s.u, o.u1 + .68);
    }
  }
  for (const o of obstacles) o.along += distance;
  const riding = advance(s,distance);
  place(s);
  return riding;
}

// The outlet is surveyed once when the valley is built. Keep the rest of
// the frame's travel on the new stream, including for obstacle previews.
function advance(s: Surf, distance: number): boolean {
  while (distance > 0) {
    const course = all()[s.r]!, P=course.points;
    const a=P[s.i]!, b=P[s.i+1]!;
    const len=Math.hypot(b.x-a.x,b.y-a.y) || 1;
    const left=len*(1-s.t);
    if (distance<left) { s.t+=distance/len; break; }
    distance-=left;
    if (s.i+2<P.length) s.i++;
    else if (course.outlet) {
      s.r=course.outlet.r;
      s.i=course.outlet.i;
    } else {
      s.t=1;
      return false;
    }
    s.t=0;
  }
  return true;
}

export function aheadOnRiver(s: Surf, dist: number): { x: number; z: number; y: number; fx: number; fz: number; halfW: number } | null {
  const q = { ...s };
  if (!advance(q,dist)) return null;
  q.u = 0;
  place(q);
  return { x: q.x, z: q.z, y: q.y, fx: q.fx, fz: q.fz, halfW: q.halfW };
}

// Every obstacle leaves a navigable channel, even after a failed jump.
export type SurfHazard = {
  along: number; clearance: number; halfW: number; u0: number; u1: number; h: number;
  lane?: number; contact?: boolean;
};

function exitLane(o: SurfHazard, u: number) {
  const left = o.u0 - 1.04, right = o.u1 + 1.04;
  const edge = o.halfW - .82;
  return left >= -edge && (right > edge || u - left < right - u) ? left : right;
}

export function startSkid(s: Surf, o: SurfHazard) {
  const target = exitLane(o, s.u);
  const duration = .28 + Math.abs(target-s.u) / 6.4;
  const impact = THREE.MathUtils.clamp(s.v / 15, .3, 1);
  o.contact = false;
  s.v = 0;
  s.bump = .51;
  return { from: s.u, target, impact, duration, side: Math.sign(target-s.u), t: 0 };
}

// Caught rail, then a lateral wash along the upstream face. Never
// advance the board through a solid while the player is recovering.
export function skidAlong(s: Surf, skid: ReturnType<typeof startSkid>, dt: number) {
  const f = THREE.MathUtils.smoothstep(skid.t + dt, .08, skid.duration);
  s.u = THREE.MathUtils.lerp(skid.from, skid.target, f);
  s.v = 2.4 * f * f;
  s.bump = Math.max(0, s.bump - dt);
  place(s);
}

// Only spawn on stretches where both banks remain wide enough for a
// bypass and the local course frame still fits the obstacle's footprint.
export function obstacleSite(s: Surf, distance: number) {
  const at = aheadOnRiver(s, distance);
  if (!at || at.halfW < 3.35) return null;
  for (const delta of [-4, -2, 2, 4]) {
    const p = aheadOnRiver(s, distance + delta);
    if (!p || p.halfW < at.halfW - .25 ||
      p.fx * at.fx + p.fz * at.fz < .997 || Math.abs(at.y-p.y) > .35) return null;
  }
  return at;
}

// u0..u1 is the stretch across the river it blocks (metres to the right of the centre line), h how high it stands out of the water.
export type ObstacleKind = "log" | "rock" | "dam";
export function buildObstacle(kind: ObstacleKind, halfW: number, mats: { trunk: THREE.Material; rock: THREE.Material }, foamMap: THREE.Texture) {
  const group = new THREE.Group();
  // with the group turned to the flow, its local x points to the LEFT of the river: x = -u
  const atU = (o: THREE.Object3D, u: number) => { o.position.x = -u; return o; };
  const log = (len: number, r: number) => {
    const g = new THREE.CylinderGeometry(r * 0.92, r, len, 14, 1);
    g.rotateZ(Math.PI / 2); // lying across the river
    // a little crooked, like a real trunk
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + Math.sin(pos.getX(i) * 0.7) * 0.05);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats.trunk);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  let u0 = 0, u1 = 0, h = 0, foamW = 0, foamU = 0;
  if (kind === "log") {
    // fallen from one bank, reaching out over most of the river
    const side = Math.random() < 0.5 ? -1 : 1;
    const len = Math.min(halfW * 1.35 + 1.5, 2 * halfW - 1.1);
    const root = side * (halfW + 1.5), tip = root - side * len;
    const trunk = atU(log(len, 0.25), (root + tip) / 2);
    trunk.position.y = 0.16; trunk.rotation.y = (Math.random() - 0.5) * .6 / len;
    group.add(trunk);
    // its root plate on the bank and two snapped branches
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 0.3, 12), mats.trunk);
    plate.rotation.z = Math.PI / 2; atU(plate, root + side * 0.1); plate.position.y = 0.35; plate.castShadow = true;
    group.add(plate);
    for (const k of [0.35, 0.62]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 6), mats.trunk);
      atU(b, root - side * len * k); b.position.y = 0.55; b.rotation.set(0.5 * (k > 0.5 ? 1 : -1), 0, side * 0.6);
      b.castShadow = true; group.add(b);
    }
    u0 = Math.min(root, tip); u1 = Math.max(root, tip); h = .86;
    foamW = len; foamU = (root + tip) / 2;
  } else if (kind === "rock") {
    const r = 1.05;
    const u = (Math.random() * 2 - 1) * Math.max(0, halfW - 1.6);
    const g = lumpyGeometry(r, 0.3, 3, 0.85);
    g.computeBoundingBox();
    const m = new THREE.Mesh(g, mats.rock);
    m.scale.set(1.1, 1.0, 1.3);
    atU(m, u); m.position.y = 1.0 - g.boundingBox!.max.y * 1.0; // its top stands 1 m out of the water
    m.rotation.y = Math.random() * Math.PI;
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    const bounds = new THREE.Box3().setFromObject(m, true);
    u0 = -bounds.max.x; u1 = -bounds.min.x; h = 1.0;
    foamW = r * 2.6; foamU = u;
  } else {
    // A log jam caught on stakes, with a breach at the far end.
    const side = Math.random() < .5 ? -1 : 1;
    const root = side * (halfW + 1), tip = -side * (halfW - 2.65);
    const len = Math.abs(root - tip);
    u0 = Math.min(root, tip); u1 = Math.max(root, tip);
    foamW = len; foamU = (root + tip) / 2;
    [0.18, 0.72, 1.26].forEach((y, k) => {
      const l = atU(log(len - k * 0.6, 0.3), foamU);
      l.position.y = y; l.position.z = (k % 2 ? 0.12 : -0.08); l.rotation.y = (Math.random() - 0.5) * 0.06;
      group.add(l);
    });
    for (let u = u0 + .57; u <= u1 - .45; u += 1.6) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.1, 7), mats.trunk);
      atU(st, u + (Math.random() - 0.5) * 0.3); st.position.set(st.position.x, 0.8, 0.45); st.rotation.set(-0.12, 0, (Math.random() - 0.5) * 0.15);
      st.castShadow = true; group.add(st);
    }
    h = 1.86;
  }
  // Measure only solid geometry, including the board nose.
  const clearance = 1.46 - new THREE.Box3().setFromObject(group, true).min.z;
  // white water where the current breaks against it
  const foamMat = new THREE.MeshBasicMaterial({ map: foamMap, color: "#f4fbfc", transparent: true, opacity: 0.75, depthWrite: false });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(foamW, 1.8), foamMat);
  foam.rotation.x = -Math.PI / 2; foam.rotation.z = Math.PI; // the dense end against the obstacle, fading upstream
  atU(foam, foamU); foam.position.y = 0.03; foam.position.z = -0.9;
  group.add(foam);
  return { group, u0, u1, h, halfW, clearance, foam: foamMat };
}

// Jump towards the nearer bank with a little remaining drift downstream.
// The impulse is bounded even when leaving a fast chute or a water ramp.
export function dismountVelocity(s: Surf) {
  const side = s.u >= 0 ? 1 : -1;
  const across = side * Math.min(8.8, (s.halfW - Math.abs(s.u) + 1.16) * 2.2);
  const drift = Math.min(2.4, s.v * .16);
  return { vx: -s.fz * across + s.fx * drift, vz: s.fx * across + s.fz * drift };
}

// the board and its wake, built from the game's own wood
export function buildBoard() {
  const group = new THREE.Group();
  // Rounded rails, an upturned nose and a flatter tail. The stringer and
  // coloured pinlines follow the changing width of every cross section.
  const positions:number[]=[], colors:number[]=[], indices:number[]=[];
  const ribs=56, sides=48;
  const timber=new THREE.Color("#b87840"), honey=new THREE.Color("#dfac68");
  const rail=new THREE.Color("#104e50"), cream=new THREE.Color("#f6e5bb");
  const inlay=new THREE.Color("#6b3720"), grip=new THREE.Color("#193235");
  for(let i=0;i<=ribs;i++){
    const t=i/ribs, z=(t-.47)*2.67;
    const rocker=.059+.178*t**5+.075*(1-t)**4;
    const w=.48*(.57+.43*Math.sin(Math.PI*t)**.54)*Math.sqrt(1-t**5)*Math.min(1,.24+t*17);
    for(let j=0;j<sides;j++){
      const a=j*2*Math.PI/sides, u=Math.sin(a), v=Math.cos(a);
      positions.push(u*w,rocker+Math.sign(v)*Math.abs(v)**.58*(.049+.014*Math.sin(t*Math.PI)),z);
      const tint=timber.clone().lerp(honey,.5+.28*Math.sin(u*27+t*.67)+.15*Math.sin(u*34+t*3));
      if(Math.abs(u)>.89 || v<0) tint.copy(rail);
      else if(Math.abs(u)>.82 || (i===45 && Math.abs(u)<.76)) tint.copy(cream);
      else if(Math.abs(u)<.05) tint.copy(inlay);
      if(v>0 && t<.34 && t>.07 && Math.abs(u)<.66 && Math.abs(u)>.07) tint.copy(grip).multiplyScalar(i%2?.78:1.26);
      colors.push(tint.r,tint.g,tint.b);
      if(i){
        const b=i*sides+j,c=i*sides+(j+1)%sides;
        indices.push(b-sides,b,c,c,c-sides,b-sides);
      }
    }
  }
  for(let i=1;i<sides-1;i++) indices.push(0,i,i+1);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const board=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.27,metalness:.06,side:THREE.DoubleSide}));
  board.castShadow=board.receiveShadow=true;
  const finMat=new THREE.MeshStandardMaterial({color:rail,roughness:.34});
  for(const side of [-1,0,1]) {
    const sweep=new THREE.Shape();
    sweep.moveTo(0,0);sweep.quadraticCurveTo(.12,-.14,.28,-.2);sweep.quadraticCurveTo(.21,-.055,.33,0);sweep.closePath();
    const fin=new THREE.Mesh(new THREE.ExtrudeGeometry(sweep,{depth:.012,bevelSize:.006,bevelThickness:.006,bevelSegments:2}),finMat);
    fin.rotation.y=Math.PI/2;
    fin.position.set(side*.16,.056,side?-.41:-.72);
    board.add(fin);
  }
  group.add(board);
  const wake = createWake(wakeTexture(), waterSurfaceAt);
  const tail = new THREE.Vector3();
  function contact(now: number, speed: number, night: number) {
    board.localToWorld(tail.set(0,.06,-1.03));
    const a = board.matrixWorld.elements;
    const length = Math.hypot(a[8]!,a[10]!) || 1;
    wake.mesh.material.color.setScalar(1 - night*.86);
    wake.step(now,tail.x,tail.y,tail.z,a[8]!/length,a[10]!/length,speed);
  }
  group.visible = false;
  return { group, board, wake, contact, foam: foamTexture() };
}

// Foam against fixed river obstacles.
function foamTexture() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 256;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 900; i++) {
    const y = Math.random() ** 1.6 * 256; // more bubbles near the board (top of the texture)
    const spread = 6 + (y / 256) * 26;
    const x = 32 + (Math.random() - 0.5) * 2 * spread;
    const a = (1 - y / 256) ** 1.5 * 0.9;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); g.arc(x, y, 1 + Math.random() * 2.5, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; // the dense top of the canvas sits at the obstacle
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// now and then a fish leaps across your board and nips you on the way, without stopping you
export function buildFish() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshStandardMaterial({ color: "#8a8f78", roughness: 0.35, metalness: 0.25 }));
  body.scale.set(0.75, 0.9, 2.6);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshStandardMaterial({ color: "#e9e2c9", roughness: 0.4 }));
  belly.scale.set(0.7, 0.6, 2.3); belly.position.y = -0.03;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 4), body.material);
  tail.rotation.x = -Math.PI / 2; tail.scale.x = 0.25; tail.position.z = -0.33;
  for (const m of [body, belly, tail]) { m.castShadow = true; group.add(m); }
  group.visible = false;
  return group;
}
