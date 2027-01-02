import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import {
  dimensions,
  fieldSurvey,
  readField,
  fieldDistance,
  rowCost,
  produce,
  readGranary,
} from "../app/lib/game/field.ts";
import { serving, chooseMeal } from "../app/lib/game/movement.ts";
import { linen, fabric } from "../app/lib/game/weaves.ts";
import { irrigate } from "../app/lib/game/irrigation.ts";
const load = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const { buildStructure, showPieces, defaultBuildMaterials } = await load.import(
  "../app/lib/game/building.ts",
);
const { paintField, seatField, standOf } = await load.import(
  "../app/lib/game/fieldModel.ts",
);

test("two corners in any order describe the same rows, including a single plot", () => {
  for (let a = 0; a < 20; a++)
    for (let b = 0; b < 20; b++) {
      const r = dimensions(a, b);
      assert.deepEqual(r, dimensions(b, a));
      assert.ok(
        r.width >= 1 &&
          r.height >= 1 &&
          r.left + r.width <= 5 &&
          r.top + r.height <= 4,
      );
    }
  assert.deepEqual(dimensions(19, 0), { top: 0, left: 0, width: 5, height: 4 });
  assert.deepEqual(dimensions(9, 9), { top: 1, left: 4, width: 1, height: 1 });
});
test("the field remains bounded across a save, grows once per row and cannot borrow other players' water", () => {
  const f = readField({
    width: 4,
    rows: ["carrot", "flax", "wheat", "carrot"],
  });
  const copy = readField(f);
  copy.rows[1] = "wheat";
  assert.deepEqual(produce(f), { carrot: 8, flax: 4, wheat: 4, sunflower: 0 });
  assert.deepEqual(produce(copy), {
    carrot: 8,
    flax: 0,
    wheat: 8,
    sunflower: 0,
  });
  for (const bad of [
    null,
    { width: 0, rows: [] },
    { width: 1, rows: ["fake"] },
    { width: 99, rows: ["flax"] },
    { width: 5, rows: Array(7).fill("wheat") },
  ])
    assert.deepEqual(readField(bad), readField(null));
  const crop = { x: 1, z: 2, ripeAt: 1000, field: f },
    theirs = { ...crop, owner: 7 };
  assert.deepEqual(irrigate(crop, [crop, theirs], 100), [crop]);
  assert.equal(crop.ripeAt, 550);
  assert.equal(theirs.ripeAt, 1000);
  assert.deepEqual(irrigate(crop, [crop], 110), []);
});
test("a full field follows the ground after rotating and moving, reuses geometry and has at most eight draws", () => {
  const f = { width: 5, rows: ["carrot", "wheat", "flax", "wheat"] };
  const s = buildStructure("field", defaultBuildMaterials(), f);
  assert.equal(s.pieces.length, 4);
  assert.equal(
    s.pieces.reduce((n, p) => n + p.qty, 0),
    4 * rowCost(5),
  );
  showPieces(s, 4, "site");
  let samples = 0;
  const surface = (x, z) => {
    samples++;
    return 0.15 * x - 0.04 * z;
  };
  for (const [x, z, r] of [
    [4, 10, 0],
    [4, 10, Math.PI / 2],
    [-1, 4, 0.6],
  ]) {
    seatField(s.group, x, z, r, surface);
    const count = samples;
    seatField(s.group, x, z, r, surface);
    assert.equal(samples, count);
    for (const [i, row] of s.group.children.entries()) {
      const [soil, plants] = row.children,
        attr = soil.geometry.attributes.position;
      for (let k = 0; k < attr.count; k++) {
        const u = attr.getX(k),
          v = attr.getZ(k) + i - 1.5;
        const ground = surface(
          x + Math.cos(r) * u + Math.sin(r) * v,
          z + Math.cos(r) * v - Math.sin(r) * u,
        );
        assert.ok(Math.abs(s.group.position.y + attr.getY(k) - ground) < 0.17);
      }
      assert.equal(plants.count, 5);
    }
  }
  assert.ok(fieldDistance(f, 0, 3.8, Math.PI / 2) < 1.6);
  assert.ok(fieldDistance(f, 0, 3.8, 0) > 1.6);
  const [soil, plants] = s.group.children[0].children;
  for (const phase of ["flower", "green", "ripe"]) {
    paintField(s.group, f, phase, phase !== "ripe");
    assert.equal(
      soil.material,
      phase === "ripe" ? s.group.userData.dry : s.group.userData.wet,
    );
    assert.equal(plants.geometry, standOf("carrot", phase));
    let draws = 0;
    s.group.traverseVisible((o) => {
      if (o.isMesh) {
        draws++;
        assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
      }
    });
    assert.equal(draws, 8);
  }
  let disposed = false;
  plants.geometry.addEventListener("dispose", () => (disposed = true));
  s.dispose();
  assert.equal(disposed, false);
});
test("wild flax is found beside visible flowers, never through an upper bank or under a building", async () => {
  const { riverIris } = await load.import("../app/lib/game/riverIris.ts");
  const [x, y, z] = JSON.parse(
    readFileSync(new URL("../app/lib/game/irisBanks.json", import.meta.url)),
  )[0];
  const river = riverIris();
  river.update(x, z, []);
  assert.ok(river.flax.visible && river.seedAt(x, y, z));
  assert.ok(!river.seedAt(x, y + 3, z));
  river.update(x, z, [[x, z, 0, 2, 2]]);
  assert.ok(!river.seedAt(x, y, z));
  river.dispose();
});
test("loaves work with the meal selector and a woven scarf survives reloading", () => {
  assert.equal(chooseMeal({ bread: 1 }, 56, 100), "bread");
  assert.deepEqual(serving("bread", 93, 98), { energy: 7, health: 2 });
  assert.equal(fabric(linen.id), linen);
  assert.deepEqual(
    readGranary({ flax: -1, wheat: 4, carrot: "abc", linen: true, seed: 1 }),
    { flax: 0, wheat: 4, carrot: 0, linen: true, seed: false, sunSeed: false, oven: false },
  );
});

