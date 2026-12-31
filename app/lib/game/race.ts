// Races: timed runs through a line of gates. Down the big river on the board, and two descents rolled as a ball:
// narrow gates set left and right of the line (a slalom), a missed gate costs seconds, and three times to beat.
import * as THREE from "three";
import { heightAt, riverCourses, waterSurfaceAt, waterLevel, worldPaths, WORLD } from "./world3d";

export type Gate = { x: number; z: number; y: number; dir: number; half: number; rail?: boolean };
export type Course = { id: string; name: string; hint: string; gates: Gate[]; rolled?: boolean; mounted?:boolean; marks?: [number, number, number] };
export const MISS_PENALTY = 5;
const SLALOM_HALF = 1.5, SLALOM_OFFSET = 4.5, SLALOM_EVERY = 38;

function gateAlong(pts: { x: number; z: number }[], i: number, half: number, y?: number): Gate {
  const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!;
  const p = pts[i]!;
  return { x: p.x, z: p.z, y: y ?? heightAt(p.x, p.z), dir: Math.atan2(b.x - a.x, b.z - a.z), half };
}

// whether a tree, a rock or a wall stands at a point: the page knows, and tells us before the courses are laid out
let blocked: (x: number, z: number) => boolean = () => false;
export function setObstacleTest(test: (x: number, z: number) => boolean) { blocked = test; cache = null; }
let cache: Course[] | null = null;
export function courses(): Course[] {
  if (cache) return cache;
  const list: Course[] = [];
  // down the big river, from the mountain to the valley
  {
    const c = riverCourses()[0]!;
    const pts = c.points.map((p) => ({ x: p.x, z: p.y }));
    const from = 70, to = Math.min(pts.length - 2, from + 560);
    const gates: Gate[] = [];
    for (let i = from; i <= to; i += 40) {
      const g = gateAlong(pts, i, c.halfWidth(i) + 0.6, waterLevel(pts[i]!.x, pts[i]!.z) + 0.4);
      gates.push(g);
    }
    list.push({ id: "river", name: "Descens pel riu", hint: "Millor amb la taula de surf (V).", gates });
  }
  // two descents: the way a ball let go from a high meadow really rolls (same physics as in the game),
  // with the gates set alternately to the left and to the right of that line
  const descent = (id: string, name: string, x0: number, z0: number, marks: [number, number, number]) => {
    const pts: { x: number; z: number }[] = [];
    let x = x0, z = z0, vx = 0, vz = 0;
    const dt = 1 / 30, e = 0.6;
    for (let k = 0; k < 30 * 120; k++) {
      const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      vx -= 32 * (5 / 7) * gx * dt; vz -= 32 * (5 / 7) * gz * dt;
      let v = Math.hypot(vx, vz);
      if (v > 0) { const f = Math.max(0, v - (0.6 + v * 0.05) * dt) / v; vx *= f; vz *= f; }
      v = Math.hypot(vx, vz);
      if (v > 26) { vx *= 26 / v; vz *= 26 / v; }
      x += vx * dt; z += vz * dt;
      if (Math.abs(x) > WORLD.W / 2 - 10 || Math.abs(z) > WORLD.D / 2 - 10) break;
      pts.push({ x, z });
      if (k > 90 && Math.hypot(vx, vz) < 6) break; // the course ends where the slope stops carrying the ball
    }
    const gates: Gate[] = [{ x: x0, z: z0, y: heightAt(x0, z0), dir: pts.length > 5 ? Math.atan2(pts[5]!.x - x0, pts[5]!.z - z0) : 0, half: 3 }];
    let run = 0, side = 1, last = 0;
    for (let i = 1; i < pts.length; i++) {
      run += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
      if (run < SLALOM_EVERY) continue;
      const g = gateAlong(pts, i, SLALOM_HALF);
      // to one side of the line, where nothing stands in the gate or just before and after it
      const cx = Math.cos(g.dir), cz = -Math.sin(g.dir), ax = Math.sin(g.dir), az = Math.cos(g.dir);
      const clear = (off: number) => {
        for (let a = -2.5; a <= 2.5; a += 1) for (let l = -8; l <= 8; l += 2) if (blocked(g.x + cx * (off + a) + ax * l, g.z + cz * (off + a) + az * l)) return false;
        return true;
      };
      const tries = [SLALOM_OFFSET, SLALOM_OFFSET - 1, SLALOM_OFFSET + 1.5, SLALOM_OFFSET - 2.5, SLALOM_OFFSET + 3].flatMap((o) => [o * side]).concat([SLALOM_OFFSET, SLALOM_OFFSET - 1, SLALOM_OFFSET + 1.5].map((o) => -o * side), [0]);
      const off = tries.find(clear);
      if (off === undefined) continue;
      g.x += cx * off; g.z += cz * off;
      g.y = heightAt(g.x, g.z);
      gates.push(g);
      side = -side; run = 0; last = i;
    }
    // the finish is on the line itself and wider: you arrive fast
    if (gates.length > 3) {
      const end = gateAlong(pts, Math.min(pts.length - 1, last + 1), 3);
      gates[gates.length - 1] = end;
      list.push({ id, name, hint: "Es fa rodolant: en passar la sortida et fas bola. Saltar-se una porta suma 5 segons.", gates, rolled: true, marks });
    }
  };
  // Downhill lines on the current terrain. The former eastern start is flat.
  descent("roll-long", "Baixada llarga", -350, -275, [42, 48, 57]);
  descent("roll-short", "Baixada curta", 650, -475, [21, 24.5, 29]);
  // Choose a continuous stretch of actual trail, excluding railways, steep
  // or flooded sections. Anchor gates to the terrain rather than a flat grid.
  let best:Gate[]=[];
  for(const path of worldPaths()){
    if(path.track) continue;
    let gates:Gate[]=[];
    for(const point of path.points){
      const x=point.x,z=point.y, prev=gates.at(-1), y=heightAt(x,z);
      if(waterSurfaceAt(x,z)!==null){gates=[];continue;}
      const dist=prev?Math.hypot(x-prev.x,z-prev.z):0;
      if(prev && dist<24) continue;
      if(blocked(x,z)) continue;
      const dir=prev?Math.atan2(x-prev.x,z-prev.z):0;
      if(prev && (dist>50 || Math.abs(prev.y-y)>dist*.32 || (gates.length>1 && Math.cos(dir-prev.dir)<.45))) gates=[];
      if(gates.length===1) gates[0]!.dir=dir;
      gates.push({x,z,y,dir,half:2.55,rail:gates.length>0 && gates.length%2===1});
      if(gates.length>best.length) best=gates.slice();
      if(best.length>=9) break;
    }
    if(best.length>=9) break;
  }
  if(best.length>=4){
    best.at(-1)!.rail=false;
    list.push({id:"mounted",mounted:true,name:"El camí dels salts",hint:"Munta i salta els travessers de fusta. Cada toc suma cinc segons.",gates:best});
  }
  return (cache = list);
}

