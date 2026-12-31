import test from "node:test";
import assert from "node:assert/strict";
import { meadowReach } from "../app/lib/game/meadowView.ts";

test("the cull encloses the last visible blade after the strongest diagonal pull", () => {
  for (const span of [36, 90]) {
    const reach = meadowReach(span);
    assert.ok(reach < span / 2 + 2);
    for (const pull of [.75, .82, .9]) {
      const shift = .975 * 1.7 * pull;
      const last = .48 * span / Math.SQRT2 + shift;
      assert.ok(Math.hypot(last, last) < reach);
    }
  }
});
