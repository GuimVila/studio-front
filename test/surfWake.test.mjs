import { test } from "node:test";
import assert from "node:assert/strict";
import { Texture } from "three";
import { createWake } from "../app/lib/game/surfWake.ts";

function points(mesh) {
  const geo = mesh.geometry,
    pos = geo.attributes.position;
  const out = [];
  for (let i = 0; i < geo.drawRange.count; i++) {
    const j = geo.index.getX(i);
    out.push([pos.getX(j), pos.getY(j), pos.getZ(j)]);
  }
  return out;
}

test("wake follows a sloping river through a turn, independently of board bob and frame rate", () => {
  for (const hz of [15, 30, 60, 120]) {
    const level = (x, z) => 3 + 0.09 * x - 0.11 * z;
    const wake = createWake(new Texture(), level);
    const geo = wake.mesh.geometry;
    const buffer = geo.attributes.position.array;
    for (let i = 0; i <= hz; i++) {
      const t = i / hz,
        a = t * 2,
        x = 10 * Math.sin(a),
        z = 10 * (1 - Math.cos(a));
      wake.step(t, x, level(x, z) + 0.08 * Math.sin(13 * t), z, Math.cos(a), Math.sin(a), 20);
    }
    const p = points(wake.mesh);
    assert.ok(wake.mesh.visible && p.length > 120);
    assert.equal(geo.attributes.position.array, buffer);
    const angles = [];
    for (const [x, y, z] of p) {
      assert.ok(y > level(x, z) && y < level(x, z) + 0.02);
      angles.push(Math.atan2(x, 10 - z));
    }
    assert.ok(Math.max(...angles) > 1.99 && Math.min(...angles) < 1.55);
    assert.ok(Math.min(...angles) > 1);
  }
});

test("jumps leave fading foam, never connect the two shores of an airborne gap", () => {
  const wake = createWake(new Texture(), () => 4);
  for (let i = 0; i <= 12; i++) wake.step(i / 60, i / 3, 4, 0, 1, 0, 20);
  wake.drift(0.27);
  const old = points(wake.mesh);
  assert.ok(old.length && old.every(([x]) => x <= 4));
  for (let i = 0; i < 5; i++) wake.step(0.32 + i / 60, 6 + i / 3, 4, 0, 1, 0, 20);
  const p = points(wake.mesh);
  assert.ok(p.some(([x]) => x <= 4) && p.some(([x]) => x >= 6));
  for (let i = 0; i < p.length; i += 3) {
    const tri = p.slice(i, i + 3);
    assert.ok(tri.every(([x]) => x <= 4) || tri.every(([x]) => x >= 6));
  }
  wake.drift(1.4);
  assert.equal(wake.mesh.visible, false);
  assert.equal(wake.mesh.geometry.drawRange.count, 0);
});

test("no wake on the banks, in a pool under a cliff or between distant rides", () => {
  const level = (x, z) => (x > 115 ? 0 : z > 0.46 ? null : 30);
  const wake = createWake(new Texture(), level);
  for (let i = 0; i <= 12; i++) wake.step(i / 60, i / 3, 30, 0, 1, 0, 20);
  const p = points(wake.mesh);
  assert.ok(p.length && p.every(([, y, z]) => z <= 0.46 && y > 30));
  for (let i = 0; i <= 30; i++) wake.step(0.21 + i / 60, 110 + i / 3, 30, 0, 1, 0, 20);
  const last = points(wake.mesh);
  assert.ok(last.length && last.every(([x]) => x >= 110 && x <= 115));
  wake.clear();
  assert.ok(!wake.mesh.visible && !points(wake.mesh).length);
});