// a gate: two wooden posts and a cloth strip; the finish strip is chequered
export function buildGate(g: Gate, wood: THREE.Material, finish: boolean) {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({
    color: finish ? "#ffffff" : "#b8322c", map: finish ? chequer() : null,
    roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.35, emissive: "#ff8a3d", emissiveIntensity: 0,
  });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3, 8), wood);
    // a sleeve of the gate's cloth on each post: a narrow gate has to read from far away
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.3, 10), cloth);
    sleeve.position.set(s * g.half, 1.55, 0);
    group.add(sleeve);
    const gy = heightAt(g.x + Math.cos(g.dir) * s * g.half, g.z - Math.sin(g.dir) * s * g.half);
    const foot = Math.min(gy, g.y) - g.y, len = 3 - foot; // from the ground (it may be lower, on a bank) to 3 m up
    post.scale.y = len / 3;
    post.position.set(s * g.half, foot + len / 2, 0);
    post.castShadow = true;
    group.add(post);
  }
  if(g.rail){
    const rail=new THREE.Mesh(new THREE.CylinderGeometry(.095,.105,g.half*2,12),wood);
    rail.rotation.z=Math.PI/2; rail.position.y=.54; rail.castShadow=true;
    group.add(rail);
  }
  const band = new THREE.Mesh(new THREE.PlaneGeometry(g.half * 2, 0.5), cloth);
  band.position.y = 2.75;
  group.add(band);
  group.position.set(g.x, g.y, g.z);
  group.rotation.y = g.dir; // local x runs across the course
  return { group, cloth };
}

function chequer() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 16;
  const x = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#f4f4f4"; x.fillRect(i * 8, j * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// have you gone through the gate? Measured on the gate's own line, with a little margin
export function through(g: Gate, x: number, z: number, y: number) {
  const dx = x - g.x, dz = z - g.z;
  const across = dx * Math.cos(g.dir) - dz * Math.sin(g.dir);
  const along = dx * Math.sin(g.dir) + dz * Math.cos(g.dir);
  return Math.abs(across) < g.half + 0.8 && Math.abs(along) < 2.2 && y - g.y < 4;
}

// which side of the gate's line you are on (negative: before it), and how far from its centre across the course
export function gateLine(g: Gate, x: number, z: number) {
  const dx = x - g.x, dz = z - g.z;
  return { across: dx * Math.cos(g.dir) - dz * Math.sin(g.dir), along: dx * Math.sin(g.dir) + dz * Math.cos(g.dir) };
}

// small flags beside the line between the gates: things close by that rush past give the feeling of speed
export function buildFlags(c: Course, wood: THREE.Material) {
  const spots: [number, number, number, number][] = [];
  for (let i = 0; i + 1 < c.gates.length; i++) {
    const a = c.gates[i]!, b = c.gates[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    for (let d = 9; d < len - 6; d += 9) for (const s of [-1, 1]) {
      const x = a.x + ux * d - uz * s * 3.6, z = a.z + uz * d + ux * s * 3.6;
      spots.push([x, heightAt(x, z), z, Math.atan2(ux, uz)]);
    }
  }
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6).translate(0, 0.75, 0), wood, spots.length);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.48, 0, 0, 1.12, 0, 0, 1.3, -0.5], 3));
  tri.computeVertexNormals();
  const flags = new THREE.InstancedMesh(tri, new THREE.MeshStandardMaterial({ color: "#c8372e", roughness: 0.9, side: THREE.DoubleSide }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  spots.forEach(([x, y, z, dir], k) => {
    m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, dir), one);
    poles.setMatrixAt(k, m); flags.setMatrixAt(k, m);
  });
  poles.castShadow = true;
  const group = new THREE.Group();
  group.add(poles, flags);
  return group;
}

export { clock, signed } from "./raceClock";
