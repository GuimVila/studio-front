// Realistic trees for the realistic style: EZ-Tree (MIT, Daniel Greenheck) generates beeches, holm oaks and firs
// with trunk, branches and leaves. Near trees are full models (instanced); far ones are
// upright cards with views of the same branches from around the trunk.
import { fixedDielectric } from "./surfacePbr";
import { groundLook } from "./groundLook";
import { trunkSection } from "./trunkSection";
import { treeModel } from "./treeModel";
import { treeRoots, weatherBark, barkCoordinates } from "./treeRoots";
import { spatialIndex } from "./spatial";
import { blendTree, followBand, treeBand, treeQueryRadius, TREE_GUARD } from "./treeTransition";
import { faceTree, treeSheet } from "./treeSheet";
import { distantTrees } from "./distantTrees";
import * as THREE from "three";
import { bindDetail, modelLibrary } from "./modelDetail";
import type { Station } from "./world3d";
import { leafCoverage, shapeCanopy } from "./canopy";
import { farTreeColor, inDaylight, lightPlant } from "./plantLight";

type Species = "beech" | "holmOak" | "fir";
export type Forests = Record<Species, THREE.Matrix4[]>;

const NEARBY = 78; // per silhouette, two per species
const FAR_R = 720; // beyond this a tree is not drawn at all: the distance haze has nearly swallowed it
const NEAR_R = 70; // full trees up to this distance (metres); beyond it, the picture of the tree is enough
const HEIGHT: Record<Species, number> = { beech: 9, holmOak: 6, fir: 11 };

export type ForestSystem = { speciesKey: Species; variant: number; t: THREE.Object3D & { branchesMesh: THREE.Mesh; leavesMesh: THREE.Mesh }; base: THREE.Matrix4; items: THREE.Matrix4[] };
export type RealForest = { group: THREE.Group; update: (x: number, z: number, time: number, visibility?: number) => void; refresh: (moved?: { speciesKey: string; i: number }) => void; reach: (metres: number) => void; systems: ForestSystem[]; dispose: () => void };

