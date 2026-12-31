import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { terrainMetres, northAspect } = await createJiti(import.meta.url).import("../app/lib/game/elevation.ts");

test("the ICGC raster is north up, includes the coast and is decoded in metres", () => {
  for (const [x,z,height] of [
    [-172,-120,1669], [-136,-184,1686], [-364,-284,1670],
    [0,296,170], [800,-612,147], [-952,180,752], [252,500,388], [1200,648,0],
  ]) assert.equal(terrainMetres(x,z), height);
  assert.ok(northAspect(-172,-120)<0);
  assert.ok(northAspect(-364,-284)>0);
});

test("tile edges clamp and midpoint heights interpolate the four neighbours", () => {
  for (const x of [-1300,1300]) for (const z of [-1000,1000]) {
    const a=terrainMetres(x,z);
    assert.ok(Number.isFinite(a));
    assert.equal(a,terrainMetres(2*x,2*z));
  }
  const corners=[[-4,-4],[-4,0],[0,-4],[0,0]];
  assert.equal(terrainMetres(-2,-2),corners.reduce((sum,[x,z])=>sum+terrainMetres(x,z),0)/4);
});
