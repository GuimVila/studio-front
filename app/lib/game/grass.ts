import { landscapeLights, landscapeShadows } from "./surfaceLight";
// Grass: a Mediterranean mountain meadow, not a uniform lawn (approved by the owner, 17-12-2026).
// Grass grows in tufts with earth and litter between them; fine and broad blades; about a third of the blades
// are dry straw; damp green patches and dry yellow patches; tall seed heads above the tufts; a few small flowers.
// Instances in two overlapping squares (36 and 90 m) that follows the character; ground height and where grass may grow (not on paths,
// river or high rock) are read from a texture made once.
import * as THREE from "three";
import type { FarmOcclusion } from "./farmOcclusion";
import { MASK_SIDE, MASK_SPAN, plotWindow } from "./plotMask";
import { meadowMap } from "./meadowMap";
import { meadowBatch, meadowView } from "./meadowView";
import { railwayClearing } from "./railway";
import { steepFace, surfaceHeight, pathDistance, riverDistance, yardDistance, woodedAt, type Station } from "./world3d";

const SIDE = 90;
const BLADES = 310000;
const HEADS = 9200;
const FLOWERS = 16000;

export type Grass = { mesh: THREE.Group; frame: (camera: THREE.Camera, cover?: FarmOcclusion) => void; update: (x: number, z: number, time: number) => void; density: (k: number) => void; clear: (boxes: [number, number, number, number, number][]) => void };

// Single-channel value noise. At the highest frequency the whole map
// spans 936 lattice intervals. Keep the wrapping seam outside that extent.
// WebGL interpolates four neighbouring values in one filtered read.
const FIELD = 1024;
function meadowField() {
  const values = new Uint8Array(FIELD * FIELD);
  let seed = 89171;
  for (let i=0; i<values.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    values[i] = seed >>> 24;
  }
  const field = new THREE.DataTexture(values, FIELD, FIELD, THREE.RedFormat);
  field.minFilter = field.magFilter = THREE.LinearFilter;
  field.wrapS = field.wrapT = THREE.RepeatWrapping;
  field.needsUpdate = true;
  return field;
}

const SHARED = `
attribute vec4 aOff;
uniform vec2 uCenter, uOrigin;
uniform float uSpan;
uniform float uTime;
uniform sampler2D uMap, uField;
uniform sampler2D uPlots;
uniform vec2 uPlotOrigin;
uniform float uPlotScale;
varying float vHeight;
varying float vVar;
varying float vDry;
varying float vDamp;
varying float vMeadowCover;
float meadowWind(float time, vec2 wxz) {
  float gust = .56 + .4 * sin(time * .95 - dot(wxz, vec2(.15, .12)));
  return gust * (.66 * sin(time * 1.7 - dot(wxz, vec2(.35,.21))) + .24 * sin(time * 3.1 + wxz.x * .9 + aOff.w));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 f = fract(p);
  vec2 uvField = floor(p) + f*f*(3.0-2.0*f) + .5;
  return texture2D(uField, uvField / ${FIELD.toFixed(1)}).r;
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
      // Resolve visibility before the normal transform, then reuse the
      // same rotation for the normal and the bent blade.
      .replace("#include <begin_vertex>", "")
      .replace("#include <beginnormal_vertex>", vertexBody + "\nvec3 objectNormal = vec3(-.32 * s, 1., .32 * c) * inversesqrt(1.1024);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
      .replace("#include <common>", "#include <common>\nvarying float vHeight;\nvarying float vVar;\nvarying float vDry;\nvarying float vDamp;\nvarying float vMeadowCover;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        if (vMeadowCover<1. && vMeadowCover<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;`)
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
const PLACE = (pull: string, flower = false) => `
float span = mix(${SIDE.toFixed(1)}, 36.0, step(.72, fract(aOff.z * 11.83)));
vec2 wxz0 = uCenter + mod(aOff.xy * (span / ${SIDE.toFixed(1)}) - uCenter + span * .5, span) - span * .5;
vec2 wxz = placeIn(wxz0, ${pull});
// Only density changes with range. Never stretch a root as the camera moves.
// At .48 of the span smoothstep is one, so even the last strand is
// rejected here. Skip the height/cover texture and noise for these vertices.
float dist = distance(wxz, uCenter);
// Keep the root and its silhouette fixed as the grass thins out.
// Spread each old binary threshold over a band of partial coverage.
float thinning = smoothstep(span * .354,span * .48,dist);
float phase = .2+.6*fract(aOff.w * 7.319);
vMeadowCover = 1.-smoothstep(phase-.2,phase+.2,thinning);
if (vMeadowCover<=0.) {
  gl_Position = vec4(0.,0.,2.,1.); return;
}
vec2 tuv = (wxz - uOrigin + 1.0) / uSpan; // cells of 2 m: the first one is centred on uOrigin
vec4 m = texture2D(uMap, tuv);
if (m.g <= 0.) { gl_Position = vec4(0.,0.,2.,1.); return; }
float bare = smoothstep(0.22, 0.48, noise(wxz * 0.36 + 3.1));                 // clearings of bare earth
// All three meshes collapse to a line or point at zero size. Reject
// bare earth before the moisture samples, trigonometry and lighting.
if (bare <= 0.) { gl_Position = vec4(0.,0.,2.,1.); return; }
float size = m.g * bare;
if (uPlotScale>0. && texture2D(uPlots,(wxz-uPlotOrigin)*uPlotScale).r > .5) {
  gl_Position = vec4(0.,0.,2.,1.); return;
}
float patchy = noise(wxz * 0.07) * 0.65 + noise(wxz * 0.31) * 0.35;
vDamp = smoothstep(0.45, 0.75, patchy);
${flower ? "if (vDamp + .2 < .35) { gl_Position = vec4(0.,0.,2.,1.); return; }" : ""}
float c = cos(aOff.w), s = sin(aOff.w);
float wide = max(1.0, dist / 16.0);
float wind = meadowWind(uTime, wxz);
#ifdef VEGETATION_HISTORY
  float windDelta = meadowWind(uLastTime, wxz) - wind;
  float oldDist = distance(wxz, uLastCentre);
  float oldPart = 1.0 - smoothstep(.1, .84, oldDist);
  vec2 oldPress = (wxz - uLastCentre) * oldPart / max(oldDist, .04);
#endif
float part = 1.0 - smoothstep(.1, .84, dist);
vec2 press = (wxz - uCenter) * part / max(dist, .04);`;

