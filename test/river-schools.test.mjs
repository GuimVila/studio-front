import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import {
  catches,
  journalFrom,
  lengths,
  newJournal,
  specimen,
  recordCatch,
} from "../app/lib/game/challenges.ts";
import { reachableBank } from "../app/lib/game/shore.ts";

const load = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const {
  riverCourses,
  surfaceHeight: ground,
  waterSurfaceAt: water,
} = await load.import("../app/lib/game/world3d.ts");
const { nearestRiver } = await load.import("../app/lib/game/surf.ts");
const { feedingPools, feedingSpecies, pools } = await load.import("../app/lib/game/feedingPools.ts");
const { riverFish, dressStand } = await load.import("../app/lib/game/fishModel.ts");
const { buildStructure, defaultBuildMaterials, showPieces, costOf } = await load.import(
  "../app/lib/game/building.ts",
);

test("cell boundaries and confluences preserve segment order and reach", () => {
  // The wide-reach path traverses the full course. Check both sides of
  // grid seams, negative coordinates, small radii and exact vertex ties.
  for (const { points } of riverCourses())
    for (let i = 0; i < points.length; i += 23) {
      const { x, y: z } = points[i];
      for (const [a, b] of [
        [x, z],
        [Math.round(x / 24) * 24, z],
        [x, Math.floor(z / 24) * 24 - 0.00001],
      ]) {
        const full = nearestRiver(a, b, 13);
        if (!full) {
          assert.equal(nearestRiver(a, b, 9), null);
          continue;
        }
        // Project back onto the winning segment before its lateral offset.
        const c = riverCourses()[full.r],
          p = c.points[full.i],
          q = c.points[full.i + 1];
        const d = Math.hypot(a - p.x - (q.x - p.x) * full.t, b - p.y - (q.y - p.y) * full.t);
        for (const r of [5, 7, 9])
          if (Math.abs(r - d) > 1e-6) assert.deepEqual(nearestRiver(a, b, r), d < r ? full : null);
      }
      assert.equal(nearestRiver(x, z, 0), null);
    }
});

test("each school has an accessible bank, a cast over the fish and a continuous water surface", () => {
  const shoal = feedingPools(water, nearestRiver);
  assert.equal(feedingSpecies(4, 320), undefined);
  assert.deepEqual(new Set(pools.map((p) => p[2])), new Set(catches));
  for (const [x, z, kind] of pools) {
    const s = nearestRiver(x, z, 3);
    const dry = [-1, 1].some((sign) => {
      const a = x - sign * (s.halfW + 1) * s.fz,
        b = z + sign * (s.halfW + 1) * s.fx;
      const bank = nearestRiver(a, b, 9);
      if (
        !bank ||
        water(a, b) != null ||
        !reachableBank({ x: a, z: b, y: ground(a, b) }, bank, water, ground)
      )
        return false;
      const move = Math.sign(bank.u) * Math.min(Math.abs(bank.u), 2.5, bank.halfW * 0.6);
      return feedingSpecies(bank.x + move * bank.fz, bank.z - move * bank.fx) === kind;
    });
    assert.ok(dry, "inaccessible at " + x + "," + z);
    for (let i = -1; i <= 1; i += 0.2) {
      const a = x + i * s.fx,
        b = z + i * s.fz;
      assert.ok(water(a, b) !== null && water(a, b) > ground(a, b));
    }
    shoal.update(0.32, x, z, false, false);
    assert.ok(shoal.group.visible);
    const fish = shoal.group.children.filter((c) => c.isInstancedMesh);
    assert.ok(fish.length === 2 && fish.every((m) => m.name === kind && m.count === 3));
    const poses = () => fish[0].instanceMatrix.array.slice();
    assert.ok(poses()[13] > 0.4);
    assert.deepEqual(poses(), fish[1].instanceMatrix.array);
    const ring = shoal.group.children.find((c) => !c.isInstancedMesh);
    const prevX = ring.position.x;
    shoal.update(0.55, x, z, false, false);
    assert.notEqual(ring.position.x, prevX);
    shoal.update(0.1, x, z, true, false);
    const previous = poses();
    shoal.update(0.6, x, z, true, false);
    assert.deepEqual(poses(), previous);
    shoal.update(0.1, x, z, false, true);
    assert.ok(!shoal.group.visible);
  }
  shoal.update(0.1, -17, 284, false, false);
  assert.ok(!shoal.group.visible);
  shoal.dispose();
  assert.ok(shoal.group.children.every((c) => !c.isInstancedMesh));
});

