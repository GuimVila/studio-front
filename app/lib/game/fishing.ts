// Fishing in the rivers: a rod made from a branch, a line with a red and white float, and trout.
// Cast (P) from the bank; wait until the float dips; strike (P) while it is under; then reel in by
// holding P without letting the line get too tight: the trout pulls in bursts and, if you keep
// reeling while it pulls, the line snaps; if you give it too much line, it gets away.
import * as THREE from "three";

export type Phase = "wait" | "bite" | "fight" | "landed";
export type Outcome = "caught" | "escaped" | "snapped" | "missed" | null;
export type FishingState = {
  phase: Phase;
  t: number; // time in this phase
  biteAt: number; // when the float dips
  nibbles: number[]; // small twitches before the real bite
  tension: number; // 0..1, the line snaps at 1
  distance: number; // 0..1: 0 the fish is at your feet, 1 it got away
  pull: number; // how hard the fish is pulling right now, 0..1
  nextPull: number;
  float: THREE.Vector3; // where the float rests
  bank: THREE.Vector3; // the point of the bank, below you
  wobble: THREE.Vector3; // how far the fish drags the float
};

export function startFishing(float: THREE.Vector3, bank: THREE.Vector3): FishingState {
  const biteAt = 4 + Math.random() * 9;
  const nibbles = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => 1.5 + Math.random() * (biteAt - 2));
  return { phase: "wait", t: 0, biteAt, nibbles, tension: 0, distance: 0.75, pull: 0.4, nextPull: 0, float: float.clone(), bank: bank.clone(), wobble: new THREE.Vector3() };
}

// one step; `reeling` is true while you hold the key. Returns what happened, if it ended.
export function stepFishing(f: FishingState, dt: number, reeling: boolean): Outcome {
  f.t += dt;
  if (f.phase === "wait") {
    if (f.t >= f.biteAt) { f.phase = "bite"; f.t = 0; }
    return null;
  }
  if (f.phase === "bite") {
    if (f.t > 0.9) return "missed"; // you were too slow: it spat the hook
    return null;
  }
  if (f.phase === "fight") {
    // the trout pulls in bursts: hard runs and short rests
    if (f.t >= f.nextPull) {
      f.pull = Math.random() < 0.35 ? 0.85 + Math.random() * 0.15 : 0.15 + Math.random() * 0.4;
      f.nextPull = f.t + 0.5 + Math.random() * 1.1;
    }
    if (reeling) {
      f.tension += (0.25 + f.pull * 0.95) * dt;
      f.distance -= (0.26 - f.pull * 0.14) * dt;
    } else {
      f.tension -= 0.75 * dt;
      f.distance += f.pull * 0.14 * dt;
    }
    f.tension = Math.max(0, f.tension);
    // the float is dragged around by the fish, more when it pulls
    const a = f.t * (1.4 + f.pull * 2);
    f.wobble.set(Math.sin(a) * (0.3 + f.pull * 0.6), 0, Math.cos(a * 0.7) * (0.3 + f.pull * 0.6));
    if (f.tension >= 1) return "snapped";
    if (f.distance >= 1) return "escaped";
    if (f.distance <= 0) { f.phase = "landed"; f.t = 0; return "caught"; }
  }
  return null;
}

// you strike: only works while the float is under
export function strike(f: FishingState): boolean {
  if (f.phase !== "bite") return false;
  f.phase = "fight"; f.t = 0; f.nextPull = 0; f.tension = 0.15;
  return true;
}

// where the float is now: resting, twitching, dragged under, or pulled around by the fish
export function floatPosition(f: FishingState, out: THREE.Vector3) {
  out.copy(f.float);
  if (f.phase === "wait") {
    out.y += Math.sin(f.t * 2.1) * 0.015;
    for (const n of f.nibbles) if (f.t > n && f.t < n + 0.25) out.y -= Math.sin(((f.t - n) / 0.25) * Math.PI) * 0.05;
  } else if (f.phase === "bite") out.y -= Math.min(1, f.t * 6) * 0.14;
  else if (f.phase === "fight") {
    // as you reel, it comes closer to the bank
    out.lerpVectors(f.bank, f.float, Math.min(1, f.distance / 0.75)).add(f.wobble);
    out.y = f.float.y - 0.05 - f.pull * 0.06;
  }
  return out;
}