export async function createRealForest(forests: Forests, station: Station, renderer: THREE.WebGLRenderer, chopped: { has: (k: string) => boolean; size: number; sections?: ReadonlySet<string> }, detail: THREE.MeshStandardMaterial): Promise<RealForest> {
  const [{ Tree }, library] = await Promise.all([import("@dgreenheck/ez-tree"), modelLibrary()]);
  const group = new THREE.Group();
  const clock = { value: 0 }, transition = { value: new THREE.Vector4() };
  const cleanup: (() => void)[] = [];
  const pending = new Set<() => boolean>();
  const photographs: (() => void)[] = [];
  // The PCF pass samples a depth texture. Bark needs no colour map and
  // cutouts need only their original alpha. No packed RGBA copy of depth.
  const trunkDepth = new THREE.MeshDepthMaterial({ colorWrite: false });
  cleanup.push(() => trunkDepth.dispose());

  // The transparent pixels of the leaf texture are red: when far away (mipmaps) the red
// bleeds into the edges. We paint them with the leaf's average colour, keeping the transparency.
function cleanEdges(tex: THREE.Texture) {
  const make = () => {
    // All silhouettes of a species share the same texture, including on re-entry.
    if ((tex as THREE.DataTexture).isDataTexture) return true;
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
  if (!make()) pending.add(make);
}

  const speciesList: Species[] = ["beech", "holmOak", "fir"];
  const variants = speciesList.flatMap(speciesKey => [0, 1].map(variant => ({ speciesKey, variant })));
  const systems = variants.map(({ speciesKey, variant }) => {
    const t = treeModel(Tree, speciesKey, variant, station);
    const box = new THREE.Box3().setFromObject(t);
    const h = box.max.y - box.min.y;
    const scl = HEIGHT[speciesKey] * (variant ? (speciesKey === "fir" ? 1.09 : .92) : 1) / h;
    const base = new THREE.Matrix4().makeScale(scl, scl, scl);
    const items = forests[speciesKey];

    // The generator attaches a linear roughness texture to a Phong
    // material. Use it with its matching albedo, normal and occlusion.
    const original = t.branchesMesh.material as THREE.MeshPhongMaterial & { roughnessMap: THREE.Texture };
    const smooth = speciesKey === "beech";
    const bark = new THREE.MeshStandardMaterial({
      name: "branches", color: original.color, map: original.map, roughnessMap: original.roughnessMap,
      normalMap: original.normalMap, aoMap: original.aoMap, aoMapIntensity: smooth ? .5 : .84,
      roughness: 1, metalness: 0,
    });
    bark.normalScale.setScalar(smooth ? .36 : .83);
    t.branchesMesh.material = bark;
    original.dispose();
    const branches = new THREE.InstancedMesh(t.branchesMesh.geometry, bark, NEARBY);
    const sourceLeaf = t.leavesMesh.material as THREE.MeshPhongMaterial;
    const leavesMat = new THREE.MeshStandardMaterial({
      name: "leaves", side: THREE.DoubleSide, map: sourceLeaf.map, color: sourceLeaf.color,
      roughness: speciesKey === "holmOak" ? .69 : .8, metalness: 0,
      alphaTest: sourceLeaf.alphaTest,
    });
    t.leavesMesh.material = leavesMat;
    sourceLeaf.dispose();
    // the leaf texture comes premultiplied and leaves reddish edges: we use it as it is
    if (leavesMat.map) cleanEdges(leavesMat.map);
    // leaf edges fade over the 4 samples of each pixel (no sparkle, no staircase)
    leavesMat.alphaToCoverage = true;
    leavesMat.alphaTest = Math.min(leavesMat.alphaTest || 0.5, 0.25);
    leavesMat.needsUpdate = true;
    const medium = shapeCanopy(t.leavesMesh.geometry, speciesKey === "fir", speciesKey === "beech" && (station === "winter" || station === "autumn"));
    leavesMat.vertexColors = true;
    leavesMat.onBeforeCompile = (sh) => {
      sh.uniforms.uCanopyTime = clock;
      sh.uniforms.uCanopyBand = transition;
      // settled snow on the leaves that face up
      sh.uniforms.uSnowCover = groundLook.snowCover;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uSnowCover;")
        .replace("#include <alphatest_fragment>", leafCoverage)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n  if (uSnowCover > 0.) { vec3 leafUp = inverseTransformDirection(normalize(sprayPlane), viewMatrix); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), uSnowCover * 0.85 * smoothstep(0.4, 0.8, abs(leafUp.y))); }");
      // Wind travels through the stand. All vertices on a petiole move
      // together, with faster flutter at the tips. Keep Three's instancing,
      // shadow projection and world coordinates on the same displaced branch.
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
          uniform float uCanopyTime;
          uniform vec4 uCanopyBand;
          attribute vec3 sprayEnd;
          attribute vec4 sprayFold;
          float canopyFold(vec4 band, vec2 origin) {
            vec2 offset = origin - band.xy;
            // Neighbouring crowns fold at slightly different distances.
            // Every crown has finished before the CPU retires its second spray.
            float onset = fract(dot(origin,vec2(.197,.391))) * .22;
            return smoothstep(mix(band.z,band.w,onset), band.w, dot(offset,offset));
          }
          vec3 canopyPose(float phase, float t, vec2 origin) {
            vec3 leaf = mix(position, sprayEnd, phase);
            float wind = t * 1.41 - dot(origin, vec2(.155,.12));
            float tip = .056 * sin(wind*3.4 + dot(leaf,vec3(.39,.17,.21)));
            float gust = sin(wind+leaf.y*.076) * .16 + .078*sin(1.87*wind + leaf.z*.11);
            return leaf + vec3(gust+tip, -.59*tip, gust*.63-tip) * uv.y;
          }`)
        .replace("#include <beginnormal_vertex>", `
          #include <beginnormal_vertex>
          #ifdef USE_INSTANCING
            float fold = canopyFold(uCanopyBand, instanceMatrix[3].xz);
            if (sprayFold.w > .5) {
              // Once the planes coincide, avoid another texture sample
              // and depth write at every fragment of the same leaf.
              if (fold >= 1.) {
                gl_Position = vec4(2.,2.,2.,1.);
                return;
              }
              objectNormal = mix(objectNormal, sprayFold.xyz, fold);
            }
          #endif`)
        .replace("#include <begin_vertex>", `
          #include <begin_vertex>
          #ifdef VEGETATION_HISTORY
            vec3 foliageDelta = vec3(0.);
          #endif
          #ifdef USE_INSTANCING
            transformed = canopyPose(fold, uCanopyTime, instanceMatrix[3].xz);
            #ifdef VEGETATION_HISTORY
              float prevFold = canopyFold(uLastBand, instanceMatrix[3].xz);
              foliageDelta = canopyPose(prevFold, uLastTime, instanceMatrix[3].xz) - transformed;
            #endif
          #endif`);
    };
    leavesMat.customProgramCacheKey = () => "valley-canopy";
    lightPlant(leavesMat, { leaf: true, grey: 0.42 });
    const branch = (t.options as {branch:{sections:Record<number, number>}}).branch;
    barkCoordinates(branches.geometry, scl);
    for (const map of [bark.map, bark.normalMap, bark.aoMap, bark.roughnessMap]) if (map) {
      map.repeat.set(1,1);
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    weatherBark(bark, detail, smooth);
    lightPlant(bark, { grey: .21 });
    fixedDielectric(bark);
    fixedDielectric(leavesMat);
    const radius = (t.options as { branch: { radius: Record<number, number> } }).branch.radius[0]! * scl;
    const roots = treeRoots(group, bark, radius, variant, NEARBY);
    const leaves = new THREE.InstancedMesh(t.leavesMesh.geometry, leavesMat, NEARBY);
    const middle = new THREE.InstancedMesh(medium, leavesMat, NEARBY);
    // Both distance bands use tree tints. Either may be empty at startup.
    for (const canopy of [leaves, middle]) {
      canopy.setColorAt(0, new THREE.Color());
      canopy.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    }
    middle.castShadow = middle.receiveShadow = true;
    middle.count = 0;
    middle.frustumCulled = false;
    middle.userData.noAO = true;
    // shadow shaped like the leaves, not squares
    const leafDepth = new THREE.MeshDepthMaterial({ colorWrite: false, map: leavesMat.map, alphaTest: .5 });
    cleanup.push(() => leafDepth.dispose());
    leaves.customDepthMaterial = leafDepth;
    branches.customDepthMaterial = trunkDepth;
    for (const mesh of [branches, leaves, middle]) {
      // The trunk is fixed. Include the maximum displacement of the
      // foliage vertex shader before transforming the local bounds.
      mesh.geometry.computeBoundingBox();
      // Fixed depth geometry, even when the colour shader adds wind.
      mesh.userData.fixedShadow = true;
      mesh.userData.treeBounds = mesh.geometry.boundingBox!.clone();
      if (mesh !== branches) mesh.userData.treeBounds.expandByVector(new THREE.Vector3(.30, .034, .21));
    }
    branches.castShadow = leaves.castShadow = true;
    branches.receiveShadow = leaves.receiveShadow = true;
    branches.count = leaves.count = 0;
    branches.frustumCulled = leaves.frustumCulled = false;
    leaves.userData.noAO = true; // drawn without their cut-out in the occlusion pass they would be squares, and they cost a lot there
    {
      const box = leaves.userData.treeBounds as THREE.Box3;
      box.union(middle.userData.treeBounds);
      leaves.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    }
    middle.customDepthMaterial = leaves.customDepthMaterial;
    const winter = speciesKey === "beech" && station === "winter";
    bindDetail(branches, speciesKey + variant + (winter ? "-winter" : ""), library);
    group.add(branches, leaves, middle);

    // Allocate only for species that actually obscure an overhead plot.
    let cut: THREE.InstancedMesh | undefined;
    function section(matrix: THREE.Matrix4) {
      if (!cut) {
        const stem = trunkSection(t.branchesMesh.geometry, scl, branch.sections[0]!);
        cut = new THREE.InstancedMesh(stem, bark, NEARBY);
        cut.name = "Plot trunk section";
        cut.frustumCulled = false;
        cut.castShadow = cut.receiveShadow = true;
        cut.customDepthMaterial = trunkDepth;
        cut.count = 0;
        group.add(cut);
        cleanup.push(() => { cut?.dispose(); stem.dispose(); });
      }
      cut.setMatrixAt(cut.count++, matrix);
    }

    // Photograph the exact geometry at the end of the transition.
    const { scene: sheet, camera: cam, plane, width, height } = treeSheet(branches, middle, scl);
    // Retain only the resolved sheet. The colour and depth samples are
    // transient, even on devices without multisampled-render-to-texture.
    const picture = new THREE.FramebufferTexture(width, height);
    picture.generateMipmaps = true;
    picture.minFilter = THREE.LinearMipmapLinearFilter;
    picture.magFilter = THREE.LinearFilter;
    picture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    sheet.add(new THREE.HemisphereLight("#dfe9f2", "#7a7460", 1.5));
    const light = new THREE.DirectionalLight("#fff3df", 2.4);
    light.position.set(30, 60, 40);
    sheet.add(light);
    const photograph = () => {
      const previous = renderer.getRenderTarget();
      const color = renderer.getClearColor(new THREE.Color());
      const clear = renderer.getClearAlpha();
      const snow = groundLook.snowCover.value;
      const rt = new THREE.WebGLRenderTarget(width, height, { samples: 4, resolveDepthBuffer: false });
      try {
        // The card's own shader applies today's snow on top of this image.
        groundLook.snowCover.value = 0;
        renderer.setRenderTarget(rt);
        // Keep black behind partially covered leaves for the unpremultiply below.
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        inDaylight(() => renderer.render(sheet, cam));
        renderer.setRenderTarget(null);
        renderer.copyTextureToTexture(rt.texture, picture);
      } finally {
        groundLook.snowCover.value = snow;
        renderer.setRenderTarget(previous);
        rt.dispose();
        renderer.setClearColor(color, clear);
      }
    };
    photographs.push(photograph);
    // Refresh only when source images arrive. Do not redraw all six
    // silhouettes at arbitrary times while the player is already walking.
    const maps = [leavesMat.map, bark.map, bark.normalMap, bark.aoMap, bark.roughnessMap].filter((m): m is THREE.Texture => !!m);
    let loaded = -1;
    const prepare = () => {
      let count = 0;
      for (const map of maps) if ((map.image as { width: number } | null)?.width) count++;
      if (count !== loaded) {
        photograph();
        loaded = count;
      }
      return count === maps.length;
    };
    pending.add(prepare);
    const release = () => picture.dispose();
    renderer.domElement.addEventListener("webglcontextlost", release);
    cleanup.push(() => {
      renderer.domElement.removeEventListener("webglcontextlost", release);
      release();
    });
    // the picture already carries the lighting: we don't light it again (otherwise far trees turn black)
    // alpha to coverage: the edge of the picture fades over the 4 samples of each pixel instead of being cut
    const impostorMat = new THREE.MeshBasicMaterial({ map: picture, alphaTest: 0.12, alphaToCoverage: true, side: THREE.DoubleSide });
    impostorMat.onBeforeCompile = (sh) => {
      // settled snow on the upper side of the crown
      sh.uniforms.uSnowCover = groundLook.snowCover;
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnowCover;")
        .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, vec3(0.9, 0.92, 0.95) * max(outgoingLight.g * 1.6, 0.55), uSnowCover * 0.8 * smoothstep(0.25, 0.9, vMapUv.y));\n#include <opaque_fragment>");
      faceTree(sh);
    };
    impostorMat.color = farTreeColor; // shared: it follows the time of day
    const blend = new THREE.Vector4(0, 0, 0, 0);
    blendTree(leavesMat, blend);
    blendTree(bark, blend);
    blendTree(impostorMat, blend, true);
    const count = Math.ceil((items.length - variant) / 2);
    const far = new THREE.InstancedMesh(plane, impostorMat, count);
    // Only the 3D branches and leaves cast shadows. A flat card makes
    // an implausible solid shadow and costs a second pass over the valley.
    // Deep stands get the benefit of depth already
    // written by the foreground trunks and nearby foliage.
    far.renderOrder = 2;
    far.castShadow = false;
    far.frustumCulled = false;
    far.userData.noAO = true;
    group.add(far);

    const sources = Array.from({ length: count }, (_, j) => items[j * 2 + variant]!);
    const pos = sources.map(m => new THREE.Vector3().setFromMatrixPosition(m));
    const keys = pos.map((_, j) => `${speciesKey}:${j * 2 + variant}`);
    const colors = pos.map(({ x, z }) => {
      // The same tint goes to near foliage and distant views. A grove
      // varies slowly with exposure, with smaller differences per tree.
      const stand = Math.sin(.062 * x + .087 * z + Math.cos(.083 * x));
      const hue = stand * .13 + Math.cos(x * 13.7 + z * 9.3) * .082;
      const light = 1 + .095 * Math.sin(.15*x - .08*z);
      const russet = speciesKey === "beech" && (station === "winter" || station === "autumn");
      return new THREE.Color(1 + hue, .99 + hue * (russet ? -.68 : .34), .97 - hue * .68).multiplyScalar(light);
    });
    const index = spatialIndex(count, (i) => pos[i]!.x, (i) => pos[i]!.z, 64);
    const cards = distantTrees(far, sources, colors);
    return { speciesKey, variant, t, base, items, pos, keys, colors, index, branches, leaves, middle, roots, far, cards, blend, follower: followBand(blend),
      section, get cut() { return cut; } };
  });

  // The generator shares maps across silhouettes. Finish setting their
  // transforms before taking the first photograph.
  function preparePictures() {
    for (const prepare of pending) if (prepare()) pending.delete(prepare);
  }
  preparePictures();
  let refreshPictures = false;
  const restored = () => { refreshPictures = true; };
  renderer.domElement.addEventListener("webglcontextrestored", restored);
  cleanup.push(() => renderer.domElement.removeEventListener("webglcontextrestored", restored));

  const tmp = new THREE.Matrix4();
  const close: [number, number][] = [];
  let last = -10;
  let lastX = Infinity, lastZ = Infinity;
  let nearR = NEAR_R, lastRadius = 0;
  function update(x: number, z: number, time: number, visibility = FAR_R) {
    clock.value = time;
    const finish = Math.min(nearR * .81, 26);
    transition.value.set(x,z,(finish*.54)**2,finish**2);
    const move = Math.hypot(x - lastX, z - lastZ);
    const progress = Math.max(move / TREE_GUARD, (time - last) / .4);
    for (const sys of systems) sys.follower.advance(x, z, progress);
    if (pending.size) preparePictures();
    if (refreshPictures) {
      // Render targets have no CPU pixels for WebGL to upload again.
      for (const photograph of photographs) photograph();
      refreshPictures = false;
    }
    // In the mist skip fully obscured impostors. Allow for the camera offset,
    // the edges of a wide view and the width of the crown.
    const radius = Math.min(FAR_R, Math.max(treeQueryRadius(nearR), Math.ceil((visibility * 1.65 + 30) / 40) * 40));
    if (radius === lastRadius && (move < .8 || (time - last < .4 && move < TREE_GUARD))) return;
    last = time; lastX = x; lastZ = z; lastRadius = radius;
    const sections = chopped.sections?.size ? chopped.sections : undefined;
    const anyChopped = chopped.size > 0, near2 = treeQueryRadius(nearR) ** 2, far2 = radius * radius;
    for (const s of systems) {
      // only the trees around you are looked at: the nearest as full models, the rest as their picture
      close.length = 0;
      const distant = s.cards.include;
      s.index.near(x, z, radius, (i) => {
        const p = s.pos[i]!, d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 > far2 || (anyChopped && chopped.has(s.keys[i]!))) return;
        if (d2 < near2) close.push([d2, i]);
        else distant(i);
      });
      close.sort((a, b) => a[0] - b[0]);
      // In an unusually dense patch the first overflow tree, rather than
      // the nominal radius, is the last safe distance for both draw lists.
      const band = treeBand(nearR, Math.sqrt(close[NEARBY]?.[0] ?? Infinity));
      s.follower.select(band);
      let n = 0, near = 0, mid = 0, total = 0;
      if (s.cut) s.cut.count = 0;
      s.roots.reset();
      for (const [d2, i] of close) {
        if (total++ < NEARBY) {
          const tree = s.items[i * 2 + s.variant]!;
          s.roots.place(tree, d2);
          tmp.multiplyMatrices(tree, s.base);
          if (sections?.has(s.keys[i]!)) {
            s.section(tmp);
            continue;
          }
          if (d2 >= band.cardFrom ** 2) distant(i);
          // Never switch geometry until the near crown has fully morphed.
          const detailed = d2 < (finish + TREE_GUARD) ** 2;
          const canopy = detailed ? s.leaves : s.middle;
          const slot = detailed ? near++ : mid++;
          canopy.setColorAt(slot, s.colors[i]!);
          canopy.setMatrixAt(slot, tmp);
          s.branches.setMatrixAt(n, tmp);
          n++;
        } else distant(i);
      }
      if (s.cut) {
        s.cut.visible = s.cut.count > 0;
        if (s.cut.visible) s.cut.instanceMatrix.needsUpdate = true;
      }
      s.roots.finish();
      s.branches.count = n;
      s.leaves.count = near;
      s.middle.count = mid;
      s.cards.finish();
      for (const mesh of [s.leaves, s.middle]) {
        const color = mesh.instanceColor;
        if (!color || !mesh.count) continue;
        color.clearUpdateRanges(); color.addUpdateRange(0, mesh.count * 3); color.needsUpdate = true;
      }
      for (const [a, c] of [[s.branches.instanceMatrix, n], [s.leaves.instanceMatrix, near], [s.middle.instanceMatrix, mid]] as [THREE.InstancedBufferAttribute, number][]) {
        if (!c) continue;
        a.clearUpdateRanges(); a.addUpdateRange(0, c * 16); a.needsUpdate = true; // send only what is in use
      }
    }
  }
  const refresh: RealForest["refresh"] = moved => {
    if (moved) {
      const system = systems.find(s => s.speciesKey === moved.speciesKey && s.variant === moved.i % 2);
      system?.cards.invalidate(Math.floor(moved.i / 2));
    }
    last = -10;
    lastX = Infinity;
  };
  return { group, update, systems, dispose: () => cleanup.forEach(fn => fn()), refresh, reach: (r: number) => { nearR = r; refresh(); } } as RealForest;
}
