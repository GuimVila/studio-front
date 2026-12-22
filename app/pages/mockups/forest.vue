<template>
  <div class="mock">
    <canvas ref="canvasEl" class="mock__canvas" />
    <div v-if="!entered" class="mock__gate">
      <p class="mock__title">Maqueta de gràfics: bosc amb riu</p>
      <p v-if="loading" class="mock__sub">{{ loading }}</p>
      <button v-else type="button" class="mock__btn" @click="enter">Entra</button>
      <p class="mock__sub">W A S D per caminar · Maj per córrer · arrossega per mirar · roda per acostar</p>
    </div>
  </div>
</template>

<script setup lang="ts">
// Graphics mockup (not part of the site): a closed piece of forest with a river, to try the light,
// the layered plants and the water before touching the game.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { buildCharacter } from "~/lib/game/world3d";

definePageMeta({ layout: false });
useHead({ title: "Maqueta: bosc amb riu", meta: [{ name: "robots", content: "noindex" }] });

const canvasEl = ref<HTMLCanvasElement | null>(null);
const entered = ref(false);
const loading = ref("Fent créixer el bosc…");
let stop = () => {};
let startSound = () => {};
function enter() { entered.value = true; startSound(); }

/* ---------- noise ---------- */
const hash2 = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s / (1 - Math.pow(0.5, o)); }
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------- the land ---------- */
const WATER = -0.42;
const riverX = (z: number) => 7 * Math.sin(z * 0.05) + 3.5 * Math.sin(z * 0.115 + 1);
const riverDist = (x: number, z: number) => Math.abs(x - riverX(z));
function heightAt(x: number, z: number) {
  const d = riverDist(x, z);
  let h = (fbm(x * 0.03 + 5, z * 0.03, 3) - 0.5) * 3.2 * sm(4, 30, d) + sm(10, 70, d) * 2.2;
  h += (fbm(x * 0.2, z * 0.2, 3) - 0.5) * 0.35 * sm(2.5, 8, d);
  h -= 1.25 * (1 - sm(1.2, 4.6, d)); // the bed
  h += 0.28 * sm(3.2, 4.6, d) * (1 - sm(4.6, 9, d)); // a soft bank
  return h;
}

