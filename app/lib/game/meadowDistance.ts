import * as T from "three";
import { farTreeColor } from "./plantLight";
import { groundLook } from "./groundLook";
import { cleared, type Clearing, type Habitat } from "./plantPatches";
import { railwayClearing } from "./railway";

const SIDE = 4,
  TILE = 128,
  FAR = 195,
  CELL = 10,
  // Scatter reaches 5 m beyond a cell, the observer may be anywhere
  // inside the centre cell. Include diagonal neighbours at the refill.
  RANGE = Math.ceil((FAR + 5) / CELL + Math.SQRT2),
  RING = 2 * RANGE + 1;
const CAPACITY = RING * RING * 10 + 6000;
export const SAGE = 0,
  STRAW = 1,
  HEATHER = 2,
  BROOM = 3,
  HERB = 4,
  GRASS = 5,
  OATS = 6,
  THICKET = 7;

// Build the crossed cards from the same seed heads, flowers and leaves
// as the near mesh. The GLB understory uses a shared leafy silhouette
// until its scans are resident. No readback from the game renderer.
function sheet(models: T.BufferGeometry[]) {
  const canvas = document.createElement("canvas");
  canvas.width = SIDE * TILE;
  canvas.height = 2 * TILE;
  const g = canvas.getContext("2d")!;
  const color = new T.Color(), vertex = new T.Color();
  for (const [kind, model] of models.entries()) {
    const pos = model.getAttribute("position"), rgb = model.getAttribute("color");
    const indices = model.getIndex()!;
    if (!model.boundingBox) model.computeBoundingBox();
    const size = model.boundingBox!.getSize(new T.Vector3());
    const sx = TILE * .81 / Math.max(size.x, size.z);
    const sy = TILE * .86 / model.boundingBox!.max.y;
    g.save();
    g.translate(((kind % SIDE) + .5) * TILE, (kind < SIDE ? 2 : 1) * TILE - 4);
    g.beginPath();
    g.rect(-TILE/2 + 3, 5-TILE, TILE-6, TILE-5);
    g.clip();
    // Painter's order across the clump, then a subpixel fringe for
    // filtering tiny stalks that would otherwise vanish on the first mip.
    const faces = Array.from({length: indices.count / 3}, (_,i) => i*3);
    faces.sort((a,b) => pos.getZ(indices.getX(a))-pos.getZ(indices.getX(b)));
    g.lineJoin = "round";
    const fine = kind === GRASS || kind === OATS;
    g.lineWidth = fine ? .47 : .74;
    for (const f of faces) {
      const first = indices.getX(f);
      // Each blade already includes occlusion at the root. Painting the
      // whole face with its darkest vertex and outlining every edge twice
      // turned overlapping stalks into brown discs in the first few mips.
      color.fromBufferAttribute(rgb, first);
      color.add(vertex.fromBufferAttribute(rgb, indices.getX(f+1)));
      color.add(vertex.fromBufferAttribute(rgb, indices.getX(f+2)));
      color.multiplyScalar((fine ? 1.42 : 1.12) / 3);
      g.fillStyle = g.strokeStyle = color.getStyle();
      g.beginPath();
      for (let j = 0; j < 3; j++) {
        const i = indices.getX(f+j);
        g.lineTo(sx*pos.getX(i), -sy*pos.getY(i));
      }
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

// Both shaders must cover opposite samples across exactly the same band.
// Keep one placement step of overlap beyond its inner limit.
export const PLANT_BLEND = 11;
export const plantCoverageGLSL = `
  float nearPlant(float edge, float gap) {
    return smoothstep(.85, max(.86, min(${PLANT_BLEND.toFixed(1)}, edge*.52)), gap);
  }`;

type Stem = { x: number; y: number; z: number; turn: number; w: number; h: number; kind: number };
function stand(i: number, j: number, land: Habitat) {
  let seed = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 516741) >>> 0;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const x = (i + rand()) * CELL,
    z = (j + rand()) * CELL;
  const roots: Stem[] = [];
  if (land.woodedAt(x, z) > 0.46 || land.riverDistance(x, z) < 4) return roots;
  const thick = Math.sin(x * 0.087 + Math.cos(z * 0.13)) * Math.sin(z * 0.068 + x * 0.037);
  // Loose swathes extend across neighbouring cells. Local windbreaks
  // favour taller shrubs, without putting a shrub on every grid point.
  const exposure = Math.sin(.042*x + .098*z + Math.cos(x*.17));
  const species = .74 * rand() + .26 * (exposure * .5 + .5);
  const type = species < .22 ? THICKET : species < .55 ? OATS : GRASS;
  const count = 3 + Math.floor(4 * rand() + thick * 3);
  const wind = .7 + .67 * Math.sin(z * .04) + .32 * Math.cos(x * .053);
  const c = Math.cos(wind), s = Math.sin(wind);
  for (let n = 0; n < count; n++) {
    const a = rand() * 6.28, spread = Math.sqrt(rand()) * 4.85;
    const dx = Math.sin(a)*spread, dz = Math.cos(a)*spread*(.59 + thick*.22);
    const px = x + dx*c - dz*s, pz = z + dx*s + dz*c;
    if (land.pathDistance(px, pz) < 3.35 || land.builtNear(px, pz) || railwayClearing(px, pz)) continue;
    const y = land.surfaceHeight(px, pz);
    if (y > 67 || land.waterSurfaceAt(px, pz) !== null) continue;
    const kind = y > 36 ? (species < 0.65 ? HEATHER : BROOM) : type;
    const stature = .96 + .11 * thick - .09 * exposure + .07 * Math.cos(px * .42 + pz * .19);
    const w = kind === THICKET ? 1.24 + rand() * 1.08 : 0.88 + rand() * 1.1;
    const h = (kind === THICKET ? 0.69 : 0.33) + rand() * (kind === THICKET ? 0.78 : 0.4);
    // Give both levels of detail the same aspect ratio. Short grass
    // should not span two metres when it is only a handspan tall.
    const height = h * stature;
    const fine = kind === GRASS || kind === OATS;
    const width = fine ? Math.min(w, height * (1.18 + .55 * (w-.88)/1.1)) : w;
    roots.push({ x: px, y, z: pz, turn: a, w: width, h: height, kind });
  }
  return roots;
}

// Ten stems per 10 m cell at most, scattered up to 5 m from their cell.
// Cover four metres of movement between refills and one update of the local grid.
const REFILL = 4;
export const STAND_EDGE = 24;
const GUARD = STAND_EDGE + REFILL + 1;
export const STAND_CAPACITY = (2 * Math.ceil((GUARD + 5) / CELL) + 1) ** 2 * 10;

export function distantMeadow(parent: T.Group, models: T.BufferGeometry[], land: Habitat) {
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
  const tex = sheet(models),
    center = new T.Vector2();
  const mat = new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, alphaTest: 0.22, alphaToCoverage: true });
  mat.color = farTreeColor;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCenter = { value: center };
    sh.uniforms.uSnow = groundLook.snowCover;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      ${plantCoverageGLSL}
      attribute vec4 aRoot, aStyle;
      uniform vec2 uCenter;
      varying float vCover, vTip, vFine;`,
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
      // Every distant clump has a close counterpart. The sign selects
      // the outer range of the two kinds of distant vegetation.
      float edge=abs(aStyle.w);
      float nearCover=nearPlant(edge,edge-dist);
      float outer=aStyle.w<0. ? smoothstep(137.,190.,dist) : smoothstep(29.,45.,dist);
      vCover=(1.-nearCover)*(1.-outer);
      if (vCover<=0.) {
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      float c=cos(aRoot.w),s=sin(aRoot.w);
      vec3 transformed=aRoot.xyz;
      transformed.xz+=mat2(c,s,-s,c)*position.xz*aStyle.x;
      transformed.y+=position.y*aStyle.y-(aStyle.w<0. ? .012 : 0.);
      vTip=position.y;
      vFine = (aStyle.z==5. || aStyle.z==6.) ? smoothstep(13.,52.,dist) : 0.;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
      varying float vCover,vTip,vFine; uniform float uSnow;`,
      )
      .replace(
        "#include <map_fragment>",
        `
      float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      if(vCover<=dither) discard;
      #include <map_fragment>
      // Mip filtering joins neighbouring stems. Convert that coverage
      // back to scattered samples, without a second texture lookup.
      if (vFine>0. && diffuseColor.a < .22 + dither*.63*vFine) discard;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.8,.86)*diffuse, uSnow*smoothstep(.15,.83,vTip));`,
      );
  };
  mat.customProgramCacheKey = () => "valley-distant-meadow-paired";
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
  const close: Stem[] = [];
  let refilled = false;
  function put(x: number, y: number, z: number, turn: number, w: number, h: number, kind: number, edge: number) {
    if (count === CAPACITY) return;
    root.setXYZW(count, x, y, z, turn);
    style.setXYZW(count++, w, h, kind, edge);
  }
  function begin(x: number, z: number, boxes: Clearing[]) {
    refilled = previous !== boxes || Math.hypot(x - x0, z - z0) > REFILL;
    if (refilled) {
      close.length = 0;
      previous = boxes;
      x0 = x;
      z0 = z;
      count = 0;
      const cx = Math.floor(x / CELL),
        cz = Math.floor(z / CELL);
      for (let i = cx - RANGE; i <= cx + RANGE; i++)
        for (let j = cz - RANGE; j <= cz + RANGE; j++) {
          if ((i - cx) ** 2 + (j - cz) ** 2 > RANGE * RANGE) continue;
          const id = (((i % RING) + RING) % RING) * RING + (((j % RING) + RING) % RING);
          let cell = cells[id];
          if (cell?.i !== i || cell.j !== j) cells[id] = cell = { i, j, roots: stand(i, j, land) };
          for (const p of cell.roots) {
            const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
            if (d2 > FAR * FAR || cleared(p.x, p.z, boxes, p.w * .52 + .08)) continue;
            put(p.x, p.y, p.z, p.turn, p.w, p.h, p.kind, -STAND_EDGE);
            if (d2 <= GUARD * GUARD) close.push(p);
          }
        }
      base = count;
    }
    count = base;
    return refilled ? close : null;
  }
  function finish() {
    geom.instanceCount = count;
    for (const a of [root, style]) {
      // The meadow prefix stays fixed between refills. Do not lose an
      // earlier pending upload if the renderer skipped a hidden frame.
      const offset = refilled || a.updateRanges.length ? 0 : base;
      if (count === offset) continue;
      a.clearUpdateRanges();
      a.addUpdateRange(offset * 4, (count - offset) * 4);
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
