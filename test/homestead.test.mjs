import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { fitRoom, boxesOverlap, roomArm } from "../app/lib/game/placement.ts";
import { makeBed, cabinBase, CABIN_FLOOR } from "../app/lib/game/homestead.ts";

const materials = {
  planks: new T.MeshStandardMaterial(),
  rock: new T.MeshStandardMaterial(),
  masonry: new T.MeshStandardMaterial(),
};
test("rotated bed fits every corner without crossing a rotated wall", () => {
  const size = { w: 6.75, d: 8.1 };
  for (const rot of [0, 0.9, -1.7])
    for (const turn of [0, Math.PI / 2, 0.27]) {
      const room = { x: 22, z: -18, rot },
        half = [0.898, 1.346];
      for (const x of [-30, 70])
        for (const z of [-55, 65]) {
          const target = { x, z, rot: rot + turn };
          const fit = fitRoom(room, size, target, half, true);
          assert.ok(fit.held);
          const again = fitRoom(room, size, { ...fit, rot: target.rot }, half, false);
          assert.ok(Math.hypot(fit.x - again.x, fit.z - again.z) < 1e-8);
          for (const a of [-half[0], half[0]])
            for (const b of [-half[1], half[1]]) {
              assert.ok(Math.abs(fit.lx + a * Math.cos(turn) + b * Math.sin(turn)) < size.w / 2 - 0.3);
              assert.ok(Math.abs(fit.lz + b * Math.cos(turn) - a * Math.sin(turn)) < size.d / 2 - 0.3);
            }
        }
    }
});
test("a bench fits next to the bed, but not through it", () => {
  const overlap = (x) => boxesOverlap(0, 0, 0, [0.9, 1.35], x, 0, Math.PI / 2, [0.95, 0.2], 0.016);
  assert.equal(overlap(1.13), false);
  assert.equal(overlap(0.97), true);
});
test("six foundation stages support the floor and a three-draw bed with a sculpted pillow", () => {
  const stages = cabinBase(materials, 6.75, 8.1);
  assert.equal(stages.length, 6);
  for (const s of stages) assert.ok(new T.Box3().setFromObject(s).min.y < -1);
  const boards = stages.at(-1).children.at(-1);
  const pos = boards.geometry.getAttribute("position");
  let top = -Infinity;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 2) top = Math.max(top, pos.getY(i));
  assert.ok(Math.abs(top - CABIN_FLOOR) < 1e-5);
  const { frame, bedding } = makeBed(materials);
  assert.ok(Math.abs(new T.Box3().setFromObject(frame).min.y) < 0.001);
  assert.equal(bedding.children.length, 2);
  const linen = bedding.children[0].geometry.getAttribute("position");
  const heights = new Set();
  for (let i = 0; i < linen.count; i++) if (linen.getY(i) > 0.77) heights.add(linen.getY(i).toFixed(3));
  assert.ok(heights.size > 40);
});

test("bringing a new local weave home changes the cover without changing the model or the guest blanket", async () => {
  const { travelCover } = await import("../app/lib/game/homestead.ts");
  const { textiles } = await import("../app/lib/game/weaves.ts");
  const quilt = travelCover();
  const original = quilt([]);
  const first = quilt([textiles.fonaments]);
  const data = first.map.image.data.slice();
  assert.notEqual(first, original);
  const second = quilt([textiles.fonaments, textiles.mescla]);
  assert.equal(first, second);
  assert.notDeepEqual(data, second.map.image.data);
  const version = second.map.version;
  assert.equal(quilt([textiles.fonaments, textiles.mescla]).map.version, version);
  assert.equal(makeBed(materials).bedding.getObjectByName("Woven blanket").material, original);
});

test("roof panels remain one build stage with no individual shingle draws", async () => {
  const { roofPanel, countryFurniture } = await import("../app/lib/game/homestead.ts");
  for (const id of ["table", "bench", "shelf"]) {
    const piece = countryFurniture(materials, id);
    assert.ok(piece.isMesh);
    assert.ok(Math.abs(new T.Box3().setFromObject(piece).min.y) < 0.001);
  }
  for (const tiled of [false, true]) {
    const roof = roofPanel({ ...materials, roof: new T.MeshStandardMaterial() }, 1, 5, 4.7, 0.58, 1.1, 2.275, tiled);
    let draws = 0;
    roof.traverse((o) => {
      if (o.isMesh) draws++;
    });
    assert.equal(draws, tiled ? 2 : 1);
    assert.ok(roof.userData.roof);
  }
});

test("the rotated cabin reaches downhill soil with matching visible and walkable steps", async () => {
  const { fitEntrance, treadHeight, stairEnd, STEP_RISE } = await import("../app/lib/game/homestead.ts");
  const home = new T.Group();
  home.add(...cabinBase(materials, 6.75, 8.1));
  const mesh = home.getObjectByName("Entrance treads");
  const flat = mesh.geometry;
  home.position.set(13, 2.02, 39);
  home.rotation.y = Math.PI / 2;
  const soil = (x) => 2 - (x - 13) * .1;
  const n = fitEntrance(home, soil);
  assert.ok(n > 3 && n < 15);
  assert.notEqual(mesh.geometry, flat);
  const end = stairEnd(n);
  const last = treadHeight(0, end, n);
  assert.ok(2.02 + last - soil(13 + end) <= .205);
  assert.equal(treadHeight(0, end + .02, n), null);
  assert.equal(treadHeight(1.6, end, n), null);
  mesh.geometry.computeBoundingBox();
  assert.ok(Math.abs(mesh.geometry.boundingBox.max.z - end) < .001);
  for (let j = 1; j <= n; j++) {
    assert.ok(Math.abs(treadHeight(0, stairEnd(j) - .01, n) - (CABIN_FLOOR - (j-1)*STEP_RISE)) < 1e-5);
  }
  assert.equal(fitEntrance(home, () => 2), 3);
  assert.equal(mesh.geometry, flat);
});

test("room camera lifts over the near wall, including in rotated and oblique views", () => {
  const size = { w: 10, d: 8 };
  for (const rot of [0, Math.PI / 2, -.82]) {
    const room = { x: 17, z: -11, rot };
    const arm = (x, z, angle) => roomArm(room, size,
      room.x + x * Math.cos(rot) + z * Math.sin(rot),
      room.z - x * Math.sin(rot) + z * Math.cos(rot), rot + angle);
    assert.equal(arm(0, 0, 0), 1);
    assert.equal(arm(0, 3.5, 0), .3);
    assert.equal(arm(0, 3.5, Math.PI), 1);
    assert.equal(arm(-4.6, 0, -Math.PI / 2), .3);
    const reach = arm(0, 2, 0);
    assert.ok(reach > .5 && reach < .6);
    assert.ok(arm(0, 2, Math.PI / 4) > reach);
    assert.ok(arm(4, 2, Math.PI / 4) < reach);
  }
});
