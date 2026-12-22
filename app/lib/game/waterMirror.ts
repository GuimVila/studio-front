// The reflection on the rivers: the world is drawn once more, upside down about the height of the water near you,
// into a small picture that the water shader reads. Rivers run downhill, so the picture is only right near that height;
// further up or down the river the water falls back to reflecting the sky alone.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mirror } from "./realistic";

export type WaterMirror = { draw: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, y: number) => void; off: () => void };

export function createWaterMirror(size = 512): WaterMirror {
  const plane = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: size, textureHeight: size, clipBias: 0.05, multisample: 0 });
  plane.rotation.x = -Math.PI / 2;
  const inverse = new THREE.Matrix4();
  mirror.tex.value = plane.getRenderTarget().texture;
  return {
    draw(renderer, scene, camera, y) {
      plane.position.set(camera.position.x, y, camera.position.z);
      plane.updateMatrixWorld(true);
      (plane.onBeforeRender as unknown as (r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.Camera) => void)(renderer, scene, camera);
      // the helper's matrix expects points in the plane's own space: ours are world positions
      mirror.matrix.value.copy((plane.material as THREE.ShaderMaterial).uniforms.textureMatrix!.value as THREE.Matrix4).multiply(inverse.copy(plane.matrixWorld).invert());
      mirror.y.value = y;
      mirror.on.value = 1;
    },
    off() { mirror.on.value = 0; },
  };
}
