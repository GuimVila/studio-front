import { trailHat } from "./hats";
import { ankleRig, ankleShape } from "./ankles";
import { footRadius, footHeight, footLength, footRest } from "./sole";
import { snowWell, wellTree } from "./snowWell";
import { classic, fabric, weaveWidth, weaveHeight, type Textile } from "./weaves";
import { camp, campTree } from "./charcoalCamp";
import { bankTree } from "./fishingRack";
import { chestnut, groveTree } from "./chestnut";
import { besideRail, lineAt, railGrade, railwayClearing, type Line } from "./railway";
import { rockShelter, cutShelter, sheltered, type Alcove } from "./rockShelter";
import { mill } from "./riverMill";
import { rimClearing, terrace } from "./windTerrace";
import { soundBench } from "./soundBench";
import { lookoutTower } from "./lookoutTower";
import { hasRidgeTrail, ridgeTrails, trailSteps, RidgePaving } from "./ridgeTrails";
import { keep } from "./lookouts";
import { landscapeRanges, TerrainCover, terrainView } from "./terrainView";
import { coarseTerrain } from "./coarseTerrain";
import { indexRiverSurface } from "./riverSurface";
import { surfaceGrid } from "./surfaceGrid";
import { CONTACT, mallet, swing } from "./craftMotion";
import { peakField } from "./peakField";
import type { FarmOcclusion } from "./farmOcclusion";
import { heathCover } from "./plantPatches";
import { furMaps, furPhysical, landscapeLights, landscapeShadows } from "./surfaceLight";
// Builds the 3D world with Three.js: a stylised Montseny, made in code (no external images).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { farmhouseWalls } from "./masonry";
import { advanceGait, HoofPlant, hoofPath, solveLeg, pawGait } from "./gait";
import { faceDetails, fitSaddle, newtDetails, goshawk } from "./wildlife";
import { addIris, scarfEnd } from "./characterDetails";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PLACES, ZONES, type PlaceState } from "~/composables/game/useWorldData";
import type { Look } from "~/composables/game/useCharacter";

export type Station = "winter" | "spring" | "summer" | "autumn";

/* ---------- reproducible randomness ---------- */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Trees on exposed slopes become shorter before the last stands thin out.
// Use the final position, without consuming forest randomness or renumbering
// felled trees. A sheltered fold can keep taller trees at the same elevation.
export function treelineScale(x:number, z:number, height:number) {
  if (height <= 43 || z >= 135) return 1;
  const shelter = 3*Math.sin(.047*x+.031*z)+2*Math.cos(.067*z-.026*x);
  return 1-.64*smooth(48+shelter,81+shelter,height)*(1-smooth(5,135,z));
}

// Shared by the ground colour, the footprints and the blueprint above it.
export const snowElevation = (x: number, h: number) => h + Math.sin(x * .13) * 3.5;
export const winterSnow = (x: number, h: number) => smooth(87, 96, snowElevation(x, h));

/* ---------- world size ---------- */
// 2.6 × 2 km. It was 900 × 700, then 1300 × 1000 (owner, 17-12-2026); the free-world proposal asked for about 5 km²
// (owner, 22-12-2026). Everything that existed stays where it was, in the middle: the new land is all around it.
export const WORLD = { W: 2600, D: 2000 };
// Interpolate the same two triangles as the high-detail ground mesh. The
// underlying height field also has bumps too fine for that mesh to display.
export const surfaceHeight = surfaceGrid(heightAt);

// Reject loose debris and roots on faces steeper than their footprint.
export function steepFace(x: number, z: number, span = .5) {
  const dx = surfaceHeight(x + span, z) - surfaceHeight(x - span, z);
  const dz = surfaceHeight(x, z + span) - surfaceHeight(x, z - span);
  return dx * dx + dz * dz > 3.24 * span * span;
}

export const GROUND_TILE = 200; // metres
const AREA_GROWTH = (WORLD.W * WORLD.D) / (900 * 700); // scatter counts keep the same density
// the wonders: four places made only to be beautiful, out in the new land, each with a track from the nearest village
export const WONDERS = {
  beechFog: { x: 480, z: -360, r: 140, name: "la fageda de la boira", from: "mescla", end: [480, -360] as [number, number] },
  waterfall: { x: -600, z: 250, r: 75, top: 820, name: "el salt d'aigua", from: "harmonia", end: [-478, 252] as [number, number] },
  rocks: { x: 470, z: 360, r: 75, name: "les roques estranyes", from: "edicio", end: [470, 360] as [number, number] },
  clearing: { x: -470, z: 400, r: 55, name: "la clariana de les cuques de llum", from: "llenguatge-musical", end: [-470, 400] as [number, number] },
};
// the pool at the foot of the waterfall (the cliff face looks east)
export const WATERFALL_POOL: [number, number, number] = [WONDERS.waterfall.x + WONDERS.waterfall.r + 14, WONDERS.waterfall.z, 11];
// which wonder you are in (by its centre; the waterfall counts from its pool)
export function wonderAt(x: number, z: number): keyof typeof WONDERS | null {
  for (const [k, w] of Object.entries(WONDERS) as [keyof typeof WONDERS, (typeof WONDERS)[keyof typeof WONDERS]][]) {
    const [cx, cz, r] = k === "waterfall" ? [WATERFALL_POOL[0] + 10, WATERFALL_POOL[1], 55] : [w.x, w.z, w.r];
    if (Math.hypot(x - cx, z - cz) < r) return k;
  }
  return null;
}
const ESC = 4; // the original relief was drawn at 1/4

/* ---------- geography: the real Montseny, to scale ----------
   The world spans 2.36° to 2.60° longitude and 41.68° to 41.82° latitude (about 20 × 15.5 km).
   1 unit ≈ 22 m horizontally; height is drawn at 0.06 units per metre (exaggerated 1.3 times
   relative to horizontal, as in relief maps: otherwise, from the valley, the massif looks like a hill).
   North is −z. Peak and village positions come from real coordinates
   (Diputació de Barcelona, Gran Enciclopèdia Catalana); rivers follow the general course.
   No real name appears in the game: each village is a knowledge zone. */
const LON0 = 2.48, LAT0 = 41.7525, KX = 3752, KZ = 5022;
export const geo = (lat: number, lon: number): [number, number] => [Math.round((lon - LON0) * KX), Math.round(-(lat - LAT0) * KZ)];
const M = 0.06; // units per metre of height
// peaks and masses: [x, z, metres, radius]
const PEAKS: [number, number, number, number][] = [
  [...geo(41.7765, 2.4349), 1706, 175], // the highest peak
  [...geo(41.7893, 2.4439), 1705, 140],
  [...geo(41.806, 2.387), 1697, 165],
  [-290, -245, 1250, 80], // ridge between the north-west peaks, with the pass in the middle
  [-215, -210, 1200, 75],
  [-430, 0, 1250, 150], // plateau to the west
  [-75, -25, 760, 110], // spurs towards the south-east (low: the massif must be visible from the valley)
  [5, -175, 950, 105],
  [60, -290, 800, 120],
  [200, 350, 500, 130], // range south of the valley
  [-260, 380, 420, 120],
  [WONDERS.beechFog.x + 20, WONDERS.beechFog.z - 20, 950, 150], // the beech wood's hill, in the new north-east
  [610, 150, 620, 140], // low hills in the new land, east and west, so it isn't flat
  [-560, -330, 1050, 160],
  [-640, 40, 700, 120],
  // the outer land (22-12-2026): ranges and lone hills between the new rivers, none as high as the massif
  [950, -620, 980, 200], [1150, -300, 640, 150], // north-east
  [900, 430, 560, 170], [1180, 560, 480, 150], // east
  [620, 760, 520, 180], [-150, 560, 400, 130], // south
  [-750, 620, 520, 170], [-1100, 650, 430, 140], // south-west
  [-1000, -380, 820, 190], [-1150, 340, 560, 160], // west
  [-900, -760, 760, 180], [120, -640, 620, 160], [560, -640, 560, 150], // north
];
type River = { points: THREE.Vector2[]; alt: number[]; run: number[]; outlet?: { r: number; i: number } };
function river(ctrl: [number, number, number][]): River {
  const curve = new THREE.SplineCurve(ctrl.map(([x, z]) => new THREE.Vector2(x, z)));
  const n = Math.round(curve.getLength() / 1.5);
  const points: THREE.Vector2[] = [], alt: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    points.push(curve.getPoint(t));
    const f = t * (ctrl.length - 1), k = Math.min(ctrl.length - 2, Math.floor(f));
    const metres = ctrl[k]![2], fall = metres - ctrl[k + 1]![2];
    alt.push((metres - fall * (f - k)) * M);
  }
  const run = [0];
  for (let i = 1; i < points.length; i++) run.push(run[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
  return { points, alt, run };
}
const RIVERS: River[] = [
  // the big river: rises below the north-west pass, runs down through the mountain village and the valley, and turns east
  river([[-262, -226, 1100], [-300, -150, 800], [-318, -50, 520], [-275, 60, 380], [-200, 180, 250], [-145, 262, 200], [-60, 300, 170], [44, 322, 150], [140, 262, 135], [220, 182, 125], [330, 140, 110], [455, 118, 95], [560, 108, 82], [660, 96, 70], [780, 120, 62], [900, 190, 54], [1020, 230, 46], [1150, 210, 40], [1310, 220, 34]]),
  // stream coming down from the reservoir through the village on the eastern slope
  river([[-110, -95, 1330], [-62, -102, 1120], [-5, -45, 800], [55, 35, 420], [94, 95, 195], [140, 150, 150], [214, 186, 126]]),
  // north-east stream
  river([[-60, -345, 900], [40, -332, 500], [135, -322, 290], [230, -258, 230], [330, -190, 170], [455, -120, 130], [560, -112, 112], [660, -104, 96], [780, -60, 84], [900, 20, 72], [990, 120, 58], [1020, 228, 47]]), // it now joins the big river in the east
  // stream coming down through the village on the north-eastern slope to the valley
  river([[35, -185, 900], [120, -128, 420], [215, -45, 230], [292, 18, 170], [338, 138, 109]]),
  // the outer land: a river along the south, running west; one down from the western plateau; one across the north, running east
  river([[200, 480, 330], [120, 600, 250], [-20, 700, 200], [-200, 760, 170], [-420, 800, 150], [-700, 840, 130], [-1000, 880, 110], [-1310, 900, 95]]),
  river([[-700, -40, 560], [-820, -120, 420], [-950, -140, 330], [-1080, -60, 260], [-1180, 80, 200], [-1310, 140, 170]]),
  river([[-520, -420, 800], [-480, -560, 520], [-380, -700, 380], [-200, -800, 300], [0, -860, 260], [250, -900, 230], [520, -880, 200], [800, -930, 170], [1050, -960, 150], [1310, -940, 135]]),
  // Two fictional side valleys. Keep a level reach across each lake and
  // follow the fall line beyond its outlet until meeting the next river.
  river([[944, -620, 865], [952, -566, 781], [978, -521, 617], [998, -484, 432], [1010, -430, 432], [1030, -378, 432], [1025, -340, 378], [991, -255, 294], [960, -125, 179], [920, -53, 117], [900, 20, 72]]),
  river([[-1050, 353, 354], [-1020, 400, 309], [-977, 455, 268], [-941, 493, 231], [-900, 520, 231], [-894, 566, 231], [-850, 615, 202], [-870, 720, 166], [-840, 859, 121]]),
  // The headstream, falling sheet and outlet share the lip and pool levels.
  river([[-614, 256, 863], [-592, 259, 850], [-568, 248, 841], [-545, 251, 833], [-529, 250, 827]]),
  river([[-511, 250, 205], [-501, 255, 205], [-478, 282, 200], [-421, 333, 189], [-409, 430, 174], [-467, 517, 162], [-514, 667, 155], [-477, 752, 151], [-450, 804, 148]]),
];
// A confluence must share one level across the full width of both
// ribbons. Ease the last few metres into that level, including bends
// where the banks meet before their centrelines do.
export const confluences = [[1,0],[2,0],[3,0],[7,2],[8,4],[10,4]] as const;
for (const [tributary,main] of confluences) {
  const branch=RIVERS[tributary]!, trunk=RIVERS[main]!;
  const end=branch.points.at(-1)!;
  let joint=0;
  for (let i=1;i<trunk.points.length;i++)
    if (trunk.points[i]!.distanceToSquared(end)<trunk.points[joint]!.distanceToSquared(end)) joint=i;
  // Curve through the mouth and end exactly on the downstream tangent.
  // This is the same centreline used by the bed, the water and the board.
  const mouth=trunk.run[joint]!;
  while (trunk.run[joint]! < mouth+9) joint++;
  const last=branch.points.length-1;
  let start=last;
  while (branch.run[last]!-branch.run[start]! < 20) start--;
  const a=branch.points[start]!, b=trunk.points[joint]!;
  const from=a.clone().sub(branch.points[start-1]!).setLength(11).add(a);
  const to=b.clone().sub(trunk.points[joint+1]!).setLength(7).add(b);
  const bend=new THREE.CubicBezierCurve(a,from,to,b);
  for (let i=start+1;i<=last;i++) {
    branch.points[i]=bend.getPointAt((i-start)/(last-start));
    branch.run[i]=branch.run[i-1]!+branch.points[i]!.distanceTo(branch.points[i-1]!);
  }
  branch.outlet={r:main,i:joint};
  const level=trunk.alt[joint]!;
  for (const r of [branch,trunk]) {
    const at = r === branch ? r.run.at(-1)! : r.run[joint]!;
    for (let i=0;i<r.alt.length;i++) {
      const d=Math.abs(r.run[i]!-at);
      if (d>=31) continue;
      const blend=smooth(13,31,d);
      r.alt[i]=level+(r.alt[i]!-level)*blend;
    }
  }
}
// The two banks follow different contours. Keep the downhill centreline
// intact for racing, but let the channel narrow at springs and open into pools.
function bankWidth(r: River, i: number, side: number): number {
  const d = r.run[i]!, t = d / r.run[r.run.length - 1]!;
  let scale = r === RIVERS[0] ? 3.15 + 1.53 * t : 2.45;
  const p = r.points[i]!;
  if (p.x > -340 && p.x < 94 && p.y < 0 && p.y > -360) {
    for (const [x,z,radius] of POOLS) {
      if (Math.abs(x-p.x)>24 || Math.abs(z-p.y)>24) continue;
      scale += Math.min(2.4,radius*.37) * (1-smooth(1, radius*1.72,Math.hypot(p.x-x,p.y-z)));
    }
  }
  // The pool outlet already carries a full stream when it exits the rim.
  const width = THREE.MathUtils.lerp(r === RIVERS[10] ? 2.67 : .48, scale + .54 * Math.sin(d * .143 + side * 1.38)
    + .39 * Math.sin(d * .347 + side * 2.1) + .21 * Math.sin(d * .86 + side), smooth(0, 31, d));
  if (r.outlet && r.run.at(-1)!-d<10) {
    const next=bankWidth(RIVERS[r.outlet.r]!,r.outlet.i,side);
    return THREE.MathUtils.lerp(next,width,smooth(0,10,r.run.at(-1)!-d));
  }
  if (r === RIVERS[0] && side === 1 && Math.abs(p.x - mill.x) < 15) {
    // Cut a short, deep mill leat. Bank noise cannot intrude on the floats.
    return THREE.MathUtils.lerp(7.6, width, smooth(4, 15, Math.abs(p.x - mill.x)));
  }
  return width;
}

// A short list per 16 m cell avoids scanning all rivers in terrain generation.
// Use the actual nearest segment for the bed rather than the nearest sampled point.
const channels = new Map<number, { river: River; index: number }[]>();
const reachKey = (x: number, z: number) => x * 512 + z;
for (const river of RIVERS) for (let index = 0; index + 1 < river.points.length; index++) {
  const a = river.points[index]!, b = river.points[index + 1]!;
  const reach = { river, index };
  // Only the perched headstream needs a wide shoulder on the plateau.
  const pad = river === RIVERS[9] ? 20 : 10;
  for (let x = Math.floor((Math.min(a.x, b.x) - pad) / 16); x <= Math.floor((Math.max(a.x, b.x) + pad) / 16); x++)
    for (let z = Math.floor((Math.min(a.y, b.y) - pad) / 16); z <= Math.floor((Math.max(a.y, b.y) + pad) / 16); z++) {
      const key = reachKey(x, z);
      if (!channels.has(key)) channels.set(key, []);
      channels.get(key)!.push(reach);
    }
}
function channelAt(x: number, z: number, radius = 10) {
  const near = channels.get(reachKey(Math.floor(x / 16), Math.floor(z / 16)));
  if (!near) return null;
  let best = radius * radius, r: River | undefined, i = 0, u = 0, side = 0;
  for (const { river, index } of near) {
    const a = river.points[index]!, b = river.points[index + 1]!;
    const dx = b.x - a.x, dz = b.y - a.y, px = x - a.x, pz = z - a.y;
    const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
    const sq = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
    if (sq >= best) continue;
    best = sq; r = river; i = index; u = t; side = dx * pz > dz * px ? 1 : -1;
  }
  if (!r) return null;
  const mix = THREE.MathUtils.lerp;
  return {
    headstream: r === RIVERS[9],
    distance: Math.sqrt(best), y: mix(r.alt[i]!, r.alt[i + 1]!, u) - .4,
    run: mix(r.run[i]!, r.run[i + 1]!, u),
    width: mix(bankWidth(r, i, side), bankWidth(r, i + 1, side), u),
  };
}
const RIVER_POINTS = RIVERS.flatMap((r) => r.points);
export const riverPoints = () => RIVER_POINTS;
export const rivers = () => RIVERS.map((r) => r.points);
// for riding the current: centre line (downstream order), height of the bed line and half width of the water
export const riverCourses = () => RIVERS.map((r) => ({
  points: r.points, alt: r.alt, outlet: r.outlet,
  halfWidth: (i: number) => {
    const width = Math.min(bankWidth(r, i, -1), bankWidth(r, i, 1));
    if (r !== RIVERS[0]) return width;
    // Keep the rider in the main current alongside the projecting bearings.
    const blend = smooth(4, 13, Math.abs(r.points[i]!.x - mill.x));
    return THREE.MathUtils.lerp(Math.min(3.55, width), width, blend);
  },
}));
// reservoir (in the upper valley, below the peaks) and pools along the streams
export const POOLS: [number, number, number][] = [
  [-62, -102, 13],
  [14, -20, 6],
  [70, -329, 6],
  [-310, -110, 6],
  WATERFALL_POOL,
  // The two broad, level reaches of the side streams.
  [1010, -430, 46],
  [-900, 520, 38],
];

// Anchor the falling sheets to the final, asymmetric river cross section.
export const waterfallLip = (() => {
  const r = RIVERS[9]!, i = r.points.length - 1, p = r.points[i]!;
  const tangent = p.clone().sub(r.points[i-1]!).normalize();
  const left = bankWidth(r,i,1), right = bankWidth(r,i,-1);
  const mid = (left-right)*.5;
  return { x: p.x, z: p.y + mid*tangent.x, y: r.alt[i]! - .4,
    across: -tangent.y/tangent.x, width: (left+right)*tangent.x };
})();

/* ---------- paths: tracks between zones and footpaths to each place ---------- */
// where the far stations stand (east, south, west, north), and the tracks that reach them and the lakes
export const OUTER_STATIONS: [number, number][] = [[1000, 330], [-300, 660], [-1010, 60], [220, -760]];
const OUTER_TRACKS: [string | [number, number], number, number][] = [
  ["edicio", 1000, 330], ["llenguatge-musical", -300, 660], ["disseny-de-so", -1010, 60], ["mescla", 220, -760],
  [[1000, 330], 1010, -372], [[-300, 660], -852, 540], // to the shore of each lake
];
export type Path = { points: THREE.Vector2[]; wide: number; track: boolean };
// tracks between zones: they roughly follow the real roads between the villages
const TRACKS: [string, string][] = [
  ["fonaments", "llenguatge-musical"], ["llenguatge-musical", "harmonia"], ["harmonia", "disseny-de-so"],
  ["fonaments", "produccio"], ["produccio", "edicio"], ["edicio", "gravacio"], ["gravacio", "mescla"],
  ["edicio", "mescla"], ["disseny-de-so", "gravacio"],
];
function meander(A: THREE.Vector2, B: THREE.Vector2, R: () => number, amplitude: number): THREE.Vector2[] {
  const d = A.distanceTo(B);
  const n = Math.max(2, Math.round(d / 40));
  const dir = B.clone().sub(A).normalize();
  const perp = new THREE.Vector2(-dir.y, dir.x);
  const ctrl = [A.clone()];
  for (let i = 1; i < n; i++) ctrl.push(A.clone().lerp(B, i / n).add(perp.clone().multiplyScalar((R() - 0.5) * 2 * amplitude)));
  ctrl.push(B.clone());
  return new THREE.SplineCurve(ctrl).getSpacedPoints(Math.max(8, Math.round(d / 1.2)));
}
// From the pool, contour around the northern shoulder before gaining the rim.
export const summitTrail = new THREE.SplineCurve([
  [-478,252], [-497,222], [-503,192], [-531,166], [-565,151], [-608,158], [-625,178], [-613,204], [-584,214], [-547,232],
].map(([x,z]) => new THREE.Vector2(x,z))).getSpacedPoints(235);
const WORLD_PATHS: Path[] = (() => {
  const R = rng(31);
  const items: Path[] = [];
  const hub: Record<string, THREE.Vector2> = Object.fromEntries(ZONES.map((z) => [z.slug, new THREE.Vector2(z.centre[0], z.centre[1])]));
  for (const [a, b] of TRACKS) items.push({ points: meander(hub[a]!, hub[b]!, R, 28), wide: 2.6, track: true });
  for (let k = 0; k < PLACES.length; k++) R(); // the paths to the places are laid further down, once the places have their final spot
  for (const w of Object.values(WONDERS)) items.push({ points: meander(hub[w.from]!, new THREE.Vector2(w.end[0], w.end[1]), R, 30), wide: 2.2, track: true });
  // the outer land: a track from the nearest village out to each far station, and on to the two lakes
  for (const [from, x, z] of OUTER_TRACKS) items.push({ points: meander(typeof from === "string" ? hub[from]! : new THREE.Vector2(from[0], from[1]), new THREE.Vector2(x, z), R, 34), wide: 2.2, track: true });
  items.push({ points: summitTrail, wide: 2.4, track: false });
  return items;
})();
export const worldPaths = () => village.paths;
export const lookoutRoutes = () => village.routes;
/** Whether a building stands here or right next to it: nothing grows against its walls or in front of its door. */
export function builtNear(x: number, z: number) {
  if (snowWell.clear(x,z) || camp.clear(x,z) || rimClearing(x,z) || railwayClearing(x,z) || ((x-chestnut.x)**2+(z-chestnut.z)**2)<4.4**2) return true;
  // Leave the dry floor and the approach clear of shrubs and fallen logs.
  if (x > -430 && x < 430 && z > -330 && z < 330) {
    for (const c of caves()) {
      if (Math.abs(x-c.x)>10 || Math.abs(z-c.z)>10) continue;
      const v = (x-c.x)*c.fx + (z-c.z)*c.fz;
      if (v>-5 && v<7.5 && Math.abs((x-c.x)*c.fz-(z-c.z)*c.fx)<3.3) return true;
    }
  }
  for (const l of PLACES) if (Math.abs(l.pos[0] - x) < 14 && Math.hypot(l.pos[0] - x, l.pos[1] - z) < (l.zone === "fonaments" ? 14 : 10.5)) return true;
  for (const m of MARKERS) if (Math.hypot(m.x - x, m.z - z) < 13) return true;
  return false;
}
export const POLES = ZONES.map((z) => z.centre); // signposts at the crossroads

/* ---------- precomputed grids (1 unit per cell) ---------- */
const GW = WORLD.W + 1, GD = WORLD.D + 1;
// whole numbers in two bytes instead of four-byte decimals: half the memory, and the land is big. k: steps per unit
// (distances to 1/64, heights to 1/128)
type Grid = { a: Uint16Array | Int16Array; k: number };
export function lakeRadius(radius: number, angle: number) {
  return radius * (.91 + .105 * Math.sin(angle * 3 + radius)
    + .079 * Math.cos(angle * 5 + .4) + .049 * Math.sin(angle * 9 + 1.1) + .027 * Math.sin(17 * angle));
}
// Only the plunge pool and the two lakes have a level surface. The
// others are widenings in a descending channel. Beneath the shore, stop
// the fan in the raised rim rather than projecting it over the next slope.
export const basins = POOLS.filter(p => p === WATERFALL_POOL || p[2] >= 20);
export function poolEdge(radius: number, angle: number) {
  return lakeRadius(radius,angle) + (radius < 20 ? 2.4 : 3.6);
}
export function basinGeometry(radius:number) {
  const ring = new THREE.CircleGeometry(1, radius < 20 ? 96 : 192);
  const position = ring.getAttribute("position");
  for(let i=1;i<position.count;i++) {
    const x=position.getX(i), z=-position.getY(i);
    const r=poolEdge(radius,Math.atan2(z,x));
    position.setXY(i,x*r,-z*r);
  }
  ring.setAttribute("flow",new THREE.BufferAttribute(new Float32Array(position.count*2),2));
  return ring;
}
let gRiver: Grid | null = null, gRiverH: Grid | null = null, gPath: Grid | null = null, gPathH: Grid | null = null;
function stamp(g: Grid, x: number, z: number, radius: number, h?: { arr: Grid; v: number }) {
  const cx = Math.round(x + WORLD.W / 2), cz = Math.round(z + WORLD.D / 2), r = Math.ceil(radius);
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const gx = cx + i, gz = cz + j;
    if (gx < 0 || gz < 0 || gx >= GW || gz >= GD) continue;
    const dx = gx - WORLD.W / 2 - x, dz = gz - WORLD.D / 2 - z, k = gz * GW + gx, cur = g.a[k]!;
    const d2 = dx * dx + dz * dz;
    if (d2 * g.k * g.k >= cur * cur) continue; // farther than what the cell already has: no square root needed (most cells)
    const d = Math.sqrt(d2);
    const q = Math.min(65535, Math.round(d * g.k));
    if (q < g.a[k]!) { g.a[k] = q; if (h) h.arr.a[k] = Math.round(h.v * h.arr.k); }
  }
}
function prepareRiver() {
  if (gRiver) return;
  gRiver = { a: new Uint16Array(GW * GD).fill(999 * 64), k: 64 };
  gRiverH = { a: new Int16Array(GW * GD), k: 128 };
  // each river valley is up to 70 units (about 1.5 km) wide
  for (const r of RIVERS) r.points.forEach((p, i) => { if (i % 2 === 0) stamp(gRiver!, p.x, p.y, r === RIVERS[9] ? 9 : 70, { arr: gRiverH!, v: r.alt[i]! }); });
}
// Build the northern shoulder once. A graded path alone would lift a thin
// strip tens of metres above the old valley, with sheer drops on both sides.
// The upper envelope of rounded spurs supports it all the way to the cliff.
const shoulderX=-680, shoulderZ=94, shoulderWidth=212, shoulderDepth=161;
const shoulder=new Uint16Array(shoulderWidth*shoulderDepth);
function raiseShoulder(grade:number[]) {
  for(let i=40;i<=185;i+=2) {
    const p=summitTrail[i]!, cx=p.x-shoulderX, cz=p.y-shoulderZ;
    const spread=.88+.16*Math.sin(.096*i)+.1*Math.cos(i*.21);
    for(let j=Math.max(0,Math.floor(cz)-49);j<=Math.min(shoulderDepth-1,cz+49);j++){
      for(let k=Math.max(0,Math.floor(cx)-49);k<=Math.min(shoulderWidth-1,cx+49);k++){
        const dx=cx-k,dz=cz-j;
        const dist=Math.sqrt(dx*dx+dz*dz);
        const h=grade[i]!-.46-.305*dist-.023*(dist/spread)**2;
        const n=j*shoulderWidth+k;
        if(h*128>shoulder[n]!) shoulder[n]=Math.round(h*128);
      }
    }
  }
}
function ridgeHeight(x:number,z:number) {
  const u=x-shoulderX,v=z-shoulderZ;
  if(u<0 || v<0 || u>=shoulderWidth-1 || v>=shoulderDepth-1) return 0;
  const i=Math.floor(u),j=Math.floor(v),t=u-i,f=v-j,n=j*shoulderWidth+i,m=n+shoulderWidth;
  return ((shoulder[n]!*(1-t)+shoulder[n+1]!*t)*(1-f)+(shoulder[m]!*(1-t)+shoulder[m+1]!*t)*f)/128;
}
function prepare() {
  if (gPath) return;
  prepareRiver();
  gPath = { a: new Uint16Array(GW * GD).fill(99 * 64), k: 64 };
  gPathH = { a: new Int16Array(GW * GD), k: 128 };
  for (const c of WORLD_PATHS) {
    // the path's height is the smoothed relief: cut and fill, like a real track
    const hs = c.points.map((p) => baseRelief(p.x, p.y));
    const smoothed = hs.map((_, i) => { let t = 0, n = 0; for (let k = -6; k <= 6; k++) { const v = hs[i + k]; if (v !== undefined) { t += v; n++; } } return t / n; });
    if (c.points === summitTrail) {
      // Preserve the approaches. The climb follows a continuous grade
      // instead of tracing the near-vertical cliff below the trail.
      const start = hs[0]!, top = hs[hs.length - 1]!;
      for (let i = 0; i < hs.length; i++) smoothed[i] = THREE.MathUtils.lerp(start, top, smooth(.05,.81,i/(hs.length-1)));
      raiseShoulder(smoothed);
    }
    c.points.forEach((p, i) => stamp(gPath!, p.x, p.y, c.wide + 4, { arr: gPathH!, v: smoothed[i]! }));
  }
}
function sampleGrid(grid: Grid, x: number, z: number) {
  const g = grid.a;
  const fx = Math.min(GW - 1.001, Math.max(0, x + WORLD.W / 2)), fz = Math.min(GD - 1.001, Math.max(0, z + WORLD.D / 2));
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const a = g[iz * GW + ix]!, b = g[iz * GW + ix + 1]!, c = g[(iz + 1) * GW + ix]!, d = g[(iz + 1) * GW + ix + 1]!;
  return ((a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz) / grid.k;
}
export function riverDistance(x: number, z: number) { prepare(); return Math.min(99, sampleGrid(gRiver!, x, z)); }
function seededPath(x: number, z: number) { prepare(); return sampleGrid(gPath!, x, z); }
export function pathDistance(x: number, z: number) {
  return village.inside(x,z) ? village.distance(x,z) : seededPath(x,z);
}


// A stone on the paved switchbacks should still be collectible nearby.
// Search outward without advancing either the landscape or the pickup RNG.
// At forks and hairpins check the distance to every lane, not just the first.
export function ridgeVerge(x: number, z: number, allowed: (x: number,z: number)=>boolean): [number,number] | null {
  if (!village.inside(x,z) || pathDistance(x,z) >= 1.65) return [x,z];
  const phase = x*7.32 + z*3.59;
  for (let ring=1;ring<=5;ring++) {
    for (let i=0;i<12;i++) {
      const angle = phase + i*Math.PI/6;
      const u=x+Math.cos(angle)*ring*.87, v=z+Math.sin(angle)*ring*.87;
      if (pathDistance(u,v)>=1.65 && allowed(u,v)) return [u,v];
    }
  }
  return null; // let the normal replenishment loop try another site
}

// Keep an adult bush clear of the path, including the soft verge and
// the apron in front of each farm. Small loose finds still belong there.
export function fruitBushSite(x: number, z: number) {
  return pathDistance(x, z) >= 3.2 && yardDistance(x, z) >= 3.2 && !steepFace(x, z, .85);
}

/* ---------- rocks and bushes: rounded, irregular shapes, not polygons ---------- */
export function lumpyGeometry(r: number, amp = 0.28, detail = 3, flatten = 0.78, noiseSeed = Math.random() * 100): THREE.BufferGeometry {
  // the icosahedron comes with every triangle separate: join the shared corners so the normals are smooth
  // (otherwise every stone is faceted, like a 1990s game)
  const raw = new THREE.IcosahedronGeometry(r, detail);
  raw.deleteAttribute("normal");
  const g = mergeVertices(raw);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // smooth noise at three scales: big, medium and small bumps
    const n = Math.sin(v.x * 2.1 + noiseSeed) * Math.cos(v.y * 2.7 + noiseSeed * 0.7) * 0.55
      + Math.sin(v.z * 4.3 + v.x * 3.1 + noiseSeed * 1.3) * 0.3
      + Math.sin(v.y * 9.7 + v.z * 7.9 + noiseSeed * 2.1) * 0.15;
    const rr = r * (1 + n * amp);
    p.setXYZ(i, v.x * rr, v.y * rr * flatten, v.z * rr);
  }
  g.computeVertexNormals();
  return g;
}
/* ---------- regions: each knowledge area has its own territory ---------- */
export function zoneOf(x: number, z: number): string {
  const wx = x + Math.sin(z * 0.03) * 14, wz = z + Math.cos(x * 0.03) * 14;
  let bestOne = ZONES[0]!.slug, dMin = Infinity;
  for (const zz of ZONES) { const d = (zz.centre[0] - wx) ** 2 + (zz.centre[1] - wz) ** 2; if (d < dMin) { dMin = d; bestOne = zz.slug; } }
  return bestOne;
}
const ZONE_COLOR: Record<string, THREE.Color> = Object.fromEntries(ZONES.map((z) => [z.slug, new THREE.Color(z.color)]));
// landmark of each region: visible from afar (right next to the central signpost)
// Fonaments has no landmark: its masies are real size and already seen from afar
export const MARKERS = ZONES.filter((z) => z.slug !== "fonaments").map((z) => ({ zone: z.slug, x: z.centre[0] - 10, z: z.centre[1] - 10 }));
// no building stands in a river: the places of each village and the big landmarks are pushed out of the water
// (it runs once, before anything is built or placed)
function keepOffRivers(p: { x: number; z: number }, clear: number) {
  for (let it = 0; it < 6; it++) {
    let best = Infinity, bx = 0, bz = 0;
    for (const q of RIVER_POINTS) {
      const d = Math.hypot(p.x - q.x, p.z - q.y);
      if (d < best) { best = d; bx = q.x; bz = q.y; }
    }
    if (best >= clear) return;
    const ox = p.x - bx, oz = p.z - bz, od = Math.hypot(ox, oz) || 1;
    p.x = bx + (ox / od) * (clear + 0.5); p.z = bz + (oz / od) * (clear + 0.5);
  }
}
for (const m of MARKERS) keepOffRivers(m, 26);
const towerSpokes = new Set<Path>();
// buildings at their real size need a street between them: push apart the ones that are too close, off the rivers,
// away from the landmark and the signpost of their region
{
  const fixed: [number, number, number][] = [
    ...MARKERS.map((m) => [m.x, m.z, 13.5] as [number, number, number]),
    ...ZONES.map((z) => [z.centre[0] + 4, z.centre[1] + 4, 2.5] as [number, number, number]),
  ];
  const rails = WORLD_PATHS.filter((c) => c.track).flatMap((c) => c.points.filter((_, k) => k % 3 === 0));
  const offRails = (a: { x: number; z: number }, clear: number) => {
    let best = Infinity, bx = 0, bz = 0;
    for (const q of rails) { const d = Math.hypot(a.x - q.x, a.z - q.y); if (d < best) { best = d; bx = q.x; bz = q.y; } }
    if (best >= clear) return;
    const ox = a.x - bx, oz = a.z - bz, od = Math.hypot(ox, oz) || 1;
    a.x = bx + (ox / od) * (clear + 0.5); a.z = bz + (oz / od) * (clear + 0.5);
  };
  // the room each building needs around its middle: a masia with its shed, or one of the other buildings
  const loose = PLACES.map((l) => ({ l, x: l.pos[0], z: l.pos[1], r: l.zone === "fonaments" ? 15 : 10.5 }));
  for (let pass = 0; pass < 150; pass++) {
    for (let i = 0; i < loose.length; i++) {
      const a = loose[i]!;
      for (let j = i + 1; j < loose.length; j++) {
        const b = loose[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, need = a.r + b.r;
        if (d >= need) continue;
        const push = (need - d) / 2 + 0.05;
        a.x -= (dx / d) * push; a.z -= (dz / d) * push; b.x += (dx / d) * push; b.z += (dz / d) * push;
      }
      for (const [fx, fz, fr] of fixed) {
        const dx = a.x - fx, dz = a.z - fz, d = Math.hypot(dx, dz) || 0.01;
        if (d < fr + a.r) { a.x = fx + (dx / d) * (fr + a.r + 0.05); a.z = fz + (dz / d) * (fr + a.r + 0.05); }
      }
      offRails(a, a.r + 3.5);
      keepOffRivers(a, 15);
    }
  }
  for (const a of loose) a.l.pos = [a.x, a.z];
  // a path from the middle of each region to every one of its places
  const R = rng(57);
  for (const l of PLACES) {
    const z = ZONES.find((o) => o.slug === l.zone)!;
    const spur = { points: meander(new THREE.Vector2(...z.centre), new THREE.Vector2(...l.pos), R, 7), wide: 1.5, track: false };
    WORLD_PATHS.push(spur);
    if (hasRidgeTrail(l.id)) towerSpokes.add(spur);
  }
}

// Only replace the village spokes. The older lines are still needed
// for seeded props, the original relief and stable saves.
const ridgePaving = new RidgePaving();
export function footSurface(x:number,z:number,hoof=false) {
  const h=surfaceHeight(x,z);
  return village.inside(x,z) ? ridgePaving.support(x,z,h,hoof) : h;
}

const village = ridgeTrails(PLACES, WORLD_PATHS.filter(path => !towerSpokes.has(path)));

export function buildRidgePaving() {
  return trailSteps(village.routes,surfaceHeight,ridgePaving);
}

/* ---------- caves: on the slopes, facing downhill ---------- */
export type Cave = Alcove;
let _caves: Cave[] | null = null;
export function caves(): Cave[] {
  if (_caves) return _caves;
  const out: Cave[] = [];
  for (let gz = -320; gz <= 320 && out.length < 7; gz += 9) {
    for (let gx = -420; gx <= 420 && out.length < 7; gx += 9) {
      const h = terrainRelief(gx, gz);
      if (h < 30 || h > 77) continue;
      const dx = terrainRelief(gx + 3, gz) - terrainRelief(gx - 3, gz), dz = terrainRelief(gx, gz + 3) - terrainRelief(gx, gz - 3);
      if (Math.hypot(dx, dz) < 3.2) continue; // the slope has to be steep enough
      if (seededPath(gx, gz) < 9 || riverDistance(gx, gz) < 12) continue;
      if (PLACES.some((l) => Math.hypot(gx - l.pos[0], gz - l.pos[1]) < 30)) continue;
      if (out.some((c) => Math.hypot(gx - c.x, gz - c.z) < 120)) continue;
      const dir = Math.atan2(-dx, -dz), fx = Math.sin(dir), fz = Math.cos(dir);
      const floor = terrainRelief(gx + fx * 3.2, gz + fz * 3.2);
      out.push({ x: gx, z: gz, dir, fx, fz, floor });
    }
  }
  _caves = out;
  return out;
}

/** The landmark of each region is its building, a little bigger. */
export const MARKER_SCALE = 1.3;
/** The buildings of each region at their real size, for a body 1.22 m wide: how far the door is from the middle (towards +z),
 *  how tall they are, and the circles that make them solid. */
export const PLACE_SIZE: Record<string, { front: number; top: number; solids: [number, number, number][] }> = {
  "llenguatge-musical": { front: 2.5, top: 20.5, solids: [[0, 0, 3.1]] }, // bell tower
  harmonia: { front: 1.6, top: 4.4, solids: [[0, 0, 1.3], ...Array.from({ length: 9 }, (_, k) => { const a = Math.PI / 2 + ((k + 0.5) / 9) * Math.PI * 2; return [Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0.75] as [number, number, number]; })] }, // standing stones
  produccio: { front: 3.25, top: 7, solids: [[-2.8, 0, 3.3], [0, 0, 3.3], [2.8, 0, 3.3]] }, // workshop
  gravacio: { front: 4.1, top: 7, solids: [[0, -1.2, 4.3], [-4.5, 0.5, 2.5], [4.3, 0.2, 2.3], [-1.9, 2.9, 1], [1.9, 2.9, 1]] }, // cave
  edicio: { front: 3.15, top: 11.5, solids: [[0, 0, 3.3]] }, // mill
  mescla: { front: 3.3, top: 19.5, solids: [[0, 0, 3.4]] }, // lighthouse
  "disseny-de-so": { front: 4.6, top: 8.6, solids: [[0, 0, 4.8]] }, // hillside lookout
};
/** The masia of Fonaments: half its depth (the door is on the +z front), and the circles that make it solid (house and side shed). */
// Trampled yards break up the grass at each farmhouse and lead out towards the paths.
const farmsteads = PLACES.filter(l => l.zone === "fonaments").map(l => l.pos);
export function yardDistance(x: number, z: number) {
  for (const [cx, cz] of farmsteads) {
    const dx = x - cx, dz = z - cz;
    if (Math.abs(dx) > 15 || dz < -8 || dz > 18) continue;
    const apron = Math.max(Math.abs(dx) - 5.2, Math.abs(dz - 4.5) - 2.5);
    // Follow the same bend as the individual flagstones at the first farmhouse.
    const paved = cx === farmsteads[0]?.[0] && cz === farmsteads[0]?.[1];
    const bend = paved ? Math.pow(Math.max(0, dz - 6.62) / 7.31, 1.44) * 4.23 : Math.max(0, dz - 6) * 0.55;
    const trail = Math.max(Math.abs(dx - bend) - (paved ? .73 : 0), dz - 13, 5 - dz);
    return Math.min(apron + 1.1, trail);
  }
  return 20;
}
export const MASIA = { frontZ: 5.5 };
// small circles along the walls, so the outline is straight to within a few centimetres
export const MASIA_SOLIDS: [number, number, number][] = [
  ...Array.from({ length: 11 }, (_, k) => k - 5).flatMap((x) => [-4, 4].map((z) => [x, z, 1.5] as [number, number, number])),
  ...Array.from({ length: 7 }, (_, k) => k - 3).flatMap((z) => [-5, 5].map((x) => [x, z, 1.5] as [number, number, number])),
  ...[-3, -2, -1, 0, 1].map((z) => [-9.6, z, 1.5] as [number, number, number]), // the shed
  ...[-8.6, -7.6].flatMap((x) => [-3, 1].map((z) => [x, z, 1.5] as [number, number, number])),
];

/* ---------- relief ---------- */
// the riverside wood opens into glades here and there
const riversideWood = (x: number, z: number) => Math.sin(x * 0.06 + Math.sin(z * 0.05) * 2) <= 0.4;
/** How wooded the ground is where you stand (0..1): riverside woods, the beech wood and the forest slopes. */
export function woodedAt(x: number, z: number, height?: number, dr = riverDistance(x, z), path?: number) {
  if (dr < 2.4 || (path ?? pathDistance(x, z)) < 2.6) return 0;
  if (dr < 34 && riversideWood(x, z)) return 1 - smooth(26, 34, dr);
  const w = WONDERS.beechFog;
  if (Math.hypot(x - w.x, z - w.z) < w.r) return 1;
  // Tile heights are Float32. Recheck a rounded boundary at full precision.
  const h = height === undefined || height === 34 || height === 76 ? heightAt(x, z) : height;
  if (h < 34 || h > 76) return 0;
  return (1 - smooth(0.1, 0.55, meadowsA(x, z))) * 0.8;
}
const meadowsA = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.02 + Math.sin(z * 0.0175) * 2);
// height in metres without rivers: the valley at 130 m and the peaks, which blend into each other
export const summits = PEAKS.slice(0, 3);
const peaksAt = peakField(PEAKS, WORLD.W, WORLD.D);
function mountainMetres(x: number, z: number, apron: boolean) {
  let m = peaksAt(x, z, 130 + 90 * smooth(350, -350, z));
  // ridges and gullies: the relief isn't smooth
  const mountainness = smooth(200, 900, m);
  m += mountainness * (70 * Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * Math.cos(z * 0.05) + 35 * Math.sin(x * 0.11 + z * 0.09));
  m += 18 * Math.sin(x * 0.07) * Math.cos(z * 0.06);
  // the waterfall's table mountain: a flat top and a sheer face all round
  const wf = WONDERS.waterfall;
  let dm = Math.hypot(x - wf.x, z - wf.z);
  // Recesses and buttresses around the rim, preserving the waterfall lip.
  if (Math.abs(dm - wf.r) < 17) {
    // Carry the outline of each southern spur down to the meadow.
    // Continuing the high frequencies radially can reverse the slope
    // and raise isolated cones several metres above the grass.
    const toe = apron && dm > wf.r+1 ? (1-(wf.r+1)/dm) * smooth(40,60,z-wf.z) : 0;
    const u = x - toe*(x-wf.x), v = z - toe*(z-wf.z);
    const cut = 2.9 * Math.sin(u * .17 + v * .29) + 1.46 * Math.sin(u * .46 - v * .53) + .57 * Math.cos(u * .93 + v);
    dm += cut * smooth(4, 17, Math.hypot(x - wf.x - wf.r, z - wf.z));
  }
  if (dm < wf.r + 10) m = Math.max(m, THREE.MathUtils.lerp(m, wf.top + 25 * Math.sin(x * 0.09) * Math.cos(z * 0.08), 1 - smooth(wf.r - 3, wf.r + 7, dm)));
  return m;
}
function baseRelief(x: number, z: number, apron=false) {
  prepareRiver();
  let h = mountainMetres(x, z, apron) * M;
  // rivers cut their way: near them the ground drops to the bed
  const dr = sampleGrid(gRiver!, x, z);
  if (dr < 70) {
    // At the waterfall the two reaches overlap in plan but are 37 m apart
    // vertically. Do not lift the valley or cut down the cliff between them.
    const wf = WONDERS.waterfall;
    const table = Math.hypot(x - wf.x,z - wf.z);
    const influence = smooth(wf.r + 6, wf.r + 29, table);
    if (influence > 0) h = THREE.MathUtils.lerp(h, sampleGrid(gRiverH!, x, z) + .4, influence * (1 - smooth(3,70,dr) ** .8));
  }
  return h + 0.7 * Math.sin(x * 0.11) * Math.cos(z * 0.09) + 0.35 * Math.sin(x * 0.27 + z * 0.21);
}
// Only level the actual footprint and room for the entrance. Leave space
// for an uphill approach between adjacent sites (some centres are 21 m apart).
const villageClearing = 18;
function foundationRadius(zone: string) {
  const size = PLACE_SIZE[zone];
  if (!size) return 9.5; // farmhouse and shed
  const extent = Math.max(...size.solids.map(([x,z,r]) => Math.hypot(x,z) + r));
  return Math.min(9.5, Math.max(6.6, extent + 1.8));
}
let _flats: { x: number; z: number; h: number; radius: number }[] | null = null;
const flats = () => (_flats ||= [
  ...PLACES.map((l) => ({ x: l.pos[0], z: l.pos[1], h: baseRelief(l.pos[0], l.pos[1]), radius: foundationRadius(l.zone) })),
  // Markers may have moved away from a river. Level their actual footprint.
  ...MARKERS.map(({x,z}) => ({x,z,h:baseRelief(x,z),radius:9.5})),
]);