test("only landed personal bests survive the save, by species", () => {
  const book = newJournal();
  for (const kind of catches) {
    const small = specimen(kind, 0, false),
      big = specimen(kind, 1, false);
    assert.equal(small.cm, lengths[kind][0]);
    assert.equal(big.cm, lengths[kind][1]);
    assert.ok(small.distance < big.distance && big.distance < 1);
    assert.ok(specimen(kind, 0, true).cm > small.cm);
    assert.ok(recordCatch(book, kind, small.cm));
    assert.ok(recordCatch(book, kind, big.cm));
    assert.ok(!recordCatch(book, kind, small.cm));
    assert.ok(!recordCatch(book, kind, big.cm));
    assert.equal(book.longest[kind], big.cm);
  }
  assert.deepEqual(journalFrom(JSON.parse(JSON.stringify(book))), book);
  assert.deepEqual(
    journalFrom({ specimens: ["Bagra", "Barb"], longest: { Barb: 2, Bagra: Infinity, Truita: 43 } })
      .longest,
    newJournal().longest,
  );
  assert.equal(journalFrom({ specimens: ["Barb"] }).longest.Barb, 0);
});

test("replicas share buffers but never overwrite a ghost, another collection or a fish on the line", () => {
  const kit = buildStructure("fishStand", defaultBuildMaterials());
  assert.deepEqual(costOf("fishStand"), { log: 2, branch: 3, stone: 0 });
  assert.equal(kit.pieces.length, 2);
  const reliefs = kit.pieces[1].obj;
  const [trout, barb, chub] = reliefs.children.map((f) => f.children[0]);
  const actual = riverFish("Barb").children[0];
  const profile = (m) => m.geometry.getAttribute("position").array;
  assert.notDeepEqual(profile(trout), profile(barb));
  assert.notDeepEqual(profile(barb), profile(chub));
  assert.equal(actual.geometry, barb.geometry);
  for (const kind of catches) {
    const fish = riverFish(kind);
    assert.equal(fish.children.length, 2);
    for (const part of fish.children)
      for (const attr of Object.values(part.geometry.attributes))
        assert.ok(attr.array.every(Number.isFinite));
  }
  dressStand(reliefs, []);
  showPieces(kit, 1, "site");
  const ghost = barb.material;
  dressStand(reliefs, ["Barb"]);
  assert.equal(barb.material, ghost);
  showPieces(kit, 2, "site");
  assert.equal(barb.material, actual.material);
  assert.equal(trout.material, chub.material);
  assert.notEqual(trout.material, barb.material);
  let disposed = 0;
  actual.geometry.addEventListener("dispose", () => disposed++);
  kit.dispose();
  assert.equal(disposed, 0);
});

test("the catch stays to the side of the player's head on either bank", async () => {
  const { poolView } = await load.import("../app/lib/game/fishingRack.ts");
  const { Vector3, PerspectiveCamera } = await import("three");
  const bank = new Vector3(2, 1.1, 3);
  assert.equal(poolView(bank, bank, 1, bank), null);
  for (const z of [-1, 1])
    for (const side of [-1, 1])
      for (const aspect of [390 / 844, 1440 / 900]) {
        const target = new Vector3(2, 0, 3 + z * 4.4);
        const eye = new Vector3(bank.x + side * 2, 3, bank.z - z * 5);
        const view = poolView(bank, target, aspect, eye);
        assert.ok((view.eye.x - bank.x) * side > 0);
        const cam = new PerspectiveCamera(55, aspect, 0.1, 100);
        cam.position.copy(view.nearEye);
        cam.lookAt(view.nearTarget);
        cam.updateMatrixWorld();
        const head = bank
          .clone()
          .add(new Vector3(0, 1.28, 0))
          .project(cam);
        const body = bank
          .clone()
          .add(new Vector3(0, 1.11, 1.67 * z))
          .project(cam);
        assert.ok(Math.abs(body.x - head.x) > 0.19);
        assert.ok(Math.abs(body.x) < 0.87 && Math.abs(body.y) < 0.8);
      }
});
