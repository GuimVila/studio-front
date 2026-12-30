import * as T from "three";
import { farTreeColor } from "./plantLight";
import { groundLook } from "./groundLook";
import { cleared, type Clearing, type Habitat } from "./plantPatches";
import { railwayClearing } from "./railway";
import type { Station } from "./world3d";

const SIDE = 4,
  TILE = 128,
  FAR = 165,
  CELL = 10,
  RING = 37;
const CAPACITY = RING * RING * 10 + 6000;
export const SAGE = 0,
  STRAW = 1,
  HEATHER = 2,
  BROOM = 3,
  HERB = 4,
  GRASS = 5,
  OATS = 6,
  THICKET = 7;

// The far surface is two crossed sprays, never a camera-facing rectangle.
// Generate a single mipmapped cutout sheet from seed. No network or GPU readback.
function sheet(season: Station) {
  const canvas = document.createElement("canvas");
  canvas.width = SIDE * TILE;
  canvas.height = 2 * TILE;
  const g = canvas.getContext("2d")!;
  let seed = 95011;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const dry = season === "winter" || season === "autumn";
  const tip = ["#c894e0", "#e6d797", dry ? "#b55d49" : "#cb809f", "#dbc16d", "#a5aa57", "#cbba6f", "#e1cc88", "#879346"];
  for (let n = 0; n < 8; n++) {
    g.save();
    g.translate((n % 4) * TILE, n < 4 ? TILE : 0);
    const grass = n === GRASS || n === OATS;
    const brush = n === THICKET || n === BROOM || n === HEATHER;
    for (let i = 0; i < (brush ? 112 : grass ? 98 : 62); i++) {
      const s = rand() * 2 - 1,
        base = 64 + s * (grass ? 49 : 25),
        x = 64 + s * 53;
      const h = (0.44 + 0.56 * rand()) * 111 * (1 - (brush ? 0.52 : 0.32) * s * s);
      const bend = (rand() - 0.5) * 16;
      const k = rand();
      g.fillStyle = k < 0.25 ? "#364128" : k < 0.52 ? "#65703b" : dry ? "#948350" : "#829046";
      g.beginPath();
      g.moveTo(base - 2.7, 126);
      g.quadraticCurveTo(base + bend - 2, 126 - h * 0.6, x, 126 - h);
      g.quadraticCurveTo(base + bend + 2, 126 - h * 0.6, base + 2.7, 126);
      g.fill();
      if (!grass)
        for (let f = 0; f < 4; f++) {
          const t = 0.28 + f * 0.17;
          g.beginPath();
          g.ellipse(base + (x - base) * t, 126 - h * t, brush ? 5.4 : 3.5, brush ? 11 : 7, s + rand() - 0.5, 0, Math.PI * 2);
          g.fill();
        }
      if (k > (grass ? 0.83 : 0.44)) {
        g.fillStyle = tip[n]!;
        g.beginPath();
        g.ellipse(x, 126 - h, grass ? 1.35 : 2.6, n === SAGE || n === OATS ? 8 : 4, s * 0.4, 0, 2 * Math.PI);
        g.fill();
      }
    }
    const shade = g.createLinearGradient(0, 40, 0, 126);
    shade.addColorStop(0, "rgba(35,33,12,0)");
    shade.addColorStop(1, "rgba(24,27,13,.64)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = shade;
    g.fillRect(0, 0, TILE, TILE);
    g.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

type Stem = { x: number; y: number; z: number; turn: number; w: number; h: number; kind: number };
function stand(i: number, j: number, land: Habitat) {
  let seed = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 516741) >>> 0;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const x = (i + rand()) * CELL,
    z = (j + rand()) * CELL;
  const roots: Stem[] = [];
  if (land.woodedAt(x, z) > 0.46 || land.riverDistance(x, z) < 4) return roots;
  const thick = Math.sin(x * 0.087 + Math.cos(z * 0.13)) * Math.sin(z * 0.068 + x * 0.037);
  const species = rand(),
    type = species < 0.13 ? THICKET : species < 0.51 ? OATS : GRASS;
  const count = 3 + Math.floor(4 * rand() + thick * 3);
  for (let n = 0; n < count; n++) {
    const a = rand() * 6.28,
      spread = rand() * 5;
    const px = x + Math.sin(a) * spread,
      pz = z + Math.cos(a) * spread * 0.64;
    if (land.pathDistance(px, pz) < 3.35 || land.builtNear(px, pz) || railwayClearing(px, pz)) continue;
    const y = land.surfaceHeight(px, pz);
    if (y > 67 || land.waterSurfaceAt(px, pz) !== null) continue;
    const kind = y > 36 ? (species < 0.65 ? HEATHER : BROOM) : type;
    const w = kind === THICKET ? 1.24 + rand() * 1.08 : 0.88 + rand() * 1.1;
    const h = (kind === THICKET ? 0.69 : 0.33) + rand() * (kind === THICKET ? 0.78 : 0.4);
    roots.push({ x: px, y, z: pz, turn: a, w, h, kind });
  }
  return roots;
}

export function distantMeadow(parent: T.Group, season: Station, land: Habitat) {
  const geom = new T.InstancedBufferGeometry();
  geom.setAttribute(
    "position",
    new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5], 3),
  );
  geom.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
  geom.setIndex([0, 1, 2, 2, 3, 0, 4, 5, 6, 6, 7, 4]);
  const root = new T.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(T.DynamicDrawUsage);
  const style = new T.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(T.DynamicDrawUsage);
  geom.setAttribute("aRoot", root);
  geom.setAttribute("aStyle", style);
  const tex = sheet(season),
    center = new T.Vector2();
  const mat = new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, alphaTest: 0.32, alphaToCoverage: true });
  mat.color = farTreeColor;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCenter = { value: center };
    sh.uniforms.uSnow = groundLook.snowCover;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      attribute vec4 aRoot, aStyle;
      uniform vec2 uCenter;
      varying float vCover, vTip;`,
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
      vMapUv=(vec2(mod(aStyle.z,4.),floor(aStyle.z*.25))+vec2(.02)+uv*.96)*vec2(.25,.5);`,
      )
      .replace(
        "#include <begin_vertex>",
        `
      float dist=distance(aRoot.xz,uCenter);
      float c=cos(aRoot.w),s=sin(aRoot.w);
      vec3 transformed=aRoot.xyz;
      transformed.xz+=mat2(c,s,-s,c)*position.xz*aStyle.x;
      transformed.y+=position.y*aStyle.y-.032;
      vTip=position.y;
      // Negative edge: a meadow stand. Positive edge: same root as a close plant.
      vCover=aStyle.w<0. ? smoothstep(13.,29.,dist)*(1.-smoothstep(122.,160.,dist)) :
       (1.-smoothstep(.85,max(.86,min(8.,aStyle.w*.4)),aStyle.w-dist))*(1.-smoothstep(34.,45.,dist));`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
      varying float vCover,vTip; uniform float uSnow;`,
      )
      .replace(
        "#include <map_fragment>",
        `
      float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      if(vCover<=dither) discard;
      #include <map_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.8,.86)*diffuse, uSnow*smoothstep(.15,.83,vTip));`,
      );
  };
  mat.customProgramCacheKey = () => "valley-distant-meadow";
  const mesh = new T.Mesh(geom, mat);
  mesh.name = "Valley meadow stands";
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  geom.instanceCount = 0;
  parent.add(mesh);
  const cells: ({ i: number; j: number; roots: Stem[] } | undefined)[] = [];
  let x0 = Infinity,
    z0 = Infinity,
    base = 0,
    count = 0;
  let previous: Clearing[] | undefined;
  function put(x: number, y: number, z: number, turn: number, w: number, h: number, kind: number, edge: number) {
    if (count === CAPACITY) return;
    root.setXYZW(count, x, y, z, turn);
    style.setXYZW(count++, w, h, kind, edge);
  }
  function begin(x: number, z: number, boxes: Clearing[]) {
    if (previous !== boxes || Math.hypot(x - x0, z - z0) > 4) {
      previous = boxes;
      x0 = x;
      z0 = z;
      count = 0;
      const cx = Math.floor(x / CELL),
        cz = Math.floor(z / CELL);
      for (let i = cx - 17; i <= cx + 17; i++)
        for (let j = cz - 17; j <= cz + 17; j++) {
          if ((i - cx) ** 2 + (j - cz) ** 2 > 18 * 18) continue;
          const id = (((i % RING) + RING) % RING) * RING + (((j % RING) + RING) % RING);
          let cell = cells[id];
          if (cell?.i !== i || cell.j !== j) cells[id] = cell = { i, j, roots: stand(i, j, land) };
          for (const p of cell.roots) {
            if ((x - p.x) ** 2 + (z - p.z) ** 2 > FAR * FAR || cleared(p.x, p.z, boxes, p.w * 0.5)) continue;
            put(p.x, p.y, p.z, p.turn, p.w, p.h, p.kind, -1);
          }
        }
      base = count;
    }
    count = base;
  }
  function finish() {
    geom.instanceCount = count;
    for (const a of [root, style]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4);
      a.needsUpdate = true;
    }
  }
  return {
    center,
    begin,
    put,
    finish,
    dispose() {
      tex.dispose();
      mat.dispose();
      geom.dispose();
      parent.remove(mesh);
    },
  };
}
