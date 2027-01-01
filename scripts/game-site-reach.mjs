// node scripts/game-site-reach.mjs
// Measure the two candidate scans, outside the renderer. The same walk
// runs against both implementations, including the time to refill the cache.
import { strict as assert } from "node:assert";
import { siteReach, workExtent } from "../app/lib/game/siteReach.ts";
import { fieldDistance } from "../app/lib/game/field.ts";

const plots = Array.from({ length: 200 }, (_, i) => ({
  id: i + 1,
  x: (i % 20) * 7 - 70,
  z: Math.floor(i / 20) * 7 - 35,
  rot: i * 0.71,
  built: i % 7 !== 0,
  radius: i % 4 === 0 ? 4.7 : 1.5,
  field:
    i % 5 === 0
      ? { width: 5, rows: ["wheat", "carrot", "flax", "carrot"] }
      : null,
}));
const path = Array.from({ length: 2400 }, (_, i) => [
  -62 + i * 0.052,
  Math.sin(i * 0.006) * 17,
]);
let surveyed = 0;
const cached = siteReach(plots, (p) => {
  surveyed++;
  return workExtent(p.radius, !!p.field);
});
function closest(items, x, z, complete) {
  let best = 0,
    dist = complete ? 1.6 : 2.2;
  for (const p of items) {
    if (p.built !== complete) continue;
    const d = p.field
      ? fieldDistance(p.field, x - p.x, z - p.z, p.rot)
      : Math.hypot(p.x - x, p.z - z) - p.radius;
    if (d < dist) {
      best = p.id;
      dist = d;
    }
  }
  return best;
}
function walk(useCache, result) {
  surveyed = 0;
  const start = performance.now();
  let visits = 0;
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i];
    const items = useCache ? cached(x, z, 0) : plots;
    const unbuilt = closest(items, x, z, false);
    result[i] = unbuilt || closest(items, x, z, true);
    visits += items.length * (unbuilt ? 1 : 2);
  }
  return { ms: performance.now() - start, visits, surveyed };
}
const old = new Uint16Array(path.length),
  next = old.slice(),
  before = [],
  after = [];
let a, b;
for (let i = 0; i < 14; i++) {
  if (i % 2) {
    b = walk(true, next);
    a = walk(false, old);
  } else {
    a = walk(false, old);
    b = walk(true, next);
  }
  assert.deepEqual(next, old);
  if (i >= 3) {
    before.push(a.ms);
    after.push(b.ms);
  }
}
const median = (ms) => +ms.sort((a, b) => a - b)[5].toFixed(3);
console.log(
  JSON.stringify({
    sites: plots.length,
    positions: path.length,
    passes: before.length,
    before: { visits: a.visits, ms: median(before) },
    after: { visits: b.visits, surveyed: b.surveyed, ms: median(after) },
  }),
);
