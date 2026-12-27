import test from "node:test";
import assert from "node:assert/strict";
import { makeJump, takeOff, stamina, chooseMeal, serving, restoreMeter } from "../app/lib/game/movement.ts";

test("one press takes off once, regardless of frame rate, and the next press can spin", () => {
  for (const rate of [15, 30, 60, 120]) {
    const jump = makeJump(),
      actor = { grounded: true, vy: 0 };
    assert.equal(jump.step(1 / rate, true, actor.grounded, true, true), "launch");
    takeOff(actor);
    assert.equal(actor.grounded, false);
    assert.ok(actor.vy > 8);
    assert.equal(jump.step(1 / rate, false, actor.grounded, true, true), null);
    assert.equal(jump.step(1 / rate, true, actor.grounded, true, true), "spin");
    assert.equal(jump.step(1 / rate, true, actor.grounded, true, false), null);
    assert.equal(jump.step(1 / rate, false, true, true, true), "launch");
    assert.equal(jump.step(1 / rate, false, true, true, true), null);
  }
});
test("grace jumping and clearing buffered input when movement is blocked", () => {
  const jump = makeJump();
  jump.step(0.01, false, true, true, true);
  assert.equal(jump.step(0.03, true, false, true, true), "launch");
  assert.equal(jump.step(0.03, true, false, false, true), null);
  assert.equal(jump.step(0.03, false, true, true, true), null);
});
test("walking costs nothing, sprinting is independent of frame rate and rest has a ceiling", () => {
  for (const fps of [20, 30, 60, 120]) {
    let e = 100;
    for (let i = 0; i < 60 * fps; i++) e = stamina(e, 1 / fps, true, false, false, false);
    assert.equal(e, 100);
    for (let i = 0; i < 60 * fps; i++) e = stamina(e, 1 / fps, true, true, false, false);
    assert.ok(Math.abs(e - 88.6) < 1e-8);
    assert.equal(stamina(e, 5, false, false, false, false), e);
  }
  assert.equal(stamina(0, 100, false, false, false, false), 75);
  assert.equal(stamina(0, 1, true, true, true, true), 0);
});
test("meals restore missing points and small portions are used first on ties", () => {
  const pack = { strawberry: 1, grilledTrout: 1 };
  assert.equal(chooseMeal(pack, 100, 100), null);
  assert.equal(chooseMeal(pack, 99.68, 100), null);
  assert.equal(chooseMeal(pack, 99.68, 99), "strawberry");
  assert.equal(chooseMeal(pack, 98, 99), "strawberry");
  assert.equal(chooseMeal(pack, 100, 41), "grilledTrout");
  assert.deepEqual(serving("grilledTrout", 84, 90), { energy: 16, health: 10 });
  assert.deepEqual(serving("grilledTrout", 15, 50), { energy: 22, health: 12 });
});
test("old saves get full health and retain valid stamina", () => {
  assert.equal(restoreMeter(undefined), 100);
  assert.equal(restoreMeter(0), 0);
  assert.equal(restoreMeter(61.36), 61.36);
  assert.equal(restoreMeter(-6), 0);
  assert.equal(restoreMeter(110), 100);
});

test("buffered double jumps cannot stack forward momentum, including a reverse", async () => {
  const { jumpBoost } = await import("../app/lib/game/movement.ts");
  let v = { vx: 0, vz: 0 };
  for (let i=0;i<60;i++) {
    Object.assign(v,jumpBoost(i<50?0:Math.PI));
    assert.ok(Math.hypot(v.vx,v.vz)<=4.50001);
  }
  assert.ok(v.vz<0);
});
