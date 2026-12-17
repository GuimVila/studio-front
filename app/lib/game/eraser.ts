// The Erasers.
// The creature: four very tall stilt legs with knees, a vertical yawning mouth and eyes that
// slide down the face. The body is now a worn rubber eraser: a tall block with corners rounded
// by use, the bottom rubbed flat at a slant and dirty with graphite, crumbling as it walks.
// A leg comes out of each bottom corner.
import * as THREE from "three";
export type Eraser = {
  group: THREE.Group;
  mouth: THREE.Mesh; // its position is where the mouth is; it scales as the mouth opens
  eyes: THREE.Mesh[];
  animate: (t: number, dt: number, moving: boolean, yawn: number) => void;
};

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// --- procedural textures -------------------------------------------------------------
let rubberTex: { map: THREE.Texture; bump: THREE.Texture } | null = null;
function rubberTextures() {
  if (rubberTex) return rubberTex;
  const W = 512, H = 512;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const b = document.createElement("canvas"); b.width = W; b.height = H;
  const y = b.getContext("2d")!;
  // pink-grey rubber, cleaner at the top, greyer towards the worn bottom (v = 0 at the bottom)
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#c8918a"); g.addColorStop(0.6, "#b8857f"); g.addColorStop(1, "#8b7a78");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  y.fillStyle = "#808080"; y.fillRect(0, 0, W, H);
  // rubber grain: tiny light and dark specks, and pits in the bump
  for (let k = 0; k < 18000; k++) {
    const px = Math.random() * W, py = Math.random() * H, s = Math.random() < 0.85 ? 1 : 2;
    x.fillStyle = Math.random() < 0.5 ? `rgba(255,225,215,${Math.random() * 0.3})` : `rgba(80,50,50,${Math.random() * 0.28})`;
    x.fillRect(px, py, s, s);
    y.fillStyle = `rgba(0,0,0,${Math.random() * 0.5})`; y.fillRect(px, py, s, s);
  }
  // graphite: smudges and rubbed streaks, heavier near the bottom and the edges
  for (let k = 0; k < 90; k++) {
    const low = Math.random() < 0.7;
    const sx = Math.random() * W, sy = low ? H * (0.7 + Math.random() * 0.3) : Math.random() * H, r = 8 + Math.random() * (low ? 70 : 30);
    const s = x.createRadialGradient(sx, sy, 0, sx, sy, r);
    s.addColorStop(0, `rgba(55,55,60,${0.12 + Math.random() * (low ? 0.3 : 0.12)})`); s.addColorStop(1, "rgba(55,55,60,0)");
    x.fillStyle = s; x.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  for (let k = 0; k < 40; k++) { // pencil lines it has rubbed out
    x.strokeStyle = `rgba(50,50,58,${0.08 + Math.random() * 0.15})`; x.lineWidth = 1 + Math.random() * 2;
    x.beginPath();
    const sx = Math.random() * W, sy = H * (0.5 + Math.random() * 0.5);
    x.moveTo(sx, sy); x.lineTo(sx + (Math.random() - 0.5) * 120, sy + (Math.random() - 0.5) * 30); x.stroke();
  }
  // a few nicks and scratches
  for (let k = 0; k < 25; k++) {
    const sx = Math.random() * W, sy = Math.random() * H, len = 6 + Math.random() * 30, a = Math.random() * Math.PI;
    y.strokeStyle = "rgba(0,0,0,0.8)"; y.lineWidth = 1.5;
    y.beginPath(); y.moveTo(sx, sy); y.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len); y.stroke();
    x.strokeStyle = "rgba(120,80,78,0.35)"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len); x.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(b);
  rubberTex = { map, bump };
  return rubberTex;
}

let legTex: THREE.Texture | null = null;
function legBump() {
  if (legTex) return legTex;
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = "#808080"; x.fillRect(0, 0, 64, 256);
  // fine growth rings, like a lacquered insect leg or a burnt reed
  for (let j = 0; j < 256; j += 3 + Math.floor(Math.random() * 6)) {
    x.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.3})`; x.fillRect(0, j, 64, 1);
  }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.15})`; x.fillRect(Math.random() * 64, Math.random() * 256, 1, 6 + Math.random() * 20); }
  legTex = new THREE.CanvasTexture(c);
  legTex.wrapS = legTex.wrapT = THREE.RepeatWrapping;
  return legTex;
}

