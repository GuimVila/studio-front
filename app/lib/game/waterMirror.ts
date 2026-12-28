// The reflection on the rivers: the world is drawn once more, upside down about the height of the water near you,
// into a small picture that the water shader reads. Rivers run downhill, so the picture is only right near that height;
// further up or down the river the water falls back to reflecting the sky alone.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mirror } from "./realistic";
import { RiverCrop, RiverView } from "./riverView";
import type { TerrainCover } from "./terrainView";

export type WaterMirror = ReturnType<typeof createWaterMirror>;

export function createWaterMirror(meshes: THREE.Mesh[], size = 512) {
  const plane = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: size, textureHeight: size, clipBias: 0.05, multisample: 0 });
  plane.rotation.x = -Math.PI / 2;
  const inverse = new THREE.Matrix4();
  mirror.tex.value = plane.getRenderTarget().texture;
  const water = new RiverView(meshes, size);
  const crop = new RiverCrop();
  const target = plane.getRenderTarget();
  return {
    get active() { return mirror.on.value === 1; },
    needsDraw(camera: THREE.Camera, y: number, reuse: boolean, cover?: TerrainCover) {
      if (reuse && mirror.on.value && water.select(camera, mirror.y.value, true, cover) === "reuse") return false;
      if (water.select(camera, y, false, cover) === "off") {
        mirror.on.value = 0;
        return false;
      }
      target.scissor.copy(water.rect);
      target.scissorTest = water.rect.z < size || water.rect.w < size;
      return true;
    },
    draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, y: number, cover?: TerrainCover) {
      plane.position.set(camera.position.x, y, camera.position.z);
      plane.updateMatrixWorld(true);
      const previous = cover?.river;
      crop.prepare(plane.getReflectionCamera(camera), target.scissor, size);
      if (cover) cover.river = crop;
      try {
        crop.render(scene, target, () => {
          (plane.onBeforeRender as unknown as (r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.Camera) => void)(renderer, scene, camera);
        });
      } finally {
        if (cover) cover.river = previous;
      }
      // the helper's matrix expects points in the plane's own space: ours are world positions
      mirror.matrix.value.copy((plane.material as THREE.ShaderMaterial).uniforms.textureMatrix!.value as THREE.Matrix4).multiply(inverse.copy(plane.matrixWorld).invert());
      mirror.y.value = y;
      mirror.on.value = 1;
    },
    off() { mirror.on.value = 0; },
    releaseTarget() {
      mirror.on.value = 0;
      target.dispose();
    },
    dispose() {
      if (mirror.tex.value === target.texture) {
        mirror.on.value = 0;
        mirror.tex.value = null;
      }
      plane.geometry.dispose();
      plane.dispose();
    },
  };
}
