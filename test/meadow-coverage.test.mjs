import test from "node:test";
import assert from "node:assert/strict";
import { MASK_SIDE, MASK_SPAN, paintPlots } from "../app/lib/game/plotMask.ts";
import { cleared, plantWindow } from "../app/lib/game/plantPatches.ts";
import { plantScatter } from "../app/lib/game/plantScatter.ts";

const land = {
  heightAt: () => 3,
  surfaceHeight: () => 3,
  pathDistance: () => 8,
  woodedAt: () => 0,
  riverDistance: () => 99,
  builtNear: () => false,
  waterSurfaceAt: () => null,
};
test("near and distant plant roots retain their scale after three steps, even in a dense patch", () => {
  const window = plantWindow(land, false);
  const a = window(0, 0, 46, []);
  const b = window(0, 3, 46, []);
  assert.ok(a.length > 1000);
  const next = new Map(b.map((p) => [p.x, p.scale]));
  for (const p of a) if (Math.hypot(p.x, p.z) < 40) assert.equal(p.scale, next.get(p.x));
  const scatter = plantScatter(land, 1.7, 46, 170, 0.8, 11, () => 1);
  const band = { z: 0 };
  const cover = (z, blocks) => {
    const positions = new Map();
    const count = scatter(
      0,
      z,
      (_, p, size) => {
        assert.equal(size, p.size);
        positions.set(p.x, size);
      },
      blocks,
      band,
    );
    assert.ok(band.z > 10 && band.z < 46);
    assert.equal(count, 170);
    return positions;
  };
  const full = cover(0);
  const moved = cover(3);
  assert.ok([...full].filter(([x, size]) => moved.get(x) === size).length > 110);
  const kept = cover(0, (x, z) => Math.abs(x) < 4 && Math.abs(z) < 5);
  assert.ok(kept.size === full.size);
  assert.ok([...full.keys()].some((x) => !kept.has(x)));
  assert.deepEqual(cover(0), full);
});
test("the 17th building clears the meadow too, even with rotated walls and after moving it", () => {
  const mask = new Uint8Array(MASK_SIDE * MASK_SIDE),
    k = MASK_SIDE / MASK_SPAN;
  const plots = Array.from({ length: 16 }, (_, i) => [-56 + 6 * i, -18, 0.9, 2.4, 0.32]);
  const home = [31, 12, Math.PI * 0.22, 3.55, 4.22];
  const sample = (x, z) => mask[Math.floor((z + 64) * k) * MASK_SIDE + Math.floor((x + 64) * k)];
  paintPlots(mask, -64, -64, [...plots, home]);
  for (let x = 23; x < 39; x += 0.15)
    for (let z = 4; z < 20; z += 0.15) {
      if (cleared(x, z, [home], 0)) assert.equal(sample(x, z), 255);
      if (!cleared(x, z, [home], 0.5)) assert.equal(sample(x, z), 0);
    }
  paintPlots(mask, -64, -64, plots);
  assert.equal(sample(31, 12), 0);
  assert.ok(plots.every(([x, z]) => sample(x, z) === 255));
});
