import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
test("a saved test bridge does not select different rivers or coast", async () => {
  const previous = globalThis.window;
  const reads = [];
  globalThis.window = { localStorage: { getItem(key) {
    reads.push(key);
    return key === "game-survival-v1" ? '{"builds":[{"id":"bridgeWood"}]}' : null;
  } } };
  try {
    const { riverCourses, waterSurfaceAt } = await loader.import("../app/lib/game/world3d.ts");
    const { sils, tenes, fogars, seaLevel } = await loader.import("../app/lib/game/hydrography.ts");
    assert.ok(!reads.some(key => /survival|supervivencia/.test(key)));
    const rivers = riverCourses();
    for (const [index, [x, z]] of [[0, fogars], [8, tenes], [11, sils]]) {
      assert.ok(rivers[index].points.some(p => Math.hypot(p.x - x, p.y - z) < 4));
      assert.notEqual(waterSurfaceAt(x, z), null);
    }
    assert.equal(waterSurfaceAt(1170, 560), seaLevel);
  } finally {
    if (previous) globalThis.window = previous;
    else delete globalThis.window;
  }
});

test("wading follows the wide river even when the narrow tributary is closer", async () => {
  const { riverCourses, surfaceHeight: height, waterSurfaceAt } = await loader.import("../app/lib/game/world3d.ts");
  // At this fork the character could run on a submerged bank between
  // two wading steps. Check both the water and the dry tip of the bank.
  const level=riverCourses()[2].alt.at(-1)-.4;
  for(const [x,z] of [[578,88],[579,88],[580,88],[581,88]]) {
    assert.ok(level-height(x,z)>.15);
    assert.equal(waterSurfaceAt(x,z),level);
  }
  assert.ok(height(578,86)>level);
  assert.equal(waterSurfaceAt(578,86),null);
});