// Keep the site survey on uncut terrain, independent of the order in
// which the detailed and coarse ground tiles are requested.
const levels = new Map<Line,number>();
// Recover the three distinct summit profiles after adding large-scale
// valley noise. Work above the tree line, away from trails and river beds.
// Keep the original survey for seeded forest generation.
function summitProfile(x: number, z: number, ground: number) {
  if (ground < 85 || x < -392 || x > -92 || z > -78 || z < -312) return ground;
  // Two profiles meet at the pass. Let both taper out instead of
  // switching to the second one at the boundary of the first.
  let height=ground;
  for (let i=0; i<summits.length; i++) {
    const [cx,cz,metres] = summits[i]!;
    const dx = x-cx, dz = z-cz, distance = Math.hypot(dx,dz);
    if (distance >= 39) continue;
    const along = .8*dz - .6*dx, across = .8*dx + .6*dz;
    const shoulder = Math.hypot(.68*along, 1.12*across);
    // Broad, sloping saddle, toothed rock spine and a rounded western dome.
    const loss = i === 0 ? .051 * Math.max(0, shoulder - 2) ** 1.42 :
      i === 1 ? .35 * Math.abs(across) + .162 * Math.abs(along) +
        .79 * (1 - Math.cos(along * .77)) * smooth(0, 5, distance) * (1-.7*smooth(8,19,distance)) :
        .023 * distance ** 1.58;
    const cap = metres * M - loss;
    const blend = smooth(16, 39, distance);
    // Continue the map's vertical exaggeration only across the open
    // crests. The three accents end before any path, stream or tree.
    // The saddle, the narrow spine and the dome read differently from
    // the valley. Keep the camera, feet, map and shadows on one surface.
    const spur = across + 2.8*Math.sin(.16*along);
    const radius = i === 0 ? Math.hypot(.84*along,1.14*spur) :
      i === 1 ? Math.hypot(.94*along,1.3*across) :
      Math.hypot(.94*along, across);
    const crest = 12.5 * (1-smooth(0,39,radius)) * (1-smooth(28,39,distance));
    height += (cap-ground)*(1-blend)*smooth(85,92,ground)
      + crest*smooth(88,94,ground);
  }
  return height;
}
export function heightAt(x: number, z: number) {
  const h = summitProfile(x,z,terrainRelief(x,z));
  if(Math.abs(x-snowWell.x)<12 && Math.abs(z-snowWell.z)<12) return snowWell.ground(x,z,h);
  if(x>153 && x<179 && z>-633 && z< -607) return camp.ground(x,z,h);
  if(x < -523 && x > -537 && z > 235 && z < 245) return terrace(x,z,h);
  const line = lineAt(x,z);
  if (line && sampleGrid(gRiver!,x,z)>7) {
    let y = levels.get(line);
    if(y===undefined) {
      y=terrainRelief(line.x,line.z);
      levels.set(line,y);
    }
    return railGrade(line,x,z,h,y);
  }
  if (x < -433 || x > 433 || z < -333 || z > 333) return h;
  for (const c of caves()) {
    if (Math.abs(x-c.x) < 13 && Math.abs(z-c.z) < 13) return cutShelter(c,x,z,h);
  }
  return h;
}

export function atShelter(x:number, z:number) {
  if (x < -426 || x > 426 || z < -326 || z > 326) return;
  for (const c of caves()) if (sheltered(c,x,z)) return c;
}

