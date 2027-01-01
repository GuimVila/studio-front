import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { apiary, takeHoney, approachComb } from "../app/lib/game/apiary.ts";
import { siteReach, workExtent } from "../app/lib/game/siteReach.ts";
import { serving } from "../app/lib/game/movement.ts";

test("the wild comb is observed through the opening, never through the trunk or from above", () => {
  assert.equal(approachComb(0, 5, 0), true);
  assert.equal(approachComb(0, -2, 0), false);
  assert.equal(approachComb(4, 2, 0), false);
  assert.equal(approachComb(0, 2, 4), false);
});
test("pollination follows the closest complete hive, stops at six metres and never stacks or crosses ownership", () => {
  const bees = apiary();
  const bed = { x: -1, z: -2 };
  const first = { x: 5, z: -2 },
    second = { x: 1, z: 1 },
    friend = { x: 0, z: -2, owner: 7 };
  bees.beds.add(bed);
  bees.hives.add(first);
  bees.hives.add(friend);
  assert.equal(bees.hiveFor(bed), first);
  assert.equal(bees.bedFor(first), bed);
  assert.equal(bees.bedFor(friend), undefined);
  bees.hives.add(second);
  assert.equal(bees.hiveFor(bed), second);
  bees.remove(second);
  first.x += 0.01;
  assert.equal(bees.hiveFor(bed), undefined);
  bees.remove(bed);
  assert.equal(bees.bedFor(first), undefined);
});
test("a full hive waits, survives a move and reload, pays once and never takes another player's honey", () => {
  const hive = { ripeAt: 180001 };
  assert.equal(takeHoney(hive, 180000, 180000), false);
  assert.equal(takeHoney({ ...hive, owner: 1 }, 180001, 180000), false);
  assert.equal(takeHoney(hive, 1e9, 180000), true);
  const moved = JSON.parse(JSON.stringify({ ...hive, x: 99, z: 9 }));
  assert.equal(takeHoney(moved, 1e9, 180000), false);
  assert.equal(takeHoney(moved, 1e9 + 180000, 180000), true);
  assert.equal(takeHoney({}, 123, 180000), false);
  assert.deepEqual(serving("honey", 95, 99), { energy: 5, health: 1 });
});
test("a cached work area keeps every reachable corner and honours moves, removal, and insertion order", () => {
  const plots = Array.from({ length: 200 }, (_, i) => ({
    x: (i % 20) * 7 - 70,
    z: Math.floor(i / 20) * 7 - 35,
    extent: 2 + (i % 8),
  }));
  let calls = 0;
  const nearby = siteReach(plots, (p) => {
    calls++;
    return p.extent;
  });
  const exact = (p, x, z) => Math.hypot(p.x - x, p.z - z) <= p.extent;
  let count = 0;
  for (let i = 0; i < 600; i++) {
    const x = -62 + i * 0.21,
      z = Math.sin(i * 0.05) * 24,
      group = nearby(x, z, 0);
    count += group.length;
    assert.deepEqual(
      group.filter((p) => exact(p, x, z)),
      plots.filter((p) => exact(p, x, z)),
    );
  }
  assert.ok(count < plots.length * 600 * 0.15);
  assert.ok(calls < plots.length * 600 * 0.25);
  const target = plots[0];
  target.x = 63;
  target.z = -24;
  assert.equal(nearby(63, -24, 1)[0], target);
  plots.shift();
  assert.ok(!nearby(63, -24, 2).includes(target));
  plots.length = 4;
  assert.equal(nearby(0, 0, 3), plots);
});
test("flight geometry uses one bounded batch, has finite transforms and disappears at rest", async () => {
  const { foragers, wildComb, honeyJar } = await createJiti(
    import.meta.url,
  ).import("../app/lib/game/hiveModel.ts");
  const swarm = foragers();
  swarm.begin();
  for (let i = 0; i < 12; i++) swarm.flight(38, 1, 1, 1, 4, 0.5, 3, 1, 10);
  swarm.end();
  assert.equal(swarm.mesh.count, 32);
  assert.ok(swarm.mesh.visible);
  assert.ok(swarm.mesh.instanceMatrix.array.every(Number.isFinite));
  for (const art of [wildComb(), honeyJar(), swarm.mesh]) {
    art.traverse((o) => {
      if (o.isMesh) {
        assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
      }
    });
  }
  swarm.begin();
  swarm.end();
  assert.equal(swarm.mesh.visible, false);
  swarm.dispose();
});

test("a half-built item across a room and the corner of a rotated field remain candidates", () => {
  const chair = { x: 14, z: 0, extent: workExtent(0.6, false, true) };
  const field = { x: 9.39, z: 0, extent: workExtent(2, true) };
  const far = { x: 30, z: 0, extent: 1 };
  const sites = [chair, field, ...Array(9).fill(far)];
  const near = siteReach(sites, (s) => s.extent);
  near(0, 0, 1);
  assert.deepEqual(near(4, 0, 1), [chair, field]);
  chair.extent = workExtent(0.6, false);
  assert.deepEqual(near(4, 0, 2), [field]);
});
