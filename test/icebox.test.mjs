import test from "node:test";
import assert from "node:assert/strict";
import { canChurn, churn, icebox, sorbetCup } from "../app/lib/game/icebox.ts";
import { serving } from "../app/lib/game/movement.ts";
import {
  amenityRange,
  closestAmenity,
  siteReach,
} from "../app/lib/game/siteReach.ts";
import { MeshStandardMaterial } from "three";

test("one serving uses two strawberries and a jar and never consumes partial ingredients", () => {
  const stock = { strawberry: 2, honey: 0, sorbet: 0 };
  assert.equal(churn(stock), false);
  assert.equal(stock.strawberry, 2);
  stock.honey = 1;
  assert.ok(canChurn(stock));
  assert.ok(churn(stock));
  assert.equal(churn(stock), false);
  assert.deepEqual(stock, { strawberry: 0, honey: 0, sorbet: 1 });
  assert.deepEqual(serving("sorbet", 16, 75), { energy: 28, health: 9 });
  assert.deepEqual(serving("sorbet", 96, 98), { energy: 4, health: 2 });
});

test("two iceboxes have independent hinged lids and the dish is a single batch", () => {
  const m = {
    planks: new MeshStandardMaterial(),
    masonry: new MeshStandardMaterial(),
  };
  const a = icebox(m),
    b = icebox(m);
  const lid = a.chest.getObjectByName("Icebox lid");
  lid.rotation.x = -1.24;
  assert.equal(b.chest.getObjectByName("Icebox lid").rotation.x, 0);
  const cup = sorbetCup();
  assert.ok(cup.isMesh && cup.material.vertexColors);
  cup.geometry.computeBoundingSphere();
  assert.ok(cup.geometry.boundingSphere.radius < 0.35);
});

test("nearby village actions preserve order, owner, completion, distance, height and spare firewood", () => {
  const samples = [
    { bp: "table", x: 1, z: 0, owner: 7, y: 0 },
    { bp: "bench", x: 1.2, z: 0, y: 1.1 },
    { bp: "bench", x: 1.3, z: 0 },
    { bp: "woodshed", x: 1.4, z: 0, y: 0.3 },
    { bp: "table", x: 2, z: 0, y: 0 },
    { bp: "stool", x: -2, z: 0, y: 0.3 },
    { bp: "bench", x: 6.69, z: 0, y: 0 },
    ...Array.from({ length: 500 }, (_, i) => ({
      bp: "table",
      x: 10 + i,
      z: 0,
      y: 0,
    })),
  ];
  const area = siteReach(samples, () => amenityRange);
  const floor = (s) => s.y;
  assert.equal(area(0, 0, 1).length, 7);
  for (let i = 0; i < 100; i++) {
    const player = { x: 4 * Math.sin(i), y: 0, z: 0 };
    for (const wood of [false, true]) {
      const old =
        samples
          .filter(
            (t) =>
              !t.owner &&
              (t.bp !== "woodshed" || wood) &&
              Math.abs(t.y) < 1.1 &&
              Math.abs(t.x - player.x) < 2.7,
          )
          .sort(
            (a, b) => Math.abs(a.x - player.x) - Math.abs(b.x - player.x),
          )[0] ?? null;
      assert.equal(
        closestAmenity(area(player.x, 0, 1), player, wood, floor),
        old,
      );
    }
  }
});