const besideSummitTrail=(x:number,z:number)=>x < -482 && x > -680 && z > 94 && z < 243;
function terrainRelief(x: number, z: number, forestSeed=false) {
  prepare();
  // Keep the original distribution for the forest seed.
  let h = baseRelief(x, z, !forestSeed);
  const approach = !forestSeed && besideSummitTrail(x,z);
  if(approach) {
    const ridge=ridgeHeight(x,z);
    if(ridge>0) h=Math.max(h,ridge+1.25*Math.sin(x*.31)*Math.cos(.17*z)+.61*Math.sin(.42*z-.23*x));
  }
  // paths: dug into the relief, with edges that blend in
  const dc = sampleGrid(gPath!, x, z);
  if (dc < 6) {
    const w = 1 - smooth(approach ? 2.85 : 1.4, 5.5, dc);
    h = THREE.MathUtils.lerp(h, sampleGrid(gPathH!, x, z) - 0.25, w);
  }
  // The old sharp switch to a flat foundation cut a cliff wherever a
  // neighbour's slope crossed its edge. Fade in all nearby floors together.
  // Stop at the existing forest clearing, preserving the outer hillside,
  // the random stream and the identities of trees in saved games.
  const onTrail = !forestSeed && village.inside(x,z);
  let weight = 0, floors = 0, clearance = Infinity;
  for (const p of flats()) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue;
    const d = Math.hypot(dx, dz);
    if (d > 60) continue;
    if (onTrail) clearance = Math.min(clearance,d-p.radius);
    if (d <= p.radius) { weight = 0; h = p.h; break; }
    if (d < villageClearing) {
      // Squared odds give a horizontal tangent at both ends.
      const ratio = (villageClearing - d) / (d - p.radius);
      const w = ratio * ratio;
      weight += w;
      floors += w * p.h;
    }
    const r2 = 15 + Math.min(45, Math.abs(h - p.h) * 1.4);
    if (d < r2) h = THREE.MathUtils.lerp(p.h, h, smooth(9.5, r2, d));
  }
  if (weight) h = (h + floors) / (1 + weight);
  if (onTrail) h = village.grade(x,z,h,clearance);
  // river bed and pools
  const dr = sampleGrid(gRiver!, x, z);
  const plateau = !forestSeed && x > -635 && x < -532 && z > 226 && z < 281;
  if (dr < 10 || plateau) {
    const c = channelAt(x, z, plateau ? 20 : 10);
    if (c) {
      // The mesh extends under the banks. The shoreline is its intersection
      // with the ground, never an exposed edge of the strip. Bury the head.
      const offset = c.distance - c.width;
      if (plateau && c.headstream) {
        // The spring is above the surrounding plateau. Support both banks
        // beyond the 2 m terrain cells without lifting the cliff or outlet.
        const rise = c.y + .96 + .24 * Math.sin(.35 * x + .21 * z) + .17 * Math.cos(.57 * z - .29 * x);
        const shoulder = (1 - smooth(2.8, 15, offset)) * (1 - smooth(-546, -532, x));
        h += Math.max(0, rise - h) * shoulder;
      }
      // A gravel sill between the two low towers. Keep the stream
      // continuous under the crossing, even at the shallowest point.
      const ford = onTrail ? (1-smooth(4,7,Math.abs(x+319)))*(1-smooth(2,5,Math.abs(z+72))) : 0;
      const depth = THREE.MathUtils.lerp(.68 + .94 * smooth(2, 25, c.run),.39,ford);
      const rim = 1.18 + .21 * Math.sin(x * 1.15 + z * .51) + .29 * Math.sin(z * .91 - x * .38);
      const section = THREE.MathUtils.lerp(-depth, rim, smooth(-Math.min(c.width, 2), 1.68, offset));
      const spring = 1.83 * (1 - smooth(0, 4.8, c.run));
      h = THREE.MathUtils.lerp(c.y + section + spring, h, smooth(1.3, 3.8, offset));
    }
  }
  // The rounded end of a channel is correct at a spring. At a cliff it
  // formed a dam in mid-air. Cut back the rock below the ballistic sheet
  // only downstream of the final terrain cell, leaving the banks intact.
  if (!forestSeed && x > waterfallLip.x+1 && x < waterfallLip.x+9) {
    const d = x-waterfallLip.x;
    const edge = Math.abs(z-waterfallLip.z) - waterfallLip.width*.5;
    const mouth = (1-smooth(.5,3.8,edge))*smooth(1,3,d)*(1-smooth(6,9,d));
    h = Math.min(h, THREE.MathUtils.lerp(h,waterfallLip.y-1.6-.41*d*d,mouth));
  }
  for (let k = 0; k < basins.length; k++) {
    const [gx, gz, gr] = basins[k]!;
    if (Math.abs(x-gx)>gr*1.17+12 || Math.abs(z-gz)>gr*1.17+12) continue;
    const shore = Math.hypot(x-gx,z-gz) - lakeRadius(gr, Math.atan2(z-gz, x-gx));
    const pool = gr < 20;
    if (shore >= (pool ? 6 : 12)) continue;
    const level = (lakeLevel[k] ??= waterLevel(gx,gz) + .3);
    const bed = pool ? level - 2.5 + 3.26 * smooth(-5, 1.94, shore)
                     : level - 2.85 + 3.74 * smooth(-9, 3.8, shore);
    // Keep the buttress beneath the falls. At the inlet and outlet
    // preserve only the actual river bed, never a parallel low meadow.
    const bank = pool && shore > 0 ? Math.max(bed,h) : bed;
    const rim = THREE.MathUtils.lerp(bank,h,pool ? smooth(2.85,6,shore) : smooth(4,12,shore));
    const c = dr < 7 ? channelAt(x,z) : null;
    const join = c && Math.abs(c.y-level)<.25 ? 1 - smooth(-.15,1.3,c.distance-c.width) : 0;
    h = THREE.MathUtils.lerp(rim, Math.min(rim,h), join);
  }
  return h;
}
const lakeLevel: number[] = [];
// Build the render strip and its footprint from the same vertices and cuts.
// In particular, omit the same submerged sections through the two lakes.
function makeRiverStrip() {
  const vs: number[] = [], idx: number[] = [], flow: number[] = [];
  for (const r of RIVERS) {
    const pts = r.points, alts = r.alt;
    const base = vs.length / 3;
    pts.forEach((p, i) => {
      const n = pts[Math.min(i + 1, pts.length - 1)]!.clone().sub(pts[Math.max(i - 1, 0)]!).normalize();
      const nx = -n.y, nz = n.x;
      const left = bankWidth(r, i, 1) + 1.54, right = bankWidth(r, i, -1) + 1.54;
      const y = alts[i]! - 0.4; // always downhill, like real water
      vs.push(p.x + nx * left, y, p.y + nz * left, p.x - nx * right, y, p.y - nz * right);
      // the current, for the waves: downstream, faster where the river drops (metres per second)
      const a0 = alts[Math.max(i - 1, 0)]!, a1 = alts[Math.min(i + 1, pts.length - 1)]!;
      const run = pts[Math.max(i - 1, 0)]!.distanceTo(pts[Math.min(i + 1, pts.length - 1)]!) || 1;
      const speed = THREE.MathUtils.clamp(1.3 + ((a0 - a1) / run) * 40, 1.3, 7);
      flow.push(n.x * speed, n.y * speed, n.x * speed, n.y * speed);
      const lake = r === RIVERS[7] ? POOLS[5] : r === RIVERS[8] ? POOLS[6] : null;
      if (lake && Math.hypot(p.x-lake[0],p.y-lake[1]) < lake[2] * .64) return;
      if (i < pts.length - 1) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
  }
  return { vs, idx, flow, levelAt: indexRiverSurface(vs, idx) };
}
let strip: ReturnType<typeof makeRiverStrip> | undefined;
export function riverGeometry() {
  const { vs, idx, flow } = strip ??= makeRiverStrip();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vs, 3));
  geometry.setAttribute("flow", new THREE.Float32BufferAttribute(flow, 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

export function streamSurfaceAt(x: number, z: number): number | null {
  const y = (strip ??= makeRiverStrip()).levelAt(x, z);
  return y !== null && surfaceHeight(x, z) < y ? y : null;
}
export function waterSurfaceAt(x: number, z: number): number | null {
  const stream=streamSurfaceAt(x,z);
  if(stream!==null)return stream;
  for (const [gx, gz, gr] of basins) {
    const dx=x-gx,dz=z-gz;
    if (dx*dx+dz*dz > (gr*1.17+4)**2) continue;
    if (Math.hypot(dx,dz) >= poolEdge(gr,Math.atan2(dz,dx))) continue;
    const y = waterLevel(gx, gz) + (gr < 20 ? .3 : .292);
    if (surfaceHeight(x,z) < y) return y;
  }
  return null;
}
// Small fictional refuges on the upper tributaries, away from the wide
// Tordera and lake water. Pick a submerged shelf on the actual terrain.
export function newtHome(index:number): [number,number] | null {
  const stream=RIVERS[1+index%3]!;
  const level=[840,755,655][Math.floor(index/3)%3]!*M;
  const start=stream.alt.findIndex(y=>y<=level);
  if(start<0)return null;
  let best=Infinity, home: [number,number] | null=null;
  for(let i=start;i<Math.min(start+12,stream.points.length-1);i++) {
    if(stream.alt[i]!<600*M) break;
    const point=stream.points[i]!, next=stream.points[i+1]!;
    const side=index%2 ? 1 : -1;
    const offset=next.clone().sub(point).normalize().multiplyScalar(side);
    const width=bankWidth(stream,i,side);
    for(let k=0;k<8;k++) {
      const d=width+.42-.19*k;
      const x=point.x-offset.y*d,z=point.y+offset.x*d;
      const y=streamSurfaceAt(x,z);
      if(y===null)continue;
      const depth=y-surfaceHeight(x,z);
      if(depth<.12 || depth>.76)continue;
      const rough=Math.hypot(surfaceHeight(x+.1,z)-surfaceHeight(x-.1,z),surfaceHeight(x,z+.1)-surfaceHeight(x,z-.1));
      const cost=Math.abs(depth-.24)+2*rough;
      if(cost<best){ best=cost;home=[x,z]; }
    }
  }
  return home;
}

/** The height of the river surface near where you stand (within about 45 m of a river), for its reflection. */
export function riverSurfaceNear(x: number, z: number): number | null {
  prepareRiver();
  return sampleGrid(gRiver!, x, z) < 45 ? sampleGrid(gRiverH!, x, z) - 0.4 : null;
}
export function waterLevel(x: number, z: number) {
  prepareRiver();
  // in a river, the water follows the bed line, which only ever goes down: the bumps of the ground
  // must not make the water climb
  if (x === WATERFALL_POOL[0] && z === WATERFALL_POOL[1]) return 205 * M - .7;
  // Align lake faces with the level river through them.
  if (x === 1010 && z === -430) return 432 * M - .7;
  if (x === -900 && z === 520) return 231 * M - .7;
  if (sampleGrid(gRiver!, x, z) < 12) return sampleGrid(gRiverH!, x, z) - 0.8;
  return baseRelief(x, z) - 1.2;
}

/* ---------- colours by season ---------- */
const PALETTES: Record<Station, { meadow: string; meadow2: string; forest: string; rock: string; beech: string; snow: boolean; sky: string; sun: string }> = {
  winter: { meadow: "#8fa36a", meadow2: "#a6ad7a", forest: "#5c6b47", rock: "#8b8680", beech: "#b49a7e", snow: true, sky: "#bcd8ee", sun: "#fff2dc" },
  spring: { meadow: "#7fbf5a", meadow2: "#a5cf6b", forest: "#4f8a45", rock: "#8b8680", beech: "#8fcf5e", snow: false, sky: "#a9d3f2", sun: "#fff6e6" },
  summer: { meadow: "#9bb85a", meadow2: "#c2c46e", forest: "#4b7a3e", rock: "#958e85", beech: "#5f9a48", snow: false, sky: "#9fcdf2", sun: "#fff3d6" },
  autumn: { meadow: "#a3a95e", meadow2: "#c3a85e", forest: "#56703f", rock: "#8b8680", beech: "#d9843a", snow: false, sky: "#b6d2ea", sun: "#ffe6c4" },
};

export function palette(e: Station) {
  return PALETTES[e];
}

/* ---------- world construction ---------- */
// an obstacle: x, z, radius, and optionally a height (low ones, like rails, can be jumped over)
export type Solid = [number, number, number, number?];
// Keep the scatter index as the visual seed. Rejecting an unsupported
// boulder must not reroll the shape or heading of every subsequent rock.
export type RockSite = [x: number, z: number, radius: number, seed: number, height: number];
export function groundedRocks(candidates: [number, number, number][]) {
  const sites: RockSite[] = [];
  const face = { slopeSquared: 0 };
  for (const [seed, [x, z, r]] of candidates.entries()) {
    const y = surfaceHeight(x, z, face);
    // Loose stones belong on the banks, not on a wall rising over 2:1.
    if (face.slopeSquared <= 4) sites.push([x, z, r, seed, y]);
  }
  return sites;
}

// Inspect the whole root flare. A centre on a flat triangle is not
// enough at the edge of a cell next to the waterfall's vertical wall.
function ledgeRoot(x:number,z:number) {
  const y=surfaceHeight(x,z);
  if (steepFace(x,z,.85)) return true;
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    if (Math.abs(surfaceHeight(x+.85*Math.cos(a),z+.85*Math.sin(a))-y)>.9) return true;
  }
  return false;
}

// Only the trees in the waterfall neighbourhood take part. Move the
// existing matrices onto a shelf without consuming any forest RNG or
// changing indices used for chopping, stumps and saved games.
export function seatRimTrees(nearby:THREE.Matrix4[]) {
  const moved=new Map<number,[number,number]>();
  const rim=WONDERS.waterfall;
  for(const tree of nearby) {
    const x=tree.elements[12]!, z=tree.elements[14]!;
    const distance=Math.hypot(x-rim.x,z-rim.z);
    if(Math.abs(distance-rim.r)>15) continue;
    if(z>rim.z+40 && distance>rim.r+1) tree.elements[13]=surfaceHeight(x,z);
    if(!ledgeRoot(x,z)) continue;
    const inward=Math.atan2(rim.z-z,rim.x-x);
    search: for(let r=4;r<=28;r+=2) {
      for(let j=0;j<13;j++) {
        const a=inward+(j%2 ? 1 : -1)*Math.ceil(j/2)*Math.PI/14;
        const px=x+r*Math.cos(a), pz=z+r*Math.sin(a);
        if(Math.hypot(px-rim.x,pz-rim.z)>rim.r-7 || pathDistance(px,pz)<5 ||
           riverDistance(px,pz)<7 || ledgeRoot(px,pz)) continue;
        // Keep the overlook and both banks of the headstream clear.
        if(px>-549 && Math.abs(pz-(232+.39*(px+547)))<6) continue;
        if(nearby.some(({elements:e})=>(px-e[12]!)**2+(pz-e[14]!)**2<9)) continue;
        moved.set(x,[px,pz]);
        tree.setPosition(px,surfaceHeight(px,pz),pz);
        break search;
      }
    }
  }
  return moved;
}

export type World = {
  group: THREE.Group;
  places: Record<string, THREE.Group>;
  targets: THREE.Object3D[]; // invisible meshes for clicking places
  paths: Record<string, THREE.Vector3[]>; // key "a|b" → path points
  update: (t: number) => void;
  trees: [number, number][]; // where branches can be picked
  rocks: RockSite[];
  solids: Solid[]; // obstacles: x, z, radius (and, for low ones you can jump over, their height)
  ground: {
    update: (x: number, z: number, most?: number, ms?: number) => number;
    coarse: () => THREE.Mesh[];
    frame: (camera: THREE.PerspectiveCamera, farm: FarmOcclusion) => TerrainCover;
  };
  trunks: Record<"beech" | "holmOak" | "fir", Solid[]>;
  forests: { beech: THREE.Matrix4[]; holmOak: THREE.Matrix4[]; fir: THREE.Matrix4[] };
  setStates: (e: Record<string, PlaceState>) => void;
  sun: THREE.DirectionalLight;
};

export function buildWorld(station: Station, zoneName: (slug: string) => string = (s) => s): World {
  const P = PALETTES[station];
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const R = rng(7);
  const treePositions: [number, number][] = [];
  const rockPositions: [number, number, number][] = [];

  // terrain, in square tiles: a coarse one for every part of the land, and a fine one (a vertex every 2 m, as the
  // whole land used to be) only for the tiles around you. A land four times bigger then costs about the same.
  const W = WORLD.W, D = WORLD.D;
  const cPath = new THREE.Color("#8f7350"), cEdge = new THREE.Color("#a79a6a");
  const cMeadow = new THREE.Color(P.meadow), cMeadow2 = new THREE.Color(P.meadow2), cRock = new THREE.Color(P.rock), cSnow = new THREE.Color("#f4f6f8"), cSand = new THREE.Color("#c9b48a");
  const tmp = new THREE.Color();
  // (a generator: it stops after every row of vertices, so a fine tile can be made a little each frame)
  function* tileRows(x0: number, z0: number, step: number, palette = true): Generator<undefined, THREE.BufferGeometry, undefined> {
    const n = Math.round(GROUND_TILE / step), row = n + 1, wide = n + 3; // one more ring of heights all round, for the slopes
    const hs = new Float32Array(wide * wide);
    for (let j = 0; j < wide; j++) { for (let i = 0; i < wide; i++) hs[j * wide + i] = heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step); yield; }
    const edge = n * 4, count = row * row + edge;
    // The PBR material reads world coordinates, normals and six weights
    // together. Keep the full floats in a single upload. Only the map and
    // the untextured fallback need the temporary vertex palette.
    const data = new THREE.InterleavedBuffer(new Float32Array(count * 12), 12);
    const position = new THREE.InterleavedBufferAttribute(data, 3, 0);
    const normal = new THREE.InterleavedBufferAttribute(data, 3, 3);
    const weights = new THREE.InterleavedBufferAttribute(data, 4, 6);
    const weightsB = new THREE.InterleavedBufferAttribute(data, 2, 10);
    const cols = palette ? new THREE.BufferAttribute(new Float32Array(count * 3), 3) : undefined;
    for (let j = 0; j < row; j++) { if (j) yield; for (let i = 0; i < row; i++) {
      const k = j * row + i, c = (j + 1) * wide + i + 1, x = x0 + i * step, z = z0 + j * step, h = hs[c]!;
      // heights first, so the steepness can be read from the neighbours: sheer faces are bare rock, whatever their height
      const gx = (hs[c + 1]! - hs[c - 1]!) / (2 * step), gz = (hs[c + wide]! - hs[c - wide]!) / (2 * step);
      position.setXYZ(k, x, h, z);
      const l = Math.hypot(gx, 1, gz);
      normal.setXYZ(k, -gx / l, 1 / l, -gz / l);
      const meadows = meadowsA(x, z);
      // under beeches the ground is a carpet of their fallen leaves, not the bare rock of the heights
      const dFog = Math.hypot(x - WONDERS.beechFog.x, z - WONDERS.beechFog.z);
      const beech = Math.max(1 - smooth(WONDERS.beechFog.r * 0.86, WONDERS.beechFog.r * 1.04, dFog), smooth(36, 48, h) * (1 - smooth(70, 78, h)) * (1 - smooth(0.1, 0.55, meadows)) * 0.85);
      const slope = Math.hypot(gx,gz);
      const soil = heathCover(x,z,h) * (1 - smooth(.28,.78,slope));
      const rocky = Math.max(smooth(24,40,h) * (1 - Math.max(beech*.92,soil)), smooth(.8,1.4,slope));
      const path = pathDistance(x, z), dc = Math.min(path, yardDistance(x, z)), dr = riverDistance(x, z);
      const snow = P.snow ? winterSnow(x, h) : 0; // only the peaks (above 1,450 m)
      if (cols) {
        tmp.copy(cMeadow).lerp(cMeadow2, meadows * 0.7);
        tmp.lerp(cRock, rocky * 0.85);
        if (dr < 5) tmp.lerp(cSand, 0.55);
        tmp.lerp(cEdge, (1 - smooth(1.6, 4.2, dc)) * 0.6); // trampled grass along the edge
        tmp.lerp(cPath, 1 - smooth(1.2, 2.4, dc));
        tmp.lerp(ZONE_COLOR[zoneOf(x, z)]!, 0.13 * (1 - smooth(24, 40, h))); // each region has its own soil tone
        tmp.lerp(cSnow, snow * (dc < 2.2 ? 0.5 : 1));
        cols.setXYZ(k, tmp.r, tmp.g, tmp.b);
      }
      const litter = Math.max(1 - smooth(0.1, 0.55, meadows), woodedAt(x, z, h, dr, path));
      weights.setXYZW(k, rocky, litter, snow, 1 - smooth(3, 6, dr));
      weightsB.setXY(k, 1 - smooth(1.2, 3.2, dc), beech * smooth(2.4, 5, dc) * smooth(2.4, 6, dr));
    } }
    const idx: number[] = [], blocks: number[] = [];
    // Store fine tiles in 20 m patches. Coarse tiles already have few
    // triangles, so keep their single static buffer.
    const patch = step === 2 ? 10 : n;
    for (let z = 0; z < n; z += patch) {
      for (let x = 0; x < n; x += patch) {
        for (let j = z; j < Math.min(n, z + patch); j++) for (let i = x; i < Math.min(n, x + patch); i++) {
          const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
        if (patch < n) blocks.push(idx.length);
      }
    }
    // a skirt all round, hanging below the edge: where a fine tile meets a coarse one their edges don't match exactly,
    // and the skirt closes the slit
    const ring: number[] = [];
    for (let i = 0; i < n; i++) ring.push(i);
    for (let j = 0; j < n; j++) ring.push(j * row + n);
    for (let i = n; i > 0; i--) ring.push(n * row + i);
    for (let j = n; j > 0; j--) ring.push(j * row);
    const drop = step * 1.2 + 1;
    ring.forEach((v, r) => {
      const k = row * row + r;
      data.array.copyWithin(k * data.stride, v * data.stride, (v + 1) * data.stride);
      position.setY(k, position.getY(v) - drop);
      if (cols) cols.copyAt(k, cols, v);
      const v2 = ring[(r + 1) % edge]!, k2 = row * row + ((r + 1) % edge);
      idx.push(v, v2, k, v2, k2, k, v, k, v2, v2, k, k2); // both faces: it is seen from either side
      if (patch < n && ((r + 1) % patch === 0 || r + 1 === edge)) blocks.push(idx.length);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", position);
    geo.setAttribute("normal", normal);
    if (cols) geo.setAttribute("color", cols);
    geo.setAttribute("weights", weights);
    geo.setAttribute("weightsB", weightsB);
    geo.setIndex(count > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    geo.computeBoundingSphere();
    geo.userData.blocks = blocks;
    geo.userData.surface = row * row; // the vertices after these are the skirt
    return geo;
  }
  const tileGeometry = (x0: number, z0: number, step: number) => { const rows = tileRows(x0, z0, step); for (;;) { const s = rows.next(); if (s.done) return s.value; } };
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const groundGroup = new THREE.Group();
  const cover = new TerrainCover();
  groundGroup.name = "ground";
  groundGroup.matrixAutoUpdate = false;
  // Let opaque buildings and foliage write depth before the terrain's
  // layered material. Water and the other transparent draws still follow.
  groundGroup.renderOrder = 1;
  type Tile = { x0: number; z0: number; cx: number; cz: number; coarse: THREE.Mesh; fine: THREE.Mesh | null };
  const tiles: Tile[] = [];
  const tileMesh = (geo: THREE.BufferGeometry, like?: THREE.Mesh, select?: (view: THREE.Frustum) => boolean) => {
    const m = new THREE.Mesh(geo, like ? like.material : groundMat);
    m.receiveShadow = true;
    m.userData.kind = "ground";
    // A broad flat tile's enclosing sphere reaches far above and below
    // the valley. The world-aligned box includes the skirt and all relief.
    m.intersectsFrustum = select ?? terrainView(geo, geo.userData.blocks as number[], cover);
    if (like) m.userData.originalMat = like.userData.originalMat; // it wears whatever the land wears now
    m.matrixAutoUpdate = false;
    return m;
  };
  const coarseMeshes: THREE.Mesh[] = [], batch = coarseTerrain(cover);
  for (let z = -D / 2; z < D / 2 - .5; z += 2 * GROUND_TILE) for (let x = -W / 2; x < W / 2 - .5; x += 2 * GROUND_TILE) {
    const members: Tile[] = [];
    const positions = [];
    for (const z0 of [z, z + GROUND_TILE]) for (const x0 of [x, x + GROUND_TILE]) {
      if (x0 < W / 2 - .5 && z0 < D / 2 - .5) positions.push({ x0, z0 });
    }
    const { geometry, intersects } = batch(positions.map(({ x0, z0 }) => tileGeometry(x0, z0, 10)), i => !!members[i]!.fine);
    const coarse = tileMesh(geometry, undefined, intersects);
    coarse.userData.coarse = true;
    groundGroup.add(coarse);
    coarseMeshes.push(coarse);
    for (const { x0, z0 } of positions) members.push({ x0, z0, cx: x0 + GROUND_TILE / 2, cz: z0 + GROUND_TILE / 2, coarse, fine: null });
    tiles.push(...members);
  }
  // Keep the original order when two detailed tiles have equal priority.
  tiles.sort((a,b) => a.z0 - b.z0 || a.x0 - b.x0);
  group.add(groundGroup);
  // The tiles around (x, z) get their fine version; the ones left far behind give theirs back. Making one takes a
  // few hundredths of a second, so it is done a little each call (`ms` of work); `most` whole tiles are made at
  // once instead when asked (at the start), and so is the tile you stand on if it is still coarse (after a train ride).
  const FINE_IN = GROUND_TILE * 1.75, FINE_OUT = GROUND_TILE * 2.6;
  let job: { tile: Tile; rows: Generator<undefined, THREE.BufferGeometry, undefined> } | null = null;
  const finish = (tl: Tile, geo: THREE.BufferGeometry) => { tl.fine = tileMesh(geo, tl.coarse); groundGroup.add(tl.fine); };
  function updateGround(x: number, z: number, most = 0, ms = 3) {
    let made = 0;
    for (;;) {
      if (!job) {
        let next: Tile | null = null, nextD = Infinity;
        for (const tl of tiles) {
          const d = Math.max(Math.abs(tl.cx - x), Math.abs(tl.cz - z));
          if (tl.fine && d > FINE_OUT) { groundGroup.remove(tl.fine); tl.fine.geometry.dispose(); tl.fine = null; }
          else if (!tl.fine && d < FINE_IN && d < nextD) { next = tl; nextD = d; }
        }
        if (!next) return made;
        job = { tile: next, rows: tileRows(next.x0, next.z0, 2, next.coarse.material === groundMat) };
      }
      const here = Math.max(Math.abs(job.tile.cx - x), Math.abs(job.tile.cz - z)) <= GROUND_TILE / 2;
      const whole = made < most || here, until = performance.now() + ms;
      let done: THREE.BufferGeometry | null = null;
      while (whole || performance.now() < until) { const s = job.rows.next(); if (s.done) { done = s.value; break; } }
      if (!done) return made;
      finish(job.tile, done);
      job = null;
      made++;
      if (made >= most && !whole) return made;
      if (made >= most) most = 0;
    }
  }

  // water: river and pools
  const waterMat = new THREE.MeshStandardMaterial({ color: "#5aa3c8", roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
  // Place boulders on the lips of each spring and gravel bars in clusters.
  // A separate seed leaves the layout of trees and saved villages untouched.
  const shore = rng(3141);
  for (const r of RIVERS) {
    for (let i = 1; i < r.points.length - 1; i++) {
      const source = r.run[i]! < 8;
      if (source && r === RIVERS[10]) continue;
      if (!source && shore() > .034) continue;
      const p = r.points[i]!, dir = r.points[i + 1]!.clone().sub(p).normalize();
      const side = i % 2 ? 1 : -1;
      const count = source ? 2 : 3 + Math.floor(shore() * 4);
      for (let k = 0; k < count; k++) {
        const along = (shore() - .5) * 4, cross = (bankWidth(r, i, side) + shore() * 1.42 - .46) * side;
        const x = p.x + dir.x * along - dir.y * cross, z = p.y + dir.y * along + dir.x * cross;
        if (seededPath(x, z) < 3 || builtNear(x, z)) continue;
        rockPositions.push([x, z, source ? .53 + shore() * 1.1 : .15 + shore() ** 2 * .64]);
      }
    }
  }
  const river = new THREE.Mesh(riverGeometry(), waterMat);
  river.userData.kind = "water";
  landscapeRanges([river], { terrain: cover });
  group.add(river);
  for (const [gx, gz, gr] of POOLS) {
    if (gr >= 20 || gx === WATERFALL_POOL[0]) {
      const g = new THREE.Mesh(basinGeometry(gr), new THREE.MeshStandardMaterial({ color: "#3f8fb8", roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.9 }));
      g.rotation.x = -Math.PI / 2;
      g.position.set(gx, waterLevel(gx, gz) + (gr < 20 ? .3 : .292), gz);
      g.userData.kind = "water";
      group.add(g);
    }
    // rocks around the pool
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + R();
      const radius = gr < 20 ? gr * 1.15 : lakeRadius(gr, a);
      const rx = gx + Math.cos(a) * radius, rz = gz + Math.sin(a) * radius;
      const rr = 0.8 + R() * 1.2;
      rockPositions.push([rx, rz, rr]); // realRocks.ts puts a scanned rock there
    }
  }

  // paths: the terrain draws them (dug in, earthen); here we only add stones along the edges and signposts
  group.add(buildRidgePaving());
  const paths: Record<string, THREE.Vector3[]> = {};
  worldPaths().forEach((c, i) => (paths[String(i)] = c.points.map((p) => new THREE.Vector3(p.x, 0, p.y))));
  const edgeStone = new THREE.MeshStandardMaterial({ color: "#a39d94", roughness: 0.92 });
  for (const c of WORLD_PATHS) {
    for (let i = 4; i < c.points.length - 4; i += 5) {
      if (R() > 0.45) continue;
      const p = c.points[i]!, q = c.points[i + 1]!;
      const dir = q.clone().sub(p).normalize(), sideSign = R() > 0.5 ? 1 : -1;
      const off = c.wide + 0.9 + R() * 0.8;
      const x = p.x - dir.y * off * sideSign, z = p.y + dir.x * off * sideSign;
      const rr = 0.25 + R() * 0.35;
      const pe = new THREE.Mesh(lumpyGeometry(rr, 0.22, 2), edgeStone);
      pe.scale.y = 0.6;
      if (towerSpokes.has(c) || steepFace(x,z) || waterSurfaceAt(x,z)!==null) continue;
      pe.position.set(x, surfaceHeight(x,z) - rr * .075, z);
      pe.castShadow = true;
      pe.userData.kind = "rock";
      group.add(pe);
    }
  }
  // wooden signposts at the crossroads: each plate points to the region the track leads to
  const poleWood = new THREE.MeshStandardMaterial({ color: "#7a5a3c", roughness: 0.85 });
  // arrow-shaped plate: its length fits the text, and the drawing follows the arrow shape
  const PX = 330, ALT = 0.34, TIP = 0.26;
  const makePlate = (txt: string) => {
    const measure = document.createElement("canvas").getContext("2d")!;
    measure.font = "700 46px system-ui, sans-serif";
    const len = (measure.measureText(txt).width + 56) / PX; // straight part, in units
    const total = len + TIP;
    const draw = (mirror: boolean) => {
      const c = document.createElement("canvas");
      c.width = Math.ceil(total * PX); c.height = Math.round(ALT * PX);
      const x2 = c.getContext("2d")!;
      const H = c.height, Lp = len * PX, W = c.width;
      const X = (v: number) => (mirror ? W - v : v); // from behind, the tip is on the left
      x2.beginPath(); x2.moveTo(X(4), 4); x2.lineTo(X(Lp), 4); x2.lineTo(X(W - 6), H / 2); x2.lineTo(X(Lp), H - 4); x2.lineTo(X(4), H - 4); x2.closePath();
      const grain=x2.createLinearGradient(0,0,0,H);
      grain.addColorStop(0,"#98805f"); grain.addColorStop(.21,"#705039");
      grain.addColorStop(.68,"#604330"); grain.addColorStop(1,"#483122");
      x2.fillStyle = grain; x2.fill();
      x2.save(); x2.clip();
      for (let i=0;i<32;i++) {
        x2.strokeStyle=i%2?"rgba(255,211,149,.14)":"rgba(38,22,10,.23)";
        x2.beginPath(); x2.moveTo(0,i*3.6); x2.quadraticCurveTo(W*.57,i*3.6+Math.sin(i)*9,W,i*3.6-2); x2.stroke();
      }
      x2.restore();
      x2.lineWidth = 7; x2.strokeStyle = "#8a6a2a"; x2.stroke();
      x2.fillStyle = "#fff1bd"; x2.font = "700 46px system-ui, sans-serif"; x2.textBaseline = "middle";
      x2.fillText(txt, mirror ? W - Lp + 28 : 28, H / 2 + 2);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const t = draw(false), tB = draw(true);
    const shape = new THREE.Shape();
    const y = ALT / 2;
    shape.moveTo(0, -y); shape.lineTo(len, -y); shape.lineTo(total, 0); shape.lineTo(len, y); shape.lineTo(0, y); shape.lineTo(0, -y);
    return { t, tB, shape, total };
  };
  for (const z of ZONES) {
    // The south lane now passes directly over the original signpost.
    // Keep the original seed exclusion above, move only the visible post.
    const [x,zz] = z.slug==="disseny-de-so"
      ? [-277,-46] as const
      : [z.centre[0]+4,z.centre[1]+4] as const;
    const pole = new THREE.Group();
    pole.position.set(x, surfaceHeight(x, zz) - .08, zz);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3, 6).translate(0, 1.5, 0), poleWood);
    stem.userData.kind = "wood";
    stem.castShadow = true;
    pole.add(stem);
    const destination = TRACKS.filter(([a, b]) => a === z.slug || b === z.slug).map(([a, b]) => (a === z.slug ? b : a));
    destination.forEach((slug, k) => {
      const index = TRACKS.findIndex(([a,b])=>(a===z.slug && b===slug)||(b===z.slug && a===slug));
      const track = WORLD_PATHS[index]!;
      const route = TRACKS[index]![0] === z.slug ? track.points : [...track.points].reverse();
      const p = route[Math.min(13,route.length-1)]!;
      const dx=p.x-x, dz=p.y-zz;
      let metres = Math.hypot(route[0]!.x-x,route[0]!.y-zz);
      for(let i=1;i<route.length;i++) {
        const a=route[i-1]!,b=route[i]!;
        metres+=Math.hypot(b.x-a.x,b.y-a.y,surfaceHeight(b.x,b.y)-surfaceHeight(a.x,a.y));
      }
      const { t: tex, tB, shape, total } = makePlate(zoneName(slug)+" · "+Math.round(metres)+" m");
      const mat = [new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: "#8a6a2a", roughness: 0.9 })]; // face and edge
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
      const uv = geo.attributes.uv as THREE.BufferAttribute, pp = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / total, (pp.getY(i) + ALT / 2) / ALT);
      geo.translate(0.12, 0, -0.025);
      const plate = new THREE.Mesh(geo, mat);
      // back face: the text reads well from the other side
      const geoB = new THREE.ShapeGeometry(shape);
      const uvB = geoB.attributes.uv as THREE.BufferAttribute, pB = geoB.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uvB.count; i++) uvB.setXY(i, 1 - pB.getX(i) / total, (pB.getY(i) + ALT / 2) / ALT);
      geoB.translate(0.12, 0, -0.03);
      const reverse = new THREE.Mesh(geoB, new THREE.MeshStandardMaterial({ map: tB, roughness: 0.8, side: THREE.BackSide }));
      const signArm = new THREE.Group();
      signArm.add(plate, reverse);
      signArm.position.y = 2.65 - k * 0.42;
      signArm.rotation.y = Math.atan2(-dz, dx); // the plate's X axis points to the destination
      plate.castShadow = true;
      pole.add(signArm);
    });
    group.add(pole);
  }

  // forests: beeches, holm oaks and firs (instanced)
  const far = (x: number, z: number, fromRiver = 7) => {
    if (riverDistance(x, z) < fromRiver) return false;
    if (seededPath(x, z) < 4.5) return false;
    for (const p of flats()) if (Math.hypot(x - p.x, z - p.z) < villageClearing) return false; // room for a masia and the open ground in front of it
    for (const f of MARKERS) if (Math.hypot(x - f.x, z - f.z) < 16) return false;
    for (const c of caves()) if (Math.hypot(x - c.x, z - c.z) < 13) return false;
    for (const zz of ZONES) if (Math.hypot(x - zz.centre[0] - 4, z - zz.centre[1] - 4) < 12) return false; // clearing around the signpost
    for (const [gx, gz, gr] of POOLS) if (Math.hypot(x - gx, z - gz) < gr * 1.6) return false;
    return true;
  };
  const beeches: THREE.Matrix4[] = [], holmOaks: THREE.Matrix4[] = [], firs: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const wfog = WONDERS.beechFog, wcl = WONDERS.clearing, wro = WONDERS.rocks;
  const samples = Math.round(9000 * AREA_GROWTH), fogExtra = 2600;
  for (let i = 0; i < samples + fogExtra; i++) {
    // the last samples all fall inside the beech wood: denser there
    let x: number, z: number;
    if (i < samples) { x = (R() - 0.5) * (W - 10); z = (R() - 0.5) * (D - 10); }
    else { const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * wfog.r; x = wfog.x + Math.cos(a) * rr; z = wfog.z + Math.sin(a) * rr; }
    if (!far(x, z)) continue;
    const dCl = Math.hypot(x - wcl.x, z - wcl.z), dFog = Math.hypot(x - wfog.x, z - wfog.z);
    if (dCl < wcl.r || Math.hypot(x - wro.x, z - wro.z) < wro.r * 0.8) continue; // the clearing and the rocks stay open
    if (dCl < wcl.r + 35) { // a dense ring of trees closes the clearing in
      if (seededPath(x, z) < 8) continue;
      const h0 = heightAt(x, z), sc = 1 + R() * 0.7;
      treePositions.push([x, z]);
      m.compose(new THREE.Vector3(x, h0, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), s.set(sc, sc, sc));
      (R() > 0.5 ? beeches : holmOaks).push(m.clone());
      continue;
    }
    if (dFog < wfog.r) { // the beech wood: only beeches, tall and close together
      if (seededPath(x, z) < 5) continue;
      const h0 = heightAt(x, z), sc = 1.2 + R() * 0.6;
      treePositions.push([x, z]);
      m.compose(new THREE.Vector3(x, h0, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), s.set(sc, sc, sc));
      beeches.push(m.clone());
      continue;
    }
    if (seededPath(x, z) < 8) continue; // paths with views, not tunnels
    // A cut for a track must not consume a different number of values
    // from the forest seed or change the indices of felled trees.
    const h = terrainRelief(x, z, true);
    const meadow = meadowsA(x, z) * 2 - 1;
    if (meadow > 0.05 && h < 34) continue; // valley meadows stay open
    // treeline around 1,400 m: above it, meadows, heath and rock; just below, sparse low trees
    const limit = 84 - Math.sin(x * 0.05 + z * 0.03) * 4;
    if (h > limit || (h > limit - 9 && R() < (h - limit + 9) / 9)) continue;
    const scl = 0.9 + R() * 0.8;
    if (h <= 78) treePositions.push([x, z]);
    m.compose(new THREE.Vector3(x, h, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), s.set(scl, scl, scl));
    // holm oaks low down (up to 800 m), beech forest in the middle (up to 1,550 m), fir stands in high, damp corners
    if (h > 78 || (h > 64 && Math.hypot(x + 70, z + 110) < 90 && R() > 0.35)) firs.push(m.clone());
    else if (h > 48 || (h > 34 && R() > 0.5)) beeches.push(m.clone());
    else holmOaks.push(m.clone());
  }
  // riverside woods: a band of tall trees along every river, with glades. They are added after all the others
  // and with their own random numbers, so the trees that already existed keep their place and their number.
  {
    const RR = rng(53), taken = new Set<string>();
    for (const rv of RIVERS) for (let i = 4; i < rv.points.length - 4; i++) {
      const p = rv.points[i]!, a = rv.points[i - 1]!, b = rv.points[i + 1]!;
      const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz) || 1;
      for (let k = 0; k < 2; k++) {
        const side = RR() < 0.5 ? -1 : 1, off = 5.8 + Math.pow(RR(), 1.4) * 26, sc = 1.7 + RR() * 0.8, turn = RR() * 6.28; // tall: their crowns meet over the water
        const x = p.x + (-dz / len) * side * off + (RR() - 0.5) * 1.5, z = p.y + (dx / len) * side * off + (RR() - 0.5) * 1.5;
        if (Math.abs(x) > W / 2 - 6 || Math.abs(z) > D / 2 - 6 || !riversideWood(x, z) || !far(x, z, 5.6) || waterSurfaceAt(x, z) !== null || seededPath(x, z) < 6) continue;
        const h = besideSummitTrail(x,z) ? terrainRelief(x,z,true) : heightAt(x,z);
        if (h > 78) continue;
        const cell = `${Math.round(x / 3.2)}:${Math.round(z / 3.2)}`;
        if (taken.has(cell)) continue;
        taken.add(cell);
        treePositions.push([x, z]);
        m.compose(new THREE.Vector3(x, h, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), s.set(sc, sc, sc));
        (h > 48 ? beeches : holmOaks).push(m.clone());
      }
    }
  }
  // Shift only the trees within the old courtyard to its edge. Preserve
  // instance indices (save games identify each felled tree by species:index).
  const shifted = new Map<number, [number, number]>();
  const rimTrees: THREE.Matrix4[] = [];
  for (const list of [beeches,holmOaks,firs]) for (const tree of list) {
    const x=tree.elements[12]!, z=tree.elements[14]!;
    if (Math.abs(x-WONDERS.waterfall.x)<100 && Math.abs(z-WONDERS.waterfall.z)<100) rimTrees.push(tree);
    // Retain a pair of flanking beeches, with a window onto the valley
    // along the last twenty metres of the trail. Move trunks, never indices.
    if(x>-548 && x<-523 && Math.abs(z-(232+.39*(x+547)))<5.3) {
      const px=x-18,pz=z<232+.39*(x+547) ? z-15 : z+2;
      shifted.set(x,[px,pz]);
      tree.setPosition(px,surfaceHeight(px,pz),pz);
      continue;
    }
    if(x>-481 && x<-471 && z>248 && z<261) {
      const px=x+8,pz=z+9;
      shifted.set(x,[px,pz]);
      tree.setPosition(px,surfaceHeight(px,pz),pz);
      continue;
    }
    if(besideSummitTrail(x,z)) {
      tree.setPosition(x,surfaceHeight(x,z),z);
      continue;
    }
    const grove=groveTree(x,z) ?? campTree(x,z) ?? wellTree(x,z) ?? bankTree(x,z);
    if(grove) {
      const [px,pz]=grove;
      shifted.set(x,[px,pz]);
      tree.setPosition(px,surfaceHeight(px,pz),pz);
      continue;
    }
    const line = lineAt(x,z);
    if(line) {
      const [px,pz]=besideRail(line,x,z,2.77) ?? [x,z];
      if(px!==x || pz!==z) shifted.set(x,[px,pz]);
      tree.setPosition(px,surfaceHeight(px,pz),pz);
      continue;
    }
    // A gap through the trees frames the turning wheel from the farmyard.
    if (z > 293 && z < 320) {
      const centre = 3 + (mill.x - 3) * (z - 291) / (mill.z - 291);
      if (Math.abs(x - centre) < 3.8) {
        const px = x + (x < centre ? -4.25 : 4.25);
        if (seededPath(px,z)>1.8 && riverDistance(px,z)>5) {
          shifted.set(x,[px,z]);
          tree.setPosition(px,surfaceHeight(px,z),z);
          continue;
        }
      }
    }
    if(Math.abs(x-mill.x)<9 && z>mill.z-6 && z<mill.z+14) {
      const px=mill.x+(x<mill.x?-1:1)*(9.3+Math.abs(x-mill.x)*.86);
      const pz=Math.max(z,mill.z+1)+Math.sin(4*x);
      shifted.set(x,[px,pz]);
      tree.setPosition(px,surfaceHeight(px,pz),pz);
      continue;
    }
    if (x<keep.x-23 || x>keep.x+9 || Math.abs(z-keep.z)>15) continue;
    const rx=x + 2.5*Math.sin(z*1.35);
    const rz=keep.z+Math.sign(z-keep.z || 1)*(16+Math.abs(z-keep.z)*.55);
    shifted.set(x,[rx,rz]);
    tree.setPosition(rx,surfaceHeight(rx,rz),rz);
  }
  const rimMoves=seatRimTrees(rimTrees);
  for (const list of [beeches,holmOaks,firs]) for (const tree of list) {
    const e=tree.elements;
    const factor=treelineScale(e[12]!,e[14]!,e[13]!);
    if (factor < 1) tree.scale(s.setScalar(factor));
  }
  for(const entry of treePositions) {
    const shiftedTree=shifted.get(entry[0]);
    const moved=rimMoves.get(shiftedTree?.[0] ?? entry[0]) ?? shiftedTree;
    if(moved) { entry[0]=moved[0]; entry[1]=moved[1]; }
  }
  const trunk = new THREE.MeshStandardMaterial({ color: "#6b5444", flatShading: true });
  function trees(list: THREE.Matrix4[], crown: THREE.BufferGeometry, color: string, height: number, speciesKey: string) {
    const tg = new THREE.CylinderGeometry(0.14, 0.2, height, 5).translate(0, height / 2, 0);
    const ti = new THREE.InstancedMesh(tg, trunk, list.length);
    const ci = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 }), list.length);
    list.forEach((mm, i) => { ti.setMatrixAt(i, mm); ci.setMatrixAt(i, mm); });
    ti.castShadow = ci.castShadow = true;
    ti.userData.kind = "trunk";
    ci.userData.kind = "crown";
    ti.userData.forest = ci.userData.forest = true;
    ti.userData.speciesKey = ci.userData.speciesKey = speciesKey; // so a chopped tree can be hidden // in the realistic style they are replaced by real trees
    group.add(ti, ci);
  }
  const beechCrown = station === "winter"
    ? new THREE.IcosahedronGeometry(0.85, 0).scale(0.9, 1.3, 0.9).translate(0, 2.5, 0) // in winter the beech is bare: small, reddish crown
    : new THREE.IcosahedronGeometry(1.35, 0).scale(1, 1.15, 1).translate(0, 2.5, 0);
  trees(beeches, beechCrown, P.beech, 1.8, "beech");
  trees(holmOaks, new THREE.DodecahedronGeometry(1.1, 0).scale(1.2, 0.85, 1.2).translate(0, 1.6, 0), "#4d6b3c", 1.1, "holmOak");
  trees(firs, new THREE.ConeGeometry(0.95, 3, 6).translate(0, 2.4, 0), station === "winter" ? "#3f5a45" : "#3d6a4a", 1.0, "fir");

  // places
  const places: Record<string, THREE.Group> = {};
  const targets: THREE.Object3D[] = [];
  const zoneColor: Record<string, string> = Object.fromEntries(ZONES.map((z) => [z.slug, z.color]));
  for (const l of PLACES) {
    const g = buildPlace(l.zone, zoneColor[l.zone]!, R, l.id);
    g.position.set(l.pos[0], heightAt(l.pos[0], l.pos[1]), l.pos[1]);
    g.userData.placeId = l.id;
    const size = PLACE_SIZE[l.zone];
    const target = new THREE.Mesh(new THREE.CylinderGeometry(size ? 5 : 3, size ? 5 : 3, size ? size.top : 5, 10), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = size ? size.top / 2 : 2;
    target.userData.placeId = l.id;
    g.add(target);
    targets.push(target);
    places[l.id] = g;
    group.add(g);
  }

  // landmarks of each region, big so they're visible from afar
  for (const f of MARKERS) {
    const fg = buildPlace(f.zone, zoneColor[f.zone]!, R);
    fg.scale.setScalar(MARKER_SCALE);
    fg.position.set(f.x, surfaceHeight(f.x, f.z) - .05, f.z);
    for (const name of ["orb", "note"]) { const o = fg.getObjectByName(name); if (o) fg.remove(o); }
    fg.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    group.add(fg);
  }

  // light
  const sun = new THREE.DirectionalLight(P.sun, 2.6);
  sun.position.set(-60, 90, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); // the quality level may lower it (performance.ts)
  sun.shadow.normalBias = 0.014;
  sun.shadow.radius = 1.6;
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 10; sc.far = 300;
  sc.updateProjectionMatrix(); // without this it kept its default 10 m box and there were no shadows at all
  sun.shadow.bias = -0.000054;
  group.add(sun, sun.target);
  group.add(new THREE.HemisphereLight(P.sky, "#6b6a55", 1.1));

  // The article markers survive mesh merging. Keep their references
  // instead of searching each building twice on every frame.
  const markers = Object.entries(places).map(([id, g]) => ({
    id, g,
    orb: g.getObjectByName("orb") as THREE.Mesh | undefined,
    note: g.getObjectByName("note"),
    blades: g.userData.blades as THREE.Object3D | undefined,
  }));
  function setStates(e: Record<string, PlaceState>) {
    for (const { id, g, orb, note } of markers) {
      const st = e[id];
      if (orb) {
        orb.visible = st === "open" || st === "complete";
        (orb.material as THREE.MeshStandardMaterial).emissiveIntensity = st === "complete" ? 0.6 : 1.6;
      }
      if (note) note.visible = st === "complete";
      g.userData.state = st;
    }
  }

  function update(t: number) {
    for (const { g, orb, note, blades } of markers) {
      if (orb?.visible) orb.position.y = (orb.userData.baseY as number) + Math.sin(t * 2 + g.position.x) * 0.25;
      if (blades) blades.rotation.x = t * 0.45 + g.position.z;
      if (note?.visible) note.rotation.y = t * 0.8;
    }
  }

  // loose rocks across the valley and rivers
  for (let i = 0; i < Math.round(900 * AREA_GROWTH); i++) {
    const x = (R() - 0.5) * (W - 20), z = (R() - 0.5) * (D - 20);
    if (!far(x, z) && riverDistance(x, z) > 9) continue;
    if (Math.hypot(x - wcl.x, z - wcl.z) < wcl.r) continue; // the flower clearing stays soft
    if (seededPath(x, z) < 3.5) continue;
    const rr = 0.4 + R() * (R() > 0.9 ? 2.2 : 0.7);
    rockPositions.push([x, z, rr]); // realRocks.ts puts a scanned rock there
  }
  for(const rock of rockPositions) {
    if(snowWell.clear(rock[0],rock[1])) rock[0]+=15;
    if(Math.hypot(rock[0]-camp.x,rock[1]-camp.z)<10.3) rock[0]-=21;
    if(Math.hypot(rock[0]-chestnut.x,rock[1]-chestnut.z)<7) rock[0]-=13;
    const line = lineAt(rock[0],rock[1]);
    if (line) {
      const p=besideRail(line,rock[0],rock[1],rock[2]);
      if(p) [rock[0],rock[1]]=p;
    }
    if (Math.abs(rock[0]-mill.x)<5 && Math.abs(rock[1]-mill.z)<3) rock[0]+=9;
    if (Math.abs(rock[0]-keep.x+8)<16 && Math.abs(rock[1]-keep.z)<3.5) rock[1]+=5.5;
  }
  const rocks = groundedRocks(rockPositions);
  const caveSolids: Solid[] = [];
  for (const c of caves()) {
    const shelter = rockShelter(c, surfaceHeight);
    group.add(shelter.group);
    caveSolids.push(...shelter.solids);
  }

  // solid obstacles: trunks, rocks and buildings
  // Use the same species and index as the rendered tree and save file.
  // Some lower firs also supply branches. They used to get two colliders.
  const trunkSolids = (list: THREE.Matrix4[], fir = false) => list.map(({elements: e}): Solid =>
    [e[12]!, e[14]!, (fir && e[13]! > 78 ? .3 : .35) * treelineScale(e[12]!,e[14]!,e[13]!)]);
  const trunks = { beech: trunkSolids(beeches), holmOak: trunkSolids(holmOaks), fir: trunkSolids(firs, true) };
  const solids: Solid[] = [
    ...trunks.beech, ...trunks.holmOak, ...trunks.fir,
    ...rocks.map(([x, z, r]) => [x, z, r * .85, r * 1.38] as Solid),
    ...PLACES.flatMap((l) => (l.zone === "fonaments" ? MASIA_SOLIDS : PLACE_SIZE[l.zone]!.solids).map(([x, z, r]) => [l.pos[0] + x, l.pos[1] + z, r] as [number, number, number])),
    ...MARKERS.flatMap((f) => PLACE_SIZE[f.zone]!.solids.map(([x, z, r]) => [f.x + x * MARKER_SCALE, f.z + z * MARKER_SCALE, r * MARKER_SCALE] as [number, number, number])),
    ...caveSolids,
  ];
  // Only the sun and the animated markers move within the initial valley.
  // Keep world propagation enabled so a fixed child still follows its
  // rotating parent. Later arrivals and gameplay groups stay independent.
  const moving = new Set<THREE.Object3D>([sun, sun.target]);
  for (const { orb, note, blades } of markers) {
    if (orb) moving.add(orb);
    if (note) moving.add(note);
    if (blades) moving.add(blades);
  }
  group.traverse(o => {
    if (!o.matrixAutoUpdate || moving.has(o)) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  function frameGround(camera: THREE.PerspectiveCamera, farm: FarmOcclusion) {
    const { x, z } = camera.position;
    const tile = tiles.find(t => Math.abs(x-t.cx) < GROUND_TILE/2 && Math.abs(z-t.cz) < GROUND_TILE/2);
    cover.update(camera, tile?.fine?.geometry, farm);
    return cover;
  }
  return { group, places, targets, paths, update, setStates, sun, ground: { update: updateGround, coarse: () => coarseMeshes, frame: frameGround }, trees: treePositions, rocks, solids, trunks, forests: { beech: beeches, holmOak: holmOaks, fir: firs } };
}

/* ---------- one place per zone, made of simple shapes ---------- */
function buildPlace(zone: string, color: string, R: () => number, id = "") {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#a07a58", flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: "#b8b0a4", flatShading: true });
  const tile = new THREE.MeshStandardMaterial({ color: "#a8553e", flatShading: true });
  const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const me = new THREE.Mesh(geo, mat);
    me.position.set(x, y, z);
    me.castShadow = me.receiveShadow = true;
    if (mat.userData.realKind) me.userData.kind = mat.userData.realKind;
    g.add(me);
    return me;
  };
  stone.userData.realKind = "wall"; tile.userData.realKind = "roof"; wood.userData.realKind = "wood";
  // Fonaments: a masia at its real size (13 by 11 m, three bays), which sets its own scale
  if (zone === "fonaments") {
    g.userData.realSize = true;
    const render = new THREE.MeshStandardMaterial({ color: "#e6d8bc", roughness: 1 });
    render.userData.realKind = "render";
    const ashlar = new THREE.MeshStandardMaterial({ color: "#cfc3ab", roughness: 0.9 });
    ashlar.userData.realKind = "ashlar";
    const glass = new THREE.MeshPhysicalMaterial({ color: "#161f26", roughness: 0.08, metalness: 0.2, clearcoat: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: "#17130f", roughness: 1 });
    const iron = new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.6, metalness: 0.6 });
    // the main front is the gable: the ridge runs from front to back and the two slopes drain to the sides
    const W = 13, L = 11, EAVES = 6.4, RISE = 2.35, WALL = 0.5, FRONT = L / 2;
    const outline = () => { const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(-W / 2, EAVES); s.lineTo(0, EAVES + RISE); s.lineTo(W / 2, EAVES); s.lineTo(W / 2, 0); s.lineTo(-W / 2, 0); return s; };
    // openings of the front: [centre x, sill height, width, height, round top]
    const shade = ["#395044", "#733f2b", "#384e5d", "#64502d"][Number(id.split("/")[1]) % 4] ?? "#395044";
    const shutter = new THREE.MeshStandardMaterial({ color: shade, roughness: 0.81 });
    shutter.userData.realKind = "shutter" + (Number(id.split("/")[1]) % 4 || 0);
    const PORTAL = { w: 2.5, spring: 2.3 };
    const OPEN: [number, number, number, number][] = [[-4.2, 1.5, 0.8, 1.0], [4.2, 1.5, 0.8, 1.0], [-4.2, 4.75, 1.1, 1.4], [0, 4.75, 1.1, 1.4], [4.2, 4.75, 1.1, 1.4], [0, 7.3, 0.65, 0.75]];
    const front = outline();
    { const h = new THREE.Path(); h.moveTo(-PORTAL.w / 2, 0); h.lineTo(-PORTAL.w / 2, PORTAL.spring); h.absarc(0, PORTAL.spring, PORTAL.w / 2, Math.PI, 0, true); h.lineTo(PORTAL.w / 2, 0); h.lineTo(-PORTAL.w / 2, 0); front.holes.push(h); }
    for (const [x, y, w, h] of OPEN) { const o = new THREE.Path(); o.moveTo(x - w / 2, y); o.lineTo(x - w / 2, y + h); o.lineTo(x + w / 2, y + h); o.lineTo(x + w / 2, y); o.lineTo(x - w / 2, y); front.holes.push(o); }
    add(new THREE.ExtrudeGeometry(front, { depth: WALL, bevelEnabled: false, curveSegments: 20 }), render, 0, 0, FRONT - WALL); // the front wall, with real openings a wall thick
    add(new THREE.ExtrudeGeometry(outline(), { depth: L - WALL - 0.02, bevelEnabled: false }), render, 0, 0, -L / 2); // the rest of the house
    add(new THREE.BoxGeometry(W - 0.4, EAVES, 0.05), dark, 0, EAVES / 2, FRONT - WALL - 0.03); // the dark indoors seen through the openings
    // stone left bare at the foot of the walls, and dressed stone at the corners, flush with the wall
    add(new THREE.BoxGeometry(W + 0.05, 1.1, L - 0.65), stone, 0, 0.55, -0.35); // sides and back
    { const side = W / 2 - (PORTAL.w / 2 + 0.85); for (const sx of [-1, 1]) add(new THREE.BoxGeometry(side, 1.1, 0.06), stone, sx * (W / 2 - side / 2), 0.55, FRONT); } // the front, either side of the doorway
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) for (let k = 0; k * 0.52 < EAVES - 0.4; k++) {
      const long = k % 2 === 0;
      add(new THREE.BoxGeometry(long ? 1.05 : 0.6, 0.5, long ? 0.6 : 1.05), ashlar, cx * (W / 2 - (long ? 0.5 : 0.275) + 0.035), 0.25 + k * 0.52, cz * (L / 2 - (long ? 0.275 : 0.5) + 0.035));
    }
    // roof: two slopes with their rows of tiles (channels you can see), eaves that overhang, a ridge
    const OVER = 0.65, run = W / 2 + OVER, drop = RISE * run / (W / 2), slope = Math.hypot(run, drop), tilt = Math.atan2(drop, run);
    for (const sx of [-1, 1]) {
      const slab = add(new THREE.BoxGeometry(slope, 0.12, L + OVER * 2), tile, sx * run / 2, EAVES + RISE - drop / 2 + 0.03, 0);
      slab.rotation.z = -sx * tilt;
      if (id !== "fonaments/0") for (let z = -L / 2 - OVER + 0.15; z < L / 2 + OVER; z += 0.3) {
        const row = add(new THREE.CylinderGeometry(0.1, 0.12, slope + 0.1, 7, 1, false).rotateZ(Math.PI / 2), tile, sx * run / 2, EAVES + RISE - drop / 2 + 0.1, z);
        row.rotation.z = -sx * tilt;
      }
      add(new THREE.BoxGeometry(0.2, 0.16, L + OVER * 2), ashlar, sx * (W / 2 + 0.12), EAVES - 0.05, 0); // the course under the eaves
    }
    add(new THREE.CylinderGeometry(0.17, 0.17, L + OVER * 2 + 0.1, 9).rotateX(Math.PI / 2), tile, 0, EAVES + RISE + 0.12, 0);
    for (const sx of [-1, 1]) { const verge = add(new THREE.BoxGeometry(slope, 0.2, 0.28), tile, sx * run / 2, EAVES + RISE - drop / 2 + 0.06, FRONT + OVER - 0.1); verge.rotation.z = -sx * tilt; }
    // doorway: nine big voussoirs cut as wedges, tall jamb stones, and a two-leaf plank door set back in the wall
    const R0 = PORTAL.w / 2, R1 = R0 + 0.85, N = 9;
    for (let k = 0; k < N; k++) {
      const a0 = Math.PI * (k / N) + 0.012, a1 = Math.PI * ((k + 1) / N) - 0.012, v = new THREE.Shape();
      v.moveTo(Math.cos(a0) * R0, Math.sin(a0) * R0); v.absarc(0, 0, R0, a0, a1, false); v.lineTo(Math.cos(a1) * R1, Math.sin(a1) * R1); v.absarc(0, 0, R1, a1, a0, true); v.lineTo(Math.cos(a0) * R0, Math.sin(a0) * R0);
      add(new THREE.ExtrudeGeometry(v, { depth: WALL + 0.04, bevelEnabled: true, bevelSize: .013, bevelThickness: .022, bevelSegments: 2, curveSegments: 6 }), ashlar, 0, PORTAL.spring, FRONT - WALL);
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) add(new RoundedBoxGeometry(k % 2 ? 0.6 : 0.85, PORTAL.spring / 4 - 0.012, WALL + 0.081, 1, .025), ashlar, sx * (R0 + (k % 2 ? 0.3 : 0.425)), PORTAL.spring / 8 + k * PORTAL.spring / 4, FRONT - WALL / 2 + 0.02);
    { const leaf = new THREE.Shape(); leaf.moveTo(-R0, 0); leaf.lineTo(-R0, PORTAL.spring); leaf.absarc(0, PORTAL.spring, R0, Math.PI, 0, true); leaf.lineTo(R0, 0); leaf.lineTo(-R0, 0);
      add(new THREE.ExtrudeGeometry(leaf, { depth: 0.08, bevelEnabled: false, curveSegments: 20 }), wood, 0, 0, FRONT - 0.36);
      for (let x = -R0 + 0.25; x < R0; x += 0.25) add(new THREE.BoxGeometry(0.02, PORTAL.spring + Math.sqrt(Math.max(0, R0 * R0 - x * x)) - 0.05, 0.02), dark, x, (PORTAL.spring + Math.sqrt(Math.max(0, R0 * R0 - x * x))) / 2, FRONT - 0.27); // the joints between planks
      add(new THREE.BoxGeometry(0.05, PORTAL.spring + R0 - 0.05, 0.03), dark, 0, (PORTAL.spring + R0) / 2, FRONT - 0.265);
      if (id !== "fonaments/0") for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.09, 0.018, 6, 14), iron, sx * 0.22, 1.25, FRONT - 0.26); }
    add(new THREE.BoxGeometry(PORTAL.w + 1.9, 0.18, 0.9), ashlar, 0, 0.09, FRONT + 0.4); // the doorstep
    // windows: glass set back a wall's depth, dressed stone lintel, jambs and a sill that sticks out, a wooden frame
    for (const [x, y, w, h] of OPEN) {
      if (id !== "fonaments/0") add(new THREE.BoxGeometry(w, h, 0.04), glass, x, y + h / 2, FRONT - 0.36);
      add(new THREE.BoxGeometry(0.06, h, 0.06), wood, x, y + h / 2, FRONT - 0.33);
      if (h > 1.2) add(new THREE.BoxGeometry(w, 0.06, 0.06), wood, x, y + h * 0.62, FRONT - 0.33);
      add(new THREE.BoxGeometry(w + 0.7, 0.34, WALL + 0.04), ashlar, x, y + h + 0.17, FRONT - WALL / 2 + 0.02);
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.26, h, WALL + 0.04), ashlar, x + sx * (w / 2 + 0.13), y + h / 2, FRONT - WALL / 2 + 0.02);
      add(new RoundedBoxGeometry(w + 0.7, 0.16, WALL + 0.16, 1, 0.025), ashlar, x, y - 0.08, FRONT - WALL / 2 + 0.08);
      if (y < 6.5) for (const side of [-1, 1]) {
        const cx = x + side * (0.75 * w + 0.28);
        for (let i = -1; i <= 1; i++) {
          const slat = add(new THREE.BoxGeometry(w / 6 - 0.012, h - 0.02, 0.054), shutter, cx + i * w / 6, y + h / 2, FRONT + 0.09);
          slat.rotation.y = side * 0.035;
        }
        for (const f of [0.18, 0.82]) {
          add(new THREE.BoxGeometry(w / 2, 0.08, 0.045), shutter, cx, y + f * h, FRONT + 0.135);
          add(new THREE.BoxGeometry(w * 0.24, 0.033, 0.02), iron, cx - side * w * 0.14, y + f * h, FRONT + 0.165);
        }
      }
      if (y < 2) for (let b = -w / 2 + 0.16; b < w / 2; b += 0.16) add(new THREE.CylinderGeometry(0.014, 0.014, h, 5), iron, x + b, y + h / 2, FRONT - 0.12); // bars on the ground floor
    }
    // Timber corbels, weathered clay surrounds and iron hardware catch the grazing sunlight.
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const x = sx * (i + 0.45) * 1.16;
        add(new THREE.BoxGeometry(0.17, 0.21, 0.66), wood, x, EAVES + RISE - Math.abs(x) * RISE / (W / 2) - 0.17, FRONT + 0.22);
      }
      for (const y of [0.46, 1.94]) {
        add(new THREE.BoxGeometry(0.78, 0.083, 0.045), iron, sx * 0.85, y, FRONT - 0.243);
        for (const x of [0.55, 1.08]) add(new THREE.SphereGeometry(0.031, 6, 4), iron, sx * x, y, FRONT - 0.215);
      }
    }
    const brass = new THREE.MeshStandardMaterial({ color: "#ad7843", metalness: 0.55, roughness: 0.47 });
    add(new THREE.CylinderGeometry(0.47, 0.47, 0.06, 32).rotateX(Math.PI / 2), ashlar, 2.1, 5.45, FRONT + 0.04);
    add(new THREE.TorusGeometry(0.43, 0.028, 6, 36), brass, 2.1, 5.45, FRONT + 0.08);
    for (let i = -4; i <= 4; i++) {
      const t = i * 0.33;
      add(new THREE.BoxGeometry(0.025, i % 2 ? 0.12 : 0.2, 0.03), iron, 2.1 + Math.sin(t) * 0.29, 5.45 - Math.cos(t) * 0.29, FRONT + 0.085).rotation.z = t;
    }
    add(new THREE.CylinderGeometry(0.014, 0.033, 0.43, 6).rotateX(1.05), brass, 2.1, 5.52, FRONT + 0.24);
    // chimney, the stone bench by the door, firewood, and a lower shed against the side
    add(new THREE.BoxGeometry(0.9, 1.9, 0.9), render, 3.4, EAVES + 1.9, -2.2);
    add(new THREE.BoxGeometry(1.1, 0.1, 1.1), tile, 3.4, EAVES + 2.9, -2.2);
    for (const dx of [-.36,.36]) for (const dz of [-.36,.36]) add(new THREE.BoxGeometry(.15,.43,.15),stone,3.4+dx,EAVES+3.16,-2.2+dz);
    add(new RoundedBoxGeometry(1.16,.17,1.16,1,.04), tile,3.4,EAVES+3.45,-2.2);
    add(new RoundedBoxGeometry(2.8, 0.145, 0.61, 2, .035), ashlar, 3.6, 0.395, FRONT + 0.32);
    for(const x of [2.54,4.66]) add(new RoundedBoxGeometry(.33,.34,.47,1,.028),ashlar,x,.165,FRONT+.32);
    farmhouseWalls(add, stone, ashlar, wood, shutter, glass, iron);
    const SW = 4.6, SL = 7, SH = 3.3;
    add(new THREE.BoxGeometry(SW, SH, SL), stone, -W / 2 - SW / 2, SH / 2, -1);
    { const sr = add(new THREE.BoxGeometry(SW + 0.9, 0.14, SL + 0.9), tile, -W / 2 - SW / 2 - 0.1, SH + 0.75, -1); sr.rotation.z = 0.3;
      if (id !== "fonaments/0") for (let z = -1 - SL / 2 - 0.3; z < -1 + SL / 2 + 0.4; z += 0.3) { const row = add(new THREE.CylinderGeometry(0.1, 0.12, SW + 1, 7).rotateZ(Math.PI / 2), tile, -W / 2 - SW / 2 - 0.1, SH + 0.82, z); row.rotation.z = 0.3; } }
    add(new THREE.BoxGeometry(2.2, 2.4, 0.08), wood, -W / 2 - SW / 2, 1.2, -1 + SL / 2 + 0.03);
    for (let k = 0; k < 15; k++) { const ll = add(new THREE.CylinderGeometry(0.13, 0.13, 1, 7).rotateX(Math.PI / 2), wood, W / 2 + 0.45, 0.15 + Math.floor(k / 5) * 0.26, -2 + (k % 5) * 0.28); ll.userData.kind = "trunk"; }
  } else
  {
    // the other regions: each building at its real size, for a body 1.22 m wide (doors 2.4 m wide and 2.9 m high)
    const render = new THREE.MeshStandardMaterial({ color: "#e6d8bc", roughness: 1 });
    render.userData.realKind = "render";
    const ashlar = new THREE.MeshStandardMaterial({ color: "#cfc3ab", roughness: 0.9 });
    ashlar.userData.realKind = "ashlar";
    const rock = new THREE.MeshStandardMaterial({ color: "#8f8a80", roughness: 1 });
    rock.userData.realKind = "rock";
    const dark = new THREE.MeshStandardMaterial({ color: "#17130f", roughness: 1 });
    const iron = new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.6, metalness: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: "#161f26", roughness: 0.08, metalness: 0.2, clearcoat: 1 });
    const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
    const cyl = (mat: THREE.Material, top: number, bottom: number, h: number, y: number, sides = 24) => add(new THREE.CylinderGeometry(top, bottom, h, sides), mat, 0, y, 0);
    // a doorway on the front (+z): dressed stone jambs and lintel, a dark recess and a two-leaf plank door set back in it
    const doorway = (z: number, w = 2.4, h = 2.9) => {
      for (const sx of [-1, 1]) box(ashlar, 0.5, h, 1.1, sx * (w / 2 + 0.25), h / 2, z - 0.15);
      box(ashlar, w + 1.3, 0.55, 1.1, 0, h + 0.27, z - 0.15);
      box(dark, w, h, 0.9, 0, h / 2, z - 0.4);
      for (const sx of [-1, 1]) box(wood, w / 2 - 0.03, h - 0.06, 0.08, sx * w / 4, h / 2, z + 0.12);
      for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.09, 0.018, 6, 14), iron, sx * 0.2, 1.2, z + 0.18);
      box(ashlar, w + 1.6, 0.16, 1.0, 0, 0.08, z + 0.6); // doorstep
    };
    // a window on the front (z is the face of the wall): glass, a dressed stone frame and a sill that sticks out
    const windowAt = (x: number, y: number, z: number, w: number, h: number) => {
      box(glass, w, h, 0.3, x, y + h / 2, z - 0.1);
      box(wood, 0.06, h, 0.06, x, y + h / 2, z + 0.07);
      box(ashlar, w + 0.5, 0.26, 0.5, x, y + h + 0.13, z - 0.1);
      for (const sx of [-1, 1]) box(ashlar, 0.2, h, 0.5, x + sx * (w / 2 + 0.1), y + h / 2, z - 0.1);
      box(ashlar, w + 0.6, 0.14, 0.6, x, y - 0.07, z - 0.05);
    };
    const boulder = (sx: number, sy: number, sz: number, x: number, y: number, z: number, seed: number) => add(lumpyGeometry(1, 0.2, 3, 1, seed).scale(sx, sy, sz), rock, x, y, z);
    switch (zone) {
      case "llenguatge-musical": { // bell tower: 5 m square, 20 m to the tip, an open belfry with its bell
        const W = 5, SHAFT = 13, BELFRY = 4;
        box(stone, W + 0.6, 0.9, W + 0.6, 0, 0.45, 0);
        box(stone, W, SHAFT, W, 0, SHAFT / 2, 0);
        for (const y of [4.6, 8.8, SHAFT]) box(ashlar, W + 0.24, 0.26, W + 0.24, 0, y, 0);
        for (const y of [6, 10.2]) windowAt(0, y, W / 2, 0.5, 1.5);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(stone, 1.2, BELFRY, 1.2, sx * (W / 2 - 0.6), SHAFT + BELFRY / 2, sz * (W / 2 - 0.6)); // piers of the belfry
        box(stone, W, 0.9, W, 0, SHAFT + BELFRY - 0.45, 0);
        box(wood, W - 1.4, 0.24, 0.24, 0, SHAFT + BELFRY - 1.05, 0); // the beam the bell hangs from
        { const profile = [[0.12, 0], [0.3, -0.12], [0.5, -0.5], [0.62, -0.95], [0.8, -1.25], [0.92, -1.32]].map(([r, y]) => new THREE.Vector2(r!, y!));
          const bell = add(new THREE.LatheGeometry(profile, 24), accent, 0, SHAFT + BELFRY - 1.15, 0); (bell.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; }
        box(ashlar, W + 0.5, 0.3, W + 0.5, 0, SHAFT + BELFRY + 0.15, 0);
        add(new THREE.ConeGeometry((W + 0.6) / Math.SQRT2, 3.2, 4).rotateY(Math.PI / 4), tile, 0, SHAFT + BELFRY + 1.9, 0);
        doorway(W / 2);
        break;
      }
      case "harmonia": { // circle of nine standing stones, 11 m across, around a flat stone
        for (let k = 0; k < 9; k++) {
          const a = Math.PI / 2 + ((k + 0.5) / 9) * Math.PI * 2, h = 2.7 + R() * 1.2;
          const st = boulder(0.7, h / 2 + 0.2, 0.45, Math.cos(a) * 5.6, h / 2 - 0.2, Math.sin(a) * 5.6, k * 3.7 + 1);
          st.rotation.y = -a + Math.PI / 2 + (R() - 0.5) * 0.3; st.rotation.z = (R() - 0.5) * 0.08;
        }
        boulder(1.5, 0.42, 1.15, 0, 0.3, 0, 40);
        add(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28), accent, 0, 0.72, 0);
        break;
      }
      case "produccio": { // workshop: 9 by 6.5 m, plank walls on a stone plinth, a tiled roof and a stone chimney
        const W = 9, D = 6.5, WALL = 3.2, RISE = 2.2, FRONT = D / 2;
        box(stone, W + 0.2, 0.7, D + 0.2, 0, 0.35, 0);
        box(wood, W, WALL - 0.7, D, 0, 0.7 + (WALL - 0.7) / 2, 0);
        for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 6) box(wood, 0.2, WALL, 0.14, x, WALL / 2, FRONT + 0.05); // posts of the frame
        for (const sx of [-1, 1]) { // gables
          const tri = new THREE.Shape(); tri.moveTo(-D / 2, 0); tri.lineTo(D / 2, 0); tri.lineTo(0, RISE); tri.lineTo(-D / 2, 0);
          add(new THREE.ExtrudeGeometry(tri, { depth: 0.14, bevelEnabled: false }).rotateY(Math.PI / 2), wood, sx * (W / 2) - (sx > 0 ? 0.14 : 0), WALL, 0);
        }
        const OVER = 0.6, run = D / 2 + OVER, drop = RISE * run / (D / 2), slope = Math.hypot(run, drop), tilt = Math.atan2(drop, run);
        for (const sz of [-1, 1]) {
          const slab = box(tile, W + OVER * 2, 0.14, slope, 0, WALL + RISE - drop / 2 + 0.05, sz * run / 2);
          slab.rotation.x = sz * tilt;
          for (let x = -W / 2 - OVER + 0.15; x < W / 2 + OVER; x += 0.3) { const row = add(new THREE.CylinderGeometry(0.1, 0.12, slope + 0.1, 7).rotateX(Math.PI / 2), tile, x, WALL + RISE - drop / 2 + 0.12, sz * run / 2); row.rotation.x = sz * tilt; }
        }
        add(new THREE.CylinderGeometry(0.17, 0.17, W + OVER * 2 + 0.1, 9).rotateZ(Math.PI / 2), tile, 0, WALL + RISE + 0.14, 0);
        box(stone, 1.3, 7, 1.3, 3, 3.5, -1.6); // chimney
        box(ashlar, 1.5, 0.2, 1.5, 3, 7.1, -1.6);
        doorway(FRONT, 2.6, 2.9);
        for (const x of [-3.1, 3.1]) {
          windowAt(x, 1.3, FRONT, 1.2, 1.2);
          for (const sx of [-1, 1]) box(accent, 0.6, 1.2, 0.06, x + sx * 1.12, 1.9, FRONT + 0.06); // shutters
        }
        for (let k = 0; k < 18; k++) { const ll = add(new THREE.CylinderGeometry(0.13, 0.13, 1, 7).rotateX(Math.PI / 2), wood, -W / 2 - 0.5, 0.15 + Math.floor(k / 6) * 0.26, -2 + (k % 6) * 0.28); ll.rotation.y = Math.PI / 2; }
        break;
      }
      case "gravacio": { // cave: an outcrop 11 m wide with a mouth 2.6 m wide between two boulders
        boulder(5.5, 4.2, 4.2, 0, 2.6, -1.2, 3);
        boulder(2.7, 2.5, 2.7, -4.5, 1.5, 0.5, 11);
        boulder(2.5, 2.1, 2.5, 4.3, 1.3, 0.2, 19);
        boulder(1.0, 2.1, 1.3, -1.95, 1.6, 2.9, 27);
        boulder(1.0, 2.1, 1.3, 1.95, 1.6, 2.9, 31);
        boulder(3.1, 0.85, 1.5, 0, 3.7, 2.8, 37);
        box(dark, 3.2, 3.4, 1.6, 0, 1.6, 2.3);
        add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20), accent, 0, 3.0, 4.32).rotation.x = Math.PI / 2; // the mark painted on the lintel
        break;
      }
      case "edicio": { // windmill: a tower 6 m across and 8.5 m high, a conical cap and four sails 11 m across
        const H = 8.5;
        cyl(stone, 3.25, 3.3, 0.8, 0.4);
        cyl(render, 2.5, 3.1, H, H / 2);
        cyl(ashlar, 2.62, 2.62, 0.3, H);
        add(new THREE.ConeGeometry(3, 2.8, 24), tile, 0, H + 1.5, 0);
        doorway(3.15);
        windowAt(0, 4.6, 2.78, 0.7, 1.0);
        const blades = new THREE.Group();
        blades.name = "blades";
        blades.position.set(3.15, 7, 0);
        const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.castShadow = true; if (mat.userData.realKind) me.userData.kind = mat.userData.realKind; return me; };
        blades.add(part(new THREE.CylinderGeometry(0.28, 0.28, 1.6, 12).rotateZ(Math.PI / 2), wood, -0.4, 0, 0));
        for (let k = 0; k < 4; k++) {
          const sail = new THREE.Group();
          sail.rotation.x = (k / 4) * Math.PI * 2;
          sail.add(part(new THREE.BoxGeometry(0.16, 5.6, 0.16), wood, 0.25, 2.8, 0));
          sail.add(part(new THREE.BoxGeometry(0.04, 4.2, 1.25), accent, 0.25, 3.4, 0.7));
          for (let y = 1.4; y <= 5.5; y += 0.82) sail.add(part(new THREE.BoxGeometry(0.07, 0.07, 1.3), wood, 0.25, y, 0.7));
          sail.add(part(new THREE.BoxGeometry(0.07, 4.2, 0.07), wood, 0.25, 3.4, 1.33));
          blades.add(sail);
        }
        g.add(blades);
        g.userData.blades = blades;
        break;
      }
      case "mescla": { // lighthouse: 5.4 m across at the foot, 19 m to the tip, a gallery and a lantern
        const H = 14, Y0 = 1, at = (y: number) => 2.7 - 0.8 * (y - Y0) / H; // the tower's radius at a height
        cyl(stone, 3.3, 3.4, Y0, Y0 / 2);
        cyl(render, at(Y0 + H), at(Y0), H, Y0 + H / 2);
        for (const y of [6, 11]) cyl(accent, at(y + 1) + 0.03, at(y - 1) + 0.03, 2, y);
        cyl(ashlar, 2.75, 2.45, 0.35, Y0 + H + 0.17);
        add(new THREE.TorusGeometry(2.6, 0.04, 6, 32).rotateX(Math.PI / 2), iron, 0, Y0 + H + 1.4, 0);
        for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; add(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), iron, Math.cos(a) * 2.6, Y0 + H + 0.87, Math.sin(a) * 2.6); }
        const lamp = new THREE.MeshStandardMaterial({ color: "#fff1c4", emissive: "#ffd98a", emissiveIntensity: 1.4, roughness: 0.3 });
        cyl(lamp, 1.45, 1.45, 2.3, Y0 + H + 1.5, 16);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; add(new THREE.BoxGeometry(0.1, 2.3, 0.1), iron, Math.cos(a) * 1.47, Y0 + H + 1.5, Math.sin(a) * 1.47).rotation.y = -a; }
        add(new THREE.ConeGeometry(1.8, 1.5, 16), iron, 0, Y0 + H + 3.4, 0);
        add(new THREE.SphereGeometry(0.22, 12, 8), iron, 0, Y0 + H + 4.25, 0);
        doorway(3.3);
        for (const y of [5.4, 9.4, 12.6]) windowAt(0, y, at(y + 0.5), 0.6, 1.0);
        break;
      }
      default:
        lookoutTower(id,add,{stone,tile,ashlar,wood,dark,iron,glass});
    }
  }
  // orb: the place has something to learn right now
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: "#e2a35c", emissive: "#e2a35c", emissiveIntensity: 1.6, flatShading: true }));
  orb.name = "orb";
  const top = g.userData.realSize ? 8.9 : PLACE_SIZE[zone]?.top ?? 3;
  orb.position.y = orb.userData.baseY = top + 1.5;
  g.add(orb);
  // note: the place sounds again
  const note = new THREE.Group();
  note.name = "note";
  const nm = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5 });
  const headY = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8).scale(1.25, 0.9, 0.9), nm);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), nm);
  pole.position.set(0.32, 0.55, 0);
  note.add(headY, pole);
  note.position.y = top + 1.7;
  note.visible = false;
  g.add(note);
  return g;
}

