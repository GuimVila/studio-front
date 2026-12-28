import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { climbStep, terrainStep, traversable } from "../app/lib/game/movement.ts";

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { riverCourses, surfaceHeight: height, waterSurfaceAt, summitTrail, POOLS, lakeRadius } = await loader.import("../app/lib/game/world3d.ts");

test("walking, riding and boost steps cannot tunnel into low cliffs", () => {
  const bank = x => 9 + Math.max(0, Math.min(7, x)) * 5;
  for (const fps of [15,30,60,120]) {
    let x = -.1, z = 0;
    for (let i=0; i<fps; i++) [x,z] = terrainStep(x,z,x+14/fps,z+4/fps,bank(x),bank);
    assert.ok(x < .02 && z > 3.9);
  }
  assert.equal(traversable(0,0,12,0,9,x=>x > 5 && x < 6 ? 14 : 9), false);
  assert.equal(traversable(0,0,3,0,24,bank), true);
  assert.equal(traversable(3,0,0,0,24,bank), true);
});

test("climbing consumes energy per vertical metre and stops at zero", () => {
  const hill = x => 4 * x;
  assert.equal(climbStep(0,0,.1,0,1/60,0,hill),null);
  for (const fps of [24,60,120]) {
    let x = 0, spent = 0;
    for (let i=0;i<fps;i++) {
      const step = climbStep(x,0,x+4/fps,0,1/fps,50-spent,hill);
      assert.ok(step);
      x = step.x; spent += step.cost;
    }
    assert.ok(Math.abs(hill(x)-2.6)<.02);
    assert.ok(Math.abs(hill(x)*1.15-spent)<1e-6);
  }
});

test("the waterfall has a dry walkable route and a steep direct wall", () => {
  assert.equal(traversable(-517,238,-531,238,height(-517,238),height), false);
  let prev = summitTrail[0];
  for (const p of summitTrail) {
    assert.equal(waterSurfaceAt(p.x,p.y),null);
    assert.ok(traversable(prev.x,prev.y,p.x,p.y,height(prev.x,prev.y),height));
    prev = p;
  }
  assert.ok(height(prev.x,prev.y) - height(summitTrail[0].x,summitTrail[0].y) > 30);
});

test("moving water flows downhill and dry banks do not trigger swimming", () => {
  for (const r of riverCourses()) {
    for (let i=1;i<r.points.length;i++) {
      const p=r.points[i];
      assert.ok(r.alt[i]<=r.alt[i-1]);
      if (Math.abs(p.x)>=1298 || Math.abs(p.y)>=998) continue;
      if (i>=24 && i<r.points.length-3) assert.ok(waterSurfaceAt(p.x,p.y) !== null, 'dry channel at '+p.x+', '+p.y);
      if (i%9===0) for (const offset of [-6,-4,4,6]) {
        const y=waterSurfaceAt(p.x+offset,p.y);
        assert.ok(y===null || height(p.x+offset,p.y)<y);
      }
    }
  }
});

test("both larger lakes have an incoming and outgoing reach, and irregular banks", () => {
  for (const [x,z,radius] of POOLS.filter(p=>p[2]>20)) {
    assert.ok(Math.abs(lakeRadius(radius,0)-lakeRadius(radius,1))>1);
    const stream=riverCourses().find(r=>r.points.some(p=>Math.hypot(p.x-x,p.y-z)<3));
    assert.ok(stream);
    const level=waterSurfaceAt(x,z);
    assert.ok(level !== null && stream.alt[0]-.4>level && stream.alt.at(-1)-.4<level);
  }
});