onMounted(async () => {
  const canvas = canvasEl.value!;
  const LOW = new URLSearchParams(location.search).get("q") === "low";
  const OFF = new Set((new URLSearchParams(location.search).get("off") || "").split(","));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(LOW ? 1 : 1.25, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.2, 400);

  /* ---------- light: a low sun ahead, warm haze ---------- */
  const sunDir = new THREE.Vector3(0.42, 0.6, -0.8).normalize();
  const HAZE = new THREE.Color(0.86, 0.8, 0.6);
  scene.fog = new THREE.FogExp2(new THREE.Color(0.3, 0.33, 0.17), 0.017);
  const sun = new THREE.DirectionalLight("#ffdca8", 7.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LOW ? 2048 : 4096, LOW ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 300 });
  sun.shadow.intensity = 0.88;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target, new THREE.HemisphereLight("#c9d2a8", "#4a4024", 0.95));
  sun.position.copy(sunDir).multiplyScalar(140);
  const U = { uTime: { value: 0 }, uSunDir: { value: sunDir }, uSunView: { value: new THREE.Vector3() } };

  // sky: pale and very bright towards the sun, so the gaps between the leaves burn out
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: "varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uSunDir;
      void main(){ vec3 d=normalize(vDir); float s=max(dot(d,uSunDir),0.);
        vec3 hor=mix(vec3(.3,.33,.17)*1.15, vec3(.80,.74,.56)*1.1, pow(s,2.)); vec3 c=mix(hor, mix(vec3(.3,.36,.3), vec3(.36,.52,.80)*.9, pow(s,1.5)), smoothstep(0.05,.7,d.y));
        c+=vec3(1.,.86,.6)*(pow(s,6.)*2.2+pow(s,40.)*6.+pow(s,600.)*60.);
        gl_FragColor=vec4(c,1.); }`,
  })));

  /* ---------- textures the game already has ---------- */
  const loader = new THREE.TextureLoader();
  const tex = (name: string, srgb = true) => { const t = loader.load(`/game/textures/${name}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const T = { litter: tex("leafLitter"), litterN: tex("leafLitter_normal", false), grass: tex("grass"), bed: tex("riverbed"), bedN: tex("riverbed_normal", false), rock: tex("rock"), rockN: tex("rock_normal", false), waterN: tex("water_normal", false) };

  const groundUniforms = { uOcc: { value: null as THREE.Texture | null } };
  /* ---------- ground ---------- */
  {
    const N = LOW ? 160 : 260, SIZE = 190;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2);
    const p = geo.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: T.litter, normalMap: T.litterN, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uGrass: { value: T.grass }, uBed: { value: T.bed }, uOcc: groundUniforms.uOcc });
      sh.vertexShader = "varying vec3 vWP;\n" + sh.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n vMapUv = position.xz * 0.22; vNormalMapUv = position.xz * 0.22;").replace("#include <project_vertex>", "#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = `varying vec3 vWP; uniform sampler2D uGrass, uBed, uOcc;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
        float riverX(float z){ return 7.*sin(z*.05)+3.5*sin(z*.115+1.); }\n` + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
        { vec2 p=vWP.xz; float d=abs(p.x-riverX(p.y)); float n=vn(p*.35)*.6+vn(p*1.3)*.4;
          vec3 grass=texture2D(uGrass, p*.31).rgb*vec3(.62,.8,.42);
          vec3 soil=diffuseColor.rgb*vec3(.80,.68,.52);
          vec3 c=mix(soil, grass, smoothstep(.42,.62, n+.25*vn(p*.08)));
          vec3 bed=texture2D(uBed, p*.4).rgb*vec3(.78,.7,.55);
          c=mix(bed, c, smoothstep(3.3,5.2, d+n*1.2));
          c*=mix(.42,1., smoothstep(${(WATER - 0.02).toFixed(2)}, ${(WATER + 0.3).toFixed(2)}, vWP.y));   // wet near the water
          c*=texture2D(uOcc, p/190.+.5).r;
          diffuseColor.rgb=c; }`);
    };
    const ground = new THREE.Mesh(geo, mat); ground.receiveShadow = true; scene.add(ground);
  }

  /* ---------- plants light: leaves glow when the sun is behind them ---------- */
  function leafLight(mat: THREE.Material, amount = 1) {
    const before = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      before?.call(mat, sh, r);
      // the library's wind shader forgets that each copy has its own place
      sh.vertexShader = sh.vertexShader.replace("mvPosition = modelViewMatrix * mvPosition;", "#ifdef USE_INSTANCING\n mvPosition = instanceMatrix * mvPosition;\n#endif\n mvPosition = modelViewMatrix * mvPosition;");
      sh.uniforms.uSunView = U.uSunView;
      sh.fragmentShader = "uniform vec3 uSunView;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", `
        { float nearCam=length(vViewPosition); if (nearCam < 1.9 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) > (nearCam-.7)/1.2) discard;
          vec3 V=normalize(vViewPosition); float through=pow(max(dot(-V, uSunView),0.), 2.5);
          outgoingLight += diffuseColor.rgb*vec3(1.9,1.5,.4)*through*${(1.3 * amount).toFixed(2)}; }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => "leaf" + amount;
    mat.needsUpdate = true;
  }

  /* ---------- trees and bushes from the library the game already uses ---------- */
  const { Tree } = await import("@dgreenheck/ez-tree");
  type Model = { t: InstanceType<typeof Tree>; height: number; scale: number };
  const models: Model[] = [];
  const makeTree = (preset: string, seedN: number, height: number, tweak?: (o: any) => void) => {
    const t = new Tree(); t.loadPreset(preset); const o = t.options as any; o.seed = seedN; tweak?.(o); t.generate();
    t.branchesMesh.geometry.computeBoundingBox(); const bb = t.branchesMesh.geometry.boundingBox!;
    const m = { t, height, scale: height / Math.max(1, bb.max.y - bb.min.y) };
    for (const mesh of [t.branchesMesh, t.leavesMesh]) { const mm = mesh.material as THREE.MeshPhongMaterial; mm.shadowSide = THREE.DoubleSide; }
    leafLight(t.leavesMesh.material as THREE.Material);
    console.log("tree", preset, "tris", Math.round((t.branchesMesh.geometry.index?.count || 0) / 3), Math.round((t.leavesMesh.geometry.index?.count || 0) / 3));
    models.push(m); return m;
  };
  const dense = (k: number, tint: number, leaf?: string) => (o: any) => {
    o.leaves.count = Math.round(o.leaves.count * k); o.leaves.tint = tint; o.leaves.size *= 1.25; o.leaves.alphaTest = 0.2; if (leaf) { o.leaves.type = leaf; o.leaves.billboard = "single"; }
    for (const i of [0, 1, 2, 3]) { if (o.branch.sections?.[i]) o.branch.sections[i] = Math.max(3, Math.round(o.branch.sections[i] * 0.6)); if (o.branch.segments?.[i]) o.branch.segments[i] = Math.max(3, Math.round(o.branch.segments[i] * 0.6)); }
  };
  const big = [makeTree("Oak Large", 4211, 22, dense(1, 0x86a04c)), makeTree("Ash Large", 97, 26, dense(1, 0x94ad55)), makeTree("Oak Medium", 733, 15, dense(1, 0x7d9a46)), makeTree("Aspen Large", 318, 25, dense(1, 0xa3b860))];
  const bushes = [makeTree("Bush 1", 5, 1.7, dense(1.4, 0x6f8f3e, "ash")), makeTree("Bush 2", 9, 2.3, dense(1.6, 0x88a84e, "ash")), makeTree("Bush 3", 21, 1.3, dense(1.4, 0x7a9a48, "ash"))];
  loading.value = "Plantant…";
  await new Promise((r) => setTimeout(r, 20));

  const small = new THREE.Group(); scene.add(small); // ferns, grass and flowers: too small to matter in the mirror
  const spots: { x: number; z: number; r: number }[] = [];
  const place = (list: Model[], count: number, rMin: number, rMax: number, dRiver: number, gap: number, shadow: boolean) => {
    const per: THREE.Matrix4[][] = list.map(() => []);
    let tries = 0;
    for (let n = 0; n < count && tries < count * 40; tries++) {
      const a = rnd() * 6.2832, r = rMin + Math.sqrt(rnd()) * (rMax - rMin), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (shadow && gap > 3 && r < 60 && fbm(x * 0.045 + 3, z * 0.045 + 7, 2) > 0.56) continue; // a glade
      if (riverDist(x, z) < dRiver || spots.some((s) => Math.hypot(s.x - x, s.z - z) < Math.max(gap, s.r))) continue;
      const k = Math.floor(rnd() * list.length), m = list[k]!, s = m.scale * (0.8 + rnd() * 0.45);
      per[k]!.push(new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.1, rnd() * 6.28, (rnd() - 0.5) * 0.1)), new THREE.Vector3(s, s * (0.9 + rnd() * 0.25), s)));
      spots.push({ x, z, r: gap }); n++;
    }
    list.forEach((m, k) => {
      const items = per[k]!; if (!items.length) return;
      for (const src of [m.t.branchesMesh, m.t.leavesMesh]) {
        const im = new THREE.InstancedMesh(src.geometry, src.material, items.length);
        items.forEach((mx, i) => im.setMatrixAt(i, mx));
        im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
      }
    });
  };
  place(big, LOW ? 80 : 150, 3, 78, 4.6, 3.7, true);
  const trunkSpots = spots.slice();
  spots.length = 0;
  place(bushes, LOW ? 100 : 230, 2, 46, 3.7, 1.4, true);

  const occ = (() => { const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, 1024, 1024);
    const px = (v: number) => (v / 190 + 0.5) * 1024;
    const dot = (x: number, z: number, rr: number, a: number) => { const gr = g.createRadialGradient(px(x), px(z), 0, px(x), px(z), (rr / 190) * 1024); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.beginPath(); g.arc(px(x), px(z), (rr / 190) * 1024, 0, 7); g.fill(); };
    for (const s of trunkSpots) dot(s.x, s.z, 2.6, 0.75);
    for (const s of spots) dot(s.x, s.z, 1.7, 0.6);
    const tx = new THREE.CanvasTexture(c); tx.flipY = false; return tx; })();
  groundUniforms.uOcc.value = occ;

  /* ---------- ferns: fronds drawn once, then many plants ---------- */
  {
    const c = document.createElement("canvas"); c.width = 128; c.height = 512; const g = c.getContext("2d")!;
    g.translate(64, 500);
    for (let i = 0; i < 46; i++) {
      const t = i / 46, y = -t * 480, len = 58 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)) * (1 - t * 0.35) + 3;
      for (const s of [-1, 1]) { g.fillStyle = `hsl(${88 + rnd() * 18}, ${38 + rnd() * 14}%, ${21 + t * 13 + rnd() * 6}%)`; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * len * 0.55, y - 13, s * len, y - 4); g.quadraticCurveTo(s * len * 0.5, y + 3, 0, y + 5); g.fill(); }
    }
    g.fillStyle = "#5a6b2a"; g.fillRect(-1.3, -480, 2.6, 480);
    const ft = new THREE.CanvasTexture(c); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
    const FRONDS = 9, SEG = 5;
    for (let f = 0; f < FRONDS; f++) {
      const ang = (f / FRONDS) * 6.2832 + rnd() * 0.4, L = 0.85 + rnd() * 0.35, W = 0.19, droop = 0.6 + rnd() * 0.5, base = pos.length / 3;
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG, out = L * (t * 0.95), up = L * (0.75 * Math.sin(t * 1.9) - droop * t * t * 0.55);
        for (const s of [-1, 1]) { const x = Math.cos(ang) * out - Math.sin(ang) * s * W, z = Math.sin(ang) * out + Math.cos(ang) * s * W; pos.push(x, up + 0.02, z); uv.push(s * 0.5 + 0.5, t); nor.push(Math.cos(ang) * 0.35, 1, Math.sin(ang) * 0.35); }
      }
      for (let i = 0; i < SEG; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
    const mat = new THREE.MeshPhongMaterial({ map: ft, alphaTest: 0.45, side: THREE.DoubleSide, shininess: 8, specular: 0x222211 });
    leafLight(mat, 0.5);
    const COUNT = LOW ? 400 : 1000, im = new THREE.InstancedMesh(geo, mat, COUNT); let n = 0;
    for (let tries = 0; n < COUNT && tries < COUNT * 30; tries++) {
      const a = rnd() * 6.2832, r = 1.5 + Math.sqrt(rnd()) * 50, x = Math.cos(a) * r, z = Math.sin(a) * r, d = riverDist(x, z);
      if (d < 3.7 || (fbm(x * 0.08, z * 0.08, 2) < 0.45 && d > 9 && rnd() > 0.15)) continue;
      const s = 0.7 + rnd() * 0.9;
      im.setMatrixAt(n++, new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0)), new THREE.Vector3(s, s, s)));
    }
    im.count = n; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; small.add(im);
  }

  /* ---------- grass and small flowers where some light reaches the ground ---------- */
  {
    const COUNT = LOW ? 40000 : 150000;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3));
    geo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    const off = new Float32Array(COUNT * 3), par = new Float32Array(COUNT * 4); let n = 0;
    for (let tries = 0; n < COUNT && tries < COUNT * 20; tries++) {
      const a = rnd() * 6.2832, r = Math.pow(rnd(), 0.7) * 36, x = Math.cos(a) * r, z = Math.sin(a) * r, d = riverDist(x, z);
      if (d < 3.5) continue;
      const patch = fbm(x * 0.11 + 9, z * 0.11, 3);
      if (patch < 0.5 - sm(9, 4, d) * 0.2) continue;
      off.set([x, heightAt(x, z) - 0.02, z], n * 3);
      par.set([rnd() * 6.2832, 0.14 + rnd() * rnd() * 0.4, 0.03 + rnd() * 0.025, rnd()], n * 4); n++;
    }
    geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(off, 3)); geo.setAttribute("aParam", new THREE.InstancedBufferAttribute(par, 4)); geo.instanceCount = n;
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime;
      sh.vertexShader = "attribute vec3 aOffset; attribute vec4 aParam; uniform float uTime; varying float vT; varying float vR;\n" + sh.vertexShader.replace("#include <begin_vertex>", `
        float t=position.y; vec2 dv=vec2(cos(aParam.x), sin(aParam.x));
        float wind=sin(uTime*1.4+aOffset.x*.5+aOffset.z*.37)*.6+sin(uTime*.5+aOffset.x*.07)*.7;
        float bend=((aParam.w-.5)*.7+wind*.16)*t*t*aParam.y;
        vec3 transformed=vec3(dv.x*position.x*aParam.z, t*aParam.y, dv.y*position.x*aParam.z);
        transformed.xz+=vec2(-dv.y, dv.x)*bend; transformed.y-=bend*bend*.4; transformed+=aOffset; vT=t; vR=aParam.w;`);
      sh.fragmentShader = "varying float vT; varying float vR;\n" + sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal=normalize((viewMatrix*vec4(.1,1.,.05,0.)).xyz);").replace("#include <color_fragment>", `
        vec3 g0=mix(vec3(.035,.07,.012), vec3(.06,.10,.016), vR); vec3 g1=mix(vec3(.12,.22,.035), vec3(.2,.26,.05), vR);
        diffuseColor.rgb=mix(g0, g1, vT);`);
    };
    const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false; small.add(mesh);
    // small flowers
    const fg = new THREE.BufferGeometry(); const fp: number[] = [], fc: number[] = [];
    for (let i = 0; i < 900; i++) { const a = rnd() * 6.2832, r = Math.sqrt(rnd()) * 40, x = Math.cos(a) * r, z = Math.sin(a) * r; if (riverDist(x, z) < 3.8 || fbm(x * 0.15 + 2, z * 0.15, 2) < 0.56) continue; fp.push(x, heightAt(x, z) + 0.14 + rnd() * 0.2, z); const c = new THREE.Color().setHSL(rnd() < 0.7 ? 0.78 + rnd() * 0.06 : 0.14, 0.55, 0.62); fc.push(c.r, c.g, c.b); }
    fg.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3));
    small.add(new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.075, vertexColors: true, sizeAttenuation: true })));
  }

  /* ---------- rocks with moss, on the banks and in the water ---------- */
  {
    let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 4); geo.deleteAttribute("normal"); geo.deleteAttribute("uv"); geo = mergeVertices(geo); // shared corners: smooth, not faceted
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position!.count * 2), 2)); const p = geo.attributes.position!, uvs = geo.attributes.uv!;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); const d = v.clone().normalize(); const k = 0.72 + fbm(d.x * 1.3 + 5, d.y * 1.3 + d.z * 1.4, 4) * 0.62; v.copy(d).multiplyScalar(k); v.y *= 0.6; p.setXYZ(i, v.x, v.y, v.z); uvs.setXY(i, d.x * 0.8 + d.z * 0.3, d.y * 0.8 + d.z * 0.5); }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: T.rock, normalMap: T.rockN, roughness: 0.92, color: 0xb9b5a8 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = "varying vec3 vWN; varying vec3 vWP2;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vWP2 = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;");
      sh.fragmentShader = "varying vec3 vWN; varying vec3 vWP2;\n float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } float rn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),u.x), mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),u.x), u.y); }\n" + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
        { float moss=smoothstep(.55,.95, vWN.y+rn(vWP2.xz*2.2)*.5-.25); diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.12,.2,.04)*(.7+.6*rn(vWP2.xz*9.)), moss*.85);
          diffuseColor.rgb*=mix(.6,1., smoothstep(${(WATER - 0.05).toFixed(2)}, ${(WATER + 0.25).toFixed(2)}, vWP2.y)); }`);
    };
    const COUNT = 170, im = new THREE.InstancedMesh(geo, mat, COUNT);
    for (let i = 0; i < COUNT; i++) {
      const z = (rnd() - 0.5) * 150, side = rnd() < 0.5 ? -1 : 1, x = riverX(z) + side * (rnd() < 0.3 ? rnd() * 2.6 : 3 + Math.pow(rnd(), 2) * 14), s = 0.22 + Math.pow(rnd(), 2.6) * 1.5;
      im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - s * 0.1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 0.6, rnd() * 6.28, rnd() * 0.6)), new THREE.Vector3(s * (0.8 + rnd() * 0.7), s, s * (0.8 + rnd() * 0.7))));
    }
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }

  /* ---------- the river: the whole scene mirrored, the bed showing through, rings where you wade ---------- */
  const ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0));
  let rippleIdx = 0;
  const water = new Reflector(new THREE.PlaneGeometry(60, 190), {
    textureWidth: LOW ? 512 : 1024, textureHeight: LOW ? 512 : 1024, clipBias: 0.02,
    shader: {
      name: "ForestWater",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: U.uTime, uSunDir: U.uSunDir, uNormal: { value: T.waterN }, uBed: { value: T.bed }, uRipples: { value: ripples }, uHaze: { value: HAZE } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUvR; varying vec3 vWP;
        void main(){ vUvR=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D tDiffuse, uNormal, uBed; uniform float uTime; uniform vec3 uSunDir, uHaze; uniform vec4 uRipples[8]; varying vec4 vUvR; varying vec3 vWP;
        float riverX(float z){ return 7.*sin(z*.05)+3.5*sin(z*.115+1.); }
        void main(){ vec2 p=vWP.xz; float d=abs(p.x-riverX(p.y));
          float depth=1.25*(1.-smoothstep(1.2,4.6,d))-.42+.28*0.;
          vec2 flow=vec2(0., uTime*.05);
          vec3 n1=texture2D(uNormal, p*.11+flow).xyz*2.-1., n2=texture2D(uNormal, p*.27-flow*1.7+.4).xyz*2.-1.;
          vec2 slope=(n1.xy*.6+n2.xy*.4)*.1;
          for(int i=0;i<8;i++){ vec4 r=uRipples[i]; float age=uTime-r.z; if(age<0.||age>4.) continue; vec2 dv=p-r.xy; float dist=length(dv)+1e-3;
            float ring=sin((dist-age*1.5)*9.)*exp(-pow((dist-age*1.5)*1.3,2.))*(1.-age/4.)*r.w; slope+=dv/dist*ring*.5; }
          vec3 nrm=normalize(vec3(slope.x, 1., slope.y));
          vec3 V=normalize(cameraPosition-vWP); float fres=.04+.96*pow(1.-max(dot(V,nrm),0.),5.);
          vec3 refl=min(texture2D(tDiffuse, (vUvR.xy+slope*vUvR.w*.9)/vUvR.w).rgb, vec3(1.6));
          vec3 bed=texture2D(uBed, p*.4+slope*.6).rgb*vec3(.78,.7,.55);
          vec3 tint=mix(vec3(.30,.26,.10), vec3(.035,.045,.02), smoothstep(0.,.9,depth));   // tannin: amber shallows, dark deep water
          vec3 body=mix(bed*tint*2.4, tint*.6, smoothstep(0.,.8,depth));
          vec3 c=mix(body, refl, clamp(fres*1.15,0.,1.));
          c+=vec3(1.,.9,.7)*pow(max(dot(reflect(-V,nrm),uSunDir),0.),300.)*2.5;
          float fogF=1.-exp(-pow(.017*length(cameraPosition-vWP),2.)); c=mix(c, vec3(.3,.33,.17), fogF);
          gl_FragColor=vec4(c,1.); }`,
    },
  });
  water.rotation.x = -Math.PI / 2; water.position.y = WATER; scene.add(water);
  { const draw = water.onBeforeRender; let n = 0;
    water.onBeforeRender = (...a) => { if (OFF.has("refl") || n++ % 2) return; small.visible = false; draw.apply(water, a); small.visible = true; }; }

  /* ---------- the character ---------- */
  const character = buildCharacter({ name: "", shape: "round", color: "#e8a25c", eyes: "round", antenna: "one", complement: "scarf" } as any);
  const SCALE = 0.68; character.group.scale.setScalar(SCALE);
  character.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.frustumCulled = false; });
  scene.add(character.group);
  const blobTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,.55)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  scene.add(blob);
  const player = { x: riverX(22) + 5.2, z: 22, y: 0, dir: Math.PI, vy: 0, walking: false, running: false };
  let azimuth = 0.18, tilt = 0.1, camDist = 5.2;

  /* ---------- finishing: contact shade, light shafts, glow, colour ---------- */
  renderer.toneMapping = THREE.NoToneMapping;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, 4, 4);
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: LOW ? 8 : 12 });
  if (new URLSearchParams(location.search).get("ao") === "1") composer.addPass(gtao); // true contact shade costs about 14 ms: off unless asked
  const rays = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.7) }, uOn: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uOn; varying vec2 vUv;
      void main(){ vec3 base=texture2D(tDiffuse, vUv).rgb; vec2 stepv=(uSun-vUv)/36.*.92; vec2 p=vUv; vec3 acc=vec3(0.); float decay=1.;
        float j=fract(sin(dot(vUv, vec2(12.9898,78.233)))*43758.5453); p+=stepv*j;
        for(int i=0;i<36;i++){ p+=stepv; vec3 s=texture2D(tDiffuse, p).rgb; float l=max(s.r, max(s.g, s.b)); acc+=min(s, vec3(10.))*smoothstep(2.,6.,l)*decay; decay*=.96; }
        gl_FragColor=vec4(base+acc/36.*.4*uOn*vec3(1.,.9,.66), 1.); }`,
  });
  if (!OFF.has("rays")) composer.addPass(rays);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.7, 2.2);
  if (!OFF.has("bloom")) composer.addPass(bloom);
  const out = new OutputPass(); composer.addPass(out);
  composer.addPass(new FXAAPass());
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.7;
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c=texture2D(tDiffuse, vUv).rgb;
        float l=dot(c, vec3(.2126,.7152,.0722));
        c=mix(c, c*vec3(.86,1.,.92), (1.-smoothstep(0.,.45,l))*.6);     // cool green shadows
        c=mix(c, c*vec3(1.08,1.01,.86), smoothstep(.45,1.,l)*.7);       // warm highlights
        c=pow(c, vec3(1.06)); c=mix(vec3(l), c, 1.08);
        vec2 q=vUv-.5; c*=1.-dot(q,q)*.55;
        gl_FragColor=vec4(c,1.); }`,
  }));

  /* ---------- controls ---------- */
  const keys = new Set<string>();
  const kd = (e: KeyboardEvent) => { keys.add(e.key.toLowerCase()); if (e.key === " ") e.preventDefault(); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  let dragging = false, lx = 0, ly = 0;
  const pd = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); };
  const pm = (e: PointerEvent) => { if (!dragging) return; azimuth -= (e.clientX - lx) * 0.005; tilt = Math.min(1.1, Math.max(-0.25, tilt + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; };
  const pu = () => { dragging = false; };
  const wh = (e: WheelEvent) => { camDist = Math.min(14, Math.max(2.2, camDist * (1 + Math.sign(e.deltaY) * 0.1))); e.preventDefault(); };
  addEventListener("keydown", kd); addEventListener("keyup", ku); canvas.addEventListener("pointerdown", pd); canvas.addEventListener("pointermove", pm); addEventListener("pointerup", pu); canvas.addEventListener("wheel", wh, { passive: false });
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener("resize", resize); resize();

  /* ---------- sound made in code: river, leaves in the wind, a few birds ---------- */
  let audio: { ctx: AudioContext; river: GainNode; wind: GainNode } | null = null;
  startSound = () => {
    if (audio) return;
    const ctx = new AudioContext();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = (b + (Math.random() * 2 - 1) * 0.04) * 0.985; d[i] = b * 6 + (Math.random() * 2 - 1) * 0.12; }
    const src = (type: BiquadFilterType, f: number, q: number) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(ctx.destination); s.start(Math.random()); return g; };
    audio = { ctx, river: src("bandpass", 900, 0.5), wind: src("bandpass", 2600, 0.7) };
    const bird = () => { if (!audio) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime, f = 2200 + Math.random() * 2200; o.type = "sine";
      for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) { const s = t + i * 0.13; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1.15 + Math.random() * 0.3), s + 0.07); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.02, s + 0.02); g.gain.linearRampToValueAtTime(0, s + 0.1); }
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.2); setTimeout(bird, 2500 + Math.random() * 7000); };
    setTimeout(bird, 1500);
  };

  /* ---------- loop ---------- */
  const stats = { frames: [] as number[], tris: 0, calls: 0, ready: false };
  const clock = new THREE.Clock(); let time = 0, lastRipple = 0, last = performance.now();
  const camPos = new THREE.Vector3(), look = new THREE.Vector3();
  const sunNdc = new THREE.Vector3();
  function frame() {
    const now = performance.now(); stats.frames.push(now - last); if (stats.frames.length > 240) stats.frames.shift(); last = now;
    const dt = Math.min(0.05, clock.getDelta()); time += dt; U.uTime.value = time;
    // move
    let mx = 0, mz = 0;
    if (keys.has("w") || keys.has("arrowup")) mz -= 1; if (keys.has("s") || keys.has("arrowdown")) mz += 1;
    if (keys.has("a") || keys.has("arrowleft")) mx -= 1; if (keys.has("d") || keys.has("arrowright")) mx += 1;
    const moving = !!(mx || mz); player.running = keys.has("shift");
    const ground = heightAt(player.x, player.z), deep = ground < WATER - 0.55;
    if (moving) {
      const a = Math.atan2(mx, mz) + azimuth, sp = (deep ? 2.2 : player.running ? 7.5 : 3.6) * dt;
      const nx = player.x + Math.sin(a) * sp, nz = player.z + Math.cos(a) * sp;
      if (!trunkSpots.some((s) => Math.hypot(s.x - nx, s.z - nz) < 0.75) && Math.hypot(nx, nz) < 42) { player.x = nx; player.z = nz; }
      let turn = a - player.dir; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); player.dir += turn * Math.min(1, dt * 10);
    }
    if (keys.has(" ") && player.y <= Math.max(ground, WATER - 0.55) + 0.01) player.vy = 6;
    player.vy -= 18 * dt; player.y += player.vy * dt;
    const floor = deep ? WATER - 0.55 : ground; if (player.y < floor) { player.y = floor; player.vy = 0; }
    player.walking = moving;
    character.swim.on = deep; character.swim.moving = moving; character.run.on = moving && player.running && !deep;
    character.group.position.set(player.x, player.y, player.z); character.group.rotation.y = player.dir;
    blob.position.set(player.x, Math.max(ground, WATER) + 0.04, player.z); blob.visible = !deep;
    character.animate(time, moving, 80, "normal");
    if (ground < WATER + 0.02 && (moving ? time - lastRipple > 0.28 : time - lastRipple > 1.6)) { lastRipple = time; ripples[rippleIdx++ % 8]!.set(player.x, player.z, time, moving ? 1 : 0.4); }
    // camera behind the character, never under the ground
    const ty = player.y + 1.25;
    camPos.set(player.x + Math.sin(azimuth) * Math.cos(tilt) * camDist, ty + Math.sin(tilt) * camDist + 0.35, player.z + Math.cos(azimuth) * Math.cos(tilt) * camDist);
    camPos.y = Math.max(camPos.y, Math.max(heightAt(camPos.x, camPos.z), WATER) + 0.35);
    camera.position.lerp(camPos, Math.min(1, dt * 9)); look.set(player.x, ty, player.z); camera.lookAt(look);
    // the sun follows you so its shadows stay sharp around you
    U.uSunView.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    sunNdc.copy(camera.position).addScaledVector(sunDir, 300).project(camera);
    rays.uniforms.uSun!.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5);
    rays.uniforms.uOn!.value = sunNdc.z < 1 ? sm(1.6, 0.9, Math.max(Math.abs(sunNdc.x), Math.abs(sunNdc.y))) : 0;
    for (const m of models) m.t.update(time);
    if (audio) { const d = riverDist(player.x, player.z); audio.river.gain.value = 0.02 + 0.2 * (1 - sm(1, 22, d)); audio.wind.gain.value = 0.035 + 0.025 * Math.sin(time * 0.4) + 0.015 * Math.sin(time * 1.3); }
    composer.render(dt);
    stats.tris = renderer.info.render.triangles; stats.calls = renderer.info.render.calls; stats.ready = true;
  }
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // nothing but you moves: one shadow drawing is enough
  renderer.info.autoReset = false;
  renderer.setAnimationLoop(() => { renderer.info.reset(); frame(); });
  camera.position.set(player.x, 3, player.z + 6);
  loading.value = "";
  if (import.meta.dev) (window as any).__forest = { stats, player, cam: (az: number, ti: number, d: number) => { azimuth = az; tilt = ti; camDist = d; }, keys, heightAt, riverX };
  stop = () => { renderer.setAnimationLoop(null); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("pointerup", pu); removeEventListener("resize", resize); audio?.ctx.close(); renderer.dispose(); };
});
onBeforeUnmount(() => stop());
</script>

<style scoped>
.mock { position: fixed; inset: 0; background: #000; }
.mock__canvas { width: 100%; height: 100%; display: block; touch-action: none; }
.mock__gate { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.9rem; background: rgb(8 10 6 / 0.55); color: #f1ecdc; font-family: system-ui, sans-serif; text-align: center; padding: 1rem; }
.mock__title { font-size: 1.25rem; margin: 0; }
.mock__sub { font-size: 0.9rem; margin: 0; opacity: 0.85; }
.mock__btn { font: inherit; font-size: 1.05rem; padding: 0.7rem 2.2rem; border-radius: 999px; border: 0; background: #e9c46a; color: #1c1a10; cursor: pointer; }
</style>
