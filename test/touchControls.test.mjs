import test from "node:test";
import assert from "node:assert/strict";
import { thumbAxes, touchHeading } from "../app/lib/game/touchControls.ts";
import { wantsRun, WALK_SPEED } from "../app/lib/game/movement.ts";

test("touch travel is radial and continuous, with neutral slack and no automatic sprint", () => {
  for (const radius of [40, 47.52, 54.56]) {
    const v = { x: 0, y: 0 };
    for (const angle of [0, 0.45, Math.PI / 2, Math.PI, 4.2]) {
      let last = 0;
      for (let d = 0; d < 120; d++) {
        thumbAxes(v, d * Math.sin(angle), d * Math.cos(angle), radius);
        const speed = Math.hypot(v.x, v.y) * WALK_SPEED;
        assert.ok(speed >= last - 1e-10 && speed <= WALK_SPEED + 1e-10);
        if (d <= 5) assert.equal(speed, 0);
        if (d === 12) assert.ok(speed > 0.2 && speed < 0.6);
        if (d >= radius) assert.ok(Math.abs(speed - WALK_SPEED) < 1e-8);
        last = speed;
      }
    }
  }
  assert.equal(wantsRun(false, false, false, 100), false);
  assert.equal(wantsRun(false, false, true, 100), true);
  assert.equal(wantsRun(false, false, true, 5), false);
});

test("a held lateral gesture keeps its world bearing through a full camera turn", () => {
  for (const hz of [10, 30, 60, 120])
    for (const turn of [-Math.PI / 2, Math.PI / 2, Math.PI]) {
      const view = touchHeading();
      const start = 3.12;
      let yaw = start;
      for (let i = 0; i < 2.8 * hz; i++) {
        const origin = view.reference(yaw);
        assert.equal(origin, start);
        const next = view.follow(yaw, origin + turn + Math.PI, (1000 * i) / hz, 1 / hz, false);
        assert.ok(Math.abs(next - yaw) <= 3.2 / hz + 1e-8);
        yaw = next;
      }
      assert.ok(Math.cos(yaw - start - turn) > 0.999);
      view.reset();
      assert.equal(view.reference(yaw), yaw);
    }
});

test("manual orbit has priority, then the short way around the seam is used", () => {
  const view = touchHeading();
  const start = Math.PI - 0.16;
  const target = 0.16;
  assert.equal(view.follow(start, target, 0, 0.1, false), start);
  view.reference(start);
  view.manual(100);
  assert.equal(view.follow(start, target, 1299, 0.1, false), start);
  const resumed = view.follow(start, target, 1301, 0.1, false);
  assert.ok(resumed > start && resumed < Math.PI + 0.16);
  view.reset();
  assert.equal(view.follow(resumed, target, 4000, 0.1, false), resumed);
});
