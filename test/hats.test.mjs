import test from "node:test";
import assert from "node:assert/strict";
import { earnedHats, hats, trailHat } from "../app/lib/game/hats.ts";
import { createJiti } from "jiti";
const { explored } = await createJiti(import.meta.url).import("../app/lib/game/excursions.ts");

test("past trips unlock the same hats as new ones, with a default for legacy looks", () => {
  const available = trips => earnedHats(explored(trips)).map(h => h.id);
  assert.deepEqual(available(undefined), ["felt"]);
  assert.deepEqual(available(["fonaments", "fonaments", "invalid"]), ["felt", "straw"]);
  assert.deepEqual(available(["produccio", "mescla"]), ["felt", "beret", "wool"]);
  assert.equal(trailHat("missing").mesh.geometry, trailHat().mesh.geometry);
});

test("each crown leaves room for the antenna, closes its seam and shares a single mesh with visitors", () => {
  for (const { id } of hats) {
    const {mesh, rise} = trailHat(id);
    const visitor = trailHat(id).mesh;
    assert.notEqual(mesh, visitor);
    assert.equal(mesh.geometry, visitor.geometry);
    assert.equal(mesh.material, visitor.material);
    const {position, normal} = mesh.geometry.attributes;
    const seam = position.count / 65;
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i));
      assert.ok(r >= .033 && r < 1.24);
      assert.ok(position.getY(i) < rise + .05);
      if (i < seam) for (const attr of [position, normal]) for (const get of ["getX","getY","getZ"])
        assert.ok(Math.abs(attr[get](i) - attr[get](i + 64 * seam)) < .00001);
    }
    assert.ok(mesh.geometry.index.count / 3 < 3200);
  }
});
