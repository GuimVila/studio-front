import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

test("cloning a fruit bush shares its leaves and bark without creating empty meshes", async (t) => {
  const document = globalThis.document;
  const stroke = () => {};
  const ctx = {
    translate: stroke, beginPath: stroke, lineTo: stroke, moveTo: stroke, fill: stroke, stroke,
    createLinearGradient: () => ({ addColorStop: stroke }),
  };
  globalThis.document = {
    createElementNS: () => ({ addEventListener: stroke, removeEventListener: stroke }),
    createElement: () => ({ getContext: () => ctx }),
  };
  t.after(() => {
    if (document) globalThis.document = document;
    else delete globalThis.document;
  });
  const loader = createJiti(import.meta.url);
  const { prepareFruitBushes, fruitBush } = await loader.import("../app/lib/game/fruitBushes.ts");
  await prepareFruitBushes();
  for (const kind of ["strawberryTree", "blackberry", "strawberry"]) {
    const first = fruitBush(kind), second = fruitBush(kind);
    const parts = (root) => {
      const meshes = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        assert.ok(o.geometry.attributes.position?.count > 0, kind + " created an empty mesh");
        meshes.push(o);
      });
      return meshes;
    };
    const leaves = parts(first.children[0]), copies = parts(second.children[0]);
    assert.ok(leaves.length > 0);
    assert.equal(leaves.length, copies.length);
    if (kind === "strawberry") assert.equal(leaves.length, 2);
    const fruit = parts(first.children[1]), shared = new Set(parts(second.children[1]).map(m => m.geometry));
    assert.equal(fruit.reduce((n, m) => n + m.count, 0), kind === "blackberry" ? 22 : 18);
    const triangles = parts(first).reduce((n,m) =>
      n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) * (m.count ?? 1) / 3, 0);
    assert.equal(triangles, { strawberry: 4002, strawberryTree: 23594, blackberry: 45872 }[kind]);
    if (kind === "strawberry") {
      assert.equal(fruit.length, 3);
      assert.ok(fruit.every(m => m.count === 6));
      assert.deepEqual(fruit[0].instanceMatrix.array, fruit[1].instanceMatrix.array);
      assert.deepEqual(fruit[0].instanceMatrix.array, fruit[2].instanceMatrix.array);
    }
    const released = new Set();
    const retired = new Set();
    leaves.forEach((m, i) => {
      assert.notEqual(m, copies[i]);
      assert.equal(m.geometry, copies[i].geometry);
      assert.equal(m.material, copies[i].material);
      m.geometry.addEventListener("dispose", () => retired.add(m.geometry));
    });
    for (const piece of fruit) {
      assert.ok(piece.isInstancedMesh && piece.castShadow);
      assert.ok(shared.has(piece.geometry));
      assert.ok(piece.instanceMatrix.array.every(Number.isFinite));
      piece.addEventListener("dispose", () => released.add(piece));
      piece.geometry.addEventListener("dispose", () => retired.add(piece.geometry));
    }
    first.dispatchEvent({ type: "removed" });
    assert.equal(retired.size, 0);
    assert.equal(released.size, fruit.length);
  }
});
