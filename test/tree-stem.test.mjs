import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { readFileSync } from "node:fs";
import { treeModel } from "../app/lib/game/treeModel.ts";

test("the compiled tree levels fit the generated stems and the flared bases close at the UV seam", async t => {
  t.mock.method(T.TextureLoader.prototype, "load", () => new T.Texture());
  const { Tree } = await import("@dgreenheck/ez-tree");
  const file = readFileSync(new URL("../public/game/models/detail-v1.bin", import.meta.url));
  const table = JSON.parse(file.toString("utf8", 4, 4 + file.readUInt32LE(0)));
  for (const kind of ["holmOak", "beech", "fir"]) for (const variant of [0, 1]) {
    for (const season of kind === "beech" ? ["summer", "winter"] : ["summer"]) {
      const tree = treeModel(Tree, kind, variant, season);
      const {geometry, material} = tree.branchesMesh;
      const key = kind + variant + (season === "winter" ? "-winter" : "");
      const {position, normal} = geometry.attributes;
      assert.equal(table[key].vertices, position.count);
      assert.equal(table[key].indices, geometry.index.count);
      assert.ok(material.roughnessMap && material.normalMap && material.aoMap);
      const sides = tree.options.branch.segments[0];
      const at = (buffer, i) => new T.Vector3().fromBufferAttribute(buffer, i);
      const radii = Array.from({length: sides}, (_,i) => at(position,i).length());
      assert.ok(Math.max(...radii) > 1.1 * Math.min(...radii));
      for (let row=0; row<tree.options.branch.sections[0]; row++) {
        const first = row * (sides+1);
        for (const attribute of [position, normal])
          assert.ok(at(attribute,first).distanceTo(at(attribute,first+sides)) < 1e-5);
        assert.ok(at(normal, first).length() > .99);
      }
    }
  }
});