let eyeTex: THREE.Texture | null = null;
function eyeTexture() {
  if (eyeTex) return eyeTex;
  // equirectangular, 2:1, so a circle drawn at the front stays round on the sphere; front (+z) is u = 0.25
  const W = 256, H = 128;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  x.fillStyle = "#eee6d6"; x.fillRect(0, 0, W, H);
  // veins
  for (let k = 0; k < 40; k++) {
    x.strokeStyle = `rgba(150,40,40,${0.15 + Math.random() * 0.25})`; x.lineWidth = 0.6;
    x.beginPath();
    let px = Math.random() * W, py = Math.random() * H; x.moveTo(px, py);
    for (let s = 0; s < 6; s++) { px += (Math.random() - 0.5) * 14; py += (Math.random() - 0.5) * 10; x.lineTo(px, py); }
    x.stroke();
  }
  const cx = W * 0.25, cy = H / 2, R = 22;
  const iris = x.createRadialGradient(cx, cy, 2, cx, cy, R);
  iris.addColorStop(0, "#c9c48a"); iris.addColorStop(0.6, "#9a9a6a"); iris.addColorStop(0.92, "#5a5a3c"); iris.addColorStop(1, "#2a2a20");
  x.fillStyle = iris; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
  for (let k = 0; k < 60; k++) { // iris fibres
    const a = Math.random() * Math.PI * 2;
    x.strokeStyle = `rgba(60,55,30,${Math.random() * 0.35})`; x.lineWidth = 0.7;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6); x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.stroke();
  }
  // horizontal goat pupil
  x.fillStyle = "#0b0a08";
  x.beginPath(); x.ellipse(cx, cy, 15, 4.5, 0, 0, Math.PI * 2); x.fill();
  eyeTex = new THREE.CanvasTexture(c);
  eyeTex.colorSpace = THREE.SRGBColorSpace;
  return eyeTex;
}

// --- geometry helpers ------------------------------------------------------------------
// a tapered leg segment along −y, with a swelling joint at the top
function segment(len: number, rTop: number, rBot: number, knob: number) {
  const pts: THREE.Vector2[] = [];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let r = rTop + (rBot - rTop) * Math.pow(t, 0.8);
    r += knob * Math.exp(-((t - 0.04) ** 2) / 0.003); // the joint
    r *= 1 + 0.06 * Math.sin(t * 40); // slight ribbing
    pts.push(new THREE.Vector2(Math.max(0.004, r), -t * len));
  }
  pts.unshift(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(0.001, -len));
  return new THREE.LatheGeometry(pts, 12);
}


