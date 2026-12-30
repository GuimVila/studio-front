import test from "node:test";
import assert from "node:assert/strict";
import { meadowClump } from "../app/lib/game/meadowClump.ts";

for (const kind of ["grass", "oats", "thicket"]) {
  test(
    kind +
      " stays rooted, keeps its profile across seasons and fits the meadow stamp",
    () => {
      const summer = meadowClump(kind, false);
      const winter = meadowClump(kind, true);
      assert.deepEqual(
        winter.attributes.position.array,
        summer.attributes.position.array,
      );
      assert.notDeepEqual(
        winter.attributes.color.array,
        summer.attributes.color.array,
      );
      assert.ok(summer.attributes.normal.array.every(Number.isFinite));
      summer.computeBoundingBox();
      const { min, max } = summer.boundingBox;
      assert.ok(min.y < 0 && max.y > 0.72 && max.y < 1.15);
      assert.ok(
        min.x >= -0.53 && max.x <= 0.53 && min.z >= -0.53 && max.z <= 0.53,
      );
      assert.ok(summer.index.count / 3 <= 512);
      summer.dispose();
      winter.dispose();
    },
  );
}
