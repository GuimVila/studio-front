import * as THREE from "three";
import type { Daylight } from "./sky";

const noon = new THREE.Color("#fff3de"),
  lowSun = new THREE.Color("#ffba73"),
  moon = new THREE.Color("#95baff");
const blue = new THREE.Color("#adcffb"),
  twilight = new THREE.Color("#7385b1"),
  night = new THREE.Color("#5f86c8");
const ground = new THREE.Color("#a68865"),
  darkSoil = new THREE.Color("#383656");
const cloud = new THREE.Color("#c0c6d0");
const right = new THREE.Vector3(),
  up = new THREE.Vector3();

// Anchor the directional shadow camera on a whole texel in the light's
// coordinate system. Rounding world x/z drags the penumbra over the terrain.
export function followLight(light: THREE.DirectionalLight, dir: THREE.Vector3, p: { x: number; y: number; z: number }, scrollDepth = false) {
  const view = light.shadow.camera;
  const unit = (view.right - view.left) / light.shadow.mapSize.x;
  right.set(dir.z, 0, -dir.x);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(dir, right);
  const target = light.target.position.set(p.x, p.y, p.z);
  for (const axis of [right, up]) {
    const value = target.dot(axis);
    target.addScaledVector(axis, Math.round(value / unit) * unit - value);
  }
  // An orthographic light can move along its own axis without changing
  // the projected XY coordinates. Keep the depth origin fixed between
  // two-metre steps so a copied depth has exactly the same meaning.
  const along = target.dot(dir);
  const offset = scrollDepth ? 2 * Math.round(along / 2) - along : 0;
  light.position.copy(target).addScaledVector(dir, 110 + offset);
}

// Separate the solar disc, sky, ground bounce and indirect HDR contribution.
// Twilight keeps its own diffuse light through the sun-to-moon hand-off.
export function outdoorLight(
  scene: THREE.Scene,
  key: THREE.DirectionalLight,
  fill: THREE.HemisphereLight | undefined,
  sky: Daylight,
  overcast: number,
  indoors: boolean,
) {
  const { sun, dusk, night: dark, dir } = sky;
  const direct = 1 - 0.9 * overcast;
  const warm = Math.max(dusk, 1 - THREE.MathUtils.smoothstep(dir.y, 0.06, 0.46));
  const day = sun > 0.02;
  key.color.copy(day ? noon : moon);
  if (day) key.color.lerp(lowSun, warm * (1 - overcast * 0.75)).lerp(cloud, overcast * 0.64);
  key.intensity = day ? 4.65 * sun * direct : 1.29 * dark * (1 - 0.68 * overcast);
  key.shadow.radius = 1.32 + overcast * 2.4 + (day ? warm * 0.45 : 0.87);
  if (fill) {
    fill.color
      .copy(twilight)
      .lerp(blue, sun)
      .lerp(night, dark)
      .lerp(cloud, overcast * sun * 0.8);
    fill.groundColor.copy(ground).lerp(darkSoil, Math.max(dark, 1 - sun));
    fill.intensity = 0.94 + 0.24 * dusk + 0.76 * overcast * sun - 0.08 * dark;
  }
  // The HDR was taken in broad daylight. Let the moon provide the night colour.
  scene.environmentIntensity = indoors ? 0.135 + sun * 0.28 : 0.123 + 0.32 * sun + 0.07 * dusk;
  scene.backgroundIntensity = 0.025 + 0.87 * sun;
}
