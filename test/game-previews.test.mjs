import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// These catalogues live in a Vue page and in the Nuxt rendering layer.
// Check the public assets without spinning up WebGL in the unit tests.
function keys(file, types) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  return types.flatMap(type => {
    const definition = source.match(new RegExp(`type ${type}\\s*=([^;]+);`));
    assert.ok(definition, type);
    return [...definition[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  });
}

const versions = JSON.parse(readFileSync(new URL("../app/lib/game/previewVersions.json", import.meta.url), "utf8"));
for (const [group, ids, width, height] of [
  ["items", keys("../app/pages/resources/joc.vue", ["Item", "Dish", "Food"]), 160, 160],
  ["plans", keys("../app/lib/game/building.ts", ["BlueprintId"]), 288, 216],
]) {
  test(`all ${group} have full-resolution RGBA menu previews`, () => {
    assert.ok(ids.length > 0);
    for (const id of ids) {
      const url = new URL(`../public/game/previews/${group}/${id}.png`, import.meta.url);
      const png = readFileSync(url);
      assert.equal(versions[group + "/" + id], createHash("sha256").update(png).digest("hex").slice(0, 12), id);
      assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", id);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [width, height, 8, 6], id);
    }
  });
}

test("every advertised cost and building kit matches the real pieces", async (t) => {
  const { createJiti } = await import("jiti");
  const { fileURLToPath } = await import("node:url");
  const app = fileURLToPath(new URL("../app", import.meta.url));
  const loader = createJiti(import.meta.url, { alias: { "~": app } });
  const { BLUEPRINTS, buildStructure, defaultBuildMaterials, costOf } = await loader.import("../app/lib/game/building.ts");
  // Only the finish-line chequerboard needs a canvas. The geometry and
  // material counts still come from the full model constructors.
  const document = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  t.after(() => {
    if (document) globalThis.document = document;
    else delete globalThis.document;
  });
  const materials = defaultBuildMaterials();
  for (const { id } of BLUEPRINTS) {
    const { pieces } = buildStructure(id, materials);
    const total = { branch: 0, stone: 0, log: 0 };
    for (const { needs, qty } of pieces) total[needs] += qty;
    assert.deepEqual(costOf(id), total, id);
  }
});