/* ---------- character ---------- */
// in each axe stroke: 0 → wind-up behind the shoulder, CHOP_BITE → the blade bites the trunk, then it pulls out and comes back
export const CHOP_BITE = CONTACT;
// a felling axe: a slightly curved ash handle and a forged head whose edge faces where the swing goes (local -x)
function buildAxe() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#9a7650", roughness: 0.62 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0.015, -0.3, 0), new THREE.Vector3(-0.01, -0.7, 0), new THREE.Vector3(0.03, -0.98, 0),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.045, 10), wood);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8).scale(1, 0.7, 1), wood);
  knob.position.set(0, 0.12, 0);
  // the head, drawn in profile: a poll at the back, a narrow cheek and the blade flaring out to a curved edge
  const sh = new THREE.Shape();
  sh.moveTo(0.07, 0.06); sh.lineTo(0.07, -0.06); sh.lineTo(-0.05, -0.05);
  sh.quadraticCurveTo(-0.13, -0.07, -0.2, -0.13); sh.quadraticCurveTo(-0.235, -0.01, -0.2, 0.1);
  sh.quadraticCurveTo(-0.13, 0.06, -0.05, 0.05); sh.closePath();
  const headGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 12 });
  headGeo.translate(0, 0, -0.0225);
  const steel = new THREE.MeshStandardMaterial({ color: "#5d6166", metalness: 0.8, roughness: 0.42 });
  const head = new THREE.Mesh(headGeo, steel);
  head.position.y = -0.9;
  // the ground edge shines
  const eg = new THREE.Shape();
  eg.moveTo(-0.185, -0.12); eg.quadraticCurveTo(-0.22, -0.01, -0.185, 0.09); eg.lineTo(-0.205, 0.1); eg.quadraticCurveTo(-0.24, -0.01, -0.205, -0.13); eg.closePath();
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(eg, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025),
    new THREE.MeshStandardMaterial({ color: "#c9ced3", metalness: 0.95, roughness: 0.18 }));
  edge.position.y = -0.9;
  for (const m of [handle, knob, head, edge]) { m.castShadow = true; g.add(m); }
  g.visible = false;
  return g;
}

