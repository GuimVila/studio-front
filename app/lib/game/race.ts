// Races: timed runs through a line of gates. Three courses, each made for one way of going fast:
// down the big river on the board, down the mountain as a ball, and along a track (best on a mount).
import * as THREE from "three";
import { heightAt, riverCourses, waterLevel, worldPaths, WORLD } from "./world3d";

export type Gate = { x: number; z: number; y: number; dir: number; half: number };
export type Course = { id: string; name: string; hint: string; gates: Gate[] };

function gateAlong(pts: { x: number; z: number }[], i: number, half: number, y?: number): Gate {
  const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!;
  const p = pts[i]!;
  return { x: p.x, z: p.z, y: y ?? heightAt(p.x, p.z), dir: Math.atan2(b.x - a.x, b.z - a.z), half };
}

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
  // down the mountain: the way a ball let go from a high meadow really rolls (same physics as in the game)
  {
    const pts: { x: number; z: number }[] = [];
    let x = -125, z = -150, vx = 0, vz = 0;
    const dt = 1 / 30, e = 0.6;
    for (let k = 0; k < 30 * 90; k++) {
      const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      vx -= 32 * (5 / 7) * gx * dt; vz -= 32 * (5 / 7) * gz * dt;
      const v = Math.hypot(vx, vz);
      if (v > 0) { const f = Math.max(0, v - (0.6 + v * 0.05) * dt) / v; vx *= f; vz *= f; }
      x += vx * dt; z += vz * dt;
      if (Math.abs(x) > WORLD.W / 2 - 10 || Math.abs(z) > WORLD.D / 2 - 10) break;
      pts.push({ x, z });
      if (k > 60 && Math.hypot(vx, vz) < 1) break;
    }
    const gates: Gate[] = [{ x: -125, z: -150, y: heightAt(-125, -150), dir: pts.length > 5 ? Math.atan2(pts[5]!.x + 125, pts[5]!.z + 150) : 0, half: 5 }];
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      run += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
      if (run >= 40) { gates.push(gateAlong(pts, i, 6)); run = 0; }
    }
    if (gates.length > 2) list.push({ id: "ball", name: "Baixada en bola", hint: "Corre i fes-te bola (C).", gates });
  }
  // along the longest track
  {
    const track = worldPaths().filter((p) => p.track).sort((a, b) => b.points.length - a.points.length)[0];
    if (track) {
      const pts = track.points.map((p) => ({ x: p.x, z: p.y }));
      const gates: Gate[] = [];
      let run = 0;
      gates.push(gateAlong(pts, 0, 4));
      for (let i = 1; i < pts.length; i++) {
        run += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
        if (run >= 45) { gates.push(gateAlong(pts, i, 4)); run = 0; }
      }
      list.push({ id: "track", name: "Cursa pel camí", hint: "Més ràpid muntant un cabirol o un senglar (R).", gates });
    }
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
    const gy = heightAt(g.x + Math.cos(g.dir) * s * g.half, g.z - Math.sin(g.dir) * s * g.half);
    const foot = Math.min(gy, g.y) - g.y, len = 3 - foot; // from the ground (it may be lower, on a bank) to 3 m up
    post.scale.y = len / 3;
    post.position.set(s * g.half, foot + len / 2, 0);
    post.castShadow = true;
    group.add(post);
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

export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`.replace(".", ",");
