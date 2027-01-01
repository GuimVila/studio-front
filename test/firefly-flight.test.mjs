import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as T from "three";
import {
  glowCircuit,
  inSwarm,
  nextSwarm,
  glowTrail,
  readFlight,
  flightTime,
  FLIGHT_SECONDS,
} from "../app/lib/game/fireflyFlight.ts";
import { SiteLights } from "../app/lib/game/siteLights.ts";

const loader = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const meadow = { x: -470, z: 400 };
test("every leg runs over dry ground within the real clearing, including the return", async () => {
  const world = await loader.import("../app/lib/game/world3d.ts");
  const path = glowCircuit(world.WONDERS.clearing, world.surfaceHeight);
  assert.equal(path.length, 5);
  assert.equal(path.at(-1), path[0]);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    for (let n = 0; n <= 40; n++) {
      const x = a.x + ((b.x - a.x) * n) / 40,
        z = a.z + ((b.z - a.z) * n) / 40;
      assert.equal(world.waterSurfaceAt(x, z), null);
      assert.ok(
        Math.hypot(x - meadow.x, z - meadow.z) < world.WONDERS.clearing.r,
      );
    }
  }
});
test("blocked targets move without overlapping, and an inaccessible circuit never starts", () => {
  const path = glowCircuit(meadow, (x, z) =>
    Math.hypot(x - meadow.x, z - meadow.z) < 4 ? null : 1,
  );
  assert.equal(path.length, 5);
  assert.ok(Math.hypot(path[0].x - meadow.x, path[0].z - meadow.z) >= 4);
  assert.deepEqual(
    glowCircuit(meadow, () => null),
    [],
  );
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      assert.ok(Math.hypot(path[i].x - path[j].x, path[i].z - path[j].z) >= 10);
});
test("the course respects order, altitude, radius, the limit and a single return", () => {
  const path = glowCircuit(meadow, () => 2);
  assert.equal(nextSwarm(path, 1, 7, path[2]), 1);
  assert.equal(nextSwarm(path, 1, 7, { ...path[1], y: 4.7 }), 1);
  assert.equal(inSwarm({ ...path[1], z: path[1].z + 3.2 }, path[1]), false);
  let target = 1;
  for (const p of path.slice(1))
    target = nextSwarm(path, target, FLIGHT_SECONDS, p);
  assert.equal(target, 5);
  assert.equal(nextSwarm(path, target, FLIGHT_SECONDS, path[0]), -1);
  assert.equal(nextSwarm(path, 4, FLIGHT_SECONDS + 0.001, path[0]), -1);
  assert.equal(flightTime(readFlight(19570)), "19,57 s");
  for (const bad of [undefined, 0, -1, "9", NaN, 45001, 1.3])
    assert.equal(readFlight(bad), 0);
});
test("one trail buffer, no repeated terrain sampling or movement in quiet mode", () => {
  const path = glowCircuit(meadow, () => 2);
  let reads = 0;
  const model = glowTrail(() => {
    reads++;
    return 1;
  });
  model.show(path[0], path[0], 0, 1, false);
  assert.equal(reads, 0);
  const idle = model.points.geometry.drawRange.count;
  model.show(path[0], path[1], 1, 1, false);
  const first = reads;
  assert.ok(first > 0);
  assert.equal(idle + first, model.points.geometry.drawRange.count);
  for (let i = 0; i < 180; i++) model.show(path[0], path[1], i / 60, 1, true);
  assert.equal(reads, first);
  assert.equal(model.points.material.uniforms.clock.value, 0);
  assert.ok(
    model.points.geometry.attributes.position.array.every(Number.isFinite),
  );
  model.show(path[1], path[2], 4, 0, false);
  assert.equal(model.points.visible, false);
  assert.equal(reads, first * 2);
  model.dispose();
});
test("a post uses six or fewer batches, keeps the two original steps and skips the daylight lighting pass", async () => {
  const { buildStructure, defaultBuildMaterials, showPieces } =
    await loader.import("../app/lib/game/building.ts");
  const { lightPost } = await loader.import("../app/lib/game/lantern.ts");
  const s = buildStructure("lanternPost", defaultBuildMaterials());
  const twin = buildStructure("lanternPost", defaultBuildMaterials());
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(70, 1, 0.1, 80),
    bank = new SiteLights();
  scene.add(s.group);
  s.group.position.z = -5;
  scene.updateMatrixWorld();
  const source = s.group.getObjectByProperty("isPointLight", true),
    pane = s.group.getObjectByName("Lantern glass").material;
  bank.add(source);
  assert.notEqual(pane, twin.group.getObjectByName("Lantern glass").material);
  assert.deepEqual(
    s.pieces.map((p) => [p.needs, p.qty]),
    [
      ["log", 2],
      ["stone", 2],
    ],
  );
  let meshes = 0;
  s.group.traverse((o) => {
    if (o.isMesh) meshes++;
  });
  assert.ok(meshes <= 6);
  showPieces(s, 2, "site");
  for (const [sun, expected] of [
    [1, 0],
    [0.31, 15],
    [0, 30],
  ]) {
    lightPost(source, pane, sun, true);
    assert.ok(Math.abs(source.intensity - expected) < 0.001);
    bank.prepare(scene, camera);
    assert.equal(bank.siteCount.value, expected ? 1 : 0);
  }
  assert.equal(source.color.getHex(), 0x75ffdb);
  showPieces(s, 0, "valid");
  bank.prepare(scene, camera);
  assert.equal(bank.siteCount.value, 0);
  showPieces(s, 2, "site");
  assert.equal(s.group.getObjectByName("Lantern glass").material, pane);
  lightPost(source, pane, 0, false);
  assert.equal(source.color.getHex(), 0xffb04a);
  let disposed = 0;
  pane.addEventListener("dispose", () => disposed++);
  s.dispose();
  twin.dispose();
  assert.equal(disposed, 1);
});