export type Character3D = {
  changeScarf?: (zone?:string) => void;
  feet: THREE.Group[];
  gait: ReturnType<typeof pawGait>;
  group: THREE.Group;
  bulbs: THREE.Mesh[]; // the antenna's light balls
  antennas: THREE.Group[];
  grip: THREE.Object3D; // the inside of the right hand, where a torch or a rod is held
  holding: { on: boolean }; // while true, the right arm stays raised in front instead of swinging
  curled: { on: boolean }; // while true, arms and feet are tucked in: a ball of fur with its clothes on
  nest: { on: boolean; phase: number; side: number }; // asleep next to someone: curled into a ball that breathes, the light pulsing slowly
  balance: { on: boolean; lean: number; shake: number }; // surfing: crouched, arms out, leaning into the turn (-1..1)
  swim: { on: boolean; moving: boolean }; // in deep water: lying forward, arms doing breaststroke
  riding: { on: boolean; pitch: number; wide: boolean };
  flight: { airborne: boolean; vy: number; impact: number };
  run: { on: boolean }; // running: a slow, clumsy, bouncing run
  wave: { on: boolean; k: number; glance: number }; // waving goodbye, shyly (k: 0..1, how far the hand has come up)
  work: { on: boolean; phase: number };
  chop: { on: boolean; phase: number }; // felling a tree with the axe in both hands: phase 0..1 is one stroke (the blade bites at CHOP_BITE)
  animate: (t: number, walking: boolean, energy: number, state: "normal" | "dazed" | "asleep",
    plantFeet?: (group: THREE.Group, feet: THREE.Group[]) => void) => void;
};

