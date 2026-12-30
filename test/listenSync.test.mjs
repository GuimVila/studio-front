import test from "node:test";
import assert from "node:assert/strict";
import { matchPosition } from "../app/utils/listenSync.ts";

test("the same beat is reached in recordings at 120 and 119 beats per minute", () => {
  const beats = 60;
  const fast = [0, beats * 60 / 120];
  const slow = [0, beats * 60 / 119];
  for (let beat = 0; beat <= beats; beat++) {
    const inFast = beat * 60 / 120;
    const inSlow = beat * 60 / 119;
    assert.ok(Math.abs(matchPosition(inFast, fast, slow) - inSlow) < 1e-9);
    assert.ok(Math.abs(matchPosition(inSlow, slow, fast) - inFast) < 1e-9);
  }
});

test("matching moments in between keep a freely played recording in step", () => {
  const free = [0, 9, 21, 30];
  const steady = [0, 10, 20, 30];
  assert.equal(matchPosition(9, free, steady), 10);
  assert.equal(matchPosition(15, free, steady), 15);
  assert.equal(matchPosition(25.5, free, steady), 25);
});

test("positions outside the excerpt stay at its ends", () => {
  assert.equal(matchPosition(-1, [0, 30], [2, 32.25]), 2);
  assert.equal(matchPosition(40, [0, 30], [2, 32.25]), 32.25);
});
