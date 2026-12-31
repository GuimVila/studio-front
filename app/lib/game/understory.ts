import * as THREE from "three";
import { fadePlantEdge } from "./plantLight";
import { meadowClump } from "./meadowClump";
import { distantMeadow, PLANT_BLEND, plantCoverageGLSL, SAGE, STRAW, HEATHER, BROOM, HERB, GRASS, OATS, THICKET, STAND_CAPACITY, STAND_EDGE } from "./meadowDistance";
import { boundScenery } from "./frameScenery";
import { landscapeLights, landscapeShadows } from "./surfaceLight";
import { fixedDielectric } from "./surfacePbr";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { placeById } from "~/composables/game/useWorldData";
import { herbs } from "./herbs";
import { heathShrub } from "./heath";
import { groundLook } from "./groundLook";
import { cleared, plants, plantWindow, heathEdges, type Plant, type Clearing } from "./plantPatches";
import {
  builtNear,
  pathDistance,
  riverDistance,
  surfaceHeight, steepFace,
  waterSurfaceAt,
  woodedAt,
  type Station,
} from "./world3d";

const terrain = { builtNear: (x: number, z: number) => builtNear(x,z) || steepFace(x,z), pathDistance, riverDistance, surfaceHeight, waterSurfaceAt, woodedAt };
const up = new THREE.Vector3(0, 1, 0);
const capacity = 84;
const DETAIL=STAND_EDGE, MID=46;

// Keep the stems rooted. The canopy bends coherently in a gust, while
// smaller blade movements and the amount of translucency vary by plant.
// gust is bounded by 1.5, stem by 1. Account for the additional
// 0.019 flutter in both axes of the vertex shader below.
function boundFoliage(mesh: THREE.InstancedMesh, height: number) {
  boundScenery(mesh, .143 * Math.abs(height), .087 * Math.abs(height));
}

