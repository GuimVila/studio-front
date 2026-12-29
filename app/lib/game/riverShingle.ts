import * as THREE from "three";
import { boundScenery } from "./frameScenery";
import { detailOf } from "./modelDetail";
import { groundLook } from "./groundLook";
import { spatialIndex } from "./spatial";

// The stone scan supplies its own grain, surface normals and roughness.
// Reuse that grain to break up damp edges and snow on upward-facing ledges.
export function stoneWeather(material: THREE.Material) {
  const prepare = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.uniforms.uStoneRain = groundLook.rain;
    shader.uniforms.uStoneSnow = groundLook.snowCover;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vStone;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vStone = vec2(position.y, normal.y);
        #ifdef USE_INSTANCING
          vStone.x *= length(instanceMatrix[1].xyz);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uStoneRain, uStoneSnow; varying vec2 vStone;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float grain = clamp(diffuseColor.g * 2.8, 0., 1.);
        float base = 1. - smoothstep(.015, .27, vStone.x + .086 * grain);
        float wet = max(.43 * base, uStoneRain * (.94 - .26 * grain));
        #ifdef USE_INSTANCING_COLOR
          wet = max(wet, .77 * base);
        #endif
        float ice = smoothstep(.28, .76, vStone.y + .21 * grain) * uStoneSnow;
        diffuseColor.rgb *= (1. - .27 * wet) * (1. - .23 * base);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .83, .87), ice);
        roughnessFactor = mix(max(.21, roughnessFactor - .32 * wet), .94, ice);`);
  };
  material.customProgramCacheKey = () => key + "-weathered-stone";
}

type Course = { points: THREE.Vector2[]; alt: number[]; halfWidth: (i: number) => number };
type Scan = { im: THREE.InstancedMesh; size: number };
type Bar = { x:number; z:number; dx:number; dz:number; y:number; slope:number; width:number; seed:number };

// Bars favour the inside of a bend. Their seeds and positions are separate
// from harvestable rocks, collision volumes, villages and saved games.
export function shingleSites(courses: Course[]) {
  const sites: Bar[] = [];
  let seed = 4318;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (const { points, alt, halfWidth } of courses) {
    let next = 9;
    for (let i=1; i<points.length-1; i++) {
      const a=points[i-1]!, b=points[i]!, c=points[i+1]!;
      next -= b.distanceTo(a);
      if (next > 0) continue;
      const run = a.distanceTo(c);
      if (run < .1 || Math.abs(alt[i-1]! - alt[i+1]!) > run * .21) continue;
      next = 8 + random()*12;
      const turn = (b.x-a.x)*(c.y-b.y) - (b.y-a.y)*(c.x-b.x);
      const side = Math.abs(turn) > .08 ? Math.sign(turn) : random() < .5 ? 1 : -1;
      sites.push({x:b.x, z:b.y, dx:(c.x-a.x)/run, dz:(c.y-a.y)/run,
        slope:(alt[i+1]!-alt[i-1]!)/run, y:alt[i]!-.4, width:side*halfWidth(i), seed});
    }
  }
  return sites;
}

export function riverShingle(group: THREE.Group, rocks: Scan[], streams: Course[],
  ground: (x:number,z:number)=>number, occupied: (x:number,z:number)=>boolean) {
  const bins = rocks.flatMap(({im, size}) => {
    const geo = detailOf(im)?.smallest;
    if (!geo?.index || geo.index.count > 960) return [];
    const stones = new THREE.InstancedMesh(geo, im.material, 128);
    stones.name = "River shingle";
    // Precompile the tinted variant even when starting far from water.
    stones.setColorAt(0, new THREE.Color());
    stones.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    stones.count = 0;
    stones.receiveShadow = true;
    boundScenery(stones);
    return [{ stones, size }];
  }).slice(0, 3);
  if (!bins.length) return () => {};
  for (const bin of bins) group.add(bin.stones);
  const sites = shingleSites(streams);
  const grid = spatialIndex(sites.length, i=>sites[i]!.x, i=>sites[i]!.z);
  const transform = new THREE.Object3D(), tint = new THREE.Color();
  const local: number[] = [];
  return (x: number, z: number) => {
    for (const { stones } of bins) stones.count = 0;
    local.length = 0;
    const distance = (i:number) => (sites[i]!.x-x)**2 + (sites[i]!.z-z)**2;
    grid.near(x,z,66, i => { if (distance(i)<66**2) local.push(i); });
    local.sort((a,b)=>distance(a)-distance(b));
    for (const i of local) {
      const site = sites[i]!;
      let seed = site.seed;
      const random = () => ((seed = (Math.imul(seed, 22695477) + 1) >>> 0) / 4294967296);
      // Use the rendered shore, which may deviate from the analytical
      // channel at bends. Find where the two-metre terrain grid meets water.
      const side = Math.sign(site.width);
      let inner = Math.max(.25, Math.abs(site.width) - 1.6), outer = Math.abs(site.width) + 1.4;
      for (let k=0; k<5; k++) {
        const d = .5*(inner+outer);
        if (ground(site.x-site.dz*side*d, site.z+site.dx*side*d) < site.y) inner = d;
        else outer = d;
      }
      const total = 15 + Math.floor(random()*17);
      for (let k=0; k<total; k++) {
        const along = (random()-.5)*5.6;
        const width = side * (outer + (random()-.31)*1.06);
        const px=site.x+site.dx*along-site.dz*width, pz=site.z+site.dz*along+site.dx*width;
        const { stones, size } = bins[Math.floor(random()*bins.length)]!;
        const r = .071 + .24 * random()**2 * (1 - .21 * Math.abs(along));
        const turn = random()*Math.PI, height = .54 + .31*random(), shade = .61 + .59*random();
        if (stones.count === stones.instanceMatrix.count) continue;
        const y = ground(px,pz), high = y - site.y - site.slope * along;
        if (high < -.18 || high > .57 || occupied(px,pz)) continue;
        const scale = 2*r/size;
        transform.position.set(px, y - .23*r, pz);
        transform.rotation.y = turn;
        transform.scale.set(scale, scale*height, scale*.82);
        transform.updateMatrix();
        stones.setMatrixAt(stones.count, transform.matrix);
        stones.setColorAt(stones.count++, tint.setRGB(.86*shade, .93*shade, shade));
      }
    }
    for (const { stones } of bins) {
      stones.instanceMatrix.needsUpdate = true;
      if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    }
  };
}
