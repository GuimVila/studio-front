// the four wonders, out in the new land: places made only to be beautiful (owner, 17-12-2026)
// - the beech wood in the fog: mist drifting between the trunks and shafts of light
// - the waterfall: a table mountain, water falling into a pool, spray and a rainbow on sunny days
// - the strange rocks: a granite pass below a wedged slab and a rocking stone
// - the clearing: a meadow full of flowers, and fireflies at night
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeSnowWell } from "./snowWell";
import { makeCamp } from "./charcoalCamp";
import { windTerrace } from "./windTerrace";
import { makeMill, mill } from "./riverMill";
import { mistBow } from "./mistBow";
import { cragMartins } from "./cragMartins";
import { fracture, makeTors } from "./granite";
import { makeKeep } from "./lookouts";
import { waterSurfaceAt, surfaceHeight, heightAt, waterLevel, pathDistance, WONDERS, WATERFALL_POOL, waterfallLip } from "./world3d";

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
  const pixels = x.createImageData(c.width, c.height);
  // All variation along the flow is periodic. Bend neighbouring strands
  // together and break up the foam so no strand reaches from lip to pool.
  for (let j = 0; j < c.height; j++) {
    const t = j * Math.PI / 128;
    for (let i = 0; i < c.width; i++) {
      const flow = i + 2.8*Math.sin(t+i*.092+seed) + 1.2*Math.sin(3*t-i*.24);
      const u = flow / 127;
      const edge = smooth(0, .15, u) * smooth(1, .84, u);
      const plume = .5 + .5*Math.sin(.173*flow + 2*t + seed + .7*Math.sin(t*5-i*.1));
      const thread = .5 + .5*Math.sin(.71*flow - t + .8*Math.cos(4*t+i*.32));
      const froth = .5 + .5*Math.cos(t*9 + .32*i + 1.25*Math.sin(5*t-i*.17));
      const foam = Math.min(1,.43*plume+.32*thread+.19*froth+.16*R());
      const k = (j*c.width+i)*4;
      pixels.data[k] = 106 + 149*foam;
      pixels.data[k+1] = 148 + 107*foam;
      pixels.data[k+2] = 165 + 90*foam;
      pixels.data[k+3] = 255*edge*(.055+.84*foam*foam);
    }
  }
  x.putImageData(pixels,0,0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function waterfallSheets(texture: (seed: number) => THREE.Texture = fallTexture) {
  // Draw the broad sheet last. It carries the depth of the water through
  // the lip for contact shading, without hiding the two inner strands.
  const build = (width: number, out: number, seed: number, outer = false) => {
    const tex = texture(seed);
    const m = new THREE.Mesh(waterfallSheet(width, out, seed), new THREE.MeshBasicMaterial({
      map: tex, vertexColors: true, transparent: true, depthWrite: outer, side: THREE.DoubleSide,
    }));
    m.material.forceSinglePass = true;
    m.renderOrder = outer ? 3 : 2;
    return { m, tex };
  };
  return [build(5.4, 2.15, 3, true), build(3.9, 2.32, 8), build(2.4, 1.94, 12)];
}

function waterfallSheet(width: number, out: number, seed: number) {
  const { x: lipX, y: topY, z: centre, width: span, across } = waterfallLip;
  const w = WONDERS.waterfall, [px, pz] = WATERFALL_POOL;
  const drop = topY - (waterLevel(px, pz) + .3);
  const segL = 36, segW = 16, pos: number[] = [], colors: number[] = [], uv: number[] = [], idx: number[] = [];
  // A transparent first row follows the stream upstream. Fade the
  // foam in over the last metre instead of starting with a hard seam.
  for (let j = -1; j <= segL; j++) {
    const v = Math.max(0, j) / segL;
    // it shoots out from the lip and falls clear of the face (the face leans out about 10 m over the drop)
    const x = lipX + (out + 14.5) * v, y = topY - drop * v * v;
    const leaving = smooth(0, .29, v);
    const wide = THREE.MathUtils.lerp((span + 1.75) * width / 5.4,
      width * (1 + v * .22 + .06 * Math.sin(v * 17 + seed)), leaving);
    for (let i = 0; i <= segW; i++) {
      const u = i / segW, offset = (u - .5) * wide;
      const z = THREE.MathUtils.lerp(centre, w.z, leaving) + offset;
      // Match the diagonal end of the water strip exactly. Starting the
      // arc upstream lets its first triangle dive under the river before
      // the edge. Only the transparent lead-in should overlap the water.
      const skew = (1-leaving) * (z-w.z)*across;
      const fold = .27*Math.sin(u*9 + seed) + v*(.24*Math.sin(u*19 + v*12) + .38*Math.sin(v*18 + seed));
      const overlap = j < 0 ? 1 + .21*Math.sin(u*19 + seed) : 0;
      // Taper to the grade of the incoming stream. A raised leading
      // edge would cast a thin contact shadow even at zero opacity.
      pos.push(x + skew + leaving*fold - overlap, y + .003*(1-leaving) + .04*overlap,
        z + v*(.58*Math.cos(seed + v*9) + .14*Math.sin(u*21 + seed)));
      const foam = smooth(0, .17 + .045*Math.sin(u*19 + seed), v);
      colors.push(.45+.55*foam, .62+.38*foam, .67+.33*foam, j < 0 ? 0 : 1);
      uv.push(u, 1 - v + overlap / (out + 14.5));
    }
  }
  for (let j = 0; j <= segL; j++) for (let i = 0; i < segW; i++) {
    const a = j * (segW + 1) + i;
    idx.push(a, a + segW + 1, a + 1, a + 1, a + segW + 1, a + segW + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(idx);
  return g;
}

export type Wonders = {
  group: THREE.Group;
  puff: THREE.Texture;
  camp: ReturnType<typeof makeCamp>;
  hillfort: ReturnType<typeof makeKeep>;
  solids: [number, number, number, number?][];
  // night and sun: 0..1 from the sky; cam: the camera position
  update: (t: number, dt: number, cam: THREE.Vector3, night: number, sun: number, dir: THREE.Vector3) => void;
};

// how misty it is where you stand (0 out of the beech wood, 1 deep inside)
export function mistAt(x: number, z: number) {
  const w = WONDERS.beechFog;
  return 1 - smooth(w.r * 0.55, w.r + 30, Math.hypot(x - w.x, z - w.z));
}

export function buildWonders(player: {x:number; y:number; z:number}): Wonders {
  const group = new THREE.Group();
  const solids: Wonders["solids"] = [];
  const updates: Wonders["update"][] = [];
  const puff = puffTexture();
  const well=makeSnowWell(puff);
  group.add(well.root);
  solids.push(...well.solids);
  updates.push((t,_dt,cam,night)=>well.update(t,cam.x,cam.z,night));
  const camp=makeCamp(puff);
  group.add(camp.root);
  solids.push(...camp.solids);
  updates.push((t,_dt,cam,night)=>camp.update(t,cam.x,cam.z,night));
  const sawmill=makeMill(waterSurfaceAt(mill.x,mill.riverZ)!,surfaceHeight,puff);
  group.add(sawmill.root);
  solids.push(...sawmill.solids);
  updates.push((_t,dt,cam,night)=>sawmill.update(dt,cam.x,cam.z,night));
  const hillfort = makeKeep(surfaceHeight);
  group.add(hillfort.root);
  solids.push(...hillfort.solids);
  updates.push(()=>hillfort.update(player.x,player.z));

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
    const w = WONDERS.waterfall, [px, pz] = WATERFALL_POOL;
    const { x: lipX, y: topY } = waterfallLip;
    const waterY = waterLevel(px, pz) + 0.3;
    const drop = topY - waterY;
    const sheets = waterfallSheets();
    for (const { m, tex } of sheets) {
      tex.repeat.set(1, Math.max(2, drop / 9));
      group.add(m);
    }
    const spray=mistBow(lipX+16.9,waterY,w.z,puff);
    group.add(spray.mesh);
    // foam on the pool
    const foam = new THREE.Mesh(new THREE.CircleGeometry(6, 32), new THREE.MeshBasicMaterial({ map: puff, color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(lipX + 14.5, waterY + 0.06, w.z);
    group.add(foam);
    updates.push((t,dt,cam,night,sun,dir)=>{
      const distance = Math.hypot(cam.x-px,cam.z-pz);
      const near=distance<500;
      // Use the time along a ballistic arc (v in build), so the streaks
      // accelerate as they fall. Keep their repeat period continuous.
      const duration=Math.sqrt(2*drop/9.81);
      for(const {m,tex} of sheets) {
        m.visible=near;
        m.material.color.setScalar(.105+.895*(1-night));
        if(near) tex.offset.y=(tex.offset.y+dt*tex.repeat.y/duration)%1;
      }
      foam.visible=near;
      spray.mesh.visible=near;
      if(!near) return;
      spray.update(t,night,sun,dir);
      foam.material.color.setScalar(.08+.92*(1-night));
      foam.scale.setScalar(1+Math.sin(t*3)*.06);
    });
  }

  const terrace=windTerrace();
  group.add(terrace.root);
  solids.push(...terrace.solids);
  updates.push((t,dt)=>terrace.update(t,dt,player));

  const tors=makeTors(surfaceHeight);
  group.add(tors.root);
  solids.push(...tors.solids);
  const martins=cragMartins((u,v)=>surfaceHeight(...fracture.point(u,v))-tors.root.position.y);
  tors.root.add(martins.mesh);
  updates.push((t,_dt,cam,night)=>martins.update(t,
    (cam.x-tors.root.position.x)**2+(cam.z-tors.root.position.z)**2<135**2,night));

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
  return { group, camp, hillfort, puff, solids, update: (t, dt, cam, night, sun, dir) => { for (const u of updates) u(t, dt, cam, night, sun, dir); } };
}
