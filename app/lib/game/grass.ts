import { landscapeLights, landscapeShadows } from "./surfaceLight";
// Grass: a Mediterranean mountain meadow, not a uniform lawn (approved by the owner, 17-12-2026).
// Grass grows in tufts with earth and litter between them; fine and broad blades; about a third of the blades
// are dry straw; damp green patches and dry yellow patches; tall seed heads above the tufts; a few small flowers.
// Instances in two overlapping squares (36 and 90 m) that follows the character; ground height and where grass may grow (not on paths,
// river or high rock) are read from a texture made once.
import * as THREE from "three";
import type { FarmOcclusion } from "./farmOcclusion";
import { meadowBatch, meadowView } from "./meadowView";
import { heightAt, pathDistance, riverDistance, yardDistance, woodedAt, type Station } from "./world3d";

const SIDE = 90;
const BLADES = 310000;
const HEADS = 9200;
const FLOWERS = 16000;

export type Grass = { mesh: THREE.Group; frame: (camera: THREE.Camera, cover?: FarmOcclusion) => void; update: (x: number, z: number, time: number) => void; density: (k: number) => void; clear: (boxes: [number, number, number, number, number][]) => void };

const SHARED = `
attribute vec4 aOff;
uniform vec2 uCenter, uOrigin;
uniform float uSpan;
uniform float uTime;
uniform sampler2D uMap;
uniform int uBoxCount;
uniform vec4 uBox[16]; // built floors lying on the ground (x, z, turn): no grass grows through them
uniform vec2 uBoxHalf[16]; // their half sizes, across and along
varying float vHeight;
varying float vVar;
varying float vDry;
varying float vDamp;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// where a blade stands: pulled into the tuft it belongs to. Two sizes of tufts on two offset lattices,
// tufts jittered almost a whole cell, and each blade pulled in by a different amount: no rows, no planted look
vec2 placeIn(vec2 wxz, float pull) {
  float big = step(0.5, fract(aOff.z * 3.31));
  float cellSize = mix(0.85, 1.7, big);
  vec2 q = wxz / cellSize + big * 0.37;
  vec2 cell = floor(q);
  vec2 centre = (cell + 0.5 + (vec2(hash(cell), hash(cell + 7.3)) - 0.5) * 0.95 - big * 0.37) * cellSize;
  return mix(wxz, centre, pull * mix(0.57, 1.0, fract(aOff.z * 17.9)));
}`;