test("the rotated plot survey visits each point once and reuses a stationary preview", () => {
  const plan = { width: 5, rows: ["carrot", "wheat", "flax", "wheat"] };
  let calls = 0;
  const survey = fieldSurvey(
    (x, z) => {
      calls++;
      return z > 10 ? z * 0.55 : x * 0.1;
    },
    (x, z) => (x > 6 ? 1 : null),
  );
  for (let i = 0; i < 60; i++) assert.equal(survey(plan, 0, 0, 0.7), "");
  assert.equal(calls, 99);
  assert.match(survey(plan, 4, 0, 0), /aigua/);
  assert.equal(survey({ ...plan, width: 1 }, 4, 0, 0), "");
  assert.match(survey(plan, 0, 19, Math.PI / 2), /pendent/);
});

test("sunflowers have distinct stages, seed packets are permanent and a harvest gives edible handfuls", () => {
  const stages = ["flower", "green", "ripe"].map((k) =>
    standOf("sunflower", k),
  );
  assert.equal(standOf("sunflower", "ripe"), stages[2]);
  let h = 0;
  for (const geo of stages) {
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox.max.y > h);
    h = geo.boundingBox.max.y;
    assert.ok(geo.attributes.normal.array.every(Number.isFinite));
    assert.ok(geo.index.array.every((i) => i < geo.attributes.position.count));
  }
  assert.equal(readGranary({ sunSeed: "true" }).sunSeed, false);
  assert.equal(readGranary({ sunSeed: true }).sunSeed, true);
  assert.deepEqual(
    produce(readField({ width: 4, rows: ["sunflower", "flax", "sunflower"] })),
    { wheat: 0, carrot: 0, flax: 4, sunflower: 8 },
  );
  assert.equal(chooseMeal({ pips: 3 }, 80, 99), "pips");
  assert.deepEqual(serving("pips", 97, 98), { energy: 3, health: 2 });
});

test("only visible sunflowers near ground grant seeds, and the same clumps return when a house moves", async () => {
  const { sunflowerPatch } = await load.import(
    "../app/lib/game/sunflowerPatch.ts",
  );
  const patch = sunflowerPatch([2, 4], () => 3);
  const empty = [];
  patch.update(empty);
  assert.ok(patch.seedAt(12, 3, 9));
  assert.ok(!patch.seedAt(12, 5, 9));
  assert.ok(!patch.seedAt(12, 3, 12));
  const before = patch.mesh.instanceMatrix.array.slice();
  const version = patch.mesh.instanceMatrix.version;
  patch.update(empty);
  assert.equal(patch.mesh.instanceMatrix.version, version);
  patch.update([[12, 9, 0.24, 7, 5]]);
  assert.ok(!patch.seedAt(12, 3, 9));
  assert.equal(patch.mesh.visible, false);
  patch.update(empty);
  assert.deepEqual(patch.mesh.instanceMatrix.array, before);
  patch.dispose();
});

