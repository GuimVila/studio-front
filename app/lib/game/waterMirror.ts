// The reflection on the rivers: the world is drawn once more, upside down about the height of the water near you,
// into a small picture that the water shader reads. Rivers run downhill, so the picture is only right near that height;
// further up or down the river the water falls back to reflecting the sky alone.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mirror } from "./realistic";
import { riverCourses, POOLS, waterLevel } from "./world3d";

const view = new THREE.Frustum(), vp = new THREE.Matrix4();
// Include both banks and the bend between samples. These bounds are in
// world space, just like the surface projected by the water material.
function waterBounds() {
  const segments = POOLS.map(([x, z, r]) => new THREE.Sphere(new THREE.Vector3(x, waterLevel(x, z) + .3, z), r + 1));
  for (const { points, alt, halfWidth } of riverCourses()) {
    for (let i = 0; i + 2 < points.length; i += 4) {
      const bounds = new THREE.Box3();
      for (let j = i; j <= i + 4 && j < points.length; j += 2) {
        const p = points[j]!;
        bounds.expandByPoint(new THREE.Vector3(p.x, alt[j]! - .4, p.y));
      }
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      sphere.radius += halfWidth(i + 4) + .4;
      segments.push(sphere);
    }
  }
  return segments;
}


export type WaterMirror = { visible: (camera: THREE.Camera, y: number) => boolean; draw: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, y: number) => void; off: () => void };

export function createWaterMirror(size = 512): WaterMirror {
  const plane = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: size, textureHeight: size, clipBias: 0.05, multisample: 0 });
  plane.rotation.x = -Math.PI / 2;
  const inverse = new THREE.Matrix4();
  mirror.tex.value = plane.getRenderTarget().texture;
  const water = waterBounds();
  return {
    visible(camera, y) {
      view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const s of water) {
        if (s.center.distanceToSquared(camera.position) > (46 + s.radius) ** 2) continue;
        if (Math.abs(s.center.y - y) <= s.radius + 2.2 && view.intersectsSphere(s)) return true;
      }
      return false;
    },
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