export function createGrass(station: Station): Grass {
  const cell = (x: number, z: number, out: Float32Array, k: number) => {
    const h = surfaceHeight(x, z);
    out[k] = h;
    if (h >= 34 || steepFace(x, z, 1.7) || railwayClearing(x,z)) { out[k + 1] = 0; return; }
    const path = pathDistance(x, z), river = riverDistance(x, z);
    out[k + 1] = THREE.MathUtils.smoothstep(Math.min(path, yardDistance(x, z)), 1.8, 3.5)
      * THREE.MathUtils.smoothstep(river, 3, 5) * (1 - THREE.MathUtils.smoothstep(h, 26, 34))
      * (1 - .63 * woodedAt(x, z, h, river, path));
  };
  const { data, texture: tex, origin, follow, size: N, span } = meadowMap(cell);
  const pixels=new Uint8Array(MASK_SIDE*MASK_SIDE);
  const mask=new THREE.DataTexture(pixels,MASK_SIDE,MASK_SIDE,THREE.RedFormat);
  mask.needsUpdate=true;
  const plotOrigin=new THREE.Vector2(1e8,1e8);
  const plots=plotWindow(pixels);
  const field = meadowField();
  const u = { uField: { value: field }, uCenter: { value: new THREE.Vector2() }, uTime: { value: 0 }, uMap: { value: tex }, uOrigin: { value: origin }, uSpan: { value: span },
    uPlots:{value:mask},uPlotOrigin:{value:plotOrigin},uPlotScale:{value:0} };
  const winter = station === "winter", autumn = station === "autumn";
  const group = new THREE.Group();

  // a blade: 3 segments, curving over as it rises
  const blade = new THREE.BufferGeometry();
  const P: number[] = [], UV: number[] = [], I: number[] = [];
  const segs = 3;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, w = .0115 * (1 - .97 * t * t);
    const tip = t * t * .12, twist = t * w * .69;
    P.push(-w, t * .42, tip - twist, w, t * .42, tip + twist);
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
#ifdef VEGETATION_HISTORY
  vec3 foliageDelta = vec3(.16, 0., .07) * (windDelta * uv.y * uv.y * size);
  foliageDelta.y = -.48 * position.y * (oldPart-part) * size;
  foliageDelta.xz += (oldPress-press) * (.29 * uv.y * size);
#endif
vHeight = uv.y;`, `
vec3 green = mix(vec3(0.77, 0.81, 0.64), vec3(0.48, 0.68, 0.46), vDamp);
vec3 straw = vec3(1.18, 1.01, 0.68);
diffuseColor.rgb *= mix(green, straw, vDry) * mix(0.24, 1.0, vHeight) * (0.85 + vVar * 0.3);`, "meadow-blades"));

  // seed heads: a thin stem with a spikelet at the top, standing above the tufts
  const head = new THREE.BufferGeometry();
  // A continuous strip keeps the ear attached as it bends in the wind.
  const ear: number[] = [], euv: number[] = [], ei: number[] = [];
  for (const [y, w, offset] of [
    [0, .0034, 0], [.61, .003, 0], [.663, .011, -.002],
    [.724, .014, .002], [.79, .009, .004], [.84, .001, .011],
  ] as const) {
    const i = ear.length / 3;
    ear.push(offset - w, y, 0, offset + w, y, 0);
    euv.push(0, y / .84, 1, y / .84);
    if (i) ei.push(i-2, i-1, i, i, i-1, i+1);
  }
  head.setAttribute("position", new THREE.Float32BufferAttribute(ear, 3));
  head.setAttribute("normal", new THREE.Float32BufferAttribute(ear.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  head.setAttribute("uv", new THREE.Float32BufferAttribute(euv, 2));
  head.setIndex(ei);
  const heads = new THREE.Mesh(instanced(head, HEADS), meadowMaterial("#b9a465", u, `
${PLACE("0.9")}
vVar = aOff.z; vDry = 1.0;
size *= .54 + aOff.z * .57;
vec3 transformed = vec3(position.x * c * wide, position.y * size, position.x * s * wide);
transformed.xz += (press * .3 + vec2(-s, c) * (.04 + .22 * aOff.z)) * uv.y * uv.y * size;
transformed.x += wind * uv.y * uv.y * 0.3 * size;
transformed.z += wind * uv.y * uv.y * 0.12 * size;
transformed += vec3(wxz.x, m.r, wxz.y);
#ifdef VEGETATION_HISTORY
  vec3 foliageDelta = vec3(windDelta * .3, 0., windDelta * .12) * uv.y * uv.y * size;
  foliageDelta.xz += (oldPress-press) * (.3 * uv.y * uv.y * size);
#endif
vHeight = uv.y;`, `
float earTint = smoothstep(.72, .82, vHeight);
diffuseColor.rgb *= mix(vec3(.58,.68,.39), vec3(1.,.96,.79), earTint)
  * (.78 + vVar * .28 + .11 * earTint * sin(104. * vHeight));`, "meadow-heads"));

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
${PLACE("0.75", true)}
vVar = aOff.z; vDry = 0.0;
size *= (0.8 + aOff.z * 0.5);
vec3 transformed = vec3(position.x * c - position.z * s, position.y * size, position.x * s + position.z * c);
transformed.xz = transformed.xz * size + (press * .48 + vec2(wind * .3, 0.)) * position.y * size;
transformed += vec3(wxz.x, m.r, wxz.y);
#ifdef VEGETATION_HISTORY
  vec3 foliageDelta = vec3(0.);
  foliageDelta.xz = ((oldPress-press) * .48 + vec2(windDelta * .3, 0.)) * position.y * size;
#endif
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
  blades.geometry.addEventListener("dispose",()=>{mask.dispose();field.dispose();});
  let density = 1;
  return {
    mesh: group,
    frame: (camera, cover) => cull(camera, u.uCenter.value, density, cover, tex.version),
    update: (x,z,time)=>{
      follow(x,z); u.uCenter.value.set(x,z); u.uTime.value=time;
      if (plots.follow(x,z)) {
        plotOrigin.set(plots.x,plots.z);
        mask.needsUpdate=true;
      }
      u.uPlotScale.value=plots.active ? 1/MASK_SPAN : 0;
    },
    clear: (boxes)=>{
      plots.clear(boxes);
      u.uPlotScale.value=0;
    },
    density: (k) => { density = k; },
  };
}