test("bees fly to the actual flowering row within six metres, after rotation and independent of field centre", async () => {
  const { sunflowerAt, nearestSunflower } = await load.import(
    "../app/lib/game/apiary.ts",
  );
  const plot = {
    x: 2,
    z: 5,
    rot: 0,
    field: { width: 5, rows: ["sunflower", "flax", "wheat"] },
  };
  const hive = { x: 4, z: -2 };
  assert.deepEqual(sunflowerAt(hive, plot), { x: 4, z: 4, distance2: 36 });
  assert.equal(sunflowerAt({ ...hive, z: -2.01 }, plot), undefined);
  assert.equal(sunflowerAt({ x: 2, z: 11 }, plot), undefined);
  assert.equal(sunflowerAt(hive, { ...plot, owner: 3 }), undefined);
  assert.deepEqual(sunflowerAt(hive, { ...plot, rot: Math.PI / 2 }), {x:1,z:3,distance2:34});
  assert.equal(sunflowerAt(hive, { ...plot, rot: Math.PI }), undefined);
  const near = { ...plot, x: 4, z: 2 };
  const target = nearestSunflower(hive, [plot, near, plot]);
  assert.deepEqual(target, { x: 4, z: 1, distance2: 9 });
  assert.equal(nearestSunflower(hive, []), undefined);
});

test("a finished field submits one soil and one draw per crop without moving or dropping a clump", async () => {
  const { batchField } = await load.import("../app/lib/game/fieldBatch.ts");
  const { Matrix4 } = await import("three");
  const f = { width: 5, rows: ["wheat", "carrot", "wheat", "carrot"] };
  const s = buildStructure("field", defaultBuildMaterials(), f);
  seatField(s.group, 4, 10, 0.53, (x, z) => 0.16 * x - 0.13 * z);
  showPieces(s, 4, "site");
  function inspect() {
    let draws = 0,
      triangles = 0;
    const plants = [];
    s.group.updateMatrixWorld(true);
    s.group.traverseVisible((o) => {
      if (!o.isMesh) return;
      draws++;
      triangles += (o.geometry.index.count / 3) * (o.count ?? 1);
      if (!o.isInstancedMesh) return;
      for (let i = 0; i < o.count; i++) {
        const m = new Matrix4();
        o.getMatrixAt(i, m);
        plants.push(
          o.geometry.id +
            " " +
            m
              .premultiply(o.matrixWorld)
              .elements.map((n) => n.toFixed(5))
              .join(","),
        );
      }
    });
    return { draws, triangles, plants: plants.sort() };
  }
  const separate = inspect();
  assert.equal(separate.draws, 8);
  batchField(s.group);
  assert.deepEqual(inspect(), { ...separate, draws: 3 });
  const soil = s.group.getObjectByName("Finished field").children[0];
  paintField(s.group, f, "green", true);
  batchField(s.group);
  assert.equal(soil.material, s.group.userData.wet);
  assert.equal(inspect().plants.length, 20);
  let disposed = 0;
  soil.geometry.addEventListener("dispose", () => disposed++);
  const mono = { ...f, rows: Array(4).fill("sunflower") };
  paintField(s.group, mono, "ripe", false);
  batchField(s.group);
  assert.equal(disposed, 1);
  assert.equal(inspect().draws, 2);
  assert.equal(inspect().plants.length, 20);
  seatField(s.group, 6, 8, 2, () => 1);
  const moved = inspect();
  assert.equal(moved.draws, 8);
  batchField(s.group);
  assert.deepEqual(inspect(), { ...moved, draws: 2 });
  const group = s.group.getObjectByName("Finished field");
  for (const o of group.children)
    (o.isInstancedMesh ? o : o.geometry).addEventListener(
      "dispose",
      () => disposed++,
    );
  s.dispose();
  assert.equal(disposed, 3);
});
