import test from "node:test";
import assert from "node:assert/strict";
import { animalGround } from "../app/lib/game/animalGround.ts";

const world = { W: 100, D: 80 };

test("a step, a pause and a teleport reuse heights only at the exact same position", () => {
  let reads = 0;
  const ground = animalGround((x,z) => { reads++; return 2*x + z; }, () => null, world);
  const a = { x: 1, z: 2 }, b = { x: 3, z: 0 };
  assert.equal(ground.step(a, 2, 0, false), true);
  assert.equal(ground.height(b), 6);
  for (let i = 0; i < 200; i++) assert.equal(ground.height(a), 4);
  assert.equal(reads, 2);
  a.z = .00001;
  assert.equal(ground.height(a), 4.00001);
  assert.equal(reads, 3);
  assert.equal(ground.step(a, 40, 0, false), false);
  assert.equal(ground.step(a, 0, -30, true), false);
  assert.equal(ground.step(a, 35, 20, true), false);
  assert.equal(ground.height(a), 4.00001);
});

test("land animals may wade or leave deep water, newts can swim, and rejected steps keep their height", () => {
  const ground = animalGround((x,z) => z, x => x > 0 ? 0 : null, world);
  const a = { x: -1, z: -5 };
  assert.equal(ground.step(a, 1, -.31, false), false);
  assert.equal(ground.height(a), -5);
  assert.equal(ground.step(a, 1, -.30, false), true);
  assert.equal(ground.step(a, 2, -2, true), true);
  assert.equal(ground.step(a, 3, -2, false), false);
  assert.equal(ground.step(a, 3, -2.1, false), false);
  assert.equal(ground.step(a, 3, -1.9, false), true);
  assert.equal(ground.height(a), -1.9);
  assert.equal(ground.step(a, -1, -3, false), true);
  assert.equal(ground.height(a), -3);
});

test("a newt cannot walk onto the bank or enter water shallower than its body",()=>{
  const ground=animalGround((x,z)=>z,x=>x<0?null:0,world);
  const a={x:1,z:-.28};
  assert.ok(!ground.step(a,-1,-.28,true));
  assert.ok(!ground.step(a,1,-.01,true));
  assert.equal(ground.height(a),-.28);
  assert.ok(ground.step(a,1,-.14,true));
});
