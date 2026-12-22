// Realistic trees for the realistic style: EZ-Tree (MIT, Daniel Greenheck) generates beeches, holm oaks and firs
// with trunk, branches and leaves. Near trees are full models (instanced); far ones are
// "impostors": a picture of the tree taken once, placed on two crossed planes.
import { groundLook } from "./groundLook";
import { spatialIndex } from "./spatial";
import * as THREE from "three";
import type { Station } from "./world3d";
import { farTreeColor, inDaylight, lightPlant, roundCrown } from "./plantLight";

type Species = "beech" | "holmOak" | "fir";
export type Forests = Record<Species, THREE.Matrix4[]>;

const NEARBY = 260; // maximum number of full trees per species
const FAR_R = 720; // beyond this a tree is not drawn at all: the distance haze has nearly swallowed it
const NEAR_R = 70; // full trees up to this distance (metres); beyond it, the picture of the tree is enough
const HEIGHT: Record<Species, number> = { beech: 9, holmOak: 6, fir: 11 };

export type ForestSystem = { speciesKey: Species; t: THREE.Object3D & { branchesMesh: THREE.Mesh; leavesMesh: THREE.Mesh }; base: THREE.Matrix4; items: THREE.Matrix4[] };
export type RealForest = { group: THREE.Group; update: (x: number, z: number, time: number) => void; refresh: () => void; reach: (metres: number) => void; systems: ForestSystem[] };

export async function createRealForest(forests: Forests, station: Station, renderer: THREE.WebGLRenderer, chopped: { has: (k: string) => boolean; size: number }): Promise<RealForest> {
  const { Tree } = await import("@dgreenheck/ez-tree");
  const group = new THREE.Group();
  const models: Partial<Record<Species, InstanceType<typeof Tree>>> = {};

  const make = (speciesKey: Species) => {
    const t = new Tree();
    t.loadPreset(speciesKey === "beech" ? "Oak Medium" : speciesKey === "holmOak" ? "Oak Small" : "Pine Medium");
    const o = t.options as any;
    o.seed = speciesKey === "beech" ? 4211 : speciesKey === "holmOak" ? 977 : 31;
    if (speciesKey === "beech") {
      o.bark.tint = 0xd9d4cc; // beech bark is grey and smooth
      o.leaves.type = "aspen";
      if (station === "winter") { o.leaves.count = Math.round(o.leaves.count * 0.55); o.leaves.tint = 0xc98a4a; } // in winter the beech keeps part of its dry, copper leaves
      else o.leaves.tint = station === "autumn" ? 0xe0a050 : 0xb8d890;
    } else if (speciesKey === "holmOak") {
      o.leaves.tint = 0x7f9a66; // small, dark, evergreen leaf
      o.leaves.count = Math.round(o.leaves.count * 2.1); // a full, closed crown
      o.leaves.size *= 0.85;
    } else {
      o.leaves.tint = station === "winter" ? 0x9fb3a4 : 0xc6d8c0;
    }
    t.generate();
    models[speciesKey] = t;
    return t;
  };

  // The transparent pixels of the leaf texture are red: when far away (mipmaps) the red
// bleeds into the edges. We paint them with the leaf's average colour, keeping the transparency.
function cleanEdges(tex: THREE.Texture) {
  const make = () => {
    const img = tex.image as HTMLImageElement | ImageBitmap | undefined;
    if (!img || !(img as HTMLImageElement).width) return false;
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img as CanvasImageSource, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    const p = d.data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 3]! > 200) { r += p[i]!; g += p[i + 1]!; b += p[i + 2]!; n++; }
    if (!n) return true;
    r /= n; g /= n; b /= n;
    for (let i = 0; i < p.length; i += 4) {
      const a = p[i + 3]! / 255;
      if (a < 0.9) { p[i] = p[i]! * a + r * (1 - a); p[i + 1] = p[i + 1]! * a + g * (1 - a); p[i + 2] = p[i + 2]! * a + b * (1 - a); }
    }
    // the pixels go to the graphics card as they are: putting them back on a canvas throws away the colour of the
    // transparent ones, which is what made the leaves dark and covered in white dots from afar
    const data = new Uint8Array(p.length), line = c.width * 4;
    for (let y = 0; y < c.height; y++) data.set(p.subarray(y * line, (y + 1) * line), (c.height - 1 - y) * line);
    tex.image = { data, width: c.width, height: c.height } as unknown as HTMLImageElement;
    (tex as THREE.DataTexture & { isDataTexture: boolean }).isDataTexture = true;
    tex.flipY = false;
    tex.premultiplyAlpha = false;
    tex.needsUpdate = true;
    return true;
  };
  if (!make()) { const t = setInterval(() => { if (make()) clearInterval(t); }, 200); }
}

