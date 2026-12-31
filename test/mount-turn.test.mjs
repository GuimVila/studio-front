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

test("the uphill forefoot clears an off-centre shelf without blocking a jump or retreat", () => {
  for (const boar of [false, true]) {
    for (const side of [-1, 1]) {
      const wall = (x, z) => x > 0.72 && z * side > 0.16 ? 2 : 0;
      for (const fps of [15, 30, 60, 120]) {
        const d = 3 / fps;
        // The narrow animal can glide diagonally off the corner.
        const [x, z] = mountedStep(0, 0, d, 0, 0, wall, boar);
        assert.ok(x <= d / 2 && side * z <= 0);
        assert.ok(Math.hypot(x, z) <= d);
        if (boar) assert.deepEqual([x,z], [0,0]);
        assert.deepEqual(mountedStep(0, 0, -d, 0, 0, wall, boar), [-d, 0]);
        assert.deepEqual(mountedStep(0, 0, d, 0, 2, wall, boar), [d, 0]);
        const hill = (x, z) => x * 0.65 + z * side * 0.55;
        assert.deepEqual(mountedStep(0, 0, d, 0, 0, hill, boar), [d, 0]);
      }
    }
  }
});

test("a pivot sweeps the width of both forelegs even with the muzzle clear", () => {
  for (const boar of [false, true]) {
    const shelf = (x, z) => x > 0.63 && x < 0.8 && z > 0.17 ? 2 : 0;
    const turn = mountedTurn(0, 0, Math.PI, Math.PI / 2, 0, shelf, boar);
    assert.ok(turn > Math.PI / 2 && turn < Math.PI);
    assert.equal(mountedTurn(0, 0, turn, Math.PI, 0, shelf, boar), Math.PI);
  }
});
