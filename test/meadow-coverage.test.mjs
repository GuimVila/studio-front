import test from "node:test";
import assert from "node:assert/strict";
import { MASK_SIDE, MASK_SPAN, paintPlots, plotWindow } from "../app/lib/game/plotMask.ts";
import { cleared, plantWindow } from "../app/lib/game/plantPatches.ts";
import { plantScatter } from "../app/lib/game/plantScatter.ts";

const land = {
  heightAt: () => 3,
  surfaceHeight: () => 3,
  pathDistance: () => 8,
  woodedAt: () => 0,
  riverDistance: () => 99,
  builtNear: () => false,
  waterSurfaceAt: () => null,
};
test("near and distant plant roots retain their scale after three steps, even in a dense patch", () => {
  const window = plantWindow(land, false);
  const a = window(0, 0, 46, []);
  const b = window(0, 3, 46, []);
  assert.ok(a.length > 1000);
  const next = new Map(b.map((p) => [p.x, p.scale]));
  for (const p of a) if (Math.hypot(p.x, p.z) < 40) assert.equal(p.scale, next.get(p.x));
  const scatter = plantScatter(land, 1.7, 46, 170, 0.8, 11, () => 1);
  const band = { z: 0 };
  const cover = (z, blocks) => {
    const positions = new Map();
    const count = scatter(
      0,
      z,
      (_, p, size) => {
        assert.equal(size, p.size);
        positions.set(p.x, size);
      },
      blocks,
      band,
    );
    assert.ok(band.z > 10 && band.z < 46);
    assert.equal(count, 170);
    return positions;
  };
  const full = cover(0);
  const moved = cover(3);
  assert.ok([...full].filter(([x, size]) => moved.get(x) === size).length > 110);
  const kept = cover(0, (x, z) => Math.abs(x) < 4 && Math.abs(z) < 5);
  assert.ok(kept.size === full.size);
  assert.ok([...full.keys()].some((x) => !kept.has(x)));
  assert.deepEqual(cover(0), full);
});
test("the 17th building clears the meadow too, even with rotated walls and after moving it", () => {
  const mask = new Uint8Array(MASK_SIDE * MASK_SIDE),
    k = MASK_SIDE / MASK_SPAN;
  const plots = Array.from({ length: 16 }, (_, i) => [-56 + 6 * i, -18, 0.9, 2.4, 0.32]);
  const home = [31, 12, Math.PI * 0.22, 3.55, 4.22];
  const sample = (x, z) => mask[Math.floor((z + 64) * k) * MASK_SIDE + Math.floor((x + 64) * k)];
  paintPlots(mask, -64, -64, [...plots, home]);
  for (let x = 23; x < 39; x += 0.15)
    for (let z = 4; z < 20; z += 0.15) {
      if (cleared(x, z, [home], 0)) assert.equal(sample(x, z), 255);
      if (!cleared(x, z, [home], 0.5)) assert.equal(sample(x, z), 0);
    }
  paintPlots(mask, -64, -64, plots);
  assert.equal(sample(31, 12), 0);
  assert.ok(plots.every(([x, z]) => sample(x, z) === 255));
});

test("grass only samples a mask while the current window contains covered ground", () => {
  const mask = new Uint8Array(MASK_SIDE * MASK_SIDE);
  const here = [0, 0, .45, 1, 1];
  const far = [410, -220, .68, 3.8, 2.4];
  assert.equal(paintPlots(mask, -64, -64, [far]), false);
  assert.equal(paintPlots(mask, -64, -64, [far, here]), true);
  assert.equal(mask[(MASK_SIDE / 2) * (MASK_SIDE + 1)], 255);
  assert.equal(paintPlots(mask, 68, 68, [far, here]), false);
  assert.equal(mask.some(Boolean), false);
  assert.equal(paintPlots(mask, 350, -262, [far, here]), true);
  // One corner of a long diagonal fence still enters the leftmost column.
  assert.equal(paintPlots(mask, 0, 0, [[-7, 18, Math.PI/4, 10, .25]]), true);
  assert.ok(mask.some(Boolean));
  assert.equal(paintPlots(mask, 0, 0, []), false);
  assert.equal(mask.some(Boolean), false);
});

test("a compact village reuses one upload across the meadow and after a return trip", () => {
  const data = new Uint8Array(MASK_SIDE ** 2), plots = plotWindow(data);
  const a = [-25, 282, -.32, 2.1, 2.6], b = [-33, 275, .44, 1.1, 1.4];
  plots.clear([a,b,[211,317,-1.7,1,.75]]);
  let uploads = 0;
  for (let x = -25; x <= 95; x += 2) uploads += Number(plots.follow(x,282));
  assert.equal(uploads, 1);
  assert.equal(plots.active, false);
  assert.equal(plots.follow(-25,282), false);
  assert.equal(plots.active, true);
  plots.clear([a]);
  assert.equal(plots.follow(-25,282), true);
  plots.clear([]);
  assert.equal(plots.active, false);
  assert.equal(plots.follow(-25,282), false);
});

test("anchored and clipped grass masks match a fresh raster along paths and at village boundaries", () => {
  const data = new Uint8Array(MASK_SIDE ** 2), plots = plotWindow(data);
  const reference = new Uint8Array(data.length), scale = MASK_SIDE / MASK_SPAN;
  const boxes = Array.from({length: 37}, (_,i) =>
    [i*11.7 - 215, 36*Math.sin(i*17), i*.78, .35+(i%6), .4+(i%3)*1.25]);
  boxes.push([300,0,.4,10,5],[292,-6,0,9,3],[450,0,-.8,1.3,1.8]);
  const index = v => Math.min(MASK_SIDE-1, Math.max(0, Math.floor(v*scale)));
  plots.clear(boxes);
  for (const sign of [1,-1]) {
    for(let i=-306; i<482; i+=9){
      const x=sign*i+.027, z=Math.sin(i/30)*12-.88;
      plots.follow(x,z);
      const ox=Math.round(x)-64, oz=Math.round(z)-64;
      paintPlots(reference,ox,oz,boxes);
      for(let j=77;j<436;j+=7)for(let k=77;k<436;k+=7){
        const u=index(ox+(k+.5)/scale-plots.x);
        const v=index(oz+(j+.5)/scale-plots.z);
        const sampled=plots.active ? data[v*MASK_SIDE+u] : 0;
        assert.equal(sampled,reference[j*MASK_SIDE+k]);
      }
    }
  }
});
