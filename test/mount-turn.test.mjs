import test from "node:test";
import assert from "node:assert/strict";
import { MOUNT_REACH, mountedStep, mountedTurn, turnTowards } from "../app/lib/game/movement.ts";

const ledge = (x) => 4 + Math.max(0, Math.min(1, x)) * 6;

test("the muzzle stays outside a bank when the stopped rider pivots into it", () => {
  for (const fps of [15, 30, 60, 120]) {
    for (const side of [-1, 1]) {
      const wall = (x) => ledge(x * side);
      let dir = 0;
      for (let i = 0; i < fps; i++) {
        const requested = turnTowards(dir, side, 0, 1 / fps);
        dir = mountedTurn(-0.96 * side, 0, dir, requested, 4, wall);
        assert.ok(wall(-0.96 * side + 2 * Math.sin(dir)) < 4.4);
      }
      assert.ok(Math.abs(dir) > 0.3);
      for (let i = 0; i < fps; i++) {
        const requested = turnTowards(dir, -side, 0, 1 / fps);
        dir = mountedTurn(-0.96 * side, 0, dir, requested, 4, wall);
      }
      assert.ok(-side * Math.sin(dir) > 0.99);
    }
  }
});

test("oblique input along a cliff retains the tangent part of the stride", () => {
  for (const fps of [15, 30, 60, 120]) {
    let x = -3,
      z = 0;
    for (let i = 0; i < fps; i++) {
      [x, z] = mountedStep(x, z, x + 7 / fps, z + 7 / fps, 4, ledge);
      assert.ok(x < -1.4);
    }
    assert.ok(Math.abs(z - 7) < 1e-6);
  }
});

test("a boar can turn out of a bad save, climb a continuous slope and clear a low ridge in the air", () => {
  const away = mountedTurn(-0.18, 0, Math.PI / 2, -Math.PI / 2, 4, ledge, true);
  assert.ok(Math.sin(away) < 0);
  const rise = (x) => Math.max(0, x - 1) * 0.86;
  assert.deepEqual(mountedStep(0, 0, 0.1, 0, 0, rise, true), [0, 0]);
  assert.deepEqual(mountedStep(0, 0, 0.1, 0, 2, rise, true), [0.1, 0]);
  assert.deepEqual(
    mountedStep(0, 0, 0.1, 0, 0, (x) => x * 0.7, true),
    [0.1, 0],
  );
  assert.equal(
    mountedTurn(0, 0, -Math.PI + 0.02, Math.PI - 0.02, 0, () => 0, true),
    Math.PI - 0.02,
  );
  const angle = mountedTurn(-1, 0, 0, Math.PI, 4, ledge);
  assert.ok(ledge(-1 + MOUNT_REACH * Math.sin(angle)) < 4.55);
});
