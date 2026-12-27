// the four wonders, out in the new land: places made only to be beautiful (owner, 17-12-2026)
// - the beech wood in the fog: mist drifting between the trunks and shafts of light
// - the waterfall: a table mountain, water falling into a pool, spray and a rainbow on sunny days
// - the strange rocks: tall rounded needles, an arch you can walk under, a boulder balanced on a stalk
// - the clearing: a meadow full of flowers, and fireflies at night
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { heightAt, lumpyGeometry, waterLevel, pathDistance, WONDERS, WATERFALL_POOL } from "./world3d";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a soft round puff, for mist and spray
function puffTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.45, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// a shaft of light: bright in the middle, fading to the sides and towards the ground
function shaftTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const x = c.getContext("2d")!;
  for (let j = 0; j < 256; j++) {
    const v = j / 255, along = Math.sin(Math.PI * Math.min(1, v * 1.4)) * (1 - v * 0.6);
    for (let i = 0; i < 64; i++) {
      const u = i / 63, across = Math.exp(-(((u - 0.5) / 0.22) ** 2));
      x.fillStyle = `rgba(255,244,214,${(across * along * 0.9).toFixed(3)})`;
      x.fillRect(i, j, 1, 1);
    }
  }
  return new THREE.CanvasTexture(c);
}
// falling water: white and pale blue streaks, soft at the sides (it tiles downwards and scrolls)
function fallTexture(seed: number) {
  const R = rng(seed);
  const c = document.createElement("canvas"); c.width = 128; c.height = 256;
  const x = c.getContext("2d")!;
  x.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 128; i++) {
    const u = i / 127, edge = smooth(0, 0.16, u) * smooth(1, 0.84, u);
    const base = 0.45 + R() * 0.35;
    for (let j = 0; j < 256; j += 4) {
      const streak = Math.sin(j * 0.05 + i * 1.7 + R() * 0.3) * 0.5 + 0.5;
      const a = edge * (base * 0.6 + streak * 0.45);
      const w = 200 + Math.round(streak * 55);
      x.fillStyle = `rgba(${w},${w + 2 > 255 ? 255 : w + 2},255,${Math.min(1, a).toFixed(3)})`;
      x.fillRect(i, j, 1, 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export type Wonders = {
  group: THREE.Group;
  solids: [number, number, number][];
  // night and sun: 0..1 from the sky; cam: the camera position
  update: (t: number, dt: number, cam: THREE.Vector3, night: number, sun: number) => void;
};

// how misty it is where you stand (0 out of the beech wood, 1 deep inside)
export function mistAt(x: number, z: number) {
  const w = WONDERS.beechFog;
  return 1 - smooth(w.r * 0.55, w.r + 30, Math.hypot(x - w.x, z - w.z));
}

export function buildWonders(): Wonders {
  const group = new THREE.Group();
  const solids: [number, number, number][] = [];
  const updates: ((t: number, dt: number, cam: THREE.Vector3, night: number, sun: number) => void)[] = [];
  const puff = puffTexture();

  /* ---------- the beech wood in the fog ---------- */
  {
    const w = WONDERS.beechFog, R = rng(11);
    const fog = new THREE.Group();
    const items: { s: THREE.Sprite; x: number; z: number; y: number; ph: number }[] = [];
    for (let i = 0; i < 110; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * w.r * 0.95;
      const x = w.x + Math.cos(a) * rr, z = w.z + Math.sin(a) * rr;
      const mat = new THREE.SpriteMaterial({ map: puff, color: "#e9eeec", transparent: true, opacity: 0.2, depthWrite: false });
      const s = new THREE.Sprite(mat);
      const size = 24 + R() * 26;
      s.scale.set(size, size * 0.42, 1);
      const y = heightAt(x, z) + 0.8 + R() * 3.2;
      s.position.set(x, y, z);
      fog.add(s);
      items.push({ s, x, z, y, ph: R() * 10 });
    }
    // shafts of light slanting through the canopy (by day)
    const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const shafts: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * w.r * 0.7;
      const x = w.x + Math.cos(a) * rr, z = w.z + Math.sin(a) * rr;
      const len = 22 + R() * 10;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.5 + R() * 3, len).translate(0, -len / 2, 0), shaftMat);
      m.position.set(x, heightAt(x, z) + len * 0.85, z);
      m.rotation.order = "YXZ";
      m.userData.lean = 0.3 + R() * 0.15;
      fog.add(m);
      shafts.push(m);
    }
    group.add(fog);
    updates.push((t, _dt, cam, night, sun) => {
      const near = Math.hypot(cam.x - w.x, cam.z - w.z) < w.r + 420;
      fog.visible = near;
      if (!near) return;
      for (const it of items) {
        it.s.position.set(it.x + Math.sin(t * 0.05 + it.ph) * 6, it.y + Math.sin(t * 0.13 + it.ph) * 0.6, it.z + Math.cos(t * 0.04 + it.ph) * 6);
        const m = it.s.material as THREE.SpriteMaterial;
        // Do not flatten the character and the nearest trees with a fog sprite in front of the lens.
        const distance = Math.hypot(cam.x-it.s.position.x,cam.z-it.s.position.z);
        m.opacity = (.13 + .15 * sun) * THREE.MathUtils.smoothstep(distance, 9, 30);
        m.color.setRGB(0.55 + 0.4 * sun, 0.58 + 0.4 * sun, 0.62 + 0.37 * sun);
      }
      shaftMat.opacity = 0.22 * sun * (1 - night);
      for (const m of shafts) { m.rotation.y = Math.atan2(cam.x - m.position.x, cam.z - m.position.z); m.rotation.z = m.userData.lean as number; }
    });
  }

  /* ---------- the waterfall ---------- */
  {
    const w = WONDERS.waterfall, [px, pz, pr] = WATERFALL_POOL;
    const lipX = w.x + w.r - 3.5;
    const topY = heightAt(w.x + w.r - 6, w.z) + 0.3;
    const waterY = waterLevel(px, pz) + 0.3;
    const drop = topY - waterY;
    // the falling sheet: leaves the lip, arcs out a little and lands in the pool
    const build = (width: number, out: number, seed: number) => {
      const segL = 36, segW = 8, pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let j = 0; j <= segL; j++) {
        const v = j / segL;
        // it shoots out from the lip and falls clear of the face (the face leans out about 10 m over the drop)
        const x = lipX + out * Math.sqrt(v) * 3 + v * 10.5, y = topY - drop * (v * v * 0.55 + v * 0.45);
        const wide = width * (1 + v * 0.35);
        for (let i = 0; i <= segW; i++) {
          const u = i / segW;
          pos.push(x + Math.sin(u * 9 + seed) * 0.15, y, w.z + (u - 0.5) * wide);
          uv.push(u, 1 - v);
        }
      }
      for (let j = 0; j < segL; j++) for (let i = 0; i < segW; i++) {
        const a = j * (segW + 1) + i;
        idx.push(a, a + segW + 1, a + 1, a + 1, a + segW + 1, a + segW + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const tex = fallTexture(seed);
      tex.repeat.set(1, Math.max(2, drop / 9));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 2;
      return { m, tex };
    };
    // the rock face behind the fall: the terrain grid can't draw a sheer face (it turns into dark steps), so a real
    // wall of wet, dark rock stands in front of it, leaning out like the face, and sinks into the ground at its sides
    {
      const H = topY - waterY + 3, SEGS = 72, ROWS = 28, half = 0.42;
      const geo = new THREE.CylinderGeometry(w.r - 2, w.r + 8, H, SEGS, ROWS, true, Math.PI / 2 - half, half * 2);
      const pa = geo.attributes.position as THREE.BufferAttribute, cols: number[] = [];
      const Rr = rng(41);
      const bumps: [number, number, number][] = Array.from({ length: 9 }, () => [Rr() * 6, Rr() * 6, 0.6 + Rr() * 1.6]);
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        const ang = Math.atan2(x, z) - Math.PI / 2, rad = Math.hypot(x, z);
        const side = Math.abs(ang) / half; // 0 in the middle, 1 at the edges
        // ledges and cracks: layered rock, strongest across, a little down the face
        let n = 0.9 * Math.sin(y * 0.55 + Math.sin(ang * 9) * 1.5) + 0.5 * Math.sin(ang * 31 + y * 0.12);
        for (const [a, b, k] of bumps) n += k * 0.35 * Math.sin(ang * (7 + a * 3) + b) * Math.sin(y * (0.08 + a * 0.02) + b);
        const out = 0.8 + n * 0.6 - Math.pow(side, 3) * 6; // the sides sink back into the hill
        const r2 = rad + out;
        pa.setXYZ(i, Math.sin(ang + Math.PI / 2) * r2, y, Math.cos(ang + Math.PI / 2) * r2);
        // wet near the fall (darker), drier and warmer towards the sides; dark streaks where water runs down
        const wet = Math.max(0, 1 - Math.abs(ang) / 0.16);
        const streak = 0.5 + 0.5 * Math.sin(ang * 140 + Math.sin(y * 0.05) * 2);
        const v = 0.36 + 0.1 * n * 0.5 - wet * 0.12 - streak * 0.04 + Rr() * 0.03;
        cols.push(v * 1.05, v * 0.98, v * 0.9);
      }
      geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const face = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }));
      face.position.set(w.x, waterY - 2 + H / 2, w.z);
      face.receiveShadow = true;
      face.userData.kind = "rock";
      group.add(face);
    }
    const sheets = [build(7, 1.8, 3), build(5.2, 2.4, 8)];
    for (const s of sheets) group.add(s.m);
    // spray rising where it lands
    const spray: { s: THREE.Sprite; t0: number; x: number; z: number }[] = [];
    const R = rng(23);
    for (let i = 0; i < 34; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: "#f4f8fa", transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false;
      group.add(s);
      spray.push({ s, t0: R() * 3, x: lipX + 14 + (R() - 0.5) * 6, z: w.z + (R() - 0.5) * 9 });
    }
    // foam on the pool
    const foam = new THREE.Mesh(new THREE.CircleGeometry(6, 32), new THREE.MeshBasicMaterial({ map: puff, color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(lipX + 14.5, waterY + 0.06, w.z);
    group.add(foam);
    // a rainbow in the spray, on sunny days (seen from the path, to the east)
    const bow = new THREE.Group();
    // Until the first visit both the spray and the rainbow have zero
    // opacity. Avoid preparing transparent draws during a distant turn.
    bow.visible = false;
    const BANDS = ["#ff3b30", "#ff9500", "#ffcc00", "#4cd964", "#34aadc", "#5856d6", "#8e44ad"];
    BANDS.forEach((c, k) => {
      const r0 = 13 - k * 0.45;
      const band = new THREE.Mesh(new THREE.RingGeometry(r0 - 0.45, r0, 64, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      // Each band is flat. Only one side can face the camera at a time.
      band.material.forceSinglePass = true;
      bow.add(band);
    });
    bow.position.set(lipX + 19, waterY - 3, w.z);
    bow.rotation.y = Math.PI / 2;
    group.add(bow);
    updates.push((t, dt, cam, _night, sun) => {
      const near = Math.hypot(cam.x - px, cam.z - pz) < 500;
      for (const s of sheets) { s.m.visible = near; s.tex.offset.y += dt * (s === sheets[0] ? 1.1 : 1.45); }
      if (!near) return;
      for (const p of spray) {
        const k = ((t + p.t0) % 3) / 3;
        p.s.position.set(p.x + k * 2.5, waterY + 0.5 + k * 7, p.z + Math.sin(p.t0 * 7) * k * 2);
        const sz = 3 + k * 7;
        p.s.scale.set(sz, sz, 1);
        p.s.visible = k > 0;
        (p.s.material as THREE.SpriteMaterial).opacity = 0.32 * Math.sin(Math.PI * k);
      }
      foam.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
      const show = Math.max(0, sun - 0.35) / 0.65;
      bow.visible = show > 0;
      for (const b of bow.children) ((b as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.16 * show;
    });
  }

  /* ---------- the strange rocks ---------- */
  {
    const w = WONDERS.rocks, R = rng(41);
    const mat = new THREE.MeshStandardMaterial({ color: "#b29b82", roughness: 0.95 });
    const placed: [number, number][] = [];
    const freeAt = (x: number, z: number, r: number) => pathDistance(x, z) > r + 3 && placed.every(([a, b]) => Math.hypot(x - a, z - b) > r + 6);
    // tall rounded needles, made of stacked lumps that get thinner towards the top
    for (let k = 0, tries = 0; k < 16 && tries < 400; tries++) {
      const a = R() * Math.PI * 2, rr = 10 + Math.sqrt(R()) * w.r * 0.85;
      const x = w.x + Math.cos(a) * rr, z = w.z + Math.sin(a) * rr, rb = 2 + R() * 1.8;
      if (!freeAt(x, z, rb)) continue;
      k++;
      placed.push([x, z]);
      const needle = new THREE.Group();
      let y = 0, r = rb, lx = 0, lz = 0;
      const n = 4 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) {
        const lump = new THREE.Mesh(lumpyGeometry(r, 0.18, 3, 1, R() * 100), mat);
        const tall = 1.5 + R() * 0.5;
        lump.scale.set(1, tall, 1);
        lump.position.set(lx, y + r * tall * 0.8, lz);
        lump.castShadow = true; lump.receiveShadow = true;
        lump.userData.kind = "rock";
        needle.add(lump);
        y += r * tall * 1.25; r *= 0.8 + R() * 0.1;
        lx += (R() - 0.5) * 0.5; lz += (R() - 0.5) * 0.5; // a slight lean, as erosion leaves them
      }
      needle.position.set(x, heightAt(x, z) - 0.6, z);
      group.add(needle);
      solids.push([x, z, rb * 0.95]);
    }
    // an arch you can walk under
    {
      const x = w.x - 22, z = w.z + 8;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-8, -1, 0), new THREE.Vector3(-7.5, 5, 0.3), new THREE.Vector3(-4.5, 9.5, 0), new THREE.Vector3(0, 11, -0.3),
        new THREE.Vector3(4.5, 9.8, 0), new THREE.Vector3(7.6, 5.5, 0.2), new THREE.Vector3(8, -1, 0),
      ]);
      const g = new THREE.TubeGeometry(curve, 80, 1.9, 18, false);
      const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { // knobbly, like the needles
        v.fromBufferAttribute(p, i);
        const n = Math.sin(v.x * 1.3 + v.y * 0.7) * 0.35 + Math.sin(v.y * 2.1 + v.z * 3) * 0.2 + Math.sin(v.x * 3.7) * 0.12;
        p.setXYZ(i, v.x + n * 0.6, v.y + n * 0.4, v.z * (1.25 + n * 0.3));
      }
      g.computeVertexNormals();
      const arch = new THREE.Mesh(g, mat);
      arch.castShadow = true; arch.receiveShadow = true; arch.userData.kind = "rock";
      arch.position.set(x, heightAt(x, z), z);
      arch.rotation.y = 0.5;
      group.add(arch);
      const c = Math.cos(0.5), sn = Math.sin(0.5);
      for (const fx of [-8, 8]) solids.push([x + fx * c, z - fx * sn, 2.4]);
    }
    // a big boulder balanced on a thin stalk
    {
      const x = w.x + 18, z = w.z - 20;
      const stalk = new THREE.Mesh(lumpyGeometry(1.1, 0.2, 3, 1, 7), mat);
      stalk.scale.set(1, 3.2, 1);
      stalk.position.set(x, heightAt(x, z) + 2.6, z);
      const boulder = new THREE.Mesh(lumpyGeometry(4.2, 0.22, 4, 0.7, 19), mat);
      boulder.position.set(x + 0.6, heightAt(x, z) + 8.2, z);
      boulder.rotation.z = 0.12;
      for (const o of [stalk, boulder]) { o.castShadow = true; o.receiveShadow = true; o.userData.kind = "rock"; group.add(o); }
      solids.push([x, z, 1.4]);
    }
  }

  /* ---------- the clearing: flowers, and fireflies at night ---------- */
  {
    const w = WONDERS.clearing, R = rng(57);
    const N = 20000;
    const stemGeo = new THREE.CylinderGeometry(0.006, 0.009, 0.26, 3).translate(0, 0.13, 0);
    // a flower head: five rounded petals opening upwards like a cup, around a small heart (few triangles: there are thousands)
    const petalShape = new THREE.Shape();
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2, r = 0.045 + 0.04 * Math.abs(Math.cos(a * 2.5));
      if (k === 0) petalShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else petalShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const head = new THREE.ShapeGeometry(petalShape, 1).rotateX(-Math.PI / 2);
    { const p = head.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, Math.hypot(p.getX(i), p.getZ(i)) * 0.45); }
    head.translate(0, 0.26, 0);
    const petals = mergeGeometries([head.toNonIndexed(), new THREE.SphereGeometry(0.02, 5, 3).translate(0, 0.275, 0).toNonIndexed()])!;
    petals.computeVertexNormals();
    const stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshStandardMaterial({ color: "#7aa14e", roughness: 0.9 }), N);
    const heads = new THREE.InstancedMesh(petals, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, side: THREE.DoubleSide }), N);
    const COLORS = ["#f7f4ec", "#f7f4ec", "#f2c94c", "#e8b830", "#a58ad8", "#c9473b", "#f2a6c0", "#f7f4ec"].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let i = 0; i < N * 3 && n < N; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (w.r + 8);
      const x = w.x + Math.cos(a) * rr, z = w.z + Math.sin(a) * rr;
      if (pathDistance(x, z) < 2) continue;
      // patches: each colour grows in drifts, as in a real meadow
      const patch = Math.floor((Math.sin(x * 0.11) + Math.cos(z * 0.13) + 2) * 2) % COLORS.length;
      const col = R() < 0.75 ? COLORS[patch]! : COLORS[Math.floor(R() * COLORS.length)]!;
      const sc = 0.7 + R() * 0.8;
      m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.02, z), q.setFromAxisAngle(up, R() * 6.28), s.set(sc, sc * (0.8 + R() * 0.6), sc));
      stems.setMatrixAt(n, m); heads.setMatrixAt(n, m); heads.setColorAt(n, col);
      n++;
    }
    stems.count = heads.count = n;
    heads.receiveShadow = stems.receiveShadow = true;
    const meadow = new THREE.Group();
    meadow.add(stems, heads);
    group.add(meadow);
    // fireflies: little lights that drift and blink, only at night
    const F = 520, fpos = new Float32Array(F * 3), fph = new Float32Array(F);
    for (let i = 0; i < F; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (w.r + 12);
      const x = w.x + Math.cos(a) * rr, z = w.z + Math.sin(a) * rr;
      fpos.set([x, heightAt(x, z) + 0.3 + R() * 2, z], i * 3);
      fph[i] = R() * 100;
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
    fg.setAttribute("phase", new THREE.BufferAttribute(fph, 1));
    const fmat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      vertexShader: `
        attribute float phase; uniform float uTime; varying float vBlink;
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.31 + phase) * 1.6, sin(uTime * 0.47 + phase * 1.3) * 0.5, cos(uTime * 0.27 + phase * 0.7) * 1.6);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float b = 0.5 + 0.5 * sin(uTime * (1.4 + fract(phase) * 1.2) + phase * 3.0);
          vBlink = 0.2 + 0.8 * b * b;
          gl_PointSize = clamp(700.0 / -mv.z, 4.0, 40.0);
        }`,
      fragmentShader: `
        uniform float uOpacity; varying float vBlink;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = exp(-d * d * 28.0), halo = exp(-d * d * 4.0) * 0.45;
          float glow = core + halo;
          gl_FragColor = vec4(vec3(0.9, 1.0, 0.5) * glow * 1.6, min(1.0, glow) * vBlink * uOpacity);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const flies = new THREE.Points(fg, fmat);
    flies.frustumCulled = false;
    group.add(flies);
    updates.push((t, _dt, cam, night) => {
      const d = Math.hypot(cam.x - w.x, cam.z - w.z);
      meadow.visible = d < 260;
      flies.visible = night > 0.2 && d < 300;
      fmat.uniforms.uTime!.value = t;
      fmat.uniforms.uOpacity!.value = Math.min(1, (night - 0.2) / 0.5);
    });
  }

  // see-through things (spray, foam, falling water, mist, light shafts, the rainbow, fireflies) must stay out of the
  // ambient-occlusion pass, or it draws them as dark blocks
  group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && m.transparent) o.userData.noAO = true; });
  return { group, solids, update: (t, dt, cam, night, sun) => { for (const u of updates) u(t, dt, cam, night, sun); } };
}