const speciesList: Species[] = ["beech", "holmOak", "fir"];
  const systems = speciesList.map((speciesKey) => {
    const t = make(speciesKey);
    const box = new THREE.Box3().setFromObject(t);
    const h = box.max.y - box.min.y;
    const scl = HEIGHT[speciesKey] / h;
    const base = new THREE.Matrix4().makeScale(scl, scl, scl);
    const items = forests[speciesKey];

    // full trees up close
    const branches = new THREE.InstancedMesh(t.branchesMesh.geometry, t.branchesMesh.material as THREE.Material, NEARBY);
    // EZ-Tree's wind shader ignores instancing: we add each tree's matrix
    const leavesMat = t.leavesMesh.material as THREE.MeshPhongMaterial;
    // the leaf texture comes premultiplied and leaves reddish edges: we use it as it is
    if (leavesMat.map) cleanEdges(leavesMat.map);
    // leaf edges fade over the 4 samples of each pixel (no sparkle, no staircase)
    leavesMat.alphaToCoverage = true;
    leavesMat.alphaTest = Math.min(leavesMat.alphaTest || 0.5, 0.25);
    leavesMat.needsUpdate = true;
    const original = leavesMat.onBeforeCompile.bind(leavesMat);
    leavesMat.onBeforeCompile = (sh, r) => {
      original(sh, r);
      // settled snow on the leaves that face up
      sh.uniforms.uSnowCover = groundLook.snowCover;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uSnowCover;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n  { vec3 leafUp = inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), uSnowCover * 0.85 * smoothstep(0.4, 0.8, abs(leafUp.y))); }");
      sh.vertexShader = sh.vertexShader.replace(
        "mvPosition = modelViewMatrix * mvPosition;",
        "#ifdef USE_INSTANCING\n        mvPosition = instanceMatrix * mvPosition;\n        #endif\n        mvPosition = modelViewMatrix * mvPosition;",
      );
    };
    leavesMat.customProgramCacheKey = () => "instanced-leaves";
    if (t.leavesMesh.geometry.attributes.position?.count) roundCrown(t.leavesMesh.geometry);
    lightPlant(leavesMat, { leaf: true, grey: 0.42 });
    lightPlant(t.branchesMesh.material as THREE.MeshPhongMaterial, { grey: 0.25 });
    const leaves = new THREE.InstancedMesh(t.leavesMesh.geometry, leavesMat, NEARBY);
    // shadow shaped like the leaves, not squares
    leaves.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leavesMat.map, alphaTest: 0.5 });
    branches.castShadow = leaves.castShadow = true;
    branches.receiveShadow = leaves.receiveShadow = true;
    branches.count = leaves.count = 0;
    branches.frustumCulled = leaves.frustumCulled = false;
    leaves.userData.noAO = true; // drawn without their cut-out in the occlusion pass they would be squares, and they cost a lot there
    group.add(branches, leaves);

    // impostor: a picture of the tree, from the side, on a transparent background
    const W = 256, H = 512;
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); // smaller copies for far trees: without them they glitter
    rt.texture.anisotropy = 4;
    const scl2 = new THREE.Scene();
    const copyOf = t.clone();
    scl2.add(copyOf);
    scl2.add(new THREE.HemisphereLight("#dfe9f2", "#7a7460", 1.5));
    const light = new THREE.DirectionalLight("#fff3df", 2.4);
    light.position.set(30, 60, 40);
    scl2.add(light);
    const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    const halfW = Math.max(width / 2, (h / 2) * (W / H));
    const cam = new THREE.OrthographicCamera(-halfW, halfW, box.max.y, box.min.y, -500, 500);
    cam.position.set(0, 0, 100);
    cam.lookAt(0, 0, 0);
    // centre the camera vertically on the tree
    cam.top = box.min.y + halfW * 2 * (H / W);
    cam.bottom = box.min.y;
    cam.updateProjectionMatrix();
    const photograph = () => {
      const previous = renderer.getRenderTarget();
      const color = renderer.getClearColor(new THREE.Color());
      const clear = renderer.getClearAlpha();
      renderer.setRenderTarget(rt);
      // on black: the material below takes the background back out of the half-covered pixels
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      inDaylight(() => renderer.render(scl2, cam));
      renderer.setRenderTarget(previous);
      renderer.setClearColor(color, clear);
    };
    photograph();
    // bark and leaf textures arrive a bit later: we take the picture again
    setTimeout(photograph, 2500);
    setTimeout(photograph, 7000);
    const photoW = halfW * 2 * scl, photoH = (cam.top - cam.bottom) * scl;
    const plane = new THREE.PlaneGeometry(photoW, photoH).translate(0, photoH / 2, 0);
    const plane2 = plane.clone().rotateY(Math.PI / 2);
    const cross = mergeFlats(plane, plane2);
    // the picture already carries the lighting: we don't light it again (otherwise far trees turn black)
    // alpha to coverage: the edge of the picture fades over the 4 samples of each pixel instead of being cut
    const impostorMat = new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.12, alphaToCoverage: true, side: THREE.DoubleSide });
    impostorMat.onBeforeCompile = (sh) => {
      // settled snow on the upper side of the crown
      sh.uniforms.uSnowCover = groundLook.snowCover;
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnowCover;")
        .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, vec3(0.9, 0.92, 0.95) * max(outgoingLight.g * 1.6, 0.55), uSnowCover * 0.8 * smoothstep(0.25, 0.9, vMapUv.y));\n#include <opaque_fragment>");
      // from afar most pixels are half leaf, half background: without this, far trees were almost black
      sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n  diffuseColor.rgb /= clamp(sampledDiffuseColor.a, 0.3, 1.0);");
    };
    impostorMat.color = farTreeColor; // shared: it follows the time of day
    const far = new THREE.InstancedMesh(cross, impostorMat, items.length);
    far.castShadow = true;
    far.frustumCulled = false;
    far.userData.noAO = true;
    group.add(far);

    const pos = items.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
    const keys = items.map((_, i) => `${speciesKey}:${i}`);
    const index = spatialIndex(pos.length, (i) => pos[i]!.x, (i) => pos[i]!.z, 64);
    return { speciesKey, t, base, items, pos, keys, index, branches, leaves, far };
  });

  const tmp = new THREE.Matrix4();
  const close: [number, number][] = [];
  let last = -10;
  let lastX = Infinity, lastZ = Infinity;
  let nearR = NEAR_R;
  function update(x: number, z: number, time: number) {
    for (const s of systems) s.t.update(time); // wind in the leaves
    if (time - last < 0.5 && Math.hypot(x - lastX, z - lastZ) < 6) return;
    last = time; lastX = x; lastZ = z;
    const anyChopped = chopped.size > 0, near2 = nearR * nearR, far2 = FAR_R * FAR_R;
    for (const s of systems) {
      // only the trees around you are looked at: the nearest as full models, the rest as their picture
      close.length = 0;
      let f = 0;
      s.index.near(x, z, FAR_R, (i) => {
        const p = s.pos[i]!, d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 > far2 || (anyChopped && chopped.has(s.keys[i]!))) return;
        if (d2 < near2) close.push([d2, i]);
        else s.far.setMatrixAt(f++, s.items[i]!);
      });
      close.sort((a, b) => a[0] - b[0]);
      let n = 0;
      for (const [, i] of close) {
        if (n < NEARBY) {
          tmp.multiplyMatrices(s.items[i]!, s.base);
          s.branches.setMatrixAt(n, tmp);
          s.leaves.setMatrixAt(n, tmp);
          n++;
        } else s.far.setMatrixAt(f++, s.items[i]!);
      }
      s.branches.count = s.leaves.count = n;
      s.far.count = f;
      for (const [a, c] of [[s.branches.instanceMatrix, n], [s.leaves.instanceMatrix, n], [s.far.instanceMatrix, f]] as [THREE.InstancedBufferAttribute, number][]) {
        a.clearUpdateRanges(); a.addUpdateRange(0, c * 16); a.needsUpdate = true; // send only what is in use
      }
    }
  }
  return { group, update, systems, refresh: () => { last = -10; lastX = Infinity; }, reach: (r: number) => { nearR = r; last = -10; lastX = Infinity; } } as RealForest;
}

function mergeFlats(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pa = a.attributes.position!.array as Float32Array, pb = b.attributes.position!.array as Float32Array;
  const na = a.attributes.normal!.array as Float32Array, nb = b.attributes.normal!.array as Float32Array;
  const ua = a.attributes.uv!.array as Float32Array, ub = b.attributes.uv!.array as Float32Array;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...pa, ...pb]), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([...na, ...nb]), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([...ua, ...ub]), 2));
  const ia = Array.from(a.index!.array), ib = Array.from(b.index!.array).map((v) => v + pa.length / 3);
  g.setIndex([...ia, ...ib]);
  return g;
}
