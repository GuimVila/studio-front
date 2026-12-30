import test from "node:test";
import assert from "node:assert/strict";
import { clock, signed } from "../app/lib/game/raceClock.ts";

test("the stopwatch carries rounded tenths at minute boundaries", () => {
  for (const [seconds, expected] of [
    [-0.01, "0:00,0"],
    [0, "0:00,0"],
    [9.97, "0:10,0"],
    [59.94, "0:59,9"],
    [59.95, "1:00,0"],
    [59.999, "1:00,0"],
    [119.98, "2:00,0"],
    [602, "10:02,0"],
  ])
    assert.equal(clock(seconds), expected);
});

test("photo finishes never display a negative zero", () => {
  assert.equal(signed(-0.049), "0,0 s");
  assert.equal(signed(0.049), "0,0 s");
  assert.equal(signed(-0.16), "−0,2 s");
  assert.equal(signed(0.16), "+0,2 s");
});
