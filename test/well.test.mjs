import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import * as T from "three";
import { bucketReach } from "../app/lib/game/shore.ts";
import { irrigate, wateringArc } from "../app/lib/game/irrigation.ts";
const load = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { buildStructure, showPieces, defaultBuildMaterials, costOf } =
  await load.import("../app/lib/game/building.ts");
const { seatWell, turnWell } = await load.import("../app/lib/game/drawWell.ts");

test("five independent stages, batched stonework and foundations that follow the lowest bank", () => {
  const well = buildStructure("well", defaultBuildMaterials());
  assert.deepEqual(costOf("well"), { branch: 0, log: 5, stone: 18 });
  assert.deepEqual(
    well.pieces.map((p) => [p.needs, p.qty]),
    [
      ["stone", 6],
      ["stone", 6],
      ["stone", 6],
      ["log", 3],
      ["log", 2],
    ],
  );
  showPieces(well, 5, "site");
  let draws = 0;
  well.group.traverseVisible((o) => {
    if (!o.isMesh) return;
    draws++;
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  });
  assert.ok(draws > 0 && draws <= 15);
  for (const [x, rot, slope] of [
    [0, 0, 0.42],
    [1, 1.4, 0],
    [4, 0.3, -0.24],
  ]) {
    const y = (x) => 6 + x * slope;
    seatWell(well.group, x, 7, rot, y);
    well.group.updateMatrixWorld(true);
    const foot = new T.Box3().setFromObject(well.group.getObjectByName("wellFoundation"));
    assert.ok(foot.min.y <= Math.min(y(x - 0.91), y(x + 0.91)));
    assert.ok(foot.max.y > Math.max(y(x - 0.91), y(x + 0.91)) - 0.05);
  }
  well.dispose();
});
test("rope remains taut from windlass to handle throughout the lift and returns to rest", () => {
  const well = buildStructure("well", defaultBuildMaterials());
  const get = (name) => well.group.getObjectByName(name);
  const bucket = get("wellBucket"),
    axis = get("wellWindlass"),
    line = get("wellLine");
  const heights = [];
  for (let i = 0; i <= 100; i++) {
    turnWell(well.group, i / 100);
    heights.push(bucket.position.y);
    assert.ok(Math.abs(line.position.y + line.scale.y / 2 - axis.position.y) < 1e-6);
    assert.ok(Math.abs(line.position.y - line.scale.y / 2 - bucket.position.y - 0.405) < 1e-6);
    assert.ok(line.scale.y > 0);
  }
  assert.ok(Math.min(...heights) < 0.248 && Math.max(...heights) > 0.88);
  assert.equal(heights[0], heights.at(-1));
  assert.equal(axis.rotation.z, 0);
  well.dispose();
});
test("one pour halves only the time left on the player's growing plots within four metres", () => {
  const plot = (x, extra = {}) => ({ x, z: 1, ripeAt: 1300, ...extra });
  const focus = plot(0),
    edge = plot(4, { ripeAt: 1271 }),
    remote = plot(2, { owner: 2 }),
    ripe = plot(1, { ripeAt: 900 });
  const skipped = [remote, ripe, plot(4.01), plot(3, { watered: true }), plot(1, { ripeAt: undefined })];
  const plots = [focus, edge, ...skipped];
  const copy = structuredClone(skipped);
  assert.deepEqual(irrigate(focus, plots, 1000), [focus, edge]);
  assert.equal(focus.ripeAt, 1150);
  assert.equal(edge.ripeAt, 1136);
  assert.deepEqual(skipped, copy);
  assert.deepEqual(irrigate(focus, plots, 1010), []);
  assert.deepEqual(irrigate(remote, plots, 1010), []);
  assert.deepEqual(irrigate(ripe, plots, 1010), []);
});
test("the watering arc finishes cleanly at low frame rates and can be reused", () => {
  const arc = wateringArc(),
    g = new T.Group();
  g.position.set(1, 2, 3);
  g.rotation.y = 1.6;
  for (const dt of [0.01, 0.05, 0.143]) {
    arc.pour({ x: 1, y: 2, z: 5 }, g);
    arc.update(0.22);
    assert.ok(arc.mesh.visible && arc.mesh.count > 0);
    for (let i = 0; i < 130; i++) arc.update(dt);
    assert.ok(!arc.mesh.visible && arc.mesh.count === 0);
  }
  arc.dispose();
});
test("all iris patches mark reachable water, clear under construction and share one draw", async () => {
  const { riverIris } = await load.import("../app/lib/game/riverIris.ts");
  const { waterSurfaceAt, surfaceHeight } = await load.import("../app/lib/game/world3d.ts");
  const { nearestRiver } = await load.import("../app/lib/game/surf.ts");
  const sites = JSON.parse(readFileSync(new URL("../app/lib/game/irisBanks.json", import.meta.url), "utf8"));
  assert.ok(sites.length > 70);
  for (const [x, y, z] of sites) {
    assert.equal(waterSurfaceAt(x, z), null);
    assert.ok(Math.abs(surfaceHeight(x, z) - y) < 0.002);
    assert.ok(bucketReach({ x, y, z }, nearestRiver(x, z, 9), waterSurfaceAt, surfaceHeight));
  }
  const [x, y, z] = sites[0],
    irises = riverIris(),
    plots = [];
  irises.update(x, z, plots);
  const n = irises.mesh.count,
    v = irises.mesh.instanceMatrix.version;
  assert.ok(n > 0 && n < sites.length);
  irises.update(x + 1, z, plots);
  assert.equal(irises.mesh.instanceMatrix.version, v);
  irises.update(x, z, [[x, z, 0, 1.5, 1.5]]);
  assert.equal(irises.mesh.count, n - 1);
  assert.ok(!bucketReach({ x, y: y + 2, z }, nearestRiver(x, z, 9), waterSurfaceAt, surfaceHeight));
  irises.dispose();
});