function foliage(m: THREE.MeshStandardMaterial, height: number, clock: THREE.IUniform<number>, view: THREE.Vector3) {
  m.alphaToCoverage = true;
  m.alphaTest = 0.28;
  m.normalScale.set(0.66, 0.66);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock;
    shader.uniforms.uPlantBand = { value: view };
    shader.uniforms.plantHeight = { value: height };
    shader.uniforms.snowField = groundLook.snowCover;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      varying float stem, plantCoverage;
      uniform float windTime,plantHeight;
      ${plantCoverageGLSL}
      uniform vec3 uPlantBand;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      // Every vertex of the plant shares one root and therefore one
      // coverage. Clip the entire instance before wind and lighting.
      vec2 p = instanceMatrix[3].xz;
      float gap = uPlantBand.z - distance(p, uPlantBand.xy);
      if (gap <= .85) {
        gl_Position = vec4(2.,2.,2.,1.);
        return;
      }
      stem = clamp(position.y/plantHeight,0.,1.);
      float gust = sin(dot(p,vec2(.52,.3))-windTime*1.73)+.5*sin(p.x*1.8+windTime*3.1);
      transformed.xz += plantHeight*stem*stem*(vec2(.082,.045)*gust+.019*sin(40.*position.xz+windTime*5.));
      plantCoverage = nearPlant(uPlantBand.z, gap);
    `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
       if (plantCoverage<1. && plantCoverage<=1.-fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;`)
      .replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
      .replace(
        "#include <common>",
        `#include <common>
      varying float stem, plantCoverage;
      uniform float snowField;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      diffuseColor.rgb *= mix(.42,1.14,smoothstep(.01,.78,stem));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.78,.83,.88),snowField*smoothstep(.28,.92,stem));
    `,
      )
      .replace(
        "#include <opaque_fragment>",
        `
      #if NUM_DIR_LIGHTS > 0
        float through = max(dot(-normalize(vViewPosition),directionalLights[0].direction),0.);
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * (.041+.23*through*through)*stem;
      #endif
      #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "valley-herbs-clip";
}

export function understory(parent: THREE.Group, season: Station) {
  const nearbyPlants = plantWindow(terrain, season === "winter");
  const batches = new Map<Plant, THREE.InstancedMesh[]>(),
    loader = new GLTFLoader();
  // Positions stay anchored to the terrain. The draw band is evaluated
  // every frame even while reusing the same set of instance matrices.
  const bands = new Map<THREE.InstancedMesh, THREE.Vector3>();
  const profiles = new Map<THREE.InstancedMesh, THREE.Vector3>();
  function bend(mesh: THREE.InstancedMesh, height: number) {
    const view = new THREE.Vector3();
    bands.set(mesh,view);
    // Keep the model's dimensions, including individual GLB variants.
    // The ink spans about 85% of the crossed card, measured from its root.
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box=mesh.geometry.boundingBox!;
    const size=box.getSize(new THREE.Vector3());
    profiles.set(mesh, size.set(size.x/.85,box.max.y/.9,size.z/.85));
    foliage(mesh.material as THREE.MeshStandardMaterial,height,clock,view);
    fixedDielectric(mesh.material as THREE.MeshStandardMaterial);
    boundFoliage(mesh,height);
  }
  const clock = { value: 0 },
    started = new Set<Plant>();
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    tilt = new THREE.Quaternion(),
    position = new THREE.Vector3(),
    scale = new THREE.Vector3(),
    color = new THREE.Color();
  let radius = 0,
    lastX = Infinity,
    lastZ = Infinity,
    boxes: Clearing[] = [],
    disposed = false;
  const [ox, oz] = placeById["fonaments/0"]!.pos;
  const border = [
    [-6.4, 6.17, 1.08],
    [-5.92, 6.64, 0.85],
    [-5.34, 6.94, 0.76],
    [-5.64, 7.44, 0.55],
    [-3.35, 7, 0.55],
    [-2.47, 7.6, 0.64],
    [-2.7, 7.38, 0.83],
    [-3.14, 8.52, 0.62],
    [5.82, 6.71, 0.69],
    [6.68, 7.12, 0.84],
    [7.24, 6.98, 1.05],
    [7.8, 6.26, 0.94],
    [5.52, 8.3, 0.83],
    [6.1, 8.61, 0.62],
    [6.36, 8.23, 0.57],
    [-4.3, 11.7, 1.12],
    [-4.82, 11.85, 0.78],
    [-4.1, 12.25, 0.84],
    [-3.61, 11.43, 0.93],
    [8.05, 11.16, 1.02],
    [8.65, 11.6, 0.78],
    [8.11, 12.21, 0.68],
  ] as const;
  function floralBatch(geometry: THREE.BufferGeometry, name: string, height: number, count: number) {
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82 }),
      count,
    );
    bend(mesh,height);
    mesh.name = "Valley " + name;
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    return mesh;
  }
  const flowers = [true, false].map(tall => floralBatch(
    herbs(tall, season === "winter" || season === "autumn"), tall ? "sage" : "herbs", tall ? .72 : .49, 160));
  const heathCapacity = 208;
  const heath = {
    heather: floralBatch(heathShrub("heather", season), "heather", .54, heathCapacity),
    broom: floralBatch(heathShrub("broom", season), "broom", .72, heathCapacity),
  };
  const floral = [...flowers, heath.heather, heath.broom];
  // Far meadow stands use their own seed field. Give them the same roots
  // at eye level, without displacing any naturally scattered flowers.
  const dry = season === "winter" || season === "autumn";
  const stands = new Map<number, THREE.InstancedMesh>();
  function standBatch(kind: number, name: string, geo: THREE.BufferGeometry, height: number) {
    stands.set(kind, floralBatch(geo, "stand " + name, height, STAND_CAPACITY));
  }
  standBatch(HEATHER, "heather", heath.heather.geometry, .54);
  standBatch(BROOM, "broom", heath.broom.geometry, .72);
  standBatch(GRASS, "grass", meadowClump("grass", dry), 1);
  standBatch(OATS, "oats", meadowClump("oats", dry), 1);
  standBatch(THICKET, "thicket", meadowClump("thicket", dry), 1);
  const distant = distantMeadow(parent, [
    flowers[0]!.geometry, flowers[1]!.geometry, heath.heather.geometry, heath.broom.geometry,
    stands.get(THICKET)!.geometry, stands.get(GRASS)!.geometry,
    stands.get(OATS)!.geometry, stands.get(THICKET)!.geometry,
  ], terrain);
  function addFlower(x: number, y: number, z: number, size: number, index: number) {
    const flower = flowers[index % 2]!;
    if (flower.count >= flower.instanceMatrix.count) {
      const band = bands.get(flower)!;
      band.z = Math.min(band.z, Math.hypot(x-lastX,z-lastZ));
      return;
    }
    flower.setMatrixAt(
      flower.count++,
      matrix.compose(position.set(x, y, z), rotation.setFromAxisAngle(up, index * 2.39), scale.setScalar(size)),
    );
  }
  async function load(kind: Plant) {
    if (started.has(kind)) return;
    started.add(kind);
    const source = await loader.loadAsync("/game/models/valley/" + kind + ".glb");
    const meshes: THREE.InstancedMesh[] = [];
    const log = kind === "dead_tree_trunk";
    source.scene.traverse((o) => {
      const part = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!part.isMesh) return;
      const mat = part.material.clone(),
        geo = part.geometry;
      geo.computeBoundingBox();
      if (log) fixedDielectric(mat);
      if (mat.map) mat.map.anisotropy = 4;
      const mesh = new THREE.InstancedMesh(geo, mat, log ? 8 : capacity);
      // Three allocates this lazily. The first sprout must use the same
      // shader variant as the empty batch prepared while the GLB loads.
      mesh.setColorAt(0, color);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      if (log) {
        boundScenery(mesh);
        const band=new THREE.Vector3();
        bands.set(mesh,band);
        fadePlantEdge(mat,band);
      }
      else bend(mesh, geo.boundingBox!.max.y);
      mesh.name = "Valley " + part.name;
      mesh.count = 0;
      mesh.castShadow = log;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.userData.noAO = !log;
      meshes.push(mesh);
    });
    if (disposed) {
      free(meshes);
      return;
    }
    batches.set(kind, meshes);
    parent.add(...meshes);
    lastX = Infinity;
  }
  function density(_quality: number) {
    // Slider changes may thin individual blades, never remove whole plant
    // species or shift the hand-off ring in front of a moving player.
    if (radius) return;
    radius=DETAIL;
    lastX=Infinity;
    for (const k of plants)
      void load(k).catch(() => {
        /* Procedural vegetation remains available. */
      });
  }
  function clear(next: Clearing[]) {
    if (boxes.length === next.length && boxes.every((b, i) => b.every((v, j) => v === next[i]![j]))) return;
    lastX = Infinity;
    boxes = next;
  }
  function update(x: number, z: number, t: number) {
    clock.value = t;
    distant.center.set(x,z);
    for (const view of bands.values()) { view.x = x; view.y = z; }
    if (Math.hypot(x - lastX, z - lastZ) < .75) return;
    lastX = x;
    lastZ = z;
    const close = distant.begin(x,z,boxes);
    if (close) {
      for (const mesh of stands.values()) mesh.count = 0;
      for (const p of close) {
        const mesh = stands.get(p.kind)!;
        const height = p.kind === HEATHER ? .54 : p.kind === BROOM ? .72 : 1;
        const width = p.kind === HEATHER ? p.w * 1.18 : p.w;
        mesh.setMatrixAt(mesh.count++, matrix.compose(position.set(p.x, p.y - .012, p.z),
          rotation.setFromAxisAngle(up, -p.turn), scale.set(width, p.h / height, width)));
      }
      for (const mesh of stands.values()) if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    }
    for (const view of bands.values()) view.z = radius;
    for (const meshes of batches.values()) for (const m of meshes) m.count = 0;
    for (const mesh of floral) mesh.count = 0;
    for (const [index, [a, b, k]] of border.entries()) {
      const px = ox + a,
        pz = oz + b,
        dist = Math.hypot(px - x, pz - z);
      if(dist>=MID || cleared(px,pz,boxes,.63)) continue;
      const py=surfaceHeight(px,pz);
      if(dist<=radius) addFlower(px,py,pz,k,index);
    }
    const patch = nearbyPlants(x,z,MID,boxes);
    const edges = heathEdges(patch,radius,heathCapacity);
    bands.get(heath.heather)!.z = Math.min(edges.heather,radius);
    bands.get(heath.broom)!.z = Math.min(edges.broom,radius);
    for (const p of patch) {
      if(p.distance>=radius) break;
      if (p.heath) {
        const mesh = heath[p.heath];
        if (mesh.count === mesh.instanceMatrix.count) continue;
        const s = p.scale;
        mesh.setMatrixAt(mesh.count++, matrix.compose(position.set(p.x, p.y - .024, p.z),
          rotation.setFromAxisAngle(up, p.turn), scale.set(s, s * (.73 + p.tint * .45), s * (.73 + p.variant * .43))));
        continue;
      }
      const s=p.scale;
      // Procedural flowers must be independent of the timing of the scanned shrub download.
      if (p.kind==="shrub_03" && p.tint<.48 && woodedAt(p.x,p.z)<.33) {
        addFlower(p.x,p.y,p.z,s*.71,Math.floor(p.variant*100));
        continue;
      }
      const set = batches.get(p.kind);
      if (!set?.length) continue;
      const mesh = set[Math.floor(p.variant * set.length)]!;
      if (mesh.count >= mesh.instanceMatrix.count) {
        const band = bands.get(mesh);
        if (band) band.z = Math.min(band.z,p.distance);
        continue;
      }
      const log = p.kind === "dead_tree_trunk";
      position.set(p.x, p.y - 0.016, p.z);
      rotation.setFromAxisAngle(up, p.turn);
      if (log) {
        // Fit both ends to the slope. Reject convex ridges that would
        // leave the trunk suspended high above a hollow.
        const dx = Math.cos(p.turn) * p.scale * 1.35,
          dz = -Math.sin(p.turn) * p.scale * 1.35;
        const a = surfaceHeight(p.x + dx, p.z + dz),
          b = surfaceHeight(p.x - dx, p.z - dz);
        if (Math.abs((a + b) * 0.5 - p.y) > 0.13 || Math.abs(a - b) > 1.5) continue;
        rotation.multiply(tilt.setFromAxisAngle(axis, Math.atan2(a - b, 2.7 * p.scale)));
        position.y = (a + b) * 0.25 + p.y * 0.5 - 0.057;
      }
      const idx = mesh.count++;
      mesh.setMatrixAt(idx, matrix.compose(position, rotation, scale.set(s, s * (0.91 + 0.2 * p.tint), s)));
      const winter = season === "winter" || season === "autumn",
        v = p.tint - 0.5;
      color.setRGB(1 + 0.26 * v + (winter ? 0.17 : 0), 1.01 - 0.18 * v, 0.88 - 0.27 * v);
      if (log) color.setScalar(0.93 + p.tint * 0.34);
      mesh.setColorAt(idx, color);
    }
    // The true batch limit is known only after filling all near meshes.
    // Hand off the very same roots in the transition band, even on dense hills.
    function flowerProxy(px:number,py:number,pz:number,k:number,index:number,dist:number){
      const mesh=flowers[index%2]!, edge=bands.get(mesh)!.z;
      if(dist<=edge-PLANT_BLEND-1) return;
      const size=profiles.get(mesh)!;
      distant.put(px,py,pz,-index*2.39,k*Math.max(size.x,size.z),k*size.y,index%2?STRAW:SAGE,edge);
    }
    for(const [index,[a,b,k]] of border.entries()){
      const px=ox+a,pz=oz+b,dist=Math.hypot(px-x,pz-z);
      if(dist<MID && !cleared(px,pz,boxes,.63)) flowerProxy(px,surfaceHeight(px,pz),pz,k,index,dist);
    }
    for(const p of patch){
      if(p.heath){
        const mesh=heath[p.heath], edge=bands.get(mesh)!.z;
        if(p.distance<=edge-PLANT_BLEND-1) continue;
        const size=profiles.get(mesh)!;
        const width=Math.max(size.x,size.z*(.73+p.variant*.43));
        distant.put(p.x,p.y-.024,p.z,-p.turn,p.scale*width,p.scale*(.73+p.tint*.45)*size.y,p.heath==="heather"?HEATHER:BROOM,edge);
      }else if(p.kind==="shrub_03" && p.tint<.48 && woodedAt(p.x,p.z)<.33){
        flowerProxy(p.x,p.y,p.z,p.scale*.71,Math.floor(p.variant*100),p.distance);
      }else if(p.kind!=="dead_tree_trunk"){
        const meshes=batches.get(p.kind);
        const mesh=meshes?.[Math.floor(p.variant*meshes.length)];
        const edge=mesh?bands.get(mesh)!.z:0;
        if(p.distance<=edge-PLANT_BLEND-1) continue;
        const size=mesh && profiles.get(mesh);
        const width=size ? Math.max(size.x,size.z) : .41;
        distant.put(p.x,p.y-.016,p.z,-p.turn,p.scale*width,p.scale*(size?.y??.26)*(.91+.2*p.tint),HERB,edge);
      }
    }
    distant.finish();
    for (const mesh of floral) if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    for (const meshes of batches.values())
      for (const m of meshes)
        if (m.count) {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
  }
  const axis = new THREE.Vector3(0, 0, 1);
  function free(meshes: THREE.InstancedMesh[]) {
    const maps = new Set<THREE.Texture>();
    const geometries = new Set<THREE.BufferGeometry>();
    for (const m of meshes) {
      const mat = m.material as THREE.MeshStandardMaterial;
      for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap, mat.metalnessMap]) if (tex) maps.add(tex);
      m.removeFromParent();
      m.dispose();
      mat.dispose();
      geometries.add(m.geometry);
    }
    for (const tex of maps) tex.dispose();
    for (const geo of geometries) geo.dispose();
  }
  return {
    update,
    clear,
    density,
    dispose() {
      disposed = true;
      distant.dispose();
      free([...floral, ...stands.values()]);
      for (const meshes of batches.values()) free(meshes);
      batches.clear();
    },
  };
}