// Layered fur ("shell fur"): the same shape repeated many times, each layer a little further out.
// Each layer keeps only the points where there is a hair, and each hair thins towards the tip.
// All layers are drawn in one go (instances) and the layer number comes from gl_InstanceID.
const FUR_LAYERS = 22;
const ANIMAL_FUR_LAYERS = 9;
export function furryMesh(geo: THREE.BufferGeometry, color: string, len: number, dens: [number, number], layerCount = FUR_LAYERS): THREE.Group {
  const g = new THREE.Group();
  const vc = !!geo.getAttribute("color"); // if the shape carries colours (spots, stripes), the fur follows them
  const base = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 1, vertexColors: vc }));
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  // front faces only (the back of a layer took the light the wrong way round and glinted), no shine at all, and
  // blended edges: each hair fades out over about a pixel instead of being cut, so the tips don't sparkle as you move
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, envMapIntensity: 0.35, vertexColors: vc, transparent: true });
  const u = { uLength: { value: len }, uDens: { value: new THREE.Vector2(...dens) }, uWind: { value: new THREE.Vector2() } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uLength;\nuniform vec2 uWind;\nvarying float vLayer;\nvarying vec2 vFurUv;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
float layer = (float(gl_InstanceID) + 1.0) / ${layerCount}.0;
vLayer = layer;
vFurUv = uv;
// Give nearby fibres a common direction and vary the length of each tuft.
float tuft = sin(dot(position,vec3(19.,24.,16.))) * sin(dot(position,vec3(7.,-17.,23.)));
float lift = 1. + .17 * tuft + .085 * sin(position.x*49. + position.z*27.);
transformed += objectNormal * uLength * layer * lift;
transformed.x += uLength * (.14*tuft + .06*sin(18.*position.y)) * layer*layer;
transformed.y -= uLength * 0.55 * layer * layer; // the fur droops a little under its weight
transformed.xz += uWind * layer * layer;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
      .replace("#include <lights_physical_fragment>", furPhysical)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = 0.;")
      .replace("#include <lights_fragment_maps>", furMaps)
      .replace("#include <common>", "#include <common>\nuniform vec2 uDens;\nvarying float vLayer;\nvarying vec2 vFurUv;")
      .replace("#include <color_fragment>", `#include <color_fragment>
// Two sets of hairs, the second on a slanted grid of another spacing: with a single grid the hairs line up in
// rows along the shape's parallels and, seen from above, the rows read as rings.
float h, a = 0.0;
float thick = 0.60 * (1.0 - vLayer) + 0.068;
for (int k = 0; k < 2; k++) {
  vec2 gp = k == 0 ? vFurUv * uDens : vec2(vFurUv.x * uDens.x * 1.31 + vFurUv.y * uDens.y * 0.73, vFurUv.y * uDens.y * 0.87 - vFurUv.x * uDens.x * 0.21) + 17.3;
  vec2 cell = floor(gp);
  float hk = fract(sin(dot(cell + float(k) * 31.7, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 f = fract(gp) - 0.5 + (vec2(fract(hk * 7.1), fract(hk * 3.7)) - 0.5) * 0.62;
  float r = length(f), aa = max(fwidth(r), 0.02);
  float ak = hk < vLayer * 0.55 ? 0.0 : 1.0 - smoothstep(thick - aa, thick + aa, r);
  if (ak > a || k == 0) { if (ak >= a) h = hk; a = max(a, ak); }
}
if (a < 0.03) discard;
diffuseColor.a *= a;
diffuseColor.rgb *= mix(.52, 1.08, vLayer) * (.79 + h*.42);`)
      .replace("#include <opaque_fragment>", `
        // Grazing light picks out the fine tips on the sunlit contour.
        #if NUM_DIR_LIGHTS > 0
          vec3 toEye = normalize(vViewPosition);
          vec3 toKey = directionalLights[0].direction;
          float grazing = pow(1. - clamp(dot(toEye,normal),0.,1.), 3.);
          float rim = smoothstep(-.46, .52, dot(normal,toKey)) * grazing * vLayer;
          float transmission = max(0.,dot(-toEye,toKey));
          outgoingLight += diffuseColor.rgb * directionalLights[0].color * rim * (.072 + .19 * transmission);
        #endif
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (vc ? "fur-colors" : "fur") + layerCount;
  const layers = new THREE.InstancedMesh(geo, mat, layerCount);
  const id = new THREE.Matrix4();
  for (let i = 0; i < layerCount; i++) layers.setMatrixAt(i, id);
  // culled like any other mesh (off screen, it costs nothing), with room for the hair around the shape
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  layers.boundingSphere = geo.boundingSphere!.clone();
  layers.boundingSphere.radius += len * 1.5;
  layers.userData.noAO = true; // the hair adds nothing to the ambient occlusion and costs a lot there
  layers.receiveShadow = true;
  g.add(layers);
  g.userData.wind = u.uWind.value;
  g.userData.layers = layers;
  return g;
}

// The population is still empty groups during scene compilation. Prepare
// the two real animal coat programs without building any of their rigs.
export function animalCoatWarmup() {
  const stage = new THREE.Group();
  for (const painted of [false, true]) {
    const geometry = new THREE.PlaneGeometry();
    if (painted) geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(12), 3));
    stage.add(furryMesh(geometry, "#ffffff", .04, [12, 12], ANIMAL_FUR_LAYERS));
  }
  return {
    stage,
    dispose() {
      stage.traverse(object => {
        if (object instanceof THREE.Mesh) object.material.dispose();
        // A coat's base and its instanced layers share one geometry.
        if (object instanceof THREE.InstancedMesh) {
          object.dispose();
          object.geometry.dispose();
        }
      });
    },
  };
}

// small cloth and leather textures, drawn once: greyish so the material colour tints them
const texCache: Record<string, THREE.CanvasTexture> = {};
function drawn(key: string, w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1], srgb = true) {
  if (texCache[key]) return texCache[key]!;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return (texCache[key] = t);
}
function weaveTexture() {
  return drawn("weave", 128, 128, (x) => {
    x.fillStyle = "#cfcfcf"; x.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 128; j += 4) for (let i = 0; i < 128; i += 4) {
      const over = ((i + j) / 4) % 2 === 0;
      x.fillStyle = over ? "#e8e8e8" : "#a9a9a9";
      x.fillRect(i, j, over ? 4 : 3, over ? 3 : 4);
    }
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * 128, Math.random() * 128, 3, 1); }
  }, [3, 3]);
}
function leatherTexture() {
  return drawn("leather", 128, 128, (x) => {
    x.fillStyle = "#d6d6d6"; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1800; i++) { const v = 150 + Math.random() * 90; x.fillStyle = `rgba(${v},${v},${v},0.35)`; x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 0.6 + Math.random() * 1.6, 0, 7); x.fill(); }
    // a stitched seam near every edge
    x.strokeStyle = "#f2eadb"; x.lineWidth = 1.4; x.setLineDash([4, 3]);
    x.strokeRect(7, 7, 114, 114);
  });
}
function knitTexture() {
  return drawn("knit", 64, 64, (x) => {
    x.fillStyle = "#9a9a9a"; x.fillRect(0, 0, 64, 64);
    // rows of little V-shaped stitches
    for (let j = 0; j < 64; j += 8) for (let i = 0; i < 64; i += 8) {
      x.fillStyle = "#ffffff";
      x.beginPath(); x.ellipse(i + 2.5, j + 4, 2, 3.6, -0.5, 0, 7); x.fill();
      x.beginPath(); x.ellipse(i + 5.5, j + 4, 2, 3.6, 0.5, 0, 7); x.fill();
    }
  }, [40, 3]);
}
// The outer half of the torus straddles the UV seam. Wrap each
// row of stitches over the front and back with the hem at both poles.
function knittedPattern(pattern: Textile) {
  const size=12, w=weaveWidth*size, h=weaveHeight*size;
  return drawn("knit-"+pattern.id,w,2*h,(ctx)=>{
    for(let i=0;i<weaveWidth;i++) for(let j=0;j<weaveHeight*2;j++){
      const row=(j+weaveHeight/2)%(weaveHeight*2);
      const chart=pattern.rows[row<weaveHeight?row:2*weaveHeight-1-row]!;
      const u=i*size, v=j*size;
      ctx.fillStyle=pattern.palette[Number(chart[i])]!;
      ctx.fillRect(u,v,size,size);
      ctx.fillStyle="rgba(33,18,14,.32)";
      ctx.fillRect(u,v,size,size);
      ctx.fillStyle=pattern.palette[Number(chart[i])]!;
      for (const sign of [-1,1]) {
        ctx.beginPath();
        ctx.ellipse(u+6+sign*2.85,v+6,2.77,6,-sign*.43,0,Math.PI*2);
        ctx.fill();
      }
    }
  },[10,1]);
}

function blanketRollTexture() {
  return drawn("roll", 128, 64, (x) => {
    x.fillStyle = "#3d6b80"; x.fillRect(0, 0, 128, 64);
    x.fillStyle = "#2a4c5c"; for (let i = 0; i < 128; i += 32) x.fillRect(i, 0, 10, 64);
    x.fillStyle = "rgba(230,220,190,0.7)"; for (let i = 20; i < 128; i += 32) x.fillRect(i, 0, 2, 64);
  });
}
function spiralTexture() {
  return drawn("spiral", 64, 64, (x) => {
    x.fillStyle = "#335d70"; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = "#1d3a47"; x.lineWidth = 2;
    x.beginPath();
    for (let a = 0; a < 6 * Math.PI * 2; a += 0.1) { const r = a * 0.82; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    x.stroke();
  });
}

export function buildCharacter(a: Look): Character3D {
  // the body is always round and there is always one antenna with the light ball,
  // also for friends with old data
  a = { ...a, shape: "round", antenna: "one" };
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const skin = new THREE.MeshStandardMaterial({ color: a.color, roughness: 0.9 });
  const furs: THREE.Group[] = [];
  const white = new THREE.MeshStandardMaterial({ color: "#f4ece0", roughness: .34 });
  const black = new THREE.MeshStandardMaterial({ color: "#1d1d20", roughness: 0.3 });
  const light = new THREE.MeshStandardMaterial({ color: "#ffd38a", emissive: "#ffb347", emissiveIntensity: 1.5 });

  const scale = 1; // the body can't be changed: always the same
  const bodyStretch = a.shape === "tall" ? 1.5 : 1;
  const radius = a.shape === "tall" ? 0.62 : 0.9;
  const body = furryMesh(
    a.shape === "tall" ? new THREE.CapsuleGeometry(0.62, 0.9, 12, 40) : new THREE.SphereGeometry(0.9, 64, 40),
    a.color, 0.17, a.shape === "tall" ? [120, 70] : [140, 70],
  );
  body.position.y = 1.05 * bodyStretch;
  rig.add(body);
  furs.push(body);
  const headY = body.position.y + (a.shape === "tall" ? 0.75 : 0.55);

  // eyes
  const eyes = new THREE.Group();
  const yEye = headY - 0.25 - body.position.y;
  eyes.position.set(0, headY - 0.25, 0);
  const eye = (x: number, r: number) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), white);
    // the eye comes out of the body surface, above the fur
    e.position.set(x, 0, Math.sqrt(Math.max(0.01, radius * radius - x * x - (a.shape === "tall" ? 0 : yEye * yEye))) + r * 0.35);
    addIris(e, r);
    eyes.add(e);
    return e;
  };
  const eyesMade = a.eyes === "single" ? [eye(0, 0.36)] : [eye(-0.28, 0.24), eye(0.28, 0.24)];
  // closed eyes for sleeping: a lid in the colour of the fur over each eye and a dark curved line, instead of a white slit
  const lids = new THREE.Group();
  for (const e of eyesMade) {
    const r = (e.geometry as THREE.SphereGeometry).parameters.radius;
    const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 20, 14), skin);
    lid.position.copy(e.position);
    const line = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, r * 0.075, 6, 18, Math.PI).rotateZ(Math.PI), black);
    line.position.set(0, r * 0.22, r * 0.93);
    line.rotation.x = -0.25;
    lid.add(line);
    lids.add(lid);
  }
  lids.visible = false;
  eyes.add(lids);
  // rosy cheeks, only when it is shy
  const blush = [-0.46, 0.46].map((x) => {
    const yb = -0.2, zb = Math.sqrt(Math.max(0.01, radius * radius - x * x - (a.shape === "tall" ? 0 : (yEye + yb) ** 2))) + 0.2;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24).scale(1, 0.6, 1), new THREE.MeshBasicMaterial({ color: "#ff4f7b", transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(x, yb, zb);
    m.rotation.y = Math.atan2(x, zb);
    m.visible = false;
    m.userData.noAO = true;
    eyes.add(m);
    return m;
  });
  if (a.eyes === "sleepy") {
    const eyelid = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin);
    const p2 = eyelid.clone();
    eyelid.position.copy(eyesMade[0]!.position).add(new THREE.Vector3(0, 0.02, 0));
    p2.position.copy(eyesMade[1]!.position).add(new THREE.Vector3(0, 0.02, 0));
    eyelid.scale.setScalar(1.12); p2.scale.setScalar(1.12);
    eyes.add(eyelid, p2);
  }
  rig.add(eyes);

  // antenna with light: glows according to energy
  const bulbs: THREE.Mesh[] = [];
  const antennas: THREE.Group[] = []; // each antenna turns from its base on the head (it droops when the light is out)
  const headwear = a.complement === "hat" ? trailHat(a.hat) : null;
  const antenna = (x: number, inc: number) => {
    const base = new THREE.Group();
    const length = headwear ? .42 : .7;
    base.position.set(x, headY + (headwear ? headwear.rise - .025 : -.05), 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, length, 8), black);
    stem.position.set(0, length / 2, 0);
    stem.rotation.z = inc;
    // the light has one shape per gender, none of them a cliché: the meaning is learnt on the choice screen
    let bulbGeo: THREE.BufferGeometry = new THREE.SphereGeometry(0.13, 24, 16);
    if (a.sex === "male") bulbGeo = new THREE.BoxGeometry(0.23, 0.23, 0.23);
    if (a.sex === "female") bulbGeo = new THREE.TorusGeometry(0.125, 0.05, 10, 24);
    if (a.sex === "nonbinary") {
      const star = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.085 : 0.19, an = (k / 10) * Math.PI * 2 + Math.PI / 2; if (k) star.lineTo(Math.cos(an) * r, Math.sin(an) * r); else star.moveTo(Math.cos(an) * r, Math.sin(an) * r); }
      bulbGeo = new THREE.ExtrudeGeometry(star, { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045);
    }
    const b = new THREE.Mesh(bulbGeo, light.clone());
    b.position.set(-Math.sin(inc) * 0.38, length + .01, 0);
    base.add(stem, b);
    rig.add(base);
    bulbs.push(b);
    antennas.push(base);
  };
  if (a.antenna === "one") antenna(0, 0);
  if (a.antenna === "two") { antenna(-0.25, 0.3); antenna(0.25, -0.3); }

  // accessory
  let changeScarf: Character3D["changeScarf"];
  const tassels: THREE.Mesh[] = [];
  if (a.complement === "scarf") {
    // striped wool scarf: wraps over the fur, just below the eyes, with two fringed ends hanging
    const wool = (geo: THREE.BufferGeometry, stripes: number) => {
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
      const cols = new Float32Array(pos.count * 3);
      const c1 = new THREE.Color("#b53021"), c2 = new THREE.Color("#ffebc9");
      for (let i = 0; i < pos.count; i++) {
        const t = uv.getX(i);
        const fold = .009 * Math.sin(t * Math.PI * 44) + .019 * Math.cos(t * Math.PI * 6);
        pos.setZ(i,pos.getZ(i) + fold + .018 * Math.sin(t * Math.PI * 2));
        const c = Math.floor(t * stripes) % 4 === 0 ? c2 : c1; // mostly red, with thin cream stripes
        cols.set([c.r, c.g, c.b], i * 3);
      }
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      return geo;
    };
    // knitted: a grey knit stitch pattern over the stripe colours, with matching relief
    const knit = knitTexture();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: knit, bumpMap: knit, bumpScale: 0.035 });
    const yB = body.position.y - 0.14;
    const rB = Math.sqrt(radius * radius - 0.14 * 0.14) + 0.123;
    // a knitted band hugging the body: thin, and taller than it is thick (not a ring)
    const ring = new THREE.Mesh(wool(new THREE.TorusGeometry(rB, 0.105, 20, 240), 48), mat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1, 1, 1.7);
    ring.position.y = yB;
    rig.add(ring);
    // knot at the front, slightly to the side, and the two hanging ends
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12).scale(1, 0.85, 0.8), new THREE.MeshStandardMaterial({ color: "#c4402f", roughness: 1, map: knit, bumpMap: knit, bumpScale: 0.035 }));
    knot.position.set(0.32, yB - 0.03, rB * 0.95);
    rig.add(knot);
    [[0.26, -0.08, 0.62], [0.42, 0.12, 0.5]].forEach(([x, turn, len]) => {
      const tip = new THREE.Mesh(scarfEnd(len!), mat);
      tip.position.set(x!, yB - 0.1, rB * 0.97 + 0.04);
      tip.rotation.set(-0.35, 0, turn!);
      for (let k = 0; k < 5; k++) {
        const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 4), new THREE.MeshStandardMaterial({ color: "#efe3c8", roughness: 1 }));
        thread.position.set(-.141 + k*.05, -len!-.036-.011*Math.sin(k*2), .045-k*.012);
        thread.rotation.z = Math.sin(k*1.7)*.23;
        tip.add(thread);
      }
      rig.add(tip);
      tassels.push(tip);
    });
    // Keep the character rig, fur shells, skeleton and physics intact
    // while trying on colours. Only the band needs a different chart.
    const classicRed = new THREE.Color(classic.palette[0]).r;
    const wrap = mat.clone();
    ring.material = wrap;
    const yarn = [ring,...tassels].map(m=>{
      const c=m.geometry.getAttribute("color") as THREE.BufferAttribute;
      return {c, saved:c.clone()};
    });
    changeScarf = (zone?:string) => {
      const pattern=fabric(zone);
      const original=pattern===classic;
      wrap.map=original ? knit : knittedPattern(pattern);
      knot.material.color.set(original ? "#c4402f" : pattern.palette[0]);
      const colors=pattern.palette.map(c=>new THREE.Color(c));
      yarn.forEach(({c,saved},index)=>{
        if(original)c.copyArray(saved.array);
        else if(!index)c.array.fill(1);
        else for(let j=0;j<c.count;j++) {
          const hem=saved.getX(j)>.65;
          const thread=colors[hem ? 2 : 0]!;
          const shade=saved.getX(j)/(hem ? 1 : classicRed);
          c.setXYZ(j,thread.r*shade,thread.g*shade,thread.b*shade);
        }
        c.needsUpdate=true;
      });
      for(const tip of tassels) tip.children.forEach((thread,i)=>{
        const m=(thread as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material;
        m.color.set(original ? "#efe3c8" : pattern.palette[i%2?1:2]);
      });
    };
    if (a.weave) changeScarf(a.weave);
  } else if (a.complement === "backpack") {
    // hiking backpack: rounded canvas body, leather lid, pocket, buckles and two straps over the shoulders
    // woven canvas and grained leather with stitched edges, instead of flat plastic colours
    const weave = weaveTexture(), grain = leatherTexture();
    const canvasMat = new THREE.MeshStandardMaterial({ color: "#6a7a52", roughness: 0.95, map: weave, bumpMap: weave, bumpScale: 1.5 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: "#8a5a34", roughness: 0.62, map: grain, bumpMap: grain, bumpScale: 0.8 });
    const metalMat = new THREE.MeshStandardMaterial({ color: "#c9b27a", roughness: 0.35, metalness: 0.8 });
    const m = new THREE.Group();
    const behind = radius + 0.1;
    m.position.set(0, body.position.y - 0.05, -behind - 0.2);
    // where picked-up things drop in: just above the open top of the bag
    const bagMouth = new THREE.Object3D();
    bagMouth.position.set(0, 0.62, 0);
    m.add(bagMouth);
    group.userData.bagMouth = bagMouth;
    group.userData.pack = m; // pulled in against the body while curled into a ball
    m.userData.baseZ = m.position.z;
    m.rotation.x = -0.12;
    const sack = new THREE.Mesh(new RoundedBoxGeometry(0.95, 1.0, 0.5, 4, 0.16), canvasMat);
    m.add(sack);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.14, 0.56, 3, 0.06), leatherMat);
    lid.position.set(0, 0.48, -0.02);
    const flap = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.42, 0.06, 3, 0.03), leatherMat);
    flap.position.set(0, 0.28, -0.27);
    const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.38, 0.18, 3, 0.07), canvasMat);
    pocket.position.set(0, -0.2, -0.3);
    m.add(lid, flap, pocket);
    for (const x of [-0.24, 0.24]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.02), leatherMat);
      strip.position.set(x, 0.12, -0.31);
      const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 6, 12), metalMat);
      buckle.position.set(x, 0.0, -0.32);
      m.add(strip, buckle);
    }
    // bedroll on top
    const rollTex = blanketRollTexture();
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.05, 24, 1).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#c9d3d8", roughness: 1, map: rollTex, bumpMap: weave, bumpScale: 1 }));
    bedroll.position.set(0, 0.64, -0.05);
    m.add(bedroll);
    // the rolled ends show the spiral of the blanket, and two leather ties hold it
    for (const side of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), new THREE.MeshStandardMaterial({ map: spiralTexture(), roughness: 1 }));
      end.rotation.y = side * Math.PI / 2;
      end.position.set(side * 0.526, 0.64, -0.05);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 6, 28).rotateY(Math.PI / 2), leatherMat);
      tie.position.set(side * 0.33, 0.64, -0.05);
      m.add(end, tie);
    }
    rig.add(m);
    // straps: arcs around the shoulder, from the back to the front
    for (const x of [-0.55, 0.55]) {
      const r = Math.sqrt(radius * radius - x * x) + 0.12;
      const strap = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 6, 40, Math.PI * 1.05).scale(1, 1, 1.6), leatherMat);
      strap.rotation.set(0, Math.PI / 2, 0);
      strap.rotation.z = -0.15;
      strap.position.set(x, body.position.y - 0.1, 0);
      rig.add(strap);
    }
  } else if (headwear) {
    headwear.mesh.position.y = headY;
    rig.add(headwear.mesh);
  }

  // feet
  const feet = [-0.36, 0.36].map((x) => {
    const p = furryMesh(new THREE.SphereGeometry(footRadius, 24, 16).scale(1, footHeight, footLength), a.color, 0.07, [36, 18]);
    p.position.set(x, footRest, .22);
    group.add(p);
    furs.push(p);
    return p;
  });

  const legs = feet.map((_, i) => {
    const leg = furryMesh(ankleShape(), a.color, .058, [22, 21], ANIMAL_FUR_LAYERS);
    leg.name = "Ankle " + i;
    group.add(leg);
    furs.push(leg);
    return leg;
  });
  const fitAnkles = ankleRig(rig, feet, legs);

  // short arms with three-fingered hands
  const nails = new THREE.MeshStandardMaterial({ color: new THREE.Color(a.color).multiplyScalar(0.5), roughness: 0.6 });
  const grip = new THREE.Object3D();
  const holding = { on: false };
  const curled = { on: false };
  const nest = { on: false, phase: 0, side: 1 }; // side: which way it leans, towards the other one
  const balance = { on: false, lean: 0, shake: 0 };
  const riding = { on: false, pitch: 0, wide: false };
  const flight = { airborne: false, vy: 0, impact: 0 };
  const run = { on: false };
  const wave = { on: false, k: 0, glance: 0 };
  const swim = { on: false, moving: false };
  const chop = { on: false, phase: 0 };
  const work = { on: false, phase: 0 };
  const hammer = mallet();
  const axe = buildAxe();
  axe.position.set(0, 0.02, 0.02);
  axe.scale.setScalar(1.3); // chunky, to the character's cartoon proportions
  axe.rotation.x = -0.3; // the handle angles up from the hands, so the head shows above the arms
  grip.add(axe, hammer);
  const arms = [-1, 1].map((sideSign) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * (radius - 0.05), body.position.y - 0.05, 0.05);
    const arm = furryMesh(new THREE.CapsuleGeometry(0.11, 0.32, 6, 16).translate(0, -0.2, 0), a.color, 0.06, [26, 20]);
    shoulder.add(arm);
    furs.push(arm);
    const hand = furryMesh(new THREE.SphereGeometry(0.15, 20, 14).scale(1, 0.85, 1.05), a.color, 0.05, [24, 14]);
    hand.position.y = -0.5;
    shoulder.add(hand);
    if (sideSign === -1) { grip.position.set(0, -0.52, 0.1); shoulder.add(grip); } // the right hand (the character faces +z)
    furs.push(hand);
    for (let k = 0; k < 3; k++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.1, 4, 8), skin);
      finger.position.set((k - 1) * 0.08, -0.64, 0.05);
      finger.rotation.x = 0.35;
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), nails);
      nail.position.y = -0.08;
      finger.add(nail);
      finger.castShadow = true;
      shoulder.add(finger);
    }
    shoulder.rotation.z = sideSign * 0.35;
    rig.add(shoulder);
    return shoulder;
  });

  group.scale.setScalar(scale);

  // dizzy little stars
  const stars = new THREE.Group();
  const mStation = new THREE.MeshStandardMaterial({ color: "#ffe27a", emissive: "#ffcf3a", emissiveIntensity: 1.2 });
  for (let k = 0; k < 3; k++) { const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), mStation); stars.add(e); }
  stars.position.y = headY + 0.45;
  stars.visible = false;
  rig.add(stars);

  // Advance the foot cycle with ground travel, even when changing pace.
  // Don't inherit the displacement of a teleport, a train or a previous pose.
  const gait=pawGait();
  let previousX = 0, previousZ = 0, previousTime = -1, stride = 0, motion = 0;
  function animate(t: number, walking: boolean, energy: number, state: "normal" | "dazed" | "asleep") {
    const k = Math.max(0.05, energy / 100);
    const asleep = state === "asleep";
    const dt = Math.max(0, Math.min(.1, t - previousTime));
    const distance = Math.hypot(group.position.x - previousX, group.position.z - previousZ);
    previousTime = t; previousX = group.position.x; previousZ = group.position.z;
    const step = walking && state === "normal" && distance < 1.8 && !balance.on && !swim.on && !curled.on;
    gait.advance(step && dt>0 ? distance : 0,run.on);
    stride=gait.angle;
    const target = step && distance > .001 ? 1 : 0;
    motion += (target - motion) * (1 - Math.exp(-dt * 16));
    const swing = Math.sin(stride) * motion;
    const bounce = .5 - .5 * Math.cos(stride * 2);
    const wake = state === "normal" ? motion * (run.on ? 1 : .53) : 0;
    antennas.forEach((an, i) => {
      an.rotation.x = -.35 * wake + .17 * wake * Math.sin(stride * 2 - .7 + i) + .032 * Math.sin(t * 2.2 + i);
      if (!asleep || !nest.on) an.rotation.z *= Math.exp(-dt * 6);
    });
    tassels.forEach((tip, i) => {
      tip.rotation.x = -.35 - wake * (.22 + .18 * Math.sin(stride * 2 - i * .72)) - .045 * Math.cos(t * 2 + i);
      tip.rotation.y = .16 * swing + .052 * Math.sin(t * 1.8 + i);
    });
    feet.forEach((foot, i) => {
      const paw=gait.paws[i]!;
      const reach=paw.forward*motion/group.scale.z;
      const lift=paw.lift*motion;
      foot.position.set(i ? .36 : -.36, footRest + (run.on ? .32 : .22)*lift, .22 + reach);
      foot.rotation.set(-1.32*reach*lift,0,0);
    });
    // curled into a ball for the double jump and the roll: limbs tucked away
    for (const o of [...arms, ...feet]) o.visible = !curled.on && !(asleep && nest.on);
    const pack = group.userData.pack as THREE.Object3D | undefined;
    if (pack) pack.position.z = pack.userData.baseZ * (curled.on ? 0.82 : 1);
    bulbs.forEach((b) => ((b.material as THREE.MeshStandardMaterial).emissiveIntensity = asleep ? 0.05 : 0.3 + k * 2));
    // the fur moves with the air and, when walking, sweeps back
    for (const p of furs) (p.userData.wind as THREE.Vector2).set(Math.sin(t * 1.3) * 0.015, (walking ? -0.05 : 0) + Math.cos(t * 1.1) * 0.01);
    stars.visible = state === "dazed";
    lids.visible = asleep;
    for (const e of eyesMade) e.visible = !asleep;
    if (asleep && nest.on) {
      // two in one bed: each a ball of fur, breathing out of step, the antenna drooped and its light going on and off slowly
      const breath = Math.sin(t * 1.6 + nest.phase);
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, 0.3 * nest.side + breath * 0.02, 0.08);
      rig.rotation.x = THREE.MathUtils.lerp(rig.rotation.x, 0.22, 0.08);
      rig.position.x = THREE.MathUtils.lerp(rig.position.x, 0, 0.08);
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, -0.28, 0.08);
      rig.scale.set(1 + breath * 0.035, 0.86 - breath * 0.05, 1 + breath * 0.035);
      eyes.scale.y = 1;
      antennas.forEach((an) => (an.rotation.z = THREE.MathUtils.lerp(an.rotation.z, 1.0, 0.06)));
      bulbs.forEach((b) => ((b.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.1 + Math.max(0, breath) * 1.3));
      return;
    }
    rig.scale.set(1, 1, 1);
    if (asleep) {
      // lying on the ground, on its side, without sinking into it
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, 1.45, 0.08);
      rig.rotation.x = 0;
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, 0.55, 0.08);
      rig.position.x = THREE.MathUtils.lerp(rig.position.x, -0.9, 0.08);
      eyes.scale.y = 1;
      return;
    }
    rig.position.x = THREE.MathUtils.lerp(rig.position.x, 0, 0.15);
    if (state === "dazed") {
      // standing, but dizzy: it wobbles and sees stars
      rig.rotation.z = Math.sin(t * 3) * 0.22;
      rig.rotation.x = Math.cos(t * 2.3) * 0.12;
      rig.position.y = 0;
      eyes.scale.y = 0.45;
      stars.rotation.y = t * 3;
      stars.children.forEach((e, i) => e.position.set(Math.cos(i * 2.1) * 0.6, Math.sin(t * 4 + i) * 0.08, Math.sin(i * 2.1) * 0.6));
      return;
    }
    rig.rotation.x = THREE.MathUtils.lerp(rig.rotation.x, .1 * motion, 1 - Math.exp(-dt * 10));
    const blink = Math.abs((t + .29 * Math.sin(t * 1.63)) % 4.3 - 2.15);
    eyes.scale.y = .08 + .92 * THREE.MathUtils.smoothstep(blink, .012, .098);
    if (!wave.on) {
      const look = Math.sin(t * 1.37) * Math.sin(t * .81) * (1 - motion);
      for (const e of eyesMade) e.rotation.set(-.04 * Math.sin(t * .85), .21 * look, 0);
    }
    rig.position.y = (.036 * Math.sin(t * (1 + k))) * (1 - motion) + bounce * .153 * motion;
    rig.rotation.z = .078 * swing;
    arms.forEach((arm, i) => {
      arm.rotation.x = Math.sin(t * 1.2 + i) * .06 * (1 - motion) + (i ? 1 : -1) * swing * .66;
    });
    if (holding.on) arms[0]!.rotation.x = -.75 + swing * .08;
  }

  // surfing: crouched low, arms out like wings, the body leaning into the turn and wobbling for balance
  function balancePose(t: number) {
    const wob = Math.sin(t * 7.3) * 0.04 + Math.sin(t * 3.1) * 0.05 + balance.shake * Math.sin(t * 38) * 0.25;
    rig.rotation.z = -balance.lean * 0.42 + wob;
    rig.rotation.x = 0.22 + Math.sin(t * 2.4) * 0.04; // leaning forward a little
    rig.position.y = -0.12 + Math.sin(t * 5.2) * 0.03;
    arms.forEach((a, i) => {
      const side = i === 0 ? -1 : 1;
      a.rotation.x = -0.25 + Math.sin(t * 4 + i) * 0.12;
      a.rotation.z = side * (1.25 + side * balance.lean * 0.35) + Math.sin(t * 6 + i * 2) * 0.12;
    });
    feet[0]!.position.z = 0.32; feet[1]!.position.z = -0.12; // one foot ahead of the other
  }
  // felling: both hands on the handle, arms out in front; the whole body twists back like a spring and unwinds into
  // the trunk, the blade bites with a jolt, then it tugs it free and winds up again
  let twistNow = 0;
  function strokePose(build: boolean) {
    const p = build ? work.phase : chop.phase;
    const { raise, drive, recoil } = swing(p);
    const effort = build ? .73 : 1;
    const bend = Math.max(0, recoil) * effort;
    twistNow = effort * (.66 * raise - .16 * drive + .09 * recoil);
    rig.rotation.set(effort * (-.13*raise + .23*drive), twistNow, .11*raise - .076*drive);
    rig.position.y = .056*raise - .068*drive - .054*bend;
    rig.scale.set(1+.024*bend, 1-.049*bend, 1+.024*bend);
    // Drive the forearm forward and turn the cutting edge into the stroke.
    const tool = build ? hammer : axe;
    tool.rotation.set(-.31 - .42*raise + .22*drive - .25*recoil, -1.34, 0);
    arms[0]!.rotation.set(-.96 - 1.48*raise - .42*drive - .16*recoil, 0, build ? -.24 - .16*raise + .55*drive : .4 + .21*drive);
    arms[1]!.rotation.set(build ? -.54 - .7*drive : -1.03 - 1.29*raise - .4*drive, 0,
      build ? .36*raise - .31*drive : -.63);
    feet[0]!.position.z = .08 + .19*raise + .12*drive;
    feet[1]!.position.z = -.14 - .1*drive;
    eyes.scale.y *= 1 - .63 * Math.max(0, 1 - Math.abs(p-CONTACT-.027)/.076);
  }
  const baseAnimate = animate;
  const animateAll: Character3D["animate"] = (t, walking, energy, state, plantFeet) => {
    baseAnimate(t, walking, energy, state);
    hammer.visible = work.on && state === "normal" && !riding.on;
    axe.visible = chop.on && !work.on && state === "normal" && !riding.on;
    if (!work.on && !chop.on && !nest.on && !(run.on && walking) && (rig.rotation.y || rig.scale.y !== 1)) {
      twistNow *= 0.8; rig.rotation.y = Math.abs(twistNow) < 0.01 ? 0 : twistNow;
      rig.scale.set(1, 1, 1);
    }
    if (!wave.on && blush[0]!.visible) {
      for (const b of blush) b.visible = false;
      eyes.children.forEach((e) => e.rotation.set(0, 0, 0));
    }
    if (riding.on) {
      rig.rotation.x = .105 + riding.pitch * .54;
      rig.position.y = -.035;
      rig.rotation.z = 0;
      feet.forEach((foot,i) => {
        const side = i ? 1 : -1;
        foot.position.set(side*(riding.wide ? 1.08 : .88), -.22, .21);
        foot.rotation.set(-.27,0,side*.18);
        arms[i]!.rotation.set(-.94,0,-side*.39);
      });
    }
    else if (wave.on) wavePose(t);
    else if (hammer.visible || axe.visible) strokePose(hammer.visible);
    else if (balance.on && state === "normal") balancePose(t);
    else if (swim.on) {
      // breaststroke: lying forward in the water, both arms sweeping out and back together, the body rising with each stroke
      const k = swim.moving ? 5.5 : 2.2, a = Math.sin(t * k);
      rig.rotation.x = swim.moving ? 0.55 : 0.2;
      rig.rotation.z = Math.sin(t * 1.3) * 0.05;
      rig.position.y = Math.max(0, a) * (swim.moving ? 0.07 : 0.03);
      arms.forEach((arm, i) => {
        const side = i === 0 ? -1 : 1;
        arm.rotation.x = swim.moving ? -1.5 + Math.cos(t * k) * 0.55 : -0.6 + a * 0.25;
        arm.rotation.z = side * (swim.moving ? 0.55 + a * 0.6 : 0.7 + a * 0.2);
      });
      feet.forEach((f, i) => (f.position.z = 0.1 - 0.35 + Math.sin(t * k + i * Math.PI) * (swim.moving ? 0.18 : 0.06)));
    }
    else if (flight.airborne && state === "normal" && !curled.on) {
      const up = THREE.MathUtils.clamp(flight.vy / 9.2, -1, 1);
      const tuck = 1 - up * up;
      rig.rotation.x = .13 - up * .19;
      arms.forEach((arm, i) => {
        arm.rotation.z = (i ? 1 : -1) * (1.17 + .53 * tuck);
        if (!holding.on || i) arm.rotation.x = -.31 + up * .5;
        feet[i]!.position.y = .18 + .21 * tuck;
        feet[i]!.position.z = .12 + (i ? -.23 : .28) * tuck;
        feet[i]!.rotation.x = .41 * up;
      });
    }
    else if (run.on && walking && state === "normal" && !curled.on && motion > .1) runPose(t);
    else arms.forEach((a, i) => { if (Math.abs(a.rotation.z) > 0.36) a.rotation.z = (i === 0 ? -1 : 1) * 0.35; });
    // Clear the lower sweep of the coat without offsetting the paws or
    // changing the physical root on the ground, on a board or in the saddle.
    if (a.shape !== "tall" && !riding.on && !swim.on && !balance.on && state!=="asleep") rig.position.y+=.285;
    if (flight.impact && state === "normal" && !curled.on) {
      const k = flight.impact;
      rig.scale.multiplyScalar(1 + .085 * k);
      rig.scale.y *= 1 - .24 * k;
      rig.position.y -= .065 * k;
      for (const an of antennas) an.rotation.x += .38 * k;
    }
    // Finish terrain contact after the pose but before the ankle solve.
    plantFeet?.(group, feet);
    fitAnkles(!riding.on && !swim.on && !balance.on && state !== "asleep");
  };
  // running, the way a ball of fur runs (owner: "slow and clumsy, but faster than walking"): heavy bouncing hops,
  // a big side-to-side waddle, leaning forward as if about to fall, arms flapping, squashing at each landing,
  // and now and then a little trip
  function runPose(t: number) {
    const s = Math.sin(stride) * motion, hop = s * s;
    const land = Math.pow(1 - hop, 3) * motion; // just touching down
    const trip = Math.max(0, Math.sin(t * 0.83) - 0.93) / 0.07; // every few seconds, a stumble forward
    rig.position.y = hop * 0.34 - land * 0.05;
    rig.rotation.x = 0.26 + trip * 0.38 + Math.sin(stride * 2) * 0.04;
    rig.rotation.z = s * 0.2 + Math.sin(t * 1.7) * 0.05;
    rig.rotation.y = s * 0.12;
    rig.scale.set(1 + land * 0.14, 1 - land * 0.16 + hop * 0.04, 1 + land * 0.14);

    arms.forEach((a, i) => {
      const side = i === 0 ? -1 : 1;
      a.rotation.x = (i === 0 ? -1 : 1) * s * 1.05 - 0.2;
      a.rotation.z = side * (0.55 + 0.45 * Math.abs(Math.sin(stride * 2 + i))) + trip * side * 0.6; // flapping, and flung out when it trips
    });
    if (holding.on) arms[0]!.rotation.x = -0.75 + s * 0.15;
    eyes.scale.y = 1.12 + trip * 0.25; // wide-eyed with the effort (and the scare)
  }
  // goodbye from a train window, shy: a small hand that comes up hesitating, a little wave close to the face,
  // the other hand held in front of the body, the head tilted and a bit down, the eyes half-closed in a timid smile
  function wavePose(t: number) {
    const k = wave.k;
    rig.position.y = 0;
    rig.rotation.x = 0.08 * k + Math.sin(t * 1.4) * 0.02;
    rig.rotation.z = -0.12 * k; // the head tilts, shy
    rig.rotation.y = 0.12 * k;
    const w = Math.sin(t * 7) * 0.38 * k * (0.55 + 0.45 * Math.sin(t * 0.9) ** 2);
    arms[0]!.rotation.z = THREE.MathUtils.lerp(-0.35, -2.75, k) + w; // the right hand comes up beside the face
    arms[0]!.rotation.x = -0.45 * k;
    arms[1]!.rotation.z = THREE.MathUtils.lerp(0.35, -0.2, k); // the other one, held across the tummy
    arms[1]!.rotation.x = -0.9 * k;
    // it glances at you, then looks down and away again
    const glance = Math.sin(t * 1.1) > 0.2 ? 1 : 0;
    wave.glance += (glance - wave.glance) * 0.12;
    const down = (1 - wave.glance) * k;
    eyes.children.forEach((e) => { if (e !== blush[0] && e !== blush[1]) { e.rotation.x = 0.45 * down; e.rotation.y = -0.35 * down; } });
    eyes.scale.y = 1;
    for (const b of blush) { b.visible = k > 0.01; (b.material as THREE.MeshBasicMaterial).opacity = 0.7 * k; }
  }
  return { group, changeScarf, feet, gait, bulbs, antennas, grip, holding, curled, nest, balance, swim, chop, work, flight, riding, run, wave, animate: animateAll };
}


/* ---------- branch shelter ---------- */
// leafy boughs seen from outside: overlapping sprays of leaves in many greens, some dry, with gaps of see-through
let thatch: THREE.Texture | null = null;
function thatchTexture() {
  if (thatch) return thatch;
  const c = document.createElement("canvas"); c.width = 256; c.height = 256;
  const x = c.getContext("2d")!;
  const greens = ["#4f6b3a", "#5d7a45", "#6c8a4e", "#425c31", "#7a8f52", "#8a7a48", "#6f5f3a"];
  for (let i = 0; i < 1400; i++) {
    const px = Math.random() * 256, py = Math.pow(Math.random(), 0.8) * 256;
    const len = 9 + Math.random() * 12, a = Math.PI / 2 + (Math.random() - 0.5) * 0.9; // leaves hang roughly downwards
    for (const dx of [0, -256, 256]) {
      x.save(); x.translate(px + dx, py); x.rotate(a);
      x.fillStyle = greens[Math.floor(Math.random() * greens.length)]!;
      x.globalAlpha = 0.85 + Math.random() * 0.15;
      x.beginPath(); x.ellipse(len / 2, 0, len / 2, len / 6, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "rgba(40,50,25,0.5)"; x.lineWidth = 0.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(len, 0); x.stroke();
      x.restore();
    }
  }
  thatch = new THREE.CanvasTexture(c);
  thatch.colorSpace = THREE.SRGBColorSpace;
  thatch.anisotropy = 4;
  return thatch;
}
export function buildShelter(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#8a6646", roughness: 0.95 });
  // crooked poles, round and knobbly (real bark once the realistic materials load)
  const pole = (r0: number, r1: number, len: number, seed: number) => {
    const geo = new THREE.CylinderGeometry(r0, r1, len, 10, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / len;
      pos.setX(i, pos.getX(i) + Math.sin(y * 5 + seed) * 0.04);
      pos.setZ(i, pos.getZ(i) + Math.cos(y * 4 + seed * 1.7) * 0.035);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, wood);
    m.userData.kind = "trunk";
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const b = pole(0.05, 0.085, 3.4, k * 2.3);
    b.position.set(Math.cos(a) * 0.9, 1.4, Math.sin(a) * 0.9);
    b.lookAt(0, 3.2, 0);
    b.rotateX(Math.PI / 2);
    g.add(b);
  }
  // the cover: leafy boughs laid in overlapping rows, thick and uneven, ragged at the hem, with an opening at the front
  const leaf = new THREE.MeshStandardMaterial({ map: thatchTexture(), roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.35 });
  leaf.map!.wrapS = leaf.map!.wrapT = THREE.RepeatWrapping;
  for (let row = 0; row < 4; row++) {
    const r = 1.75 - row * 0.36, h = 0.95, y = 0.62 + row * 0.62;
    const geo = new THREE.CylinderGeometry(Math.max(0.05, r - 0.5), r, h, 40, 3, true, 0.5, Math.PI * 2 - 1.0);
    const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), yy = pos.getY(i), ang = Math.atan2(z, x);
      const bulge = 1 + Math.sin(ang * 7 + row * 2) * 0.05 + Math.sin(ang * 13 + row) * 0.035;
      const hem = yy < -h / 2 + 0.01 ? Math.sin(ang * 23 + row * 3) * 0.08 + Math.sin(ang * 9) * 0.05 : 0; // ragged lower edge
      pos.setXYZ(i, x * bulge, yy + hem, z * bulge);
      uv.setXY(i, uv.getX(i) * (5 - row), uv.getY(i));
    }
    geo.computeVertexNormals();
    // the lower rows are older and in the shade of the ones above: darker
    const rowLeaf = leaf.clone(); rowLeaf.color.set(["#7d8a6c", "#8f9c7c", "#a2ad8d", "#b4bd9e"][row]!);
    const c = new THREE.Mesh(geo, rowLeaf);
    c.position.y = y;
    c.rotation.y = (row % 2 ? 0.04 : -0.04); // the opening stays at the front (+z), over the fire
    c.castShadow = true; c.receiveShadow = true;
    g.add(c);
  }
  // ring of stones and firewood; the page adds the particle fire
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const p = new THREE.Mesh(lumpyGeometry(0.14, 0.22, 2), new THREE.MeshStandardMaterial({ color: "#8a847a", roughness: 0.9 }));
    p.position.set(Math.cos(a) * 0.42, 0.08, 1.9 + Math.sin(a) * 0.42);
    p.userData.kind = "rock";
    g.add(p);
  }
  for (let k = 0; k < 4; k++) {
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.6, 10), wood);
    ll.userData.kind = "trunk";
    ll.position.set(0, 0.1, 1.9);
    ll.rotation.set(Math.PI / 2 - 0.5, (k / 4) * Math.PI * 2, 0, "YXZ");
    g.add(ll);
  }
  return g;
}

/* ---------- Montseny fauna ---------- */
// Species documented in the Montseny Natural Park (Diputació de Barcelona; Enciclopèdia Catalana).
export type Species = "boar" | "roeDeer" | "fox" | "squirrel" | "badger" | "genet" | "newt" | "goshawk" | "goat";
export type Animal = {
  species: Species;
  group: THREE.Group;
  flies: boolean;
  aquatic: boolean;
  speed: number; // wandering
  fleeSpeed: number; // fleeing
  animate: (t: number, moving: boolean, fast: boolean, nearby?: boolean) => void;
  eat: { on: boolean };
  ride: { strikes: THREE.Group[]; on: boolean; airborne: boolean; vy: number; pitch: number; seat: THREE.Object3D | null };
};

// Organic shapes: a body made by turning a profile (like a lathe) along the z axis, with vertex colours
// for each species' spots, stripes and light bellies; and layered fur on top.
type Painter = (x: number, y: number, z: number) => string | null;
// A shape modelled section by section along z: each ring is [z, height of its middle, half width, how far it rises above
// the middle, how far it hangs below]. The rings are smoothed along the length, so a few of them give a body its chest,
// belly and haunches. The seam runs along the underside.
type Ring = [number, number, number, number, number];
function loft(rings: Ring[], around = 22, paint?: Painter, steps = 4): THREE.BufferGeometry {
  const n = rings.length, at = (i: number) => rings[Math.min(n - 1, Math.max(0, i))]!;
  const spline = (p0: number, p1: number, p2: number, p3: number, t: number) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  const fine: Ring[] = [];
  for (let i = 0; i < n - 1; i++) for (let q = 0; q < steps; q++) fine.push([0, 1, 2, 3, 4].map((c) => { const v = spline(at(i - 1)[c]!, at(i)[c]!, at(i + 1)[c]!, at(i + 2)[c]!, q / steps); return c >= 2 ? Math.max(0.001, v) : v; }) as Ring);
  fine.push(at(n - 1));
  // the lengthwise spline must not fold back on itself near the ends
  for (let i = 1; i < fine.length; i++) if (fine[i]![0] < fine[i - 1]![0] + 0.0005) fine[i]![0] = fine[i - 1]![0] + 0.0005;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], cols = around + 1;
  fine.forEach(([z, y, w, up, down], j) => {
    for (let k = 0; k <= around; k++) {
      const th = Math.PI + (k / around) * Math.PI * 2, sn = Math.sin(th), cs = Math.cos(th);
      // a little squarer than an ellipse: flanks and back are flatter than a tube's
      pos.push(Math.sign(sn) * Math.abs(sn) ** 0.85 * w, y + Math.sign(cs) * Math.abs(cs) ** 0.85 * (cs >= 0 ? up : down), z);
      uv.push(k / around, j / (fine.length - 1));
    }
  });
  for (let j = 0; j < fine.length - 1; j++) for (let k = 0; k < around; k++) {
    const p00 = j * cols + k, p10 = (j + 1) * cols + k, p01 = j * cols + k + 1, p11 = (j + 1) * cols + k + 1;
    idx.push(p00, p10, p01, p10, p11, p01);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // the two edges of the seam share their normals, so it does not show
  const nor = geo.attributes.normal as THREE.BufferAttribute, va = new THREE.Vector3(), vb = new THREE.Vector3();
  for (let j = 0; j < fine.length; j++) {
    va.fromBufferAttribute(nor, j * cols); vb.fromBufferAttribute(nor, j * cols + around);
    va.add(vb).normalize();
    nor.setXYZ(j * cols, va.x, va.y, va.z); nor.setXYZ(j * cols + around, va.x, va.y, va.z);
  }
  if (paint) paintGeometry(geo, paint);
  return geo;
}
function paintGeometry(geo: THREE.BufferGeometry, paint: Painter) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    col.set(paint(p.getX(i), p.getY(i), p.getZ(i)) || "#ffffff");
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return geo;
}
const noise = (x: number, y: number, z: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

const behaviour: Record<Species, Pick<Animal, "flies" | "aquatic" | "speed" | "fleeSpeed">> = {
  boar: { flies: false, aquatic: false, speed: 1.2, fleeSpeed: 5.5 },
  goat: { flies: false, aquatic: false, speed: 1.1, fleeSpeed: 3.4 },
  roeDeer: { flies: false, aquatic: false, speed: 1.0, fleeSpeed: 9 },
  fox: { flies: false, aquatic: false, speed: 1.6, fleeSpeed: 7 },
  squirrel: { flies: false, aquatic: false, speed: 2.4, fleeSpeed: 8 },
  badger: { flies: false, aquatic: false, speed: 0.8, fleeSpeed: 3.5 },
  genet: { flies: false, aquatic: false, speed: 1.3, fleeSpeed: 6 },
  newt: { flies: false, aquatic: true, speed: 0.25, fleeSpeed: 0.6 },
  goshawk: { flies: true, aquatic: false, speed: 6, fleeSpeed: 6 },
};

// Roaming and saves only need species, location and speed. Build the coat,
// joints and shaders on first approach, then reuse the rig on return.
export function buildAnimal(species: Species, defer = false): Animal {
  const animal: Animal = {
    ...behaviour[species], species, group: new THREE.Group(), eat: { on: false },
    ride: { strikes: [], on: false, airborne: false, vy: 0, pitch: 0, seat: null },
    animate(...args) {
      animal.animate = rigAnimal(animal);
      animal.animate(...args);
    },
  };
  if (!defer) animal.animate = rigAnimal(animal);
  return animal;
}

function rigAnimal(a: Animal): Animal["animate"] {
  const { group: g, species, ride, eat } = a;
  const mat = (c: string, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    me.castShadow = true;
    parent.add(me);
    return me;
  };
  const furs: THREE.Group[] = [];
  const furryBody = (geo: THREE.BufferGeometry, color: string, len: number, dens: [number, number], x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => {
    const p = furryMesh(geo, vcWhite(geo, color), len * .69, [dens[0] * 1.65, dens[1] * 1.5], ANIMAL_FUR_LAYERS);
    p.position.set(x, y, z);
    parent.add(p);
    furs.push(p);
    return p;
  };
  // if the shape carries vertex colours, the material must be white so the colours rule
  const vcWhite = (geo: THREE.BufferGeometry, color: string) => (geo.getAttribute("color") ? "#ffffff" : color);
  const eye = (x: number, y: number, z: number, r: number, parent: THREE.Object3D) => {
    const e = add(new THREE.SphereGeometry(r, 12, 10), new THREE.MeshPhysicalMaterial({ color: "#0d0b0a", roughness: 0.1, clearcoat: 1 }), x, y, z, parent);
    e.castShadow = false;
    const sign = Math.sign(x);
    const iris = add(new THREE.SphereGeometry(r*.81,12,8),mat("#97603a",.32),sign*r*.39,0,r*.17,e);
    iris.scale.set(.84,1,1);
    add(new THREE.SphereGeometry(r*.61,12,8),mat("#15100e",.14),sign*r*.68,0,r*.26,e).scale.set(.82,1,1);
    add(new THREE.SphereGeometry(.162*r,6,5),new THREE.MeshBasicMaterial({color:"#fef5d8"}),sign*1.04*r,.3*r,r*.43,e);
    return e;
  };

  let headY: THREE.Group | null = null;
  let tail: THREE.Object3D | null = null;
  const ears: THREE.Object3D[] = [];
  // ---- a four-legged body, built the way the animal is: a trunk modelled section by section (deep chest, tucked belly,
  // haunches), a neck and a head of their own, and legs of three segments with each joint bending the way it does
  const blend = (c1: string, c2: string, t: number) => "#" + new THREE.Color(c1).lerp(new THREE.Color(c2), Math.min(1, Math.max(0, t))).getHexString();
  const step = (lo: number, hi: number, v: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  const part = (rings: Ring[], color: string, paint: Painter | undefined, fur: number, dens: [number, number], parent: THREE.Object3D, around = 22) => {
    const geo = loft(rings, around, paint);
    if (fur > 0) { const f = furryBody(geo, color, fur, dens, 0, 0, 0, parent); return f; }
    return add(geo, new THREE.MeshStandardMaterial({ color: paint ? "#ffffff" : color, roughness: 0.85, vertexColors: !!paint }), 0, 0, 0, parent);
  };
  type Leg = {
    plant: HoofPlant;
    maxDrop:number; planted: boolean; parts: THREE.Group[]; foot: THREE.Group; len: number[]; y: number; z: number; sole: number; walk: number; run: number; rear: boolean };
  const legs: Leg[] = [];
  let reach = 0.5, hooved = false; // hip height determines stride length
  type LegSpec = { y: number; z: number; x: number; len: [number, number, number]; r: [number, number, number, number]; rest?: [number, number, number] };
  const placeLegs = (front: LegSpec, rear: LegSpec, look: { upper: string; lower: string; foot: string; hoof: boolean; fur: number; paint?: Painter }) => {
    reach = (front.y + rear.y) / 2;
    hooved = look.hoof;
    const mLower = mat(look.lower, 0.9), mFoot = mat(look.foot, look.hoof ? 0.45 : 0.9);
    ([[front, -1, false, 0.25, 0], [front, 1, false, 0.75, 0.5], [rear, -1, true, 0, 0.5], [rear, 1, true, 0.5, 0]] as [LegSpec, number, boolean, number, number][]).forEach(([sp, side, isRear, walk, run]) => {
      const rest = sp.rest || (isRear ? [-0.3, 0.82, -0.56] : [0.2, -0.3, 0.13]);
      // the three segments are stretched so the foot stands exactly on the ground
      const footH = sp.r[3] * (look.hoof ? 1.5 : 0.9);
      let cum = 0, drop = 0;
      for (let q = 0; q < 3; q++) { cum += rest[q]!; drop += sp.len[q]! * Math.cos(cum); }
      const kLen = (sp.y - footH) / drop;
      const [l1, l2, l3] = sp.len.map((l) => l * kLen) as [number, number, number];
      const g1 = new THREE.Group();
      g1.position.set(side * sp.x, sp.y, sp.z);
      // Bend in the stride plane first, then lean the whole chain sideways.
      g1.rotation.order="ZYX";
      g1.rotation.x = rest[0]!;
      // upper leg: the muscle of the shoulder or the haunch, flat against the body, tapering to the elbow or the knee
      const [r0, r1, r2, r3] = sp.r;
      const upper = loft([[-r0 * 0.9, 0, 0.001, 0.001, 0.001], [-r0 * 0.3, 0, r0 * 0.62, r0 * 0.95, r0 * 0.95], [l1 * 0.3, 0, r0 * 0.7, r0 * (isRear ? 1.15 : 1), r0 * (isRear ? 1.25 : 1)], [l1 * 0.75, 0, r1 * 1.05, r1 * 1.2, r1 * 1.25], [l1, 0, r1, r1, r1], [l1 + r1 * 0.6, 0, 0.001, 0.001, 0.001]], 12, look.paint).rotateX(Math.PI / 2);
      if (look.fur > 0) furryBody(upper, look.upper, look.fur, [12, 14], 0, 0, 0, g1);
      else add(upper, new THREE.MeshStandardMaterial({ color: look.paint ? "#ffffff" : look.upper, roughness: 0.9, vertexColors: !!look.paint }), 0, 0, 0, g1);
      const g2 = new THREE.Group();
      g2.position.y = -l1; g2.rotation.x = rest[1]!;
      add(new THREE.SphereGeometry(r1 * 1.02, 10, 8), mLower, 0, 0, 0, g2);
      add(new THREE.CylinderGeometry(r1, r2, l2, 10).translate(0, -l2 / 2, 0), mLower, 0, 0, 0, g2);
      const g3 = new THREE.Group();
      g3.position.y = -l2; g3.rotation.x = rest[2]!;
      add(new THREE.SphereGeometry(r2 * 1.12, 10, 8), mLower, 0, 0, 0, g3);
      add(new THREE.CylinderGeometry(r2, r3, l3, 8).translate(0, -l3 / 2, 0), mLower, 0, 0, 0, g3);
      // the foot stays level whatever the leg does: it turns back by the leg's own lean
      const foot = new THREE.Group();
      foot.position.y = -l3; foot.rotation.x = -cum;
      // The centre of the sole is the contact and snow-print sample.
      if (look.hoof) add(new THREE.CylinderGeometry(r3 * 1.05, r3 * 1.35, footH, 8).translate(0, -footH / 2 + r3 * 0.2, 0), mFoot, 0, 0, 0, foot);
      else add(new THREE.SphereGeometry(r3 * 1.25, 10, 8).scale(1, 0.72, 1.5).translate(0, -footH * 0.45, r3 * 0.6), mFoot, 0, 0, 0, foot);
      g3.add(foot); g2.add(g3); g1.add(g2); g.add(g1);
      foot.name = isRear ? "Hind foot" : "Forefoot";
      // Keep the shoulder inside the coat even at full extension. The
      // wider haunches of the boar allow more travel than the deer's.
      const maxDrop=hooved ? Math.max(reach*.17,r0*1.14) : Infinity;
      legs.push({ plant:new HoofPlant(), maxDrop, planted:false, parts: [g1, g2, g3], foot, len: [l1,l2,l3], y: sp.y, z: sp.z, sole: footH - (look.hoof ? r3*.2 : 0), walk, run, rear: isRear });
    });
  };
  // everything that rides on the legs: trunk, neck, head and tail
  const torso = new THREE.Group();
  let neck: THREE.Group | null = null;
  const leafEar = (parent: THREE.Object3D, color: string, inner: string, x: number, y: number, z: number, len: number, wide: number, out: number, back = 0.25) => {
    for (const sd of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(sd * x, y, z);
      ear.rotation.set(-back, 0, sd * -out);
      const shape = new THREE.SphereGeometry(1, 16, 12).scale(wide / 2, len / 2, wide * 0.19).translate(0, len / 2, 0);
      const points = shape.attributes.position!;
      for(let j=0;j<points.count;j++) {
        const h = points.getY(j)/len;
        points.setX(j,points.getX(j)*(1.14-.62*h*h));
        points.setZ(j,points.getZ(j)+wide*(.23*h*h-.11*h));
      }
      shape.computeVertexNormals();
      add(shape, mat(color, 0.95), 0, 0, 0, ear);
      add(new THREE.SphereGeometry(1, 10, 8).scale(wide * 0.3, len * 0.36, wide * 0.05).translate(0, len * 0.46, wide * 0.15), mat(inner, 0.9), 0, 0, 0, ear).castShadow = false;
      parent.add(ear);
      ears.push(ear);
    }
  };

  switch (species) {
    case "boar": {
      // wild boar: heavy forequarters with a hump at the withers, a back that slopes to a lower rump, a long wedge of a head
      // carried low, short legs, a dark bristly coat with a mane along the spine
      const coat: Painter = (x, y, z) => { const n = noise(Math.round(x * 30), Math.round(y * 30), Math.round(z * 30)); return blend(blend("#907259", "#645043", n), "#392922", step(0.66, 0.8, y) + step(0.34, 0.26, y) * 0.7); };
      part([[-0.66, 0.56, 0.001, 0.001, 0.001], [-0.61, 0.55, 0.15, 0.14, 0.16], [-0.45, 0.53, 0.22, 0.2, 0.24], [-0.2, 0.52, 0.25, 0.22, 0.25], [0.05, 0.53, 0.26, 0.25, 0.26], [0.28, 0.55, 0.26, 0.3, 0.28], [0.46, 0.55, 0.23, 0.28, 0.27], [0.6, 0.53, 0.17, 0.22, 0.22], [0.69, 0.52, 0.001, 0.001, 0.001]], "#463a31", coat, 0.05, [110, 54], torso, 26);
      headY = new THREE.Group();
      headY.position.set(0, 0.57, 0.55);
      headY.rotation.x = 0.32;
      part([[-0.12, 0, 0.001, 0.001, 0.001], [-0.04, 0, 0.17, 0.2, 0.18], [0.12, 0, 0.17, 0.18, 0.16], [0.3, -0.01, 0.12, 0.12, 0.11], [0.46, -0.02, 0.08, 0.075, 0.075], [0.56, -0.02, 0.068, 0.064, 0.064], [0.575, -0.02, 0.001, 0.001, 0.001]], "#3f342c", (x, y, z) => blend("#82624a", "#372720", step(0.02, 0.12, y) + step(0.4, 0.56, z) * 0.6), 0.05, [44, 26], headY, 20);
      add(new THREE.CylinderGeometry(0.066, 0.066, 0.03, 20).rotateX(Math.PI / 2), mat("#4a3632", 0.45), 0, -0.02, 0.57, headY).name="Snout";
      for (const sd of [-1, 1]) {
        add(new THREE.SphereGeometry(0.012, 8, 6), mat("#1a1210", 0.4), sd * 0.024, -0.015, 0.587, headY).castShadow = false; // nostrils
        eye(sd * 0.134, 0.095, 0.2, 0.024, headY);
      }
      faceDetails(headY,false);
      leafEar(headY, "#2a221d", "#4a3a33", 0.13, 0.17, 0.02, 0.15, 0.11, 0.45);
      torso.add(headY);
      tail = new THREE.Group();
      tail.position.set(0, 0.66, -0.62);
      add(new THREE.CylinderGeometry(0.012, 0.022, 0.24, 6).translate(0, -0.12, 0), mat("#2c241f"), 0, 0, 0, tail);
      add(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1.6, 1), mat("#1d1815", 1), 0, -0.26, 0, tail);
      tail.rotation.x = 0.35;
      torso.add(tail);
      placeLegs({ y: 0.5, z: 0.36, x: 0.17, len: [0.2, 0.17, 0.08], r: [0.115, 0.06, 0.04, 0.036] }, { y: 0.5, z: -0.42, x: 0.17, len: [0.22, 0.2, 0.1], r: [0.135, 0.065, 0.04, 0.036] }, { upper: "#33291f", lower: "#211b17", foot: "#141110", hoof: true, fur: 0.045 });
      break;
    }
    case "goat": {
      // goat: a deep barrel on straight legs, a level back, a short neck held up, a long face with a beard, horns swept back
      const coat: Painter = (x, y, z) => { const n = noise(Math.round(x * 26), Math.round(y * 26), Math.round(z * 26)); return blend(blend("#efe8da", "#e2d9c8", n), "#9a8b78", step(0.69, 0.74, y) * (Math.abs(x) < 0.07 ? 1 : 0)); };
      part([[-0.48, 0.6, 0.001, 0.001, 0.001], [-0.43, 0.6, 0.13, 0.12, 0.14], [-0.28, 0.59, 0.18, 0.14, 0.2], [-0.05, 0.58, 0.2, 0.14, 0.23], [0.15, 0.58, 0.19, 0.15, 0.22], [0.32, 0.59, 0.16, 0.15, 0.2], [0.42, 0.6, 0.11, 0.12, 0.15], [0.49, 0.6, 0.001, 0.001, 0.001]], "#efe8da", coat, 0.05, [80, 40], torso, 24);
      neck = new THREE.Group();
      neck.position.set(0, 0.66, 0.36);
      neck.rotation.x = -0.8;
      part([[-0.1, 0, 0.001, 0.001, 0.001], [0, 0, 0.1, 0.11, 0.12], [0.14, 0, 0.075, 0.08, 0.09], [0.28, 0, 0.062, 0.065, 0.07], [0.36, 0, 0.001, 0.001, 0.001]], "#efe8da", undefined, 0.045, [30, 22], neck, 16);
      headY = new THREE.Group();
      headY.position.set(0, 0.01, 0.3);
      headY.rotation.x = 1.2;
      part([[-0.08, 0, 0.001, 0.001, 0.001], [-0.02, 0, 0.07, 0.075, 0.07], [0.07, 0, 0.072, 0.075, 0.065], [0.18, -0.01, 0.055, 0.055, 0.05], [0.28, -0.02, 0.04, 0.036, 0.036], [0.305, -0.02, 0.001, 0.001, 0.001]], "#efe8da", (x, y, z) => blend("#efe8da", "#4a3e36", step(0.25, 0.3, z)), 0.018, [30, 18], headY, 16);
      add(new THREE.ConeGeometry(0.032, 0.17, 8).rotateX(Math.PI), mat("#d9cfbd", 0.95), 0, -0.14, 0.17, headY).castShadow = false; // the beard
      for (const sd of [-1, 1]) {
        eye(sd * 0.062, 0.035, 0.1, 0.02, headY);
        const horn = new THREE.Group();
        horn.position.set(sd * 0.04, 0.07, 0.0);
        horn.rotation.set(-1.0, 0, sd * -0.22);
        add(new THREE.CylinderGeometry(0.018, 0.027, 0.15, 8).translate(0, 0.075, 0), mat("#6b5d4e", 0.6), 0, 0, 0, horn);
        const tip = add(new THREE.ConeGeometry(0.018, 0.14, 8).translate(0, 0.07, 0), mat("#5a4d40", 0.6), 0, 0.145, 0, horn);
        tip.rotation.x = -0.6;
        headY.add(horn);
      }
      leafEar(headY, "#d6ccb9", "#c9a49a", 0.07, 0.04, -0.03, 0.13, 0.07, 1.25, 0.1);
      neck.add(headY);
      torso.add(neck);
      tail = add(new THREE.ConeGeometry(0.035, 0.13, 8).translate(0, 0.065, 0), mat("#e6dece", 0.95), 0, 0.7, -0.46, torso);
      tail.rotation.x = -0.7;
      placeLegs({ y: 0.5, z: 0.3, x: 0.1, len: [0.2, 0.18, 0.09], r: [0.075, 0.036, 0.025, 0.023] }, { y: 0.52, z: -0.32, x: 0.1, len: [0.22, 0.2, 0.11], r: [0.095, 0.04, 0.025, 0.023] }, { upper: "#e9e1d2", lower: "#d9cfbd", foot: "#2a2420", hoof: true, fur: 0.035 });
      break;
    }
    case "roeDeer": {
      // roe deer: slender, the rump a little higher than the withers, a tucked belly, long thin legs, a long neck held upright,
      // big ears, a white rump patch and no tail to speak of; the buck carries short antlers
      const coat: Painter = (x, y, z) => blend(blend("#96643c", "#c9a57e", step(0.52, 0.43, y)), "#f3eee4", step(-0.36, -0.44, z) * step(0.5, 0.56, y));
      part([[-0.52, 0.64, 0.001, 0.001, 0.001], [-0.47, 0.63, 0.1, 0.11, 0.12], [-0.34, 0.62, 0.15, 0.14, 0.16], [-0.12, 0.6, 0.15, 0.13, 0.15], [0.1, 0.59, 0.155, 0.13, 0.18], [0.28, 0.59, 0.15, 0.14, 0.19], [0.4, 0.61, 0.11, 0.13, 0.16], [0.48, 0.62, 0.001, 0.001, 0.001]], "#96643c", coat, 0.022, [90, 44], torso, 24);
      neck = new THREE.Group();
      neck.position.set(0, 0.66, 0.36);
      neck.rotation.x = -0.98;
      part([[-0.1, 0, 0.001, 0.001, 0.001], [0, 0, 0.1, 0.11, 0.12], [0.15, 0, 0.072, 0.08, 0.085], [0.32, 0, 0.058, 0.064, 0.064], [0.42, 0, 0.001, 0.001, 0.001]], "#96643c", (x, y) => blend("#96643c", "#b98f68", step(-0.02, -0.07, y)), 0.02, [30, 26], neck, 16);
      headY = new THREE.Group();
      headY.position.set(0, 0.01, 0.37);
      headY.rotation.x = 1.3;
      part([[-0.07, 0, 0.001, 0.001, 0.001], [-0.02, 0, 0.064, 0.07, 0.064], [0.06, 0, 0.068, 0.074, 0.064], [0.16, -0.01, 0.05, 0.05, 0.045], [0.25, -0.02, 0.033, 0.03, 0.03], [0.275, -0.02, 0.001, 0.001, 0.001]], "#96643c", (x, y, z) => blend(blend("#96643c", "#e8dccb", step(-0.015, -0.045, y)), "#221b17", step(0.215, 0.25, z)), 0.012, [30, 18], headY, 16);
      for (const sd of [-1, 1]) {
        eye(sd * 0.061, 0.034, 0.09, 0.019, headY);
      }
      faceDetails(headY,true);
      leafEar(headY, "#8d6040", "#d8c3ac", 0.06, 0.055, -0.03, 0.16, 0.085, 0.55, 0.15);
      neck.add(headY);
      torso.add(neck);
      placeLegs({ y: 0.52, z: 0.3, x: 0.085, len: [0.22, 0.2, 0.1], r: [0.062, 0.03, 0.02, 0.018] }, { y: 0.56, z: -0.36, x: 0.085, len: [0.25, 0.24, 0.14], r: [0.088, 0.034, 0.02, 0.018] }, { upper: "#93623b", lower: "#7a5334", foot: "#1d1815", hoof: true, fur: 0.018 });
      break;
    }
    case "fox": {
      // fox: light and long-bodied, a narrow chest, thin black-stockinged legs, a pointed muzzle, tall ears black behind,
      // white throat and chest, and a brush as long as the body with a white tip
      const coat: Painter = (x, y, z) => blend("#c4632a", "#f1ebe0", step(0.27, 0.235, y) * step(-0.05, 0.1, z));
      part([[-0.36, 0.34, 0.001, 0.001, 0.001], [-0.32, 0.34, 0.07, 0.07, 0.075], [-0.2, 0.33, 0.095, 0.085, 0.095], [0, 0.325, 0.095, 0.08, 0.095], [0.16, 0.33, 0.1, 0.085, 0.11], [0.27, 0.34, 0.085, 0.085, 0.1], [0.35, 0.35, 0.001, 0.001, 0.001]], "#c4632a", coat, 0.045, [70, 34], torso, 22);
      neck = new THREE.Group();
      neck.position.set(0, 0.36, 0.25);
      neck.rotation.x = -0.6;
      part([[-0.07, 0, 0.001, 0.001, 0.001], [0, 0, 0.075, 0.08, 0.085], [0.09, 0, 0.066, 0.07, 0.072], [0.17, 0, 0.06, 0.062, 0.062], [0.22, 0, 0.001, 0.001, 0.001]], "#c4632a", (x, y) => blend("#c4632a", "#f1ebe0", step(-0.02, -0.055, y)), 0.04, [26, 18], neck, 16);
      headY = new THREE.Group();
      headY.position.set(0, 0.005, 0.16);
      headY.rotation.x = 0.78;
      part([[-0.06, 0, 0.001, 0.001, 0.001], [-0.01, 0, 0.075, 0.07, 0.06], [0.05, 0, 0.08, 0.07, 0.058], [0.12, -0.01, 0.05, 0.045, 0.04], [0.21, -0.02, 0.025, 0.022, 0.022], [0.235, -0.02, 0.001, 0.001, 0.001]], "#c4632a", (x, y, z) => blend(blend("#c4632a", "#f1ebe0", step(-0.005, -0.035, y) + step(0.05, 0.075, Math.abs(x)) * step(0.02, -0.02, y)), "#1d1815", step(0.2, 0.225, z)), 0.028, [30, 18], headY, 16);
      for (const sd of [-1, 1]) eye(sd * 0.052, 0.036, 0.085, 0.016, headY);
      leafEar(headY, "#1f1814", "#e9d9c6", 0.052, 0.05, -0.015, 0.105, 0.07, 0.22, 0.05);
      neck.add(headY);
      torso.add(neck);
      tail = new THREE.Group();
      tail.position.set(0, 0.36, -0.33);
      tail.rotation.set(-0.3, Math.PI, 0);
      part([[-0.03, 0, 0.001, 0.001, 0.001], [0.02, 0, 0.035, 0.035, 0.035], [0.14, 0, 0.065, 0.065, 0.065], [0.3, 0, 0.085, 0.085, 0.085], [0.42, 0, 0.065, 0.065, 0.065], [0.5, 0, 0.001, 0.001, 0.001]], "#c4632a", (x, y, z) => blend("#c4632a", "#f6f1e8", step(0.38, 0.43, z)), 0.07, [26, 30], tail, 16);
      torso.add(tail);
      placeLegs({ y: 0.3, z: 0.2, x: 0.06, len: [0.12, 0.12, 0.05], r: [0.046, 0.022, 0.016, 0.016] }, { y: 0.31, z: -0.25, x: 0.06, len: [0.13, 0.13, 0.07], r: [0.062, 0.026, 0.016, 0.016] }, { upper: "#b85c27", lower: "#1f1814", foot: "#141110", hoof: false, fur: 0.03 });
      break;
    }
    case "squirrel": {
      // red squirrel: an arched back, strong hind legs, tufted ears and a tail as long as the body, carried up over the back
      part([[-0.1, 0.07, 0.001, 0.001, 0.001], [-0.08, 0.07, 0.04, 0.045, 0.04], [-0.02, 0.078, 0.05, 0.058, 0.046], [0.05, 0.07, 0.04, 0.042, 0.036], [0.095, 0.07, 0.001, 0.001, 0.001]], "#8e3f1f", (x, y) => blend("#8e3f1f", "#efe3cf", step(0.05, 0.035, y)), 0.022, [34, 18], torso, 16);
      headY = new THREE.Group();
      headY.position.set(0, 0.09, 0.07);
      headY.rotation.x = -0.05;
      part([[-0.03, 0, 0.001, 0.001, 0.001], [0, 0, 0.032, 0.034, 0.03], [0.03, 0, 0.033, 0.032, 0.028], [0.06, -0.004, 0.018, 0.016, 0.016], [0.073, -0.004, 0.001, 0.001, 0.001]], "#8e3f1f", (x, y, z) => blend(blend("#8e3f1f", "#efe3cf", step(-0.006, -0.018, y)), "#2a1a12", step(0.062, 0.07, z)), 0.012, [18, 12], headY, 14);
      for (const sd of [-1, 1]) {
        eye(sd * 0.026, 0.012, 0.035, 0.011, headY);
        const tuft = add(new THREE.ConeGeometry(0.012, 0.055, 8), mat("#7a3519", 1), sd * 0.022, 0.05, -0.002, headY);
        tuft.rotation.z = sd * -0.15;
        ears.push(tuft);
      }
      torso.add(headY);
      tail = new THREE.Group();
      tail.position.set(0, 0.09, -0.085);
      tail.rotation.set(-1.95, 0, 0);
      part([[-0.02, 0, 0.001, 0.001, 0.001], [0.01, 0, 0.014, 0.014, 0.014], [0.06, 0.006, 0.04, 0.036, 0.036], [0.12, 0.02, 0.05, 0.042, 0.042], [0.18, 0.045, 0.04, 0.034, 0.034], [0.215, 0.06, 0.001, 0.001, 0.001]], "#8e3f1f", undefined, 0.045, [18, 22], tail, 14);
      torso.add(tail);
      placeLegs({ y: 0.055, z: 0.05, x: 0.028, len: [0.025, 0.025, 0.012], r: [0.014, 0.008, 0.006, 0.006] }, { y: 0.06, z: -0.05, x: 0.034, len: [0.035, 0.035, 0.02], r: [0.024, 0.011, 0.007, 0.007] }, { upper: "#8e3f1f", lower: "#7a3519", foot: "#3a1e12", hoof: false, fur: 0.014 });
      break;
    }
    case "badger": {
      // badger: low, wide and flat-backed on short strong legs; grizzled grey above, black below and on the legs,
      // and a white head with a black stripe through each eye up to the ear
      const coat: Painter = (x, y, z) => { const n = noise(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40)); return blend(blend("#8f8b84", "#6e6a63", n), "#1c1b1a", step(0.17, 0.12, y)); };
      part([[-0.37, 0.2, 0.001, 0.001, 0.001], [-0.32, 0.2, 0.12, 0.09, 0.09], [-0.15, 0.2, 0.175, 0.12, 0.1], [0.05, 0.2, 0.175, 0.12, 0.1], [0.2, 0.2, 0.145, 0.11, 0.1], [0.3, 0.2, 0.1, 0.09, 0.09], [0.37, 0.2, 0.001, 0.001, 0.001]], "#8a867f", coat, 0.04, [90, 40], torso, 24);
      headY = new THREE.Group();
      headY.position.set(0, 0.2, 0.3);
      headY.rotation.x = 0.18;
      const stripe: Painter = (x, y, z) => blend(blend("#f2f0ea", "#141414", step(0.022, 0.034, Math.abs(x)) * step(0.085, 0.07, Math.abs(x)) * step(-0.01, 0.01, y) * step(0.2, 0.17, z)), "#1a1716", step(0.225, 0.245, z));
      part([[-0.07, 0, 0.001, 0.001, 0.001], [0, 0, 0.09, 0.08, 0.07], [0.08, 0, 0.085, 0.07, 0.06], [0.17, -0.01, 0.05, 0.04, 0.04], [0.24, -0.015, 0.03, 0.025, 0.025], [0.262, -0.015, 0.001, 0.001, 0.001]], "#f2f0ea", stripe, 0.02, [32, 16], headY, 20);
      for (const sd of [-1, 1]) {
        eye(sd * 0.05, 0.03, 0.105, 0.012, headY);
        ears.push(add(new THREE.SphereGeometry(0.028, 10, 8).scale(1, 0.8, 0.4), mat("#1c1b1a"), sd * 0.082, 0.062, 0.0, headY));
        add(new THREE.SphereGeometry(0.012, 8, 6).scale(1, 0.5, 0.3), mat("#f2f0ea"), sd * 0.086, 0.082, 0.003, headY).castShadow = false; // the white rim of the ear
      }
      torso.add(headY);
      tail = add(new THREE.SphereGeometry(0.05, 10, 8).scale(0.8, 0.7, 1.6), mat("#a8a49c", 1), 0, 0.21, -0.38, torso);
      placeLegs({ y: 0.16, z: 0.2, x: 0.11, len: [0.07, 0.06, 0.03], r: [0.055, 0.034, 0.028, 0.028], rest: [0.15, -0.25, 0.1] }, { y: 0.16, z: -0.22, x: 0.11, len: [0.07, 0.065, 0.035], r: [0.062, 0.036, 0.028, 0.028], rest: [-0.25, 0.7, -0.45] }, { upper: "#1c1b1a", lower: "#141414", foot: "#0f0f0f", hoof: false, fur: 0.03 });
      break;
    }
    case "genet": {
      // genet: long and low like a slim cat, pale grey with rows of black spots, a pointed face with big ears,
      // and a ringed tail as long as the body
      const coat: Painter = (x, y, z) => { const row = Math.round((y - 0.2) * 34), col = Math.round(z * 17 + (row % 2) * 0.5); const dx = z * 17 + (row % 2) * 0.5 - col, dy = (y - 0.2) * 34 - row; return blend(blend("#c9bda6", "#e4dccb", step(0.17, 0.14, y)), "#25211d", (y > 0.165 ? 1 : 0) * step(0.34, 0.2, Math.hypot(dx, dy)) * (noise(row, col, 3) > 0.25 ? 1 : 0) + step(0.245, 0.26, y) * (Math.abs(x) < 0.02 ? 1 : 0)); };
      part([[-0.28, 0.2, 0.001, 0.001, 0.001], [-0.24, 0.2, 0.055, 0.055, 0.055], [-0.1, 0.2, 0.07, 0.06, 0.065], [0.05, 0.195, 0.07, 0.06, 0.065], [0.17, 0.2, 0.06, 0.055, 0.06], [0.26, 0.2, 0.001, 0.001, 0.001]], "#c9bda6", coat, 0.02, [60, 28], torso, 22);
      headY = new THREE.Group();
      headY.position.set(0, 0.22, 0.2);
      headY.rotation.x = 0.1;
      part([[-0.05, 0, 0.001, 0.001, 0.001], [0, 0, 0.05, 0.05, 0.045], [0.05, 0, 0.05, 0.045, 0.04], [0.1, -0.005, 0.03, 0.027, 0.025], [0.15, -0.01, 0.015, 0.014, 0.014], [0.166, -0.01, 0.001, 0.001, 0.001]], "#c9bda6", (x, y, z) => blend(blend("#c9bda6", "#f0ebe0", step(0.09, 0.12, z) * step(0.0, -0.012, y)), "#1d1815", step(0.14, 0.155, z)), 0.012, [22, 12], headY, 14);
      for (const sd of [-1, 1]) eye(sd * 0.032, 0.022, 0.065, 0.013, headY);
      leafEar(headY, "#b7aa92", "#dcc9bb", 0.035, 0.035, -0.005, 0.07, 0.05, 0.3, 0.05);
      torso.add(headY);
      tail = new THREE.Group();
      tail.position.set(0, 0.21, -0.25);
      tail.rotation.set(-0.12, Math.PI, 0);
      part([[-0.02, 0, 0.001, 0.001, 0.001], [0.02, 0, 0.03, 0.03, 0.03], [0.15, 0, 0.04, 0.04, 0.04], [0.35, 0, 0.036, 0.036, 0.036], [0.45, 0, 0.022, 0.022, 0.022], [0.47, 0, 0.001, 0.001, 0.001]], "#c9bda6", (x, y, z) => (Math.floor(z * 16) % 2 ? "#25211d" : "#d6cbb5"), 0.03, [16, 34], tail, 14);
      torso.add(tail);
      placeLegs({ y: 0.165, z: 0.15, x: 0.045, len: [0.07, 0.07, 0.03], r: [0.03, 0.016, 0.012, 0.012] }, { y: 0.17, z: -0.2, x: 0.045, len: [0.075, 0.075, 0.04], r: [0.04, 0.018, 0.012, 0.012] }, { upper: "#bdb19a", lower: "#3a332c", foot: "#25211d", hoof: false, fur: 0.015 });
      break;
    }
    case "newt": {
      const skin=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.43});
      const shape=loft([
        [-.30,.034,.001,.002,.002],[-.264,.033,.005,.014,.011],[-.188,.032,.011,.025,.02],
        [-.104,.032,.017,.024,.021],[-.033,.034,.026,.023,.023],[.027,.033,.029,.026,.024],
        [.086,.035,.028,.025,.025],[.12,.036,.026,.024,.022],[.145,.041,.028,.022,.021],
        [.176,.045,.038,.024,.021],[.2,.044,.036,.019,.018],[.225,.041,.021,.011,.012],
        [.23,.04,.002,.002,.002],
      ],22,(x,y,z)=>{
        if(y<.028) return z>.137 ? "#cf6627" : "#867161";
        const mark=noise(Math.floor(x*148),Math.floor(y*225),Math.floor(z*132));
        return mark>.953 && Math.abs(x)>.018 ? "#deb65e" : blend("#322522","#705039",mark);
      });
      const body=add(shape,skin,0,0,0);
      g.scale.setScalar(.2);
      return newtDetails(g,body);
    }
    case "goshawk": {
      const plumage=loft([
        [-.19,.01,.004,.004,.004],[-.131,.01,.039,.028,.031],[-.068,.011,.059,.041,.058],
        [.012,.017,.077,.055,.084],[.075,.026,.072,.054,.084],[.111,.031,.063,.049,.063],
        [.153,.042,.044,.052,.045],[.185,.043,.005,.009,.006],
      ],20,(x,y,z)=>{
        if(y>.016+.23*z) return blend("#3c4041","#737572",noise(x,y,z));
        const band=Math.cos(z*247+x*4+Math.abs(x)*62+noise(x,y,z)*.51);
        return band<-.44?"#6a6661":"#d6cebd";
      },13);
      add(plumage,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89}),0,0,0);
      return goshawk(g);
    }
  }

  if (torso.children.length) g.add(torso);
  const bigger = species === "roeDeer" ? 2.12 : species === "boar" ? 1.72 : species === "goat" ? 1.3 : 1;
  let tack: ReturnType<typeof fitSaddle> | undefined;
  const advance = advanceGait();
  if (bigger !== 1) { g.scale.setScalar(bigger); reach *= bigger; }
  const chin = species === "boar" ? new THREE.Vector3() : null;
  let liftHead=0, lastHead=0;
  let slopePitch=0, lastPose=-Infinity;
  let gaze = 0;
  function animate(t: number, moving: boolean, fast: boolean, nearby = true) {
    for (const p of furs) {
      const layers = p.userData.layers as THREE.InstancedMesh | undefined;
      if (layers) layers.visible = nearby; // the fur is only drawn up close: from afar it isn't noticed and it is costly
      (p.userData.wind as THREE.Vector2).set(Math.sin(t * 1.3) * 0.006, moving ? -0.02 : 0);
    }
    ride.strikes.length=0;
    if (ride.on && !tack) {
      tack = fitSaddle(torso,species==="roeDeer");
      ride.seat = tack.seat;
    }
    if(tack) tack.saddle.visible=ride.on;
    const airborne = ride.on && ride.airborne;
    const gait = advance(t,g.position.x,g.position.z,reach,airborne);
    // A few centimetres of free fall while backing off a bank shouldn't
    // fold the legs and dip the muzzle into the uphill face. Keep the
    // physical fall, and withhold hoof strikes until actual contact.
    const steppingDown = airborne && ride.vy < 0 && ride.vy > -3 &&
      Math.abs(g.position.y - surfaceHeight(g.position.x,g.position.z)) < .14;
    const air = airborne && !steppingDown;
    const cycle = gait.phase;
    if (legs.length) {
      const h=reach/bigger;
      const run=gait.running;
      const yVelocity=THREE.MathUtils.clamp(ride.vy/9.2,-1,1);
      const bounce = -Math.cos(cycle*4*Math.PI);
      const bob = moving ? h*(-.043+bounce*(.019+.077*run)) : Math.sin(t*1.5)*.004;
      const followsGround=nearby && !a.aquatic && (steppingDown ||
        (!airborne && Math.abs(surfaceHeight(g.position.x,g.position.z)-g.position.y)<.06));
      const s=followsGround ? Math.sin(g.rotation.y) : 0, c=followsGround ? Math.cos(g.rotation.y) : 1;
      // Read the grade between the fore and hind legs, independently of
      // the swinging hooves. Pitch about the hips so the saddle and legs
      // stay together. The physical root stays on its own track.
      let incline=0;
      if(hooved && followsGround) {
        const front=legs[0]!.z*bigger, back=legs[2]!.z*bigger;
        const dy=surfaceHeight(g.position.x+front*s,g.position.z+front*c)
          - surfaceHeight(g.position.x+back*s,g.position.z+back*c);
        incline=THREE.MathUtils.clamp(-Math.atan2(dy,front-back),-.62,.62);
      }
      const dt=t-lastPose;
      lastPose=t;
      const target=air ? -yVelocity*.29 : incline;
      slopePitch=hooved && dt>0 && dt<.25 ? THREE.MathUtils.damp(slopePitch,target,16,dt) : target;
      // Damping can leave the chest pointing downhill during a pivot.
      // Limit lag against the bank under the snout, even over a hollow
      // between the hooves. Keep the usual pitch limit on steep slopes.
      if (chin && ride.on && followsGround) {
        const ahead = surfaceHeight(g.position.x + 1.9*s, g.position.z + 1.9*c);
        const limit = Math.max(-.62, .16 + Math.atan2(g.position.y - ahead, 1.9));
        slopePitch = Math.min(slopePitch, limit);
      }
      const grade=air ? 0 : Math.sin(slopePitch);
      const steepness=Math.abs(grade);
      ride.pitch=slopePitch+(!air && moving ? Math.sin(cycle*2*Math.PI)*.088*run : 0);
      const sin=Math.sin(ride.pitch),cos=Math.cos(ride.pitch);
      const pivot=hooved ? h : 0;
      torso.rotation.x=ride.pitch;
      torso.position.y = pivot*(1-cos) + (air ? 0 : bob - h*(gait.impact*.14+steepness*.16));
      torso.position.z = -pivot*sin;
      const gallop = THREE.MathUtils.smoothstep(gait.speed/reach,6.7,10);
      // Shorten the planted part of a stride on steep ground without
      // slowing the backward motion of the hoof during contact.
      const duty=gait.duty*(1-steepness*.56);
      for(const leg of legs) {
        const hip=leg.parts[0]!,rear=leg.rear;
        const lead = (rear ? .46 : 0) + (hip.position.x>0 ? .137 : 0);
        const phase = cycle + THREE.MathUtils.lerp(THREE.MathUtils.lerp(leg.walk,leg.run,run),lead,gallop);
        const path=hoofPath(phase,duty,gait.length/bigger,h,run);
        let fold = air ? .49+.51*(1-Math.abs(yVelocity)) : moving ? path.swing : 0;
        const rest = (rear ? -.051 : -.049) - grade*(moving ? .31 : .12);
        let z=air ? h*(rear ? -.52-.25*yVelocity : .17-.37*yVelocity) : (moving ? path.forward : 0) + rest*h;
        let lift = air ? h*(.15+.28*fold) : moving ? path.lift : 0;
        const rise = torso.position.y - sin*leg.z - (pivot ? (1-cos)*leg.y : 0);
        hip.position.z=pivot ? cos*leg.z + sin*(leg.y-pivot) : leg.z;
        let terrain=0, side=0;
        if(hooved && (!followsGround || !moving)) leg.plant.reset();
        if(followsGround) {
          let px=g.position.x+bigger*(c*hip.position.x+s*(hip.position.z+z));
          let pz=g.position.z+bigger*(c*(hip.position.z+z)-s*hip.position.x);
          if(hooved && moving){
            const plant=leg.plant;
            plant.update(px,pz,c,s,bigger,h,dt,path.swing,phase%1>(1+duty)*.5);
            side=plant.side;
            z+=plant.forward;
            px+=bigger*(c*side+s*plant.forward);
            pz+=bigger*(c*plant.forward-s*side);
            fold=Math.max(fold,.66*plant.lift);
            lift=Math.max(lift,h*.21*plant.lift);
          }
          let ground=hooved ? footSurface(px,pz,true) : surfaceHeight(px,pz);
          const offset=-grade*leg.z;
          // A ledge must never pull a limb all the way down a cliff.
          const limit=h*(hooved ? .55 : .19);
          // A swinging hoof can extend past the shoulder probes into a
          // steep bank. Shorten just this step until the joint can reach
          // the ground, without pulling the saddle up or stretching the leg.
          const ceiling=g.position.y + bigger*(offset+limit);
          if (ride.on && moving && ground>ceiling) {
            const stride=z;
            for (let i=1;i<=4 && ground>ceiling;i++) {
              const retreat=stride*i*.25;
              const y=footSurface(px-bigger*s*retreat,pz-bigger*c*retreat,true);
              if (y<ground) {
                ground=y;
                z=stride-retreat;
              }
            }
            if (z!==stride) leg.plant.reset();
          }
          terrain=THREE.MathUtils.clamp((ground-g.position.y)/bigger,offset-limit,offset+limit);
        }
        const planted=ride.on && moving && !airborne && fold===0;
        if(planted && !leg.planted) ride.strikes.push(leg.foot);
        leg.planted=planted;
        const down=leg.y+rise-leg.sole-lift-terrain;
        const extent=side ? Math.hypot(down,side) : down;
        const pose=solveLeg(leg.len,extent,z,rear,fold);
        // solveLeg can lower the shoulder on extension. Recompute the
        // lean for that shorter chain, then counter-rotate the sole.
        const span=extent-pose.drop;
        const lean=side ? Math.asin(THREE.MathUtils.clamp(side/Math.max(.001,span),-.45,.45)) : 0;
        const drop=side ? down-span*Math.cos(lean) : pose.drop;
        hip.position.y=leg.y+rise-Math.min(leg.maxDrop,drop);
        hip.rotation.set(pose.top,0,lean);
        leg.parts[1]!.rotation.x=pose.knee;
        leg.parts[2]!.rotation.x=pose.ankle;
        leg.foot.rotation.set(pose.foot+fold*(rear?.28:.49),0,-lean);
      }
    }
    if (headY) {
      // standing still, it looks around; now and then it lowers its head to eat
      const down = eat.on ? 1 : !ride.on && !moving && Math.sin(t * 0.3 + g.id) > 0.6 ? 0.6 : 0;
      gaze = THREE.MathUtils.lerp(gaze, down, eat.on ? .33 : .18);
      const chew = eat.on ? Math.sin(t * 13) * 0.05 * gaze : 0;
      headY.rotation.y = moving || eat.on ? 0 : Math.sin(t * 0.5 + g.id) * (ride.on ? .1 : .5) * (1 - gaze);
      if (neck) {
        // the neck comes down from the shoulders and the head stays in line with it
        neck.rotation.x = ((neck.userData.x0 ??= neck.rotation.x) as number) - .56*slopePitch + gaze * (species === "roeDeer" ? 2.19 : 1.48) + (moving ? Math.sin(cycle * Math.PI * 4) * 0.03 : 0);
        headY.rotation.x = ((headY.userData.x0 ??= headY.rotation.x) as number) - gaze * (species === "roeDeer" ? 1.34 : .55) + chew;
      } else headY.rotation.x = ((headY.userData.x0 ??= headY.rotation.x) as number) + gaze * 0.55 + chew;
      // A low snout can hit the far lip of a hollow while the hooves
      // still follow the downhill pitch. Lift the neck from its joint and
      // ease it down only when the ground in front has cleared.
      if (chin && ride.on && !air) {
        const rest = headY.rotation.x;
        liftHead *= Math.exp(-9 * Math.max(0, t-lastHead));
        for (let attempt=0;attempt<3;attempt++) {
          headY.rotation.x=rest-liftHead;
          headY.updateWorldMatrix(true,false);
          let gap=Infinity;
          for(let side=-1;side<=1;side++){
            chin.set(side*.06,-.09,.59).applyMatrix4(headY.matrixWorld);
            gap=Math.min(gap,chin.y-surfaceHeight(chin.x,chin.z));
          }
          if(gap>=.08 || liftHead>=.69) break;
          liftHead=Math.min(.69,liftHead+(.1-gap)/(.54*bigger));
        }
        headY.rotation.x=rest-liftHead;
        lastHead=t;
      } else liftHead=0;
    }
    ears.forEach((o, i) => { const x0 = (o.userData.x0 ??= o.rotation.x) as number; o.rotation.x = x0 + (Math.sin(t * 2 + i * 1.3) > 0.97 ? 0.4 : 0); }); // they twitch now and then
    if (tail) tail.rotation.y = ((tail.userData.y0 ??= tail.rotation.y) as number) + Math.sin(t * (moving ? 7 : 1.5)) * (species === "boar" ? 0.5 : 0.2);
  }
  return animate;
}

/* ---------- house interior ---------- */
// A farmhouse room: stone walls, wooden floor, beams, a lit fireplace, table, shelves and a bed.
// It is built far from the world (off the map) and the character goes there when entering through the door.
// old book bindings: worn leather in muted colours, with two gilt bands on the spine
let bookMats: THREE.MeshStandardMaterial[] | null = null;
const bookMaterials = () => (bookMats ||= ["#5b2a22", "#2e3f45", "#4a4a2a", "#6b4a26", "#3d2b36", "#2f2a24", "#5e3a2a"].map((c) => {
  const cv = document.createElement("canvas");
  cv.width = 32; cv.height = 128;
  const x = cv.getContext("2d")!;
  x.fillStyle = c; x.fillRect(0, 0, 32, 128);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * 32, Math.random() * 128, 2, 2); }
  x.fillStyle = "rgba(196,160,90,0.75)";
  x.fillRect(0, 18, 32, 4); x.fillRect(0, 104, 32, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 });
}));
function handwritingTexture() {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#f4ead2"; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = "rgba(60,40,30,0.55)"; x.lineWidth = 1.2;
  for (let l = 0; l < 17; l++) {
    const y = 24 + l * 13;
    x.beginPath(); x.moveTo(20, y);
    for (let px = 20; px < 236 - (l % 4 === 3 ? 90 : 0); px += 3) x.lineTo(px, y + Math.sin(px * 0.9 + l) * 1.6);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function woolCheckTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#8e3b30"; x.fillRect(0, 0, 256, 256);
  x.fillStyle = "rgba(40,20,16,0.35)";
  for (let k = 0; k < 256; k += 64) { x.fillRect(k, 0, 22, 256); x.fillRect(0, k, 256, 22); }
  x.fillStyle = "rgba(225,200,150,0.35)";
  for (let k = 40; k < 256; k += 64) { x.fillRect(k, 0, 3, 256); x.fillRect(0, k, 256, 3); }
  for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,240,220"},0.06)`; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 3); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}
