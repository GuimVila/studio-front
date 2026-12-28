import test from "node:test";
import assert from "node:assert/strict";
import { heathShrub } from "../app/lib/game/heath.ts";
import { heathCover, heathEdges, plantPatches } from "../app/lib/game/plantPatches.ts";

const high = {
  surfaceHeight: () => 73,
  waterSurfaceAt: () => null,
  pathDistance: () => 20,
  riverDistance: () => 30,
  builtNear: () => false,
  woodedAt: () => 0,
};

test("heath grows on open uplands, leaving paths, crests and wet woodland clear", () => {
  const habitat = (changes) =>
    plantPatches({ ...high, ...changes }, -170, -123, 18, [], true).filter((p) => p.heath);
  assert.deepEqual(new Set(habitat({}).map((p) => p.heath)), new Set(["heather", "broom"]));
  for (const overrides of [
    { surfaceHeight: () => 27 },
    { surfaceHeight: () => 95 },
    { riverDistance: () => 2 },
    { woodedAt: () => 1 },
    { builtNear: () => true },
    { pathDistance: () => 0 },
    { waterSurfaceAt: () => 80 },
  ])
    assert.equal(habitat(overrides).length, 0);
  for (let x = -40; x <= 40; x++) {
    for (let y = 0; y < 110; y++) {
      const cover = heathCover(x, 27, y);
      assert.ok(cover >= 0 && cover <= 1);
      if (y <= 33 || y >= 91) assert.equal(cover, 0);
    }
  }
});

test("distant plants fade against each species' first excluded root", () => {
  const patch = ["broom", "heather", "broom", "heather", "broom", "broom"].map((heath, i) => ({
    heath,
    distance: 5 + i,
  }));
  assert.deepEqual(heathEdges(patch, 18, 2), { broom: 9, heather: 18 });
  assert.deepEqual(heathEdges(patch, 18, 1), { broom: 7, heather: 8 });
});

test("flowering changes the tips of the same stems and stays below 750 triangles per clump", () => {
  for (const kind of ["broom", "heather"]) {
    const winter = heathShrub(kind, "winter"),
      summer = heathShrub(kind, "summer");
    assert.deepEqual(winter.attributes.position.array, summer.attributes.position.array);
    assert.ok(winter.index.count / 3 <= 750);
    assert.notDeepEqual(winter.attributes.color.array, summer.attributes.color.array);
    assert.ok(winter.attributes.normal.array.every(Number.isFinite));
  }
});