function meadowMaterial(color: string, uniforms: Record<string, THREE.IUniform>, vertexBody: string, fragmentBody: string, key: string) {
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${SHARED}`)
      .replace("#include <begin_vertex>", vertexBody)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(vec3(-.32 * sin(aOff.w), 1.0, .32 * cos(aOff.w)));");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
      .replace("#include <common>", "#include <common>\nvarying float vHeight;\nvarying float vVar;\nvarying float vDry;\nvarying float vDamp;")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n${fragmentBody}`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

function instanced(base: THREE.BufferGeometry, n: number) {
  const geo = new THREE.InstancedBufferGeometry().copy(base as THREE.InstancedBufferGeometry);
  geo.instanceCount = n;
  const off = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    off[i * 4] = Math.random() * SIDE; off[i * 4 + 1] = Math.random() * SIDE;
    off[i * 4 + 2] = Math.random(); off[i * 4 + 3] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute("aOff", new THREE.InstancedBufferAttribute(off, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return geo;
}

// placement common to blades, heads and flowers: wrap around the character, tuft, patch density, height map
const PLACE = (pull: string) => `
float span = mix(${SIDE.toFixed(1)}, 36.0, step(.72, fract(aOff.z * 11.83)));
vec2 wxz0 = uCenter + mod(aOff.xy * (span / ${SIDE.toFixed(1)}) - uCenter + span * .5, span) - span * .5;
vec2 wxz = placeIn(wxz0, ${pull});
vec2 tuv = (wxz - uOrigin + 1.0) / uSpan; // cells of 2 m: the first one is centred on uOrigin
vec4 m = texture2D(uMap, tuv);
float dist = distance(wxz, uCenter);
// These blades have zero area. Exit before doing the noise, wind and lighting work.
if (dist >= span * .5 || m.g <= 0.) { gl_Position = vec4(0.,0.,2.,1.); return; }
float patchy = noise(wxz * 0.07) * 0.65 + noise(wxz * 0.31) * 0.35;           // big damp and dry patches
vDamp = smoothstep(0.45, 0.75, patchy);
float bare = smoothstep(0.22, 0.48, noise(wxz * 0.36 + 3.1));                 // clearings of bare earth
float size = m.g * bare * (1.0 - smoothstep(span * .32, span * .5, dist));
for (int b = 0; b < 16; b++) {
  if (b >= uBoxCount) break;
  vec2 bd = wxz - uBox[b].xy; float bc = uBox[b].z, bs = uBox[b].w;
  if (abs(bd.x * bc - bd.y * bs) < uBoxHalf[b].x && abs(bd.x * bs + bd.y * bc) < uBoxHalf[b].y) size = 0.0;
}
float c = cos(aOff.w), s = sin(aOff.w);
float wide = max(1.0, dist / 16.0);
float gust = .56 + .4 * sin(uTime * .95 - dot(wxz, vec2(.15, .12)));
float wind = gust * (.66 * sin(uTime * 1.7 - dot(wxz, vec2(.35,.21))) + .24 * sin(uTime * 3.1 + wxz.x * .9 + aOff.w));
float part = 1.0 - smoothstep(.1, .84, dist);
vec2 press = (wxz - uCenter) * part / max(dist, .04);`;

export function createGrass(station: Station): Grass {
  // The map of ground height and of where grass may grow covers only a window around the character (320 m; the
  // grass itself reaches 45 m), not the whole land: filling it for the whole land took seconds at the start.
  // When the character nears the edge of the window, the next one is filled a few rows per frame and swapped in.
  const N = 160, CELL = 2, HALF = (N * CELL) / 2;
  const cell = (x: number, z: number, out: Float32Array, k: number) => {
    const h = heightAt(x, z);
    out[k] = h;
    if (h >= 34) { out[k + 1] = 0; return; }
    const path = pathDistance(x, z), river = riverDistance(x, z);
    out[k + 1] = THREE.MathUtils.smoothstep(Math.min(path, yardDistance(x, z)), 1.8, 3.5)
      * THREE.MathUtils.smoothstep(river, 3, 5) * (1 - THREE.MathUtils.smoothstep(h, 26, 34))
      * (1 - .63 * woodedAt(x, z, h, river, path));
  };
  const data = new Float32Array(N * N * 4);
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const u = { uCenter: { value: new THREE.Vector2() }, uTime: { value: 0 }, uMap: { value: tex }, uOrigin: { value: new THREE.Vector2(1e9, 1e9) }, uSpan: { value: N * CELL }, uBoxCount: { value: 0 }, uBox: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uBoxHalf: { value: Array.from({ length: 16 }, () => new THREE.Vector2(0, 0)) } };
  const snap = (v: number) => Math.round(v / CELL) * CELL - HALF; // world position of the first cell
  let next: { ox: number; oz: number; rows: number; buf: Float32Array } | null = null;
  const spare = new Float32Array(N * N * 4);
  const show = (ox: number, oz: number, buf: Float32Array) => { data.set(buf); u.uOrigin.value.set(ox, oz); tex.needsUpdate = true; };
  const fillRows = (w: { ox: number; oz: number; rows: number; buf: Float32Array }, ms: number) => {
    const t0 = performance.now();
    while (w.rows < N && (ms === Infinity || performance.now() - t0 < ms)) {
      const j = w.rows++;
      for (let i = 0; i < N; i++) cell(w.ox + i * CELL, w.oz + j * CELL, w.buf, (j * N + i) * 4);
    }
    return w.rows >= N;
  };
  const follow = (x: number, z: number) => {
    const o = u.uOrigin.value, away = Math.max(Math.abs(x - (o.x + HALF)), Math.abs(z - (o.y + HALF)));
    if (away > HALF - 60) { // the grass would reach past the window (first frame, a train ride): fill it at once
      const w = { ox: snap(x), oz: snap(z), rows: 0, buf: spare };
      fillRows(w, Infinity); show(w.ox, w.oz, w.buf); next = null;
    } else if (next) {
      if (fillRows(next, 1.5)) { show(next.ox, next.oz, next.buf); next = null; }
    } else if (away > 50) next = { ox: snap(x), oz: snap(z), rows: 0, buf: spare };
  };
  const winter = station === "winter", autumn = station === "autumn";
  const group = new THREE.Group();

  // a blade: 3 segments, curving over as it rises
  const blade = new THREE.BufferGeometry();
  const P: number[] = [], UV: number[] = [], I: number[] = [];
  const segs = 3;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, w = 0.014 * (1 - t * 0.98); // thin blades: wide ones looked like strips of paper
    P.push(-w, t * 0.42, t * t * 0.12, w, t * 0.42, t * t * 0.12);
    UV.push(0, t, 1, t);
    if (k < segs) { const a = k * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  blade.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  blade.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  blade.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  blade.setIndex(I);
  const blades = new THREE.Mesh(instanced(blade, BLADES), meadowMaterial(winter ? "#8f9255" : autumn ? "#93934f" : "#6a8f3f", u, `
${PLACE("0.82")}
vVar = aOff.z;
vDry = step(${winter || autumn ? "0.45" : "0.68"}, fract(aOff.z * 13.7)) * (1.0 - vDamp * 0.7);
float broad = step(0.8, fract(aOff.z * 5.3)) * 0.6 + 1.0;                    // some blades are broad
size *= (0.38 + aOff.z * 0.79) * mix(0.8, 1.25, vDamp);
float curl = fract(aOff.z * 31.7);
vec3 transformed = vec3(position.x * broad * wide * min(1., size * 4.),
  position.y * size * (1. - .31 * curl * uv.y - .48 * part), position.z * size * (.25 + 2.1 * curl));
transformed.xz = vec2(transformed.x * c - transformed.z * s, transformed.x * s + transformed.z * c);
transformed.xz += press * (.29 * uv.y * size);
transformed.x += wind * uv.y * uv.y * 0.16 * size;
transformed.z += wind * uv.y * uv.y * 0.07 * size;
transformed += vec3(wxz.x, m.r, wxz.y);
vHeight = uv.y;`, `
vec3 green = mix(vec3(0.77, 0.81, 0.64), vec3(0.48, 0.68, 0.46), vDamp);
vec3 straw = vec3(1.18, 1.01, 0.68);
diffuseColor.rgb *= mix(green, straw, vDry) * mix(0.24, 1.0, vHeight) * (0.85 + vVar * 0.3);`, "meadow-blades"));

  // seed heads: a thin stem with a spikelet at the top, standing above the tufts
  const head = new THREE.BufferGeometry();
  head.setAttribute("position", new THREE.Float32BufferAttribute([-0.004, 0, 0, 0.004, 0, 0, -0.004, 0.62, 0, 0.004, 0.62, 0, -0.016, 0.66, 0, 0.016, 0.66, 0, -0.012, 0.8, 0, 0.012, 0.8, 0, 0, 0.84, 0], 3));
  head.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(27).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  head.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.74, 1, 0.74, 0, 0.78, 1, 0.78, 0, 0.95, 1, 0.95, 0.5, 1], 2));
  head.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7, 6, 7, 8]);
  const heads = new THREE.Mesh(instanced(head, HEADS), meadowMaterial("#b9a465", u, `
${PLACE("0.9")}
vVar = aOff.z; vDry = 1.0;
size *= .54 + aOff.z * .57;
vec3 transformed = vec3(position.x * c * wide, position.y * size, position.x * s * wide);
transformed.xz += (press * .3 + vec2(-s, c) * (.04 + .22 * aOff.z)) * uv.y * uv.y * size;
transformed.x += wind * uv.y * uv.y * 0.3 * size;
transformed.z += wind * uv.y * uv.y * 0.12 * size;
transformed += vec3(wxz.x, m.r, wxz.y);
vHeight = uv.y;`, `
diffuseColor.rgb *= mix(0.6, 1.1, vHeight) * (0.85 + vVar * 0.3);`, "meadow-heads"));

  // small flowers: a little cross of petals on a short stem, few and far between, in three colours
  const flower = new THREE.BufferGeometry();
  const fp: number[] = [], fuv: number[] = [], fi: number[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, b = a + 0.5;
    const o = fp.length / 3;
    fp.push(0, 0.2, 0, Math.cos(a) * 0.05, 0.207, Math.sin(a) * 0.05, Math.cos(b) * 0.05, 0.207, Math.sin(b) * 0.05);
    fuv.push(0.5, 1, 1, 1, 1, 1);
    fi.push(o, o + 1, o + 2);
  }
  const so = fp.length / 3;
  fp.push(-0.003, 0, 0, 0.003, 0, 0, -0.003, 0.2, 0, 0.003, 0.2, 0);
  fuv.push(0, 0, 1, 0, 0, 0.5, 1, 0.5);
  fi.push(so, so + 1, so + 2, so + 2, so + 1, so + 3);
  flower.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3));
  flower.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(fp.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  flower.setAttribute("uv", new THREE.Float32BufferAttribute(fuv, 2));
  flower.setIndex(fi);
  const flowers = new THREE.Mesh(instanced(flower, winter ? 0 : FLOWERS), meadowMaterial("#ffffff", u, `
${PLACE("0.75")}
vVar = aOff.z; vDry = 0.0;
size *= (0.8 + aOff.z * 0.5) * step(0.35, vDamp + 0.2);
vec3 transformed = vec3(position.x * c - position.z * s, position.y * size, position.x * s + position.z * c);
transformed.xz = transformed.xz * size + (press * .48 + vec2(wind * .3, 0.)) * position.y * size;
transformed += vec3(wxz.x, m.r, wxz.y);
vHeight = uv.y;`, `
float pick = fract(vVar * 31.7);
vec3 petal = pick < 0.5 ? vec3(0.96, 0.95, 0.9) : pick < 0.8 ? vec3(0.98, 0.82, 0.25) : vec3(0.72, 0.55, 0.86);
diffuseColor.rgb = vHeight > 0.9 ? petal : vec3(0.35, 0.5, 0.22);`, "meadow-flowers"));

  for (const m of [blades, heads, flowers]) {
    m.frustumCulled = false;
    m.userData.noAO = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const cull = meadowView(data, N, u.uOrigin.value, [blades, heads, flowers].map(m => meadowBatch(m.geometry)));
  let density = 1;
  return {
    mesh: group,
    frame: (camera, cover) => cull(camera, u.uCenter.value, density, cover, tex.version),
    update: (x, z, time) => { follow(x, z); u.uCenter.value.set(x, z); u.uTime.value = time; },
    // the blades are in random order: drawing only the first ones thins the meadow out evenly
    clear: (boxes) => {
      u.uBoxCount.value = Math.min(16, boxes.length);
      for (let i = 0; i < u.uBoxCount.value; i++) {
        const [x, z, turn, w, d] = boxes[i]!;
        u.uBox.value[i]!.set(x, z, Math.cos(turn), Math.sin(turn));
        u.uBoxHalf.value[i]!.set(w, d);
      }
    },
    density: (k) => { density = k; },
  };
}
