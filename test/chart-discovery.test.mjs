import test from "node:test";
import assert from "node:assert/strict";
import { exploration } from "../app/lib/game/exploration.ts";

test("the atlas records a local trail and never draws a line between train stops", () => {
  const atlas = exploration(2600, 2000);
  assert.equal(atlas.visit(-1299, -995), true);
  assert.equal(atlas.visit(-1299, -995), false);
  assert.ok(atlas.seen(-1260, -960));
  assert.ok(!atlas.seen(1299, -988));
  atlas.visit(1299, 999);
  const saved = atlas.save();
  assert.ok(saved.length < 14000);
  const back = exploration(2600, 2000);
  for (const data of [null, 16, "!".repeat(saved.length), "old"]) back.restore(data);
  assert.ok(!back.seen(-1299, -995));
  back.restore(saved);
  assert.equal(back.save(), saved);
  assert.ok(back.seen(-1299, -995) && back.seen(1299, 999));
  assert.ok(!back.seen(0, 0));
});

import { settlements } from "../app/lib/game/settlements.ts";
import { animalSpace } from "../app/lib/game/animalSpace.ts";

test("settlements follow actual work, ownership, moves and removals", () => {
  const sites = [0, 27, 55, 96, 555, 500].map((x,i) => ({ id: String(i), x, z:0, built:i === 4 ? 0 : 1, owner:i === 5 ? 2 : undefined }));
  assert.deepEqual(settlements(sites).map(v => v.anchor.x), [27,96]);
  sites[3].x = 65;
  assert.equal(settlements(sites).length,1);
  sites.splice(1,1);
  assert.equal(settlements(sites).length,2);
});
test("walking round a deer, sliding past a flank and jumping clean over", () => {
  assert.ok(animalSpace("roeDeer",0,0,.4,0,.63,0,2)[1] > 1.5);
  assert.ok(animalSpace("roeDeer",0,.2,.3,0,.63,1,.4)[0] > 1);
  assert.equal(animalSpace("roeDeer",0,.2,.3,2,.63,1,.4), null);
  assert.ok(animalSpace("boar",0,0,0,0,.63,0,0).every(Number.isFinite));
  assert.equal(animalSpace("goshawk",0,0,0,0,.63,0,0),null);
});

import * as THREE from "three";
import { CONTACT, fitPiece, swing, strokeDuration } from "../app/lib/game/craftMotion.ts";

test("construction seats pieces on contact and retains scale, pitch and hinges", () => {
  for (const stock of ["stone", "branch", "log"]) {
    const obj = new THREE.Object3D();
    obj.position.set(1.38, 2.98, -.82);
    obj.scale.set(.4, 1.7, .9);
    obj.rotation.y = .17;
    const origin = obj.position.clone(), scale = obj.scale.clone();
    const pose = fitPiece(obj, stock, 1);
    pose(.32);
    assert.ok(obj.position.y > origin.y);
    for (const p of [CONTACT, 1, 0, .47, 1]) {
      pose(p);
      if (p !== .47) assert.ok(obj.position.equals(origin));
      assert.ok(obj.scale.equals(scale));
      assert.equal(obj.rotation.y, .17);
    }
    assert.equal(swing(CONTACT).drive, 1);
    assert.equal(swing(0).raise, 0);
    assert.ok(strokeDuration(stock) > .5);
  }
  assert.ok(strokeDuration("stone") > strokeDuration("branch"));
});
