import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { windmill } from "../app/lib/game/windmill.ts";
import { mergeStatic } from "../app/lib/game/performance.ts";

test("the mill has six bowed sails, all clear of the masonry, and three moving draws", () => {
  const mill = new T.Group();
  const colors = {
    stone: 0x9b9187,
    ashlar: 0xc2b89e,
    render: 0xd9c899,
    wood: 0x936a3e,
    tile: 0xaf5533,
    iron: 0x28241f,
    dark: 0x181818,
  };
  const materials = Object.fromEntries(
    Object.entries(colors).map(([name, color]) => [name, new T.MeshStandardMaterial({ color })]),
  );
  const axle = windmill(mill, materials);
  const sail = axle.getObjectByName("Linen sails");
  assert.equal(mill.userData.blades, axle);
  assert.equal(axle.name, "blades");
  const vertices = sail.geometry.getAttribute("position");
  const sectors = new Set();
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i),
      z = vertices.getZ(i);
    const theta = Math.atan2(z, y);
    sectors.add(Math.floor((((theta + 2 * Math.PI) % (2 * Math.PI)) * 3) / Math.PI));
    assert.ok(Math.hypot(y, z) < axle.position.y - 1);
    assert.ok(axle.position.x + vertices.getX(i) > 3.3);
  }
  assert.equal(sectors.size, 6);
  sail.geometry.computeBoundingBox();
  assert.ok(sail.geometry.boundingBox.max.x - sail.geometry.boundingBox.min.x > 0.18);
  const fixed = mergeStatic(mill);
  assert.ok(fixed.length > 0);
  let draws = 0;
  axle.traverse((o) => {
    if (!o.isMesh) return;
    assert.ok(!fixed.includes(o));
    assert.ok(o.geometry.getAttribute("normal").array.every(Number.isFinite));
    draws++;
  });
  assert.equal(draws, 3);
  assert.equal(sail.parent, axle);
});
