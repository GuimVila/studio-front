import { surfaceLights, groundLights, groundMaps, landscapeLights, landscapeShadows } from "./surfaceLight";
import { fixedDielectric, fixedWaterOptics, surfaceRG, waterClock, waterOptics } from "./surfacePbr";
// Realistic style: CC0 textures from Poly Haven (public/game/textures), HDR sky and reflective water.
import { groundLook } from "./groundLook";
export { groundLook };
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

const BASE = "/game/textures/";
type Tex = { color: THREE.Texture; normal: THREE.Texture; arm?: THREE.Texture };

export type Realistic = {
  materials: Record<string, THREE.Material>;
  sky: THREE.Texture;
};

let promise: Promise<Realistic> | null = null;

// Retry only a failed resource. Rebuilding the entire material set on a
// transient error would duplicate all the other requests and GPU uploads.
async function requiredMap<T>(load: () => Promise<T>): Promise<T> {
  try { return await load(); }
  catch {
    await new Promise(resolve => setTimeout(resolve, 350));
    return load();
  }
}

export function loadRealistic(renderer: THREE.WebGLRenderer, highRes = false, report?: (fraction: number) => void): Promise<Realistic> {
  promise ||= (async () => {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_, done, total) => report?.(done / total);
    const tl = new THREE.TextureLoader(manager);
    const image = (path: string) => requiredMap(() => tl.loadAsync(BASE + path));
    const tex = async (name: string, repeat = 1): Promise<Tex> => {
      const [color, normal] = await Promise.all([image(`${name}.jpg`), image(`${name}_normal.jpg`)]);
      color.colorSpace = THREE.SRGBColorSpace;
      for (const t of [color, normal]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repeat, repeat);
        t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      }
      return { color, normal };
    };
    // Pick a single resolution before starting the requests. Small devices never download the HD set.
    const surface = async (name: string): Promise<Tex> => {
      const maps = (hd: boolean) => {
        if (hd) return [`hd/${name}_diff.webp`, `hd/${name}_nor_gl.webp`];
        if (name === "leafy_grass") return ["grass.jpg", "grass_normal.jpg"];
        if (name === "white_plaster_rough_01") return [`${name}_diff.webp`, `${name}_nor_gl.webp`];
        return [`${name}_diff.jpg`, `${name}_nor.jpg`];
      };
      const pair = (hd: boolean) => Promise.all(maps(hd).map(image));
      const [textures, arm] = await Promise.all([
        highRes ? pair(true).catch(() => pair(false)) : pair(false),
        name === "leafy_grass" ? undefined : tl.loadAsync(BASE + name + "_arm.webp").catch(() => undefined),
      ]);
      const color = textures[0]!, normal = textures[1]!;
      color.colorSpace = THREE.SRGBColorSpace;
      // These maps are private to the grass and triplanar shaders. Unlike
      // tangent-space materials, both use XY slopes and only the AO/R channels.
      normal.format = THREE.RGFormat;
      if (arm) arm.format = THREE.RGFormat;
      for (const t of arm ? [...textures, arm] : textures) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }
      return { color, normal, arm };
    };
    const dirt = async (name: string) => {
      const t = await image(name + (highRes ? ".webp" : "_small.webp"));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return t;
    };
    const [grass, leaf, rock, bark, snow, riverbed, hdr, wall, tile, wood, plaster, waterNormal, soil, relief] = await Promise.all([
      surface("leafy_grass"), tex("leafLitter"), tex("rock"), tex("bark", 1), tex("snow"), tex("riverbed"),
      requiredMap(() => new HDRLoader(manager).loadAsync(`${BASE}sky.hdr`)),
      surface("old_stone_wall"), surface("clay_roof_tiles"), surface("weathered_planks"), surface("white_plaster_rough_01"),
      image("water_normal.jpg"), dirt("earth"), dirt("earth_surface"),
    ]);
    soil.colorSpace = THREE.SRGBColorSpace;
    waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping;
    waterNormal.format = THREE.RGFormat;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    // Keep the original HDR as the environment. Three prefilters the
    // same PMREM once per renderer and can regenerate it after a GPU reset.

    // terrain: texture blend based on each vertex's weights
    // Prepare once, even if the shader is compiled for several light setups.
    // On small devices reuse shared RGB normals to avoid extra GPU storage.
    const nLeaf = highRes ? surfaceRG(leaf.normal) : leaf.normal;
    const nRock = highRes ? surfaceRG(rock.normal) : rock.normal;
    const nShore = highRes ? surfaceRG(riverbed.normal) : riverbed.normal;
    const ground = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, vertexColors: false });
    ground.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        tSoil: { value: soil }, tRelief: { value: relief }, uRain: groundLook.rain,
        nGrass: { value: grass.normal }, nLeaf: { value: nLeaf },
        nRock: { value: nRock }, nShore: { value: nShore },
        tGrass: { value: grass.color }, tLeaf: { value: leaf.color }, tRock: { value: rock.color },
        tSnow: { value: snow.color }, tRiverbed: { value: riverbed.color },
        uContact: groundLook.contact, uBeechLitter: groundLook.beechLitter, uSnowCover: groundLook.snowCover,
      });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 weights;\nattribute vec2 weightsB;\nvarying vec4 vWeights;\nvarying float vPath;\nvarying float vBeech;\nvarying vec3 vWorldPos; varying vec3 vFace;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvFace = normal; vWeights = weights;\nvPath = weightsB.x;\nvBeech = weightsB.y;\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <lights_fragment_begin>", groundLights)
        .replace("#include <fog_fragment>", `
#if defined(USE_FOG) && !defined(FOG_EXP2)
  // Valley haze gathers below the ridgeline. Keep the same near and far
  // endpoints and leave the short weather and woodland fog unchanged.
  float mist = smoothstep(fogNear, fogFar, vFogDepth);
  if (fogFar > 380. && vFogDepth > 95.) {
    float altitude = smoothstep(36.,92.,vWorldPos.y);
    float clearAir = smoothstep(380.,860.,fogFar)*smoothstep(95.,240.,vFogDepth);
    mist += mist*(1.-mist)*clearAir*(.38-1.20*altitude);
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mist);
#else
  #include <fog_fragment>
#endif`)
        .replace("#include <lights_fragment_maps>", groundMaps)
        .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
        .replace("#include <common>", `#include <common>
uniform sampler2D nGrass, nLeaf, nRock, nShore;
uniform sampler2D tSoil, tRelief;
uniform float uRain;
uniform sampler2D tGrass, tLeaf, tRock, tSnow, tRiverbed;
uniform vec4 uContact;
uniform vec3 uBeechLitter;
uniform float uSnowCover;
varying vec4 vWeights;
varying float vPath;
varying float vBeech;
varying vec3 vWorldPos; varying vec3 vFace;
// For conditional layers, capture gradients before branching to keep mip and
// anisotropic filtering stable across boundaries. Always-on maps use native gradients.
vec2 gDx, gDy;
vec4 readAt(sampler2D t, vec2 p, float s) { return textureGrad(t, p * s, gDx * s, gDy * s); }
vec3 sampleGrid(sampler2D t, vec2 p, float s) { return mix(readAt(t, p, 0.16 * s).rgb, readAt(t, p, 0.041 * s).rgb, 0.45); }`)
        .replace("#include <map_fragment>", `
vec2 p = vWorldPos.xz;
vec3 faceDx = dFdx(vWorldPos), faceDy = dFdy(vWorldPos);
gDx = faceDx.xz; gDy = faceDy.xz;
float cliff = 1. - smoothstep(.47, .76, abs(vFace.y));
float facingX = 0.;
if (cliff > 0.) {
  vec2 rockSide = vFace.xz * vFace.xz;
  rockSide *= rockSide;
  // Eliminate the vanishing projection continuously at grazing angles.
  facingX = clamp((rockSide.x / max(.0001, rockSide.x + rockSide.y) - .003) / .994, 0., 1.);
}
float wWood = clamp(vWeights.y * 0.9, 0.0, 1.0), wWet = clamp(vWeights.w, 0.0, 1.0), wRock = clamp(vWeights.x, 0.0, 1.0);
// Only perturb the edge of a painted trail. A bright leaf in the meadow
// cannot create a path or force soil lookups when the path mask is zero.
// readAt keeps the pre-branch derivatives at the boundary.
float wPath = 0.;
if (vPath > 0. && cliff < 1.) {
  float edge = readAt(tLeaf,p,.085).r;
  wPath = smoothstep(.04,.94,vPath + (edge-.22)*.42) * (1.-cliff);
}
float wSnow = clamp(vWeights.z * (1.0 - vPath * 0.5), 0.0, 1.0);
wRock = max(wRock, cliff);
float viewDistance2 = dot(vViewPosition,vViewPosition);
float closeDetail = viewDistance2 <= 169. ? 1. : (viewDistance2 >= 1600. ? 0. :
  1. - smoothstep(13.,40.,sqrt(viewDistance2)));
bool hiddenByFog = false;
#if defined(USE_FOG) && !defined(FOG_EXP2)
  hiddenByFog = vFogDepth >= fogFar;
#endif
// Leave these samples on the native derivative path. Their fine grain
// affects both distant path edges and the colour that shows through water.
float grain = texture2D(tLeaf, p * .61).g;
float macro = texture2D(tRock, p * .011).r * 0.6 + texture2D(tLeaf, p * .047).g * 0.4;
// Broken outcrops on wind-scoured faces. Reuse the two scales already
// sampled above and retain full cover on the flatter walking surfaces.
if (wSnow > 0. && vFace.y < .91) {
  float drift = (macro-.18)*.59+(grain-.19)*.26;
  wSnow *= .13+.87*smoothstep(.57,.87,vFace.y+drift);
}
// The packed surface stores normal XY, roughness and height. Offset the
// colour lookup along the viewing ray close to the camera. The moisture
// mask follows hollows in the scan, so raised gravel stays matte in rain.
vec3 dirt = vec3(0.);
float tread = 0., wetFilm = 0.;
vec4 relief = vec4(.5,.5,.92,.4);
if (wPath > 0.0 && !hiddenByFog) {
  vec2 bed = p + .08 * sin(p.yx * .88);
  relief = readAt(tRelief,bed,.35);
  float pebbles = smoothstep(.34,.62,relief.a);
  tread = smoothstep(.014,.83,wPath+.25*(grain-.28)+(pebbles-.42)*.27);
  // Grain and pebble offsets can lift tread even as the mask approaches
  // zero. Fade the final weight so colour, roughness and moisture agree.
  tread *= smoothstep(0.,.04,vPath);
  wetFilm = uRain * (1.-smoothstep(.26,.55,relief.a)) * tread;
  if (tread > 0. && wSnow < 1.) {
    if (closeDetail > 0.) {
      // Cancel the common reciprocal length in the projected slope.
      vec3 eye = vViewPosition * mat3(viewMatrix);
      bed -= (relief.a - .44) * .028 * closeDetail * eye.xz / max(.43 * sqrt(viewDistance2),eye.y);
    }
    dirt = readAt(tSoil,bed,.35).rgb;
    dirt *= vec3(1.09,1.,.86) * (.79 + .43*macro + .21*pebbles);
  }
}
// Opaque paths replace the layers below them entirely. Only transitions
// need both sets of maps. readAt uses the derivatives taken before branching.
vec3 c = dirt;
float faceRelief = 0.;
// Retain the depth and the fog silhouette of distant mountains. All
// derivative-dependent lighting still runs on both sides of the boundary.
if (tread < 1. && wSnow < 1. && !hiddenByFog) {
  if (wRock < 1. && wWet < 1.) {
    c = sampleGrid(tGrass, p, 1.0);
    if (closeDetail > 0.) c = mix(c, readAt(tGrass, p, 0.32).rgb, closeDetail * 0.78);
    c *= vec3(0.82, 0.98, 0.8);
    // a meadow is not one colour: under the blades there is dark thatch and damp earth, in big uneven patches, so the gaps
    // between blades read as shade instead of as bare pale ground
    c *= mix(vec3(0.5, 0.6, 0.36), vec3(0.86, 0.95, 0.7), smoothstep(0.25, 0.7, macro));
    if (wWood > 0.0) c = mix(c, sampleGrid(tLeaf, p, 1.0) * vec3(0.66, 0.6, 0.5), wWood);
    // Cool moss, tawny grass and mulch stay in separate patches instead of averaging to beige.
    // The grass channel is nonnegative. Once the macro term reaches
    // the upper edge the result is 1 for every texel and every mip.
    float humidity = 1.;
    if (macro*.73 < .35) humidity = smoothstep(.075,.35,macro*.73+readAt(tGrass,p,.062).g*.36);
    c *= mix(vec3(.86,.61,.41),vec3(.69,1.03,.59),humidity);
    c *= 0.77 + 0.73 * grain;
  }
  if (wWet > 0.0 && wRock < 1.) c = mix(c, sampleGrid(tRiverbed, p, 1.0) * vec3(0.6, 0.56, 0.48), wWet); // wet stones and mud by the water
  if (wRock > 0.0 && cliff < 1.) c = mix(c, sampleGrid(tRock, p, 0.7), wRock);
  // under the beeches: their own fallen leaves, in drifts (thicker here, thinner there)
  if (vBeech > 0.0 && cliff < 1.) {
    float drift = 0.72 + 0.28 * smoothstep(0.3, 0.7, readAt(tLeaf, p, 0.035).r);
    c = mix(c, sampleGrid(tLeaf, p, 1.4) * uBeechLitter * (0.75 + 0.5 * grain), clamp(vBeech * drift, 0.0, 0.94));
  }
  c = mix(c, dirt, tread);
  // Project stone across the face and up its height. Both axes have
  // explicit gradients even where the flat ground skips these samples.
  if (cliff > 0.) {
    // A broad tilted bedding plane cuts across the two projections.
    // Keep detail in the joints from the scan instead of repeating a
    // four-metre square along the full height of the escarpment.
    vec3 uvw = vWorldPos * .079;
    // A single oblique sample collapses to a line where a buttress
    // faces along its axis. Dip each projection in its own plane.
    mat2 dip = mat2(.174, -.083, .027, .294);
    vec3 ledge = vec3(0.), grainSide = vec3(0.);
    if (facingX < 1.) {
      ledge = textureGrad(tRock, uvw.xy, faceDx.xy*.079, faceDy.xy*.079).rgb;
      grainSide = textureGrad(tRock, dip*vWorldPos.xy, dip*faceDx.xy, dip*faceDy.xy).rgb;
    }
    if (facingX > 0.) {
      ledge = mix(ledge, textureGrad(tRock, uvw.zy, faceDx.zy*.079, faceDy.zy*.079).rgb, facingX);
      grainSide = mix(grainSide, textureGrad(tRock, dip*vWorldPos.zy, dip*faceDx.zy, dip*faceDy.zy).rgb, facingX);
    }
    float seam = min(ledge.g*1.14,grainSide.g);
    float cavities = smoothstep(.024,.155,seam);
    float layer = smoothstep(.058,.235,grainSide.g);
    float stain = wWet * (1.-.56*cavities);
    float moss = smoothstep(.098,.26,macro) * (1.-cavities) * (.44 + .55*wWet);
    vec3 stone = mix(ledge, grainSide, .31);
    vec3 mineral = mix(vec3(.48,.59,.65),vec3(.90,.92,.89),layer);
    mineral = mix(mineral, vec3(.32,.54,.22), moss);
    mineral *= (.54+.61*cavities) * (1.-.46*stain);
    c = mix(c, stone*mineral, cliff);
    wetFilm = max(wetFilm, cliff*stain*.64);
    faceRelief = cliff * (1.-smoothstep(2304.,14400.,viewDistance2));
  }
  // The rock scan is pale at distance. Keep darker slate on the flanks
  // and a warmer edge on the shelves, using the existing slope and grain.
  if (vWorldPos.y > 44. && wRock > 0.) {
    float highRock = smoothstep(44.,80.,vWorldPos.y)*wRock*(1.-tread);
    float shelf = smoothstep(.67,1.08,vFace.y-.29*vFace.x+.38*(macro-.19));
    c *= mix(vec3(1.),mix(vec3(.29,.39,.51),vec3(.84,.80,.74),shelf),highRock);
  }
}
wetFilm = max(wetFilm,wWet*(.21+.53*uRain));
wetFilm *= 1.-max(wSnow,uSnowCover);
c *= 1.-.33*wetFilm;
if (closeDetail > 0. && wSnow < 1. && !hiddenByFog) {
  float crag = smoothstep(.07,.6,grain)*.28 + .84;
  c *= mix(1.,crag,closeDetail*(1.-cliff));
}
if (!hiddenByFog && (wSnow > 0.0 || uSnowCover > 0.0)) {
  vec3 snow = sampleGrid(tSnow, p, 1.0);
  if (wSnow > 0.) {
    float windward = smoothstep(.74,1.04,vFace.y-.36*vFace.x+.19*(macro-.2));
    snow *= mix(vec3(.41,.55,.72),vec3(1.),windward);
  }
  c = mix(c, snow, wSnow);
  // snow that has fallen: it settles in patches first, then covers everything; thinner on paths, under trees and by the water
  if (uSnowCover > 0.0) {
    float patchy = readAt(tRock, p, 0.027).r * 0.6 + readAt(tLeaf, p, 0.11).g * 0.25;
    float settled = smoothstep(patchy * 1.8 - 0.25, patchy * 1.8 + 0.1, uSnowCover) * smoothstep(0.0, 0.08, uSnowCover) * (1.0 - vPath * 0.45) * (1.0 - vWeights.y * 0.3) * (1.0 - vWeights.w * 0.85);
    c = mix(c, snow * 1.04, clamp(settled, 0.0, 0.95));
  }
}
// Contact under the feet, including on slopes, even when the sun is behind the ridge.
vec3 delta = vWorldPos - uContact.xyz;
float foot = dot(delta.xz, delta.xz) + delta.y * delta.y * 1.9;
if (foot < 16.) c *= 1.0 - uContact.w * (0.55 * exp(-foot * 2.2) + 0.34 * exp(-foot * 8.0));
diffuseColor.rgb *= c;`)
        .replace("#include <roughnessmap_fragment>", `
float roughnessFactor = mix(.96, clamp(relief.b,.51,1.),tread);
roughnessFactor = mix(roughnessFactor,.24,wetFilm);`)
        .replace("#include <normal_fragment_maps>", `
// Project the ground relief in the same XZ axes as its albedo. Fade it before it aliases.
if (!hiddenByFog && (closeDetail > 0. || faceRelief > 0.) && max(wSnow, uSnowCover) < 1.) {
  float cover = tread * (1. - .32 * wetFilm);
  vec2 slope = relief.rg;
  if (closeDetail > 0. && cover < 1. && cliff < 1.) {
    if (wWet < 1.) {
      if (wRock < 1.) {
        float leaves = max(wWood, vBeech);
        if (leaves < 1.) slope = readAt(nGrass, p, 0.32).rg;
        if (leaves > 0.) slope = mix(slope, readAt(nLeaf, p, 0.22).rg, leaves);
      }
      if (wRock > 0.) slope = mix(slope, readAt(nRock, p, 0.112).rg, wRock);
    }
    if (wWet > 0.0) slope = mix(slope, readAt(nShore, p, 0.256).rg, wWet);
    slope = mix(slope, relief.rg, cover);
  }
  vec3 gradient = (vec3(slope.x, .5, slope.y) * 2. - 1.) * (closeDetail * .86);
  if (faceRelief > 0.) {
    vec2 xy = vec2(0.), zy = vec2(0.);
    if (facingX < 1.) xy = textureGrad(nRock, vWorldPos.xy*.079, faceDx.xy*.079, faceDy.xy*.079).rg * 2. - 1.;
    if (facingX > 0.) zy = textureGrad(nRock, vWorldPos.zy*.079, faceDx.zy*.079, faceDy.zy*.079).rg * 2. - 1.;
    gradient = gradient*(1.-cliff) + mix(vec3(xy,0.), vec3(0.,zy.yx), facingX) * (1.22*faceRelief);
  }
  gradient *= 1. - max(wSnow,uSnowCover);
  normal = normalize(normal + mat3(viewMatrix) * gradient);
}`);
    };

    const materials: Record<string, THREE.Material> = {
      ground,
      outcrop: Object.assign(triplanar({ ...rock, normal: nRock }, .31, "#e4d7c3", 0, true), { vertexColors:true }),
      rock: new THREE.MeshStandardMaterial({ map: rock.color, normalMap: rock.normal, roughness: 0.9 }),
      packedSnow: new THREE.MeshStandardMaterial({map:snow.color,normalMap:snow.normal,normalScale:new THREE.Vector2(.47,.47),vertexColors:true,roughness:.89}),
      charcoal: new THREE.MeshStandardMaterial({map:riverbed.color,normalMap:riverbed.normal,vertexColors:true,roughness:1,side:THREE.DoubleSide}),
      oldBark: new THREE.MeshStandardMaterial({map:bark.color,normalMap:bark.normal,vertexColors:true,roughness:.93}),
      trunk: new THREE.MeshStandardMaterial({ map: bark.color, normalMap: bark.normal, roughness: 0.95 }),
      path: new THREE.MeshStandardMaterial({ map: leaf.color, normalMap: leaf.normal, roughness: 1, color: "#c9a77c", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      earth: new THREE.MeshStandardMaterial({ map: riverbed.color, roughness: 1, color: "#d2b38c", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), // trodden earth: the pebbly texture, stretched and browned
      paving: new THREE.MeshStandardMaterial({ normalMap: rock.normal, roughness: 0.85, color: "#a8a297", polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), // flat stones laid on a path
      gravel: new THREE.MeshStandardMaterial({ map: riverbed.color, normalMap: riverbed.normal, roughness: 1, color: "#e6e1d8", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      water: liveWater(waterNormal),
      // buildings: texture projected by world position, so stones and tiles have a real size
      wall: triplanar(wall, 0.36, "#f7eadd", 0, true),
      roof: triplanar(tile, 0.6, "#ffffff", 0, true),
      wood: triplanar(wood, 0.49),
      // A turning wheel needs grain fixed to the plank, not the world.
      movingWood: new THREE.MeshStandardMaterial({map:wood.color,normalMap:wood.normal,color:"#ffe1b9",roughness:.77}),
      railBed: triplanar({ ...rock, normal: nRock }, 1.77, "#938378", 0, true),
      ashlar: triplanar({ ...rock, normal: nRock }, 0.46, "#cfbea5", 0.24, true), // dressed stone: quoins, window frames, voussoirs
      render: triplanar(plaster, 0.255, "#efdfbd", 0.26, true, true),
      ...Object.fromEntries(["#395044", "#733f2b", "#384e5d", "#64502d"].map((shade, i) =>
        ["shutter" + i, triplanar(wood, .63, shade, .38, false, false, true)])),
    };
    for (const material of Object.values(materials)) fixedDielectric(material);
    return { materials, sky: hdr };
  })().catch(error => {
    // Re-entering via the router after a failure must be able to try again.
    promise = null;
    throw error;
  });
  return promise;
}

/** The picture of the world upside down, for the rivers to show (filled in by waterMirror.ts; `on` 0 turns it off). */
export const mirror = { tex: { value: null as THREE.Texture | null }, matrix: { value: new THREE.Matrix4() }, y: { value: 0 }, on: { value: 0 } };
// water: two moving wave layers, sky reflection and transparency
const clock = { value: waterClock(new THREE.Vector4(), 0) };
export function animateRealistic(t: number) { waterClock(clock.value, t); }
function liveWater(normal: THREE.Texture): THREE.Material {
  const m = new THREE.MeshPhysicalMaterial({
    ...waterOptics, specularColor: 0xffffff, color: "#27382a", transparent: true, opacity: 0.9,
    envMapIntensity: 1.4, normalMap: normal, normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWaveClock = clock;
    Object.assign(sh.uniforms, { tMirror: mirror.tex, uMirrorMatrix: mirror.matrix, uMirrorY: mirror.y, uMirrorOn: mirror.on });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWaterPos;\nattribute vec2 flow;\nvarying vec2 vFlow;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvFlow = flow;");
    sh.fragmentShader = fixedWaterOptics(sh.fragmentShader).replace("#include <lights_fragment_begin>", surfaceLights)
      .replace("#include <common>", "#include <common>\nuniform vec4 uWaveClock;\nuniform sampler2D tMirror;\nuniform mat4 uMirrorMatrix;\nuniform float uMirrorY, uMirrorOn;\nvarying vec3 vWaterPos;\nvarying vec2 vFlow;")
      // trees, banks and sky upside down on the water: only near the height the picture was taken at, since rivers run downhill
      .replace("#include <opaque_fragment>", `if (uMirrorOn > 0.) {
  float valid = uMirrorOn * (1. - smoothstep(30., 46., length(vViewPosition))) * (1.0 - smoothstep(0.7, 2.2, abs(vWaterPos.y - uMirrorY)));
  if (valid > 0.) {
    vec4 mp = uMirrorMatrix * vec4(vWaterPos.x, uMirrorY, vWaterPos.z, 1.0);
    vec2 muv = mp.xy / mp.w + wave * 0.06;
    // The reflector has a single level. Avoid implicit derivatives in
    // divergent fragments at the edge of the height and distance fades.
    vec3 seen = textureLod(tMirror, clamp(muv, 0.002, 0.998), 0.).rgb;
    float facing = max(dot(geometryViewDir, normal), 0.0);
    float fresnel = 0.06 + 0.94 * pow(1.0 - facing, 4.0);
    outgoingLight = mix(outgoingLight, seen * 0.9, valid * clamp(fresnel * 1.25 + 0.12, 0.0, 0.94));
  }
}
#include <opaque_fragment>`)
      .replace("#include <normal_fragment_maps>", `
vec2 pA = vWaterPos.xz * 0.08;
// rivers carry their waves downstream at the speed of the current; still water (pools) just stirs.
// Two layers, a little out of phase, so the pattern doesn't look like a sliding picture.
vec2 drift = vFlow * 0.08;
float t = uWaveClock.x;
bool moving = length(vFlow) > 0.01;
vec2 o1 = moving ? -drift * uWaveClock.y : vec2(t * 0.03, t * 0.017);
vec2 o2 = moving ? -drift * uWaveClock.z + 0.37 : vec2(-t * 0.021, t * 0.028);
vec2 n1 = texture2D(normalMap, pA + o1).rg * 2.0 - 1.0;
vec2 n2 = texture2D(normalMap, pA + o2).rg * 2.0 - 1.0;
vec2 n3 = texture2D(normalMap, pA * 1.9 - drift * t * 1.3).rg * 2.0 - 1.0;
vec2 wave = (mix(n1, n2, moving ? uWaveClock.w : 0.5) + n3) * normalScale;
// the water is almost horizontal: the normal is built in world space and passed to camera space
normal = normalize((viewMatrix * vec4(normalize(vec3(wave.x, 1.0, wave.y)), 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => "live-water-clock";
  return m;
}
// triplanar texture: doesn't depend on the geometry's UVs
// `even` > 0 tones the texture down towards a plain colour: smooth stone with just its grain
// `snow`: settled snow whitens the faces that look up (stone and roofs out of doors; not wood, which is mostly floors and furniture)
function triplanar(t: Tex, scale: number, color = "#ffffff", even = 0, snow = false, plaster = false, painted = false): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, color });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tTri = { value: t.color };
    sh.uniforms.nTri = { value: t.normal };
    sh.uniforms.uRain = groundLook.rain;
    if (t.arm) sh.uniforms.armTri = { value: t.arm };
    sh.uniforms.uSnowCover = groundLook.snowCover;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPosTri;\nvarying vec3 vNorTri;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvPosTri = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNorTri = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows)
      .replace("#include <common>", "#include <common>\nuniform sampler2D tTri, nTri, armTri; uniform float uRain;\nuniform float uSnowCover;\nvarying vec3 vPosTri;\nvarying vec3 vNorTri;")
      .replace("#include <map_fragment>", `
// Normalisation cancels in the ratio. Most walls and floorboards have
// one or two active projections, so only fetch those maps.
vec3 w = vNorTri * vNorTri;
w *= w;
w /= (w.x + w.y + w.z);
vec3 p3 = vPosTri * ${scale.toFixed(3)};
vec3 dx3 = dFdx(p3), dy3 = dFdy(p3);
vec3 cTri = vec3(0.);
if (w.x > 0.) cTri += textureGrad(tTri,p3.zy,dx3.zy,dy3.zy).rgb * w.x;
if (w.y > 0.) cTri += textureGrad(tTri,p3.xz,dx3.xz,dy3.xz).rgb * w.y;
if (w.z > 0.) cTri += textureGrad(tTri,p3.xy,dx3.xy,dy3.xy).rgb * w.z;
${even ? `cTri = mix(vec3(dot(cTri, vec3(0.333))) * 1.6, vec3(1.0), ${even.toFixed(2)});` : ""}
vec2 surface = vec2(1.0, 0.87);
${t.arm ? `surface = vec2(0.);
if (w.x > 0.) surface += textureGrad(armTri,p3.zy,dx3.zy,dy3.zy).rg * w.x;
if (w.y > 0.) surface += textureGrad(armTri,p3.xz,dx3.xz,dy3.xz).rg * w.y;
if (w.z > 0.) surface += textureGrad(armTri,p3.xy,dx3.xy,dy3.xy).rg * w.z;` : ""}
// A second scale of pitting breaks up repeating rows, with higher contrast in the joints.
// Use the dominant plane for the whole weathering layer. Choosing U and V
// separately can sample (z,z) on a flat sill or plank, turning pits into lines.
vec2 face = w.y >= max(w.x, w.z) ? vPosTri.xz : (w.x > w.z ? vPosTri.zy : vPosTri.xy);
float patina = texture2D(tTri,face*vec2(.115,.073)).r;
float rain = uRain * step(vPosTri.x,1600.) * clamp(.5+patina+vNorTri.y*.3,0.,1.);
diffuseColor.rgb *= cTri * mix(0.28, 1.0, surface.r) * (.91+.29*patina) * (1.-.29*rain);
${painted ? `float scratch = texture2D(tTri,face*vec2(2.4,.51)).g;
float chip = smoothstep(.37,.69,scratch + .22*(1.-surface.r));
diffuseColor.rgb = mix(diffuseColor.rgb*1.72, vec3(.32,.213,.127)*scratch,chip);` : ""}
${plaster ? `// Limewash varies in broad coats and fine vertical runnels below the eaves.
float coat = texture2D(tTri,face*.081).r;
float stain = texture2D(tTri,face*vec2(.72,.108)).g;
diffuseColor.rgb *= mix(vec3(.77,.70,.59),vec3(1.11,1.08,1.03),smoothstep(.22,.62,coat*.7+stain*.3));` : ""}
${snow ? `// settled snow on whatever faces up (roofs, the top of walls); never in the room indoors, which is kept far to the east of the land
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), uSnowCover * smoothstep(0.4, 0.75, normalize(vNorTri).y) * 0.94 * step(vPosTri.x, 1600.0));` : ""}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(surface.g - .27 * rain, 0.29, 1.0);")
      .replace("#include <normal_fragment_maps>", `
// Convert the three tangent-space gradients to world axes, then project onto the surface.
float reliefFade = 1.0 - smoothstep(16.0, 52.0, length(vViewPosition));
vec3 detail = vec3(0.);
if (reliefFade > 0.) {
  vec2 nx = w.x > 0. ? textureGrad(nTri,p3.zy,dx3.zy,dy3.zy).rg * 2.0 - 1.0 : vec2(0.);
  vec2 ny = w.y > 0. ? textureGrad(nTri,p3.xz,dx3.xz,dy3.xz).rg * 2.0 - 1.0 : vec2(0.);
  vec2 nz = w.z > 0. ? textureGrad(nTri,p3.xy,dx3.xy,dy3.xy).rg * 2.0 - 1.0 : vec2(0.);
  detail = vec3(0.0, nx.y, nx.x) * w.x + vec3(ny.x, 0.0, ny.y) * w.y + vec3(nz, 0.0) * w.z;
  detail = mat3(viewMatrix) * detail;
}
normal = normalize(normal + (detail - normal * dot(normal, detail)) * reliefFade * 0.92);`);
  };
  m.customProgramCacheKey = () => "triplanar-" + scale + "-" + even + "-" + snow + "-" + !!t.arm + "-" + plaster + "-" + painted;
  return m;
}

// tree crowns: no facets, in each species' colour
const crowns = new WeakMap<THREE.Material, THREE.Material>();
export function realisticCrown(orig: THREE.MeshStandardMaterial): THREE.Material {
  let m = crowns.get(orig);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: orig.color.clone().multiplyScalar(0.85), roughness: 0.85, flatShading: false });
    crowns.set(orig, m);
  }
  return m;
}