// ---- models ---------------------------------------------------------------------------

export function buildRod(wood: THREE.Material) {
  const group = new THREE.Group();
  // a long, thin, slightly bent branch: the butt is in your hand, the tip at y = LEN
  const LEN = 2.4;
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= 6; k++) pts.push(new THREE.Vector3(Math.sin(k * 0.9) * 0.02, (k / 6) * LEN, -((k / 6) ** 2) * 0.18));
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 24, 1, 6, false);
  // taper: thick at the butt, a twig at the tip
  const p = tube.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = Math.min(1, Math.max(0, v.y / LEN));
    curve.getPoint(t, c);
    v.sub(c).multiplyScalar(0.03 * (1 - t) + 0.006).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  tube.computeVertexNormals();
  const rod = new THREE.Mesh(tube, wood);
  rod.castShadow = true;
  group.add(rod);
  const tip = new THREE.Object3D();
  tip.position.copy(curve.getPoint(1));
  group.add(tip);
  // the line: a sagging curve from the tip to the float, updated every frame
  const N = 16;
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: "#f2efe6", transparent: true, opacity: 0.75 }));
  line.frustumCulled = false;
  // the float: red on top, white below
  const float = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#d9261c", roughness: 0.4 }));
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.4 }));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08), top.material);
  stick.position.y = 0.07;
  float.add(top, bottom, stick);
  // rings on the water when the fish bites
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
  function setLine(from: THREE.Vector3, to: THREE.Vector3, tight: number) {
    const a = line.geometry.attributes.position as THREE.BufferAttribute;
    const sag = (1 - tight) * Math.min(1.2, from.distanceTo(to) * 0.12);
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      a.setXYZ(k, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * sag, from.z + (to.z - from.z) * t);
    }
    a.needsUpdate = true;
  }
  return { group, tip, line, float, ring, setLine };
}

// a brown trout: olive back, golden sides with dark spots and a few red ones, pale belly
let troutTex: THREE.Texture | null = null;
function troutTexture() {
  if (troutTex) return troutTex;
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#4b4a2a"); g.addColorStop(0.35, "#8c7a3e"); g.addColorStop(0.6, "#c9b26a"); g.addColorStop(0.8, "#e9dfbf"); g.addColorStop(1, "#f3eedc");
  x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 70; k++) {
    const px = Math.random() * 256, py = 10 + Math.random() * 70;
    x.fillStyle = Math.random() < 0.15 ? "#c0311e" : "#2a2418";
    x.beginPath(); x.arc(px, py, 1.5 + Math.random() * 2.5, 0, Math.PI * 2); x.fill();
  }
  troutTex = new THREE.CanvasTexture(c);
  troutTex.colorSpace = THREE.SRGBColorSpace;
  return troutTex;
}
export function buildTrout() {
  const group = new THREE.Group();
  // body: a lathe along z, wrapped with the texture so the back is on top
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16;
    const r = Math.sin(Math.pow(t, 0.8) * Math.PI) * 0.055 * (1 - 0.35 * t) + 0.004;
    pts.push(new THREE.Vector2(r, t * 0.36 - 0.18));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 18).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(0.75, 1, 1), new THREE.MeshPhysicalMaterial({ map: troutTexture(), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
  group.add(body);
  const fin = new THREE.MeshStandardMaterial({ color: "#6f6338", roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const tail = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.07, 0.11), new THREE.Vector2(0.075, -0.11)])).rotateY(-Math.PI / 2), fin);
  tail.position.z = 0.17;
  const dorsal = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.04, 0), new THREE.Vector2(0.03, 0), new THREE.Vector2(0.0, 0.05)])).rotateY(Math.PI / 2), fin);
  dorsal.position.set(0, 0.04, 0);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshStandardMaterial({ color: "#111", roughness: 0.1 }));
  eye.position.set(0.028, 0.012, -0.15);
  const eye2 = eye.clone(); eye2.position.x = -0.028;
  group.add(tail, dorsal, eye, eye2);
  group.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });
  return group;
}
