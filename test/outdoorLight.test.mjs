import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { outdoorLight, followLight } from "../app/lib/game/outdoorLight.ts";
import { daylight } from "../app/lib/game/sky.ts";
import { mergeStatic } from "../app/lib/game/performance.ts";

const day = new Date(2026, 11, 27, 12);
function lightAt(hour, cloud = 0, indoors = false) {
  const scene = new THREE.Scene(),
    key = new THREE.DirectionalLight(),
    fill = new THREE.HemisphereLight();
  outdoorLight(scene, key, fill, daylight(day, hour), cloud, indoors);
  return { scene, key, fill };
}

test("low sun warms the key, moonlight cools it and daylight HDR does not light the room at night", () => {
  const noon = lightAt(12),
    late = lightAt(16),
    night = lightAt(22);
  assert.ok(late.key.color.b / late.key.color.r < noon.key.color.b / noon.key.color.r);
  assert.ok(night.key.color.b > night.key.color.r);
  assert.ok(night.key.intensity > 0 && night.key.intensity < noon.key.intensity);
  assert.ok(night.scene.backgroundIntensity < noon.scene.backgroundIntensity * 0.1);
  assert.ok(lightAt(22, 0, true).scene.environmentIntensity < lightAt(12, 0, true).scene.environmentIntensity);
});

test("cloud softens the sun and increases diffuse light", () => {
  const clear = lightAt(12),
    grey = lightAt(12, 1);
  assert.ok(grey.key.intensity < clear.key.intensity);
  assert.ok(grey.key.shadow.radius > clear.key.shadow.radius);
  assert.ok(grey.fill.intensity > clear.fill.intensity);
});

test("shadow projection stays anchored for subpixel movements and moves one texel at a time", () => {
  const light = new THREE.DirectionalLight();
  light.shadow.mapSize.set(2048, 2048);
  const c = light.shadow.camera,
    unit = (c.right - c.left) / light.shadow.mapSize.x;
  for (const dir of [daylight(day, 8).dir, daylight(day, 12).dir, daylight(day, 20).dir, new THREE.Vector3(0, 1, 0)]) {
    const u = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
    if (!u.lengthSq()) u.set(1, 0, 0);
    const v = new THREE.Vector3().crossVectors(dir, u);
    for (const axis of [u, v]) {
      const p = new THREE.Vector3(461.75, 50.4, -129);
      followLight(light, dir, p);
      const start = light.target.position.clone();
      assert.ok(start.distanceTo(p) < unit);
      for (const delta of [0.25, 0.76, 1.34]) {
        followLight(light, dir, start.clone().addScaledVector(axis, unit * delta));
        const expect = start.clone().addScaledVector(axis, unit * Math.round(delta));
        assert.ok(expect.distanceTo(light.target.position) < 1e-8);
        assert.ok(light.position.clone().sub(light.target.position).normalize().distanceTo(dir) < 1e-8);
      }
    }
  }
});

test("the upper storey can light up independently after batching the farmhouse", () => {
  const room = new THREE.Group(),
    map = new THREE.Texture();
  const panes = [0, 1].map(
    () => new THREE.MeshStandardMaterial({ emissiveMap: map, emissive: 0xffae52, emissiveIntensity: 0 }),
  );
  for (const pane of panes) for (let i = 0; i < 2; i++) room.add(new THREE.Mesh(new THREE.PlaneGeometry(), pane));
  mergeStatic(room);
  panes[0].emissiveIntensity = 1;
  assert.deepEqual(room.children.map((mesh) => mesh.material.emissiveIntensity).sort(), [0, 1]);
});
