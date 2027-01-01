import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import * as T from "three";
import { meadowClump } from "../app/lib/game/meadowClump.ts";
const { distantMeadow, STAND_EDGE, GRASS, OATS } = await createJiti(import.meta.url).import("../app/lib/game/meadowDistance.ts");

test("meadow refills preserve every overlapping root, including its type and size", () => {
  const before = globalThis.document;
  const context = new Proxy({}, {get: () => () => {}});
  const parent = new T.Group();
  try {
    globalThis.document = {createElement: () => ({ getContext: () => context })};
    const mesh = meadowClump("grass", false);
    const meadow = distantMeadow(parent, Array(8).fill(mesh), {
      woodedAt: () => 0, pathDistance: () => 40, riverDistance: () => 30,
      surfaceHeight: () => 10, waterSurfaceAt: () => null, builtNear: () => false
    });
    const boxes = [];
    function step(x) {
      const close = meadow.begin(x, 0, boxes);
      meadow.finish();
      const {instanceCount, attributes: {aRoot, aStyle}} = parent.children[0].geometry;
      const seen = new Map();
      for (let i=0; i<instanceCount; i++) {
        const d = Math.hypot(aRoot.getX(i), aRoot.getZ(i));
        if (d >= 189) continue;
        if (aStyle.getZ(i) === GRASS || aStyle.getZ(i) === OATS) {
          assert.ok(aStyle.getX(i) < aStyle.getY(i) * 1.74, "short stalks must not form broad discs");
        }
        seen.set([aRoot.getX(i),aRoot.getZ(i)].join(), [aStyle.getX(i),aStyle.getY(i),aStyle.getZ(i)]);
      }
      assert.ok(close.some(p => Math.hypot(p.x-x,p.z) > STAND_EDGE));
      assert.ok([...seen.keys()].some(k => Math.hypot(...k.split(",").map(Number)) > 170));
      return seen;
    }
    const a=step(0), b=step(5);
    assert.deepEqual(b,a);
    meadow.dispose();
    mesh.dispose();
  } finally {
    if (before) globalThis.document = before;
    else delete globalThis.document;
  }
});