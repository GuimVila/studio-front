import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { buildStructure, defaultBuildMaterials, showPieces, shadePlan } = await loader.import("../app/lib/game/building.ts");
const { snowElevation, winterSnow } = await loader.import("../app/lib/game/world3d.ts");

test("winter snow has the same irregular boundary for plans and the terrain", () => {
  assert.equal(winterSnow(30, 82), 0);
  assert.equal(winterSnow(-145, 95.56) > .98, true);
  assert.equal(winterSnow(100, 100), 1);
  assert.equal(winterSnow(0, 91.5), .5);
  for (const x of [-300, -145, 0, 42, 500]) {
    const h = 91.5 - Math.sin(x*.13)*3.5;
    assert.equal(snowElevation(x,h),91.5);
    assert.equal(winterSnow(x,h),.5);
  }
});

test("ink changes with snow and daylight independently of the neighbour, the next piece and paid stone", () => {
  const materials = defaultBuildMaterials();
  const a = buildStructure("cabin", materials), b = buildStructure("cabin", materials);
  const piece = i => a.pieces[i].obj.getObjectByProperty("isMesh", true);
  showPieces(a, 1, "site");
  showPieces(b, 0, "valid");
  const stone = piece(0).material, next = piece(1).material, ink = piece(2).material;
  assert.equal(ink, a.plan);
  assert.equal(stone, piece(0).userData.real);
  assert.notEqual(a.plan,b.plan);
  const base = b.plan.color.clone();
  shadePlan(a, 1, 1);
  const dark = ink.color.clone();
  assert.ok(dark.r < base.r * .1 && dark.b > dark.g && ink.opacity > b.plan.opacity);
  assert.ok(b.plan.color.equals(base));
  assert.equal(piece(0).material,stone);
  assert.equal(piece(1).material,next);
  assert.notEqual(next,ink);
  shadePlan(a, .55, 1);
  assert.ok(ink.color.r > dark.r && ink.color.r < base.r);
  shadePlan(a, 1, 0);
  assert.ok(ink.color.equals(base));
  shadePlan(a, 0, 1);
  assert.ok(ink.color.equals(base) && ink.opacity === b.plan.opacity);
  showPieces(a, 0, "invalid");
  const bad = piece(2).material;
  shadePlan(a, 1, 1);
  assert.ok(bad.color.r > bad.color.b);
  showPieces(a, 0, "valid");
  assert.equal(piece(2).material, ink);
  assert.equal(piece(2).castShadow,false);
  let releases = 0;
  ink.addEventListener("dispose",()=>releases++);
  showPieces(a,a.pieces.length,"site");
  assert.equal(piece(2).material,piece(2).userData.real);
  a.dispose();
  a.dispose();
  b.dispose();
  assert.equal(releases,1);
});