// the room is drawn 9 x 7 m and stretched on the floor plane by `scale`, so that room, door and furniture
// keep the same proportion to the body (1.22 m wide) that a person's furniture has to a person
export const INTERIOR = { x: 2000, y: 0, z: 2000, wide: 12.15, backdrop: 9.45, alt: 3.2, scale: 1.35, door: 2.5, doorAlt: 2.9 };
export const HEARTH_FIRE = { x: INTERIOR.x + 2.2 * INTERIOR.scale, y: INTERIOR.y + 0.3, z: INTERIOR.z - INTERIOR.backdrop / 2 + 0.5 * INTERIOR.scale };
export const INTERIOR_BED = { x: INTERIOR.x + INTERIOR.wide / 2 - 0.7 * INTERIOR.scale, z: INTERIOR.z + 1.6 * INTERIOR.scale };
// the furniture as rectangles (x from, x to, z from, z to), so the body stops at its edges instead of sinking into the corners
export type Box = [number, number, number, number];
export function buildInterior() {
  const g = new THREE.Group();
  g.position.set(INTERIOR.x, INTERIOR.y, INTERIOR.z);
  const S = INTERIOR.scale, H = INTERIOR.alt;
  const A = INTERIOR.wide / S, F = INTERIOR.backdrop / S; // drawn size, before the stretch
  const D = INTERIOR.door / S, DH = INTERIOR.doorAlt;
  g.scale.set(S, 1, S);
  const BOOK_MATS = bookMaterials();
  const stone = new THREE.MeshStandardMaterial({ color: "#c9bfae", roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ color: "#8a6a4a", roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: "#5c4330", roughness: 0.85 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, kind?: string) => {
    // no knife-sharp box edges: every box gets slightly rounded edges, which catch the light like real wood and stone
    // (not walls, floor and ceiling: they meet each other, and rounding them would open gaps at the corners)
    if (geo instanceof THREE.BoxGeometry && Math.max(geo.parameters.width, geo.parameters.height, geo.parameters.depth) < 2.6 && kind !== "wall") {
      const { width: w, height: h, depth: d } = geo.parameters;
      geo.dispose();
      geo = new RoundedBoxGeometry(w, h, d, 3, Math.min(0.045, Math.min(w, h, d) * 0.3));
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    if (kind) m.userData.kind = kind;
    g.add(m);
    return m;
  };
  // floor, ceiling and walls (the door is on the front wall, +z)
  add(new THREE.BoxGeometry(A, 0.2, F), wood, 0, -0.1, 0, "wood");
  add(new THREE.BoxGeometry(A, 0.2, F), wood, 0, H + 0.1, 0, "wood");
  add(new THREE.BoxGeometry(A, H, 0.4), stone, 0, H / 2, -F / 2 - 0.2, "wall");
  add(new THREE.BoxGeometry(0.4, H, F), stone, -A / 2 - 0.2, H / 2, 0, "wall");
  add(new THREE.BoxGeometry(0.4, H, F), stone, A / 2 + 0.2, H / 2, 0, "wall");
  add(new THREE.BoxGeometry(A / 2 - D / 2, H, 0.4), stone, -(A / 4 + D / 4), H / 2, F / 2 + 0.2, "wall");
  add(new THREE.BoxGeometry(A / 2 - D / 2, H, 0.4), stone, A / 4 + D / 4, H / 2, F / 2 + 0.2, "wall");
  add(new THREE.BoxGeometry(D, H - DH, 0.4), stone, 0, DH + (H - DH) / 2, F / 2 + 0.2, "wall");
  // open door: daylight from outside
  // the door shows what's outside: the page puts a picture of the world taken from the door
  const hole = add(new THREE.PlaneGeometry(D, DH), new THREE.MeshBasicMaterial({ color: "#f4efe2" }), 0, DH / 2, F / 2 + 0.41);
  hole.rotation.y = Math.PI;
  hole.castShadow = hole.receiveShadow = false;
  g.userData.door = hole;
  // beams
  for (let k = -3; k <= 3; k++) add(new THREE.BoxGeometry(0.22, 0.26, F), dark, k * 1.3, H - 0.13, 0, "wood");
  // window with daylight on the left wall
  // Its own west-facing capture, separate from the south door.
  const fin = add(new THREE.PlaneGeometry(0.9, 1.1), new THREE.MeshBasicMaterial(), -A / 2 + 0.01, 1.7, -0.8);
  fin.rotation.y = Math.PI / 2;
  g.userData.windowPane = fin.material;
  fin.castShadow = fin.receiveShadow = false;
  for (const dz of [-0.49, 0.49]) add(new THREE.BoxGeometry(0.1, 1.26, 0.09), dark, -A / 2 + 0.05, 1.7, -0.8 + dz, "wood");
  for (const dy of [-0.59, 0.59]) add(new THREE.BoxGeometry(0.1, 0.09, 1.07), dark, -A / 2 + 0.05, 1.7 + dy, -0.8, "wood");
  add(new THREE.BoxGeometry(0.05, 1.1, 0.045), dark, -A / 2 + 0.035, 1.7, -0.8, "wood");
  add(new THREE.BoxGeometry(0.05, 0.045, 0.9), dark, -A / 2 + 0.035, 1.7, -0.8, "wood");
  add(new THREE.BoxGeometry(0.22, 0.07, 1.2), stone, -A / 2 + 0.11, 1.08, -0.8, "wall");
  // fireplace on the back wall
  add(new THREE.BoxGeometry(2.2, 0.25, 1.0), stone, 2.2, 0.12, -F / 2 + 0.5, "wall");
  add(new THREE.BoxGeometry(0.35, 1.4, 0.9), stone, 1.25, 0.7, -F / 2 + 0.45, "wall");
  add(new THREE.BoxGeometry(0.35, 1.4, 0.9), stone, 3.15, 0.7, -F / 2 + 0.45, "wall");
  add(new THREE.BoxGeometry(2.4, 0.3, 1.0), dark, 2.2, 1.5, -F / 2 + 0.5, "wood");
  add(new THREE.BoxGeometry(1.5, 1.7, 0.7), stone, 2.2, 2.35, -F / 2 + 0.35, "wall");
  for (let k = 0; k < 3; k++) {
    const ll = add(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 7).rotateZ(Math.PI / 2), dark, 2.2, 0.32 + k * 0.05, -F / 2 + 0.45 + (k - 1) * 0.14, "trunk");
    ll.rotation.y = (k - 1) * 0.4;
  }
  // embers under the fire (the page adds the particle fire, at HEARTH_FIRE)
  add(new THREE.CircleGeometry(0.4, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff5a1a" }), 2.2, 0.26, -F / 2 + 0.5);
  const ceiling = new THREE.PointLight("#ffe6c4", 2.5, 12, 1.8);
  ceiling.position.set(-1.5, 2.6, 0.5);
  g.add(ceiling);
  // table and benches (with what stands on them), lowered afterwards to the height of the body
  const tableFrom = g.children.length;
  add(new THREE.BoxGeometry(2.2, 0.1, 1.0), wood, -1.3, 0.78, 0.2, "wood");
  for (const [px, pz] of [[-2.25, -0.2], [-0.35, -0.2], [-2.25, 0.6], [-0.35, 0.6]]) add(new THREE.BoxGeometry(0.1, 0.78, 0.1), dark, px!, 0.39, pz!, "wood");
  for (const bz of [-0.55, 0.95]) add(new THREE.BoxGeometry(2.0, 0.08, 0.32), wood, -1.3, 0.45, bz, "wood");
  // an open book on the table: leather cover, two curved pages with lines of handwriting
  {
    const cover = add(new THREE.BoxGeometry(0.46, 0.025, 0.32), new THREE.MeshStandardMaterial({ color: "#5a2f22", roughness: 0.7 }), -1.1, 0.842, 0.2);
    cover.rotation.y = 0.18;
    const pageMat = new THREE.MeshStandardMaterial({ map: handwritingTexture(), color: "#e2d6bb", roughness: 1 });
    for (const side of [-1, 1]) {
      // a page bends up from the spine and flattens towards its edge
      const pg = new THREE.PlaneGeometry(0.21, 0.29, 10, 1).rotateX(-Math.PI / 2);
      const pos = pg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 0.105; pos.setY(i, Math.sin((x / 0.21) * Math.PI * 0.5 + 0.35) * 0.022 * (1 - x / 0.26)); }
      pg.computeVertexNormals();
      pg.translate(0.105, 0, 0);
      const page = new THREE.Mesh(pg, pageMat);
      page.scale.x = side;
      page.position.set(-1.1 + side * 0.003, 0.857, 0.2);
      page.rotation.y = 0.18;
      page.receiveShadow = true;
      g.add(page);
    }
  }
  const candle = new THREE.Group();
  const candleFrom = g.children.length;
  // a candle in a clay dish: wax with drips, a wick and a flickering flame
  {
    const cx = -1.8, cz = 0.32, top = 0.83 + 0.2;
    add(new THREE.CylinderGeometry(0.09, 0.07, 0.025, 20), new THREE.MeshStandardMaterial({ color: "#8a4d33", roughness: 0.85 }), cx, 0.842, cz);
    const wax = new THREE.MeshStandardMaterial({ color: "#efe3c8", roughness: 0.55 });
    add(new THREE.CylinderGeometry(0.035, 0.038, 0.18, 16), wax, cx, 0.945, cz);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + 0.4;
      const drip = add(new THREE.CapsuleGeometry(0.009, 0.04 + (k % 2) * 0.03, 3, 6), wax, cx + Math.cos(a) * 0.036, 0.99 - (k % 2) * 0.02, cz + Math.sin(a) * 0.036);
      drip.castShadow = false;
    }
    add(new THREE.CylinderGeometry(0.003, 0.003, 0.046, 4), new THREE.MeshBasicMaterial({ color: "#1a120c" }), cx, top + 0.024, cz);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8).scale(1, 2.6, 1), new THREE.MeshBasicMaterial({ color: "#ffd27a" }));
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6).scale(1, 2.2, 1), new THREE.MeshBasicMaterial({ color: "#fff6dc" }));
    flame.position.set(cx, top + 0.075, cz);
    flame.add(core);
    core.position.y = -0.006;
    const glow = new THREE.PointLight("#ffb860", 0.9, 3.5, 2);
    glow.position.set(cx, top + 0.1, cz);
    flame.onBeforeRender = () => {
      const t = performance.now() / 1000;
      const k = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29 + 1) * 0.05;
      flame.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
      flame.rotation.z = Math.sin(t * 7) * 0.08;
      glow.intensity = 0.8 * k;
    };
    g.add(flame, glow);
    candle.add(...g.children.slice(candleFrom));
    g.add(candle);
  }
  {
    const low = new THREE.Group();
    low.scale.y = 0.8;
    for (const m of g.children.slice(tableFrom)) low.add(m);
    g.add(low);
  }
  // bookshelves
  for (let k = 0; k < 3; k++) {
    add(new THREE.BoxGeometry(1.8, 0.06, 0.32), wood, -2.6, 0.9 + k * 0.6, -F / 2 + 0.2, "wood");
    // old leather-bound books: muted colours, different sizes, banded spines; some leaning, a small pile lying flat
    let bx = -3.42;
    for (let b = 0; b < 11 && bx < -1.85; b++) {
      const n = b * 37 + k * 11;
      const alt = 0.24 + (n % 7) * 0.022, thick = 0.05 + (n % 4) * 0.018, deep = 0.18 + (n % 3) * 0.03;
      const lean = n % 5 === 0 ? 0.22 : 0;
      const book = add(new THREE.BoxGeometry(thick, alt, deep), BOOK_MATS[n % BOOK_MATS.length]!, bx + thick / 2 + (lean ? alt * 0.1 : 0), 0.93 + k * 0.6 + alt / 2 * Math.cos(lean), -F / 2 + 0.2);
      book.rotation.z = -lean;
      bx += thick + 0.006 + (lean ? alt * 0.2 : 0);
    }
    if (k === 1) for (let p = 0; p < 3; p++) {
      const pile = add(new THREE.BoxGeometry(0.26 - p * 0.02, 0.045, 0.19), BOOK_MATS[(p + 2) % BOOK_MATS.length]!, -1.98, 0.93 + 0.6 + 0.023 + p * 0.046, -F / 2 + 0.2);
      pile.rotation.y = (p - 1) * 0.12;
    }
  }
  // The bed is installed with the other furnishings once wood has loaded.
  // a chest at the foot of the bed
  add(new THREE.BoxGeometry(0.9, 0.4, 0.5), wood, 3.9, 0.2, 2.97, "wood");
  add(new THREE.BoxGeometry(0.94, 0.07, 0.54), dark, 3.9, 0.435, 2.97, "wood");
  for (const sx of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.05, 0.42, 0.52), dark, 3.9 + sx, 0.21, 2.97, "wood");
  // firewood stacked beside the fireplace
  for (let row = 0; row < 4; row++) for (let k = 0; k < 5 - (row % 2); k++) {
    const log = add(new THREE.CylinderGeometry(0.065, 0.07, 0.5, 8).rotateX(Math.PI / 2), row % 2 ? wood : dark, 0.26 + k * 0.145 + (row % 2) * 0.07, 0.07 + row * 0.125, -F / 2 + 0.28, "trunk");
    log.rotation.z = (k * 7 + row * 3) % 5 * 0.3;
  }
  // a wardrobe against the right wall
  add(new THREE.BoxGeometry(0.55, 1.9, 1.2), dark, A / 2 - 0.275, 0.95, -1.9, "wood");
  for (const dz of [-0.29, 0.29]) add(new THREE.BoxGeometry(0.04, 1.6, 0.52), wood, A / 2 - 0.565, 0.98, -1.9 + dz, "wood");
  for (const dz of [-0.05, 0.05]) add(new THREE.SphereGeometry(0.025, 10, 8), stone, A / 2 - 0.6, 1.0, -1.9 + dz);
  add(new THREE.BoxGeometry(0.62, 0.07, 1.28), wood, A / 2 - 0.3, 1.93, -1.9, "wood");
  // a bench under the window
  add(new THREE.BoxGeometry(0.36, 0.07, 1.8), wood, -A / 2 + 0.2, 0.36, -0.8, "wood");
  for (const dz of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.3, 0.33, 0.07), dark, -A / 2 + 0.2, 0.165, -0.8 + dz, "wood");
  // a low cupboard by the door, with clay jugs on top
  add(new THREE.BoxGeometry(1.4, 0.8, 0.42), dark, -3.2, 0.4, F / 2 - 0.22, "wood");
  add(new THREE.BoxGeometry(1.48, 0.06, 0.48), wood, -3.2, 0.83, F / 2 - 0.24, "wood");
  for (const dx of [-0.34, 0.34]) add(new THREE.BoxGeometry(0.6, 0.62, 0.03), wood, -3.2 + dx, 0.4, F / 2 - 0.445, "wood");
  {
    const clay = new THREE.MeshStandardMaterial({ color: "#9a5a3c", roughness: 0.85 });
    const profile = [[0.001, 0], [0.07, 0], [0.11, 0.08], [0.115, 0.16], [0.08, 0.24], [0.045, 0.28], [0.06, 0.32]].map(([r, y]) => new THREE.Vector2(r!, y!));
    for (const [jx, k] of [[-3.65, 1], [-3.3, 0.75], [-2.8, 1.15]] as const) {
      const jug = add(new THREE.LatheGeometry(profile, 18), clay, jx, 0.86, F / 2 - 0.24);
      jug.scale.set(k / S, k, k / S); // round and upright in the stretched room
    }
  }
  // a wool rug and two stools in front of the fire
  add(new THREE.BoxGeometry(2.0, 0.02, 1.3), new THREE.MeshStandardMaterial({ map: woolCheckTexture(), color: "#b9a58a", roughness: 1 }), 2.2, 0.012, -1.35);
  for (const [sx, sz] of [[1.25, -1.55], [3.1, -1.25]] as const) {
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18), wood, sx, 0.34, sz, "wood");
    for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.025, 0.03, 0.32, 6), dark, sx + Math.cos(k * 2.1) * 0.13, 0.16, sz + Math.sin(k * 2.1) * 0.13, "wood");
  }
  const at = (x0: number, x1: number, z0: number, z1: number): Box => [INTERIOR.x + x0 * S, INTERIOR.x + x1 * S, INTERIOR.z + z0 * S, INTERIOR.z + z1 * S];
  const boxes: Box[] = [
    at(-2.4, -0.2, -0.71, 1.11), // table and its two benches
    at(1.07, 3.33, -F / 2, -F / 2 + 1.0), // fireplace
    at(-3.5, -1.7, -F / 2, -F / 2 + 0.36), // bookshelves
    at(A / 2 - 1.31, A / 2, 0.6, 2.6), // bed
    at(3.43, 4.37, 2.7, 3.24), // chest
    at(0.18, 0.92, -F / 2, -F / 2 + 0.55), // firewood
    at(A / 2 - 0.6, A / 2, -2.52, -1.28), // wardrobe
    at(-A / 2, -A / 2 + 0.38, -1.7, 0.1), // bench under the window
    at(-3.94, -2.46, F / 2 - 0.48, F / 2), // cupboard
    at(1.05, 1.45, -1.75, -1.35), at(2.9, 3.3, -1.45, -1.05), // stools
  ];
  return { group: g, solids: [] as [number, number, number][], boxes, furnish: soundBench(g, S, candle) };
}