export function buildEraser(seed: number): Eraser {
  const R = rng(seed);
  const group = new THREE.Group();
  const ALT = 9 + R() * 2.5;
  // the rubber block
  const BW = 2.3, BD = 1.45, BH = 4.6, RAD = 0.38;
  const BOTTOM = ALT - 0.9, TOP = BOTTOM + BH;
  const tex = rubberTextures();
  const rubber = new THREE.MeshPhysicalMaterial({
    color: "#ffffff", map: tex.map, bumpMap: tex.bump, bumpScale: 1.9, roughness: 0.9,
    sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color("#ffe4dc"),
  });
  const rubberCut = new THREE.MeshPhysicalMaterial({ color: "#b28883", map: tex.map, bumpMap: tex.bump, bumpScale: 1.6, roughness: 0.95, side: THREE.DoubleSide });
  const leg = new THREE.MeshPhysicalMaterial({ color: "#2c2522", roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.4, bumpMap: legBump(), bumpScale: 0.8 });
  const throat = new THREE.MeshStandardMaterial({ color: "#1c0807", roughness: 0.9, side: THREE.BackSide });
  const tooth = new THREE.MeshPhysicalMaterial({ color: "#e8dcc0", roughness: 0.3, clearcoat: 0.6 });

  // ---- body: a box rounded by use, the bottom rubbed flat at a slant ----
  const yMouth = BOTTOM + BH * 0.58, MW = 0.3, MH = 1.0; // the mouth: a vertical cut in the front
  const geo = new THREE.BoxGeometry(BW, BH, BD, 24, 44, 14);
  {
    const p = geo.attributes.position as THREE.BufferAttribute;
    const core = new THREE.Vector3(BW / 2 - RAD, BH / 2 - RAD, BD / 2 - RAD);
    const v = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
    const tilt = 0.35 + R() * 0.25; // how slanted the worn bottom is
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // the top corners are more worn than the bottom ones
      const rad = RAD * (1 + 0.6 * THREE.MathUtils.smoothstep(v.y, 0, BH / 2));
      core.set(BW / 2 - rad, BH / 2 - rad, BD / 2 - rad);
      q.set(THREE.MathUtils.clamp(v.x, -core.x, core.x), THREE.MathUtils.clamp(v.y, -core.y, core.y), THREE.MathUtils.clamp(v.z, -core.z, core.z));
      n.subVectors(v, q);
      if (n.lengthSq() > 1e-8) v.copy(q).addScaledVector(n.normalize(), rad);
      // small dents all over, as rubber gets
      const dent = 0.025 * (Math.sin(v.x * 9.1 + seed) * Math.sin(v.y * 7.3) * Math.sin(v.z * 8.7 + seed));
      v.multiplyScalar(1 + dent * 0.3);
      // the working edge: rubbed flat at a slant on one side
      const cut = -BH / 2 + 0.15 + tilt * (v.x / BW + 0.5) + 0.08 * Math.sin(v.z * 3 + seed);
      if (v.y < cut) v.y = cut + (v.y - cut) * 0.05;
      p.setXYZ(i, v.x, v.y + BOTTOM + BH / 2, v.z);
    }
    // the mouth: remove the front triangles inside the cut
    const idx = geo.index!.array;
    const keep: number[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      a.fromBufferAttribute(p, idx[t]!); b.fromBufferAttribute(p, idx[t + 1]!); c.fromBufferAttribute(p, idx[t + 2]!);
      const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
      if (cz > BD / 2 - 0.05 && (cx / MW) ** 2 + ((cy - yMouth) / MH) ** 2 < 1) continue;
      keep.push(idx[t]!, idx[t + 1]!, idx[t + 2]!);
    }
    geo.setIndex(keep);
    geo.computeVertexNormals();
  }
  const body = new THREE.Mesh(geo, rubber);
  body.castShadow = true; body.receiveShadow = true;
  const bodyPivot = new THREE.Group(); // breathes and stretches when it yawns, from the bottom
  bodyPivot.position.y = BOTTOM;
  body.position.y = -BOTTOM;
  bodyPivot.add(body);
  group.add(bodyPivot);

  // ---- legs: one from each bottom corner, a knee, a needle tip and three small claws ----
  const legs: { thigh: THREE.Group; shin: THREE.Group; phase: number }[] = [];
  const HIP_Y = BOTTOM + 0.35;
  for (let k = 0; k < 4; k++) {
    const sx = k === 0 || k === 3 ? 1 : -1, sz = k < 2 ? 1 : -1;
    const hx = sx * (BW / 2 - 0.32), hz = sz * (BD / 2 - 0.25);
    const a = Math.atan2(hz, hx);
    const thigh = new THREE.Group();
    thigh.position.set(hx, HIP_Y, hz);
    thigh.rotation.y = -a;
    const L1 = HIP_Y * 0.55, L2 = HIP_Y * 0.6;
    thigh.add(new THREE.Mesh(segment(L1, 0.12, 0.065, 0.06), leg));
    const shin = new THREE.Group();
    shin.position.y = -L1;
    shin.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10).scale(1, 1.3, 1), leg));
    shin.add(new THREE.Mesh(segment(L2, 0.075, 0.012, 0.035), leg));
    for (let c = 0; c < 3; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.32, 6).translate(0, -0.16, 0), leg);
      claw.position.y = -L2 + 0.06;
      claw.rotation.set(0.9, (c / 3) * Math.PI * 2, 0, "YXZ");
      shin.add(claw);
    }
    thigh.add(shin);
    thigh.rotation.z = 0.3;
    shin.rotation.z = -0.52;
    group.add(thigh);
    legs.push({ thigh, shin, phase: (k * Math.PI) / 2 });
  }

  // ---- crumbs: curled rubber shavings that fall from the worn bottom ----
  const crumbGeo = new THREE.TorusGeometry(0.07, 0.03, 6, 10, Math.PI * 1.4);
  const crumbMat = new THREE.MeshStandardMaterial({ color: "#8f7c7a", map: tex.map, roughness: 0.95 });
  const crumbs: { m: THREE.Mesh; vy: number; vx: number; vz: number; spin: number; live: boolean }[] = [];
  for (let k = 0; k < 28; k++) {
    const m = new THREE.Mesh(crumbGeo, crumbMat);
    m.visible = false;
    m.scale.setScalar(0.6 + R() * 0.9);
    group.add(m);
    crumbs.push({ m, vy: 0, vx: 0, vz: 0, spin: 0, live: false });
  }
  let crumbClock = 0;

  // ---- vertical mouth: a cut in the rubber, a deep throat, gums and a ring of teeth ----
  const mouth = new THREE.Group();
  const mouthRoot = new THREE.Group();
  mouthRoot.position.set(0, yMouth, BD / 2);
  { // the torn rubber edge of the cut, a little crumbly, bent inwards
    const N = 96, pos: number[] = [], idx: number[] = [];
    for (let k = 0; k <= N; k++) {
      const u = (k / N) * Math.PI * 2;
      const crumble = 1 + 0.06 * (Math.sin(u * 19 + seed) * 0.6 + Math.sin(u * 37 + seed * 2) * 0.4) + (R() - 0.5) * 0.05;
      const ri = 0.86 * crumble, ro = 1.1;
      pos.push(Math.cos(u) * ri * MW, Math.sin(u) * ri * MH, -0.08, Math.cos(u) * ro * MW, Math.sin(u) * ro * MH, 0.01);
      if (k < N) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    mouth.add(new THREE.Mesh(g, rubberCut));
  }
  const cup = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(MW * 1.02, MH * 1.02, 0.75), throat);
  cup.position.z = -0.02;
  const gum = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 10, 60).scale(MW * 0.84, MH * 0.84, 1), new THREE.MeshPhysicalMaterial({ color: "#4a1d1a", roughness: 0.3, clearcoat: 1 }));
  gum.position.z = -0.1;
  const teeth = new THREE.Group();
  for (let k = 0; k < 34; k++) {
    const u = (k / 34) * Math.PI * 2 + (R() - 0.5) * 0.08;
    const tt = new THREE.Mesh(new THREE.ConeGeometry(0.022 + R() * 0.012, 0.09 + R() * 0.09, 5), tooth);
    tt.position.set(Math.cos(u) * MW * 0.8, Math.sin(u) * MH * 0.8, -0.09);
    tt.rotation.z = u + Math.PI / 2; // pointing inwards
    teeth.add(tt);
  }
  mouth.add(cup, gum, teeth);
  mouthRoot.add(mouth);
  body.add(mouthRoot);

  // ---- eyes: wet, lidded, mismatched; they slide down the front of the rubber ----
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const eyes = [-0.68, 0.7].map((x, i) => {
    const r = 0.3 + i * 0.08;
    const holder = new THREE.Group() as unknown as THREE.Mesh;
    // the iris is drawn at u = 0.25, which a SphereGeometry puts at +z, where the eye looks
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), eyeMat);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), rubber);
    const lower = new THREE.Mesh(new THREE.SphereGeometry(r * 1.08, 28, 10, 0, Math.PI * 2, Math.PI * 0.74, Math.PI * 0.26), rubber);
    (holder as unknown as THREE.Group).add(ball, lid, lower);
    holder.position.z = BD / 2 + r * 0.25;
    holder.userData = { x, phase: R(), lid, blink: 0 };
    body.add(holder);
    return holder;
  });

  function animate(t: number, dt: number, moving: boolean, yawn: number) {
    // breathing, and a stretch when it yawns
    bodyPivot.scale.set(1 - yawn * 0.04, 1 + 0.012 * Math.sin(t * 1.3) + yawn * 0.06, 1);
    // crumbs: it sheds more while walking
    crumbClock -= dt;
    if (crumbClock <= 0) {
      crumbClock = moving ? 0.12 + R() * 0.2 : 0.8 + R() * 1.5;
      const c = crumbs.find((x) => !x.live);
      if (c) {
        c.live = true; c.m.visible = true;
        c.m.position.set((R() - 0.5) * BW * 0.9, BOTTOM + 0.1, (R() - 0.5) * BD * 0.9);
        c.vx = (R() - 0.5) * 0.6; c.vz = (R() - 0.5) * 0.6; c.vy = 0; c.spin = (R() - 0.5) * 8;
      }
    }
    for (const c of crumbs) {
      if (!c.live) continue;
      c.vy -= 9.8 * dt;
      c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
      c.m.rotation.x += c.spin * dt; c.m.rotation.y += c.spin * 0.7 * dt;
      if (c.m.position.y < 0.05) { c.live = false; c.m.visible = false; }
    }
    // yawn: the cut widens and stretches; yawn = 1 is a full yawn
    const open = 0.62 + 0.22 * Math.sin(t * 0.5) + yawn * 0.85;
    mouthRoot.scale.set(0.8 + open * 0.3 + yawn * 0.35, 0.9 + open * 0.15 + yawn * 0.1, 1);
    // eyes slide down the front and come back up; now and then they blink
    for (const u of eyes) {
      const f = (t * 0.07 + u.userData.phase) % 1;
      u.position.x = u.userData.x;
      u.position.y = TOP - 0.6 - f * (BH - 1.6);
      if (u.userData.blink <= 0 && Math.random() < dt * 0.25) u.userData.blink = 0.35;
      u.userData.blink = Math.max(0, u.userData.blink - dt);
      const shut = u.userData.blink > 0 ? Math.sin((u.userData.blink / 0.35) * Math.PI) : 0;
      (u.userData.lid as THREE.Mesh).rotation.x = -0.45 + shut * 1.15 - yawn * 0.25;
    }
    // legs
    for (const pt of legs) {
      const s = moving ? Math.sin(t * 3 + pt.phase) : 0;
      pt.thigh.rotation.z = 0.3 + s * 0.18;
      pt.shin.rotation.z = -0.52 - Math.max(0, s) * 0.3;
    }
  }
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  return { group, mouth: mouthRoot as unknown as THREE.Mesh, eyes, animate };
}
