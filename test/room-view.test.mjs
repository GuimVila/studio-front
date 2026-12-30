import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { needsOutsideView, windowX } from "../app/lib/game/roomView.ts";
import { roomBed, BED_TOP } from "../app/lib/game/homestead.ts";

test("the side view clears the shed and changes at sunset or dawn, not on every tick", () => {
  assert.ok(Math.abs(windowX(25, [[0,0,3],[-9.6,1,1.5]]) - 13.7) < 1e-10);
  const day = { sun: 1, dusk: 0, cloud: .1 };
  assert.equal(needsOutsideView(null, 1, 0, .1), true);
  assert.equal(needsOutsideView(day, .96, .01, .17), false);
  assert.equal(needsOutsideView(day, .02, .87, .1), true);
  assert.equal(needsOutsideView(day, .94, .08, .9), true);
  assert.equal(needsOutsideView({sun:0,dusk:0,cloud:.1},.08,.14,.1),true);
});

test("the farmhouse bed stays inside its collision area, from the headboard to the chest", () => {
  const bed = roomBed(new T.MeshStandardMaterial(),1.35);
  const room = new T.Group();
  room.scale.set(1.35,1,1.35);
  bed.position.set(3.8,0,1.6);
  room.add(bed);
  room.updateMatrixWorld();
  const bounds = new T.Box3().setFromObject(bed,true);
  assert.ok(bounds.max.x < 4.5*1.35 && bounds.min.x > (4.5-1.31)*1.35,JSON.stringify(bounds));
  assert.ok(bounds.min.z >= .6*1.35 && bounds.max.z <= 2.6*1.35,JSON.stringify(bounds));
  const blanket = bed.getObjectByName("Woven blanket");
  const cover = new T.Box3().setFromObject(blanket,true);
  assert.ok(Math.abs(cover.max.y-BED_TOP)<.065);
  assert.ok(bounds.max.y>1.1 && Math.abs(bounds.min.y)<.005);
  let count = 0;
  bed.traverse(o=>{ if(o.isMesh) {assert.ok(o.castShadow&&o.receiveShadow);count++;} });
  assert.equal(count,3);
});
