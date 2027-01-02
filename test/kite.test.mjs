import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { Group } from "three";

const game = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const { buildStructure, defaultBuildMaterials, showPieces } = await game.import(
  "../app/lib/game/building.ts",
);
const { arrive, explored } = await game.import("../app/lib/game/excursions.ts");
const { rim } = await game.import("../app/lib/game/windTerrace.ts");
const { makeKite } = await game.import("../app/lib/game/kite.ts");
const { classic, linen, textiles } = await game.import("../app/lib/game/weaves.ts");
const { flagPattern, paintCloth, windPattern } = await game.import("../app/lib/game/festivalCloth.ts");

test("the upper lookout and the old approach award the same excursion only once", () => {
  const seen = explored([]);
  assert.equal(arrive(seen, rim.x, rim.z, rim.y - 10), undefined);
  const eastern = arrive(seen, rim.x, rim.z, rim.y);
  assert.equal(eastern.zone, windPattern);
  assert.equal(arrive(seen, -547, 232), eastern);
  seen.add(windPattern);
  assert.equal(arrive(seen, rim.x, rim.z, rim.y), undefined);
  assert.equal(arrive(seen, -547, 232), undefined);
});

test("saved and remote flags accept only wardrobe designs and keep their own cloth", () => {
  for (const bad of [null, {}, "constructor", "__proto__", "other", 0]) assert.equal(flagPattern(bad), "");
  for (const key of [linen.id, ...Object.keys(textiles)]) assert.equal(flagPattern(key), key);
  const materials = defaultBuildMaterials();
  const a = buildStructure("standard", materials),
    b = buildStructure("standard", materials);
  const panel = a.pieces[1].obj;
  const map = panel.userData.real.map;
  const before = map.image.data.slice();
  showPieces(a, 1, "site");
  assert.notEqual(panel.material, panel.userData.real);
  paintCloth(map, [textiles[windPattern]]);
  showPieces(a, 2, "site");
  assert.equal(panel.material.map, map);
  assert.ok(map.image.data.some((v, i) => v !== before[i]));
  assert.deepEqual(b.pieces[1].obj.userData.real.map.image.data, before);
  let releases = 0;
  map.addEventListener("dispose", () => releases++);
  a.dispose();
  b.dispose();
  assert.equal(releases, 1);
});

test("the loom batches the warp and cloth and only repaints changed bands", () => {
  const loom = buildStructure("loom", defaultBuildMaterials());
  let meshes = 0;
  loom.pieces[1].obj.traverse((o) => {
    if (o.isMesh) meshes++;
  });
  assert.equal(meshes, 2);
  const map = loom.group.getObjectByName("Excursion weave").userData.real.map;
  const ink = () => map.image.data.slice();
  const empty = ink(),
    version = map.version;
  paintCloth(map, [classic], true);
  const first = ink();
  const band = first.length / 8;
  assert.ok(first.some((v, i) => i < band && v !== empty[i]));
  assert.deepEqual(first.slice(band), empty.slice(band));
  paintCloth(map, [classic], true);
  assert.equal(map.version, version + 1);
  paintCloth(map, [classic, linen], true);
  assert.equal(map.version, version + 2);
  assert.deepEqual(ink().slice(0, band), first.slice(0, band));
  loom.dispose();
});

test("a flying kite reuses a single bounded mesh with its line anchored to the post", () => {
  const kite = makeKite(textiles[windPattern]);
  const { geometry, material } = kite.mesh;
  const pos = geometry.getAttribute("position");
  const original = pos.array.slice();
  assert.equal(geometry.attributes.color.count, pos.count);
  assert.ok(geometry.index.array.every((i) => i < pos.count));
  for (let i = 1; i <= 60; i++) {
    kite.update(i / 2, Math.min(1, 0.31 + i / 12));
    assert.equal(geometry.getAttribute("position"), pos);
    assert.ok(pos.array.every(Number.isFinite));
    assert.ok(
      pos.array.some(
        (x, k) => k % 3 === 0 && Math.abs(x) < 0.01 && pos.array[k + 1] === 0 && pos.array[k + 2] === 0,
      ),
    );
    for (let n = 0; n < pos.count; n++)
      assert.ok(Math.hypot(pos.getX(n), pos.getY(n) - 5, pos.getZ(n)) <= geometry.boundingSphere.radius);
  }
  assert.notDeepEqual(pos.array, original);
  const group = new Group();
  group.add(kite.mesh);
  let released = 0;
  for (const item of [geometry, material]) item.addEventListener("dispose", () => released++);
  kite.dispose();
  assert.equal(group.children.length, 0);
  assert.equal(released, 2);
});
