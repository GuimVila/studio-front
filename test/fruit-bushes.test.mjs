import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

function mockCanvas(t) {
  const document = globalThis.document;
  const stroke = () => {};
  const ctx = {
    translate: stroke,
    beginPath: stroke,
    lineTo: stroke,
    moveTo: stroke,
    fill: stroke,
    stroke,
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
}

test("preparing berries before the first find uses the actual programs and keeps the shared assets alive", async t => {
  mockCanvas(t);
  const {fruitBushWarmup,fruitBush}=await createJiti(import.meta.url).import("../app/lib/game/fruitBushes.ts");
  const warm=fruitBushWarmup(), materials=new Set(), released=[];
  warm.stage.traverse(m=>{
    if(!m.isMesh) return;
    if(m.isInstancedMesh){
      assert.ok(m.instanceColor);
      m.addEventListener("dispose",()=>released.push(m));
    }
    if(m.material.map)assert.ok(warm.maps.has(m.material.map));
    materials.add(m.material);
    m.material.addEventListener("dispose",()=>assert.fail("released a shared material"));
    m.geometry.addEventListener("dispose",()=>assert.fail("released shared geometry"));
  });
  assert.equal(warm.maps.size,3);
  assert.equal(warm.stage.parent,null);
  warm.dispose();
  assert.equal(warm.stage.children.length,0);
  assert.equal(released.length,3);
  for(const kind of ["strawberryTree","blackberry","strawberry"]){
    const root=fruitBush(kind);
    root.traverse(m=>{if(m.isMesh)assert.ok(materials.has(m.material))});
    root.dispatchEvent({type:"removed"});
  }
});

test("cloning a fruit bush shares its leaves and bark without creating empty meshes", async (t) => {
  mockCanvas(t);
  const loader = createJiti(import.meta.url);
  const { prepareFruitBushes, fruitBush, harvestBush, fruitDetail } = await loader.import(
    "../app/lib/game/fruitBushes.ts",
  );
  await prepareFruitBushes();
  for (const kind of ["strawberryTree", "blackberry", "strawberry"]) {
    const first = fruitBush(kind),
      second = fruitBush(kind);
    const parts = (root) => {
      const meshes = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        assert.ok(o.geometry.attributes.position?.count > 0, kind + " created an empty mesh");
        meshes.push(o);
      });
      return meshes;
    };
    const leaves = parts(first.children[0]),
      copies = parts(second.children[0]);
    assert.equal(leaves.length, 2);
    assert.equal(leaves.length, copies.length);
    const fruit = parts(first.children[1]),
      shared = new Set(parts(second.children[1]).map((m) => m.geometry));
    assert.equal(fruit.length, 1, "all ripeness stages share a draw");
    const cluster = fruit[0];
    assert.equal(cluster.count, { strawberry: 6, strawberryTree: 18, blackberry: 22 }[kind]);
    assert.ok(cluster.instanceColor.array.every(Number.isFinite));
    const poses = cluster.instanceMatrix.array,
      tips = new Set();
    for (let i = 0; i < cluster.count; i++) tips.add(poses.slice(i * 16 + 12, i * 16 + 15).join(","));
    assert.equal(tips.size, cluster.count, "each berry has its own stem");
    const triangles = parts(first).reduce(
      (n, m) => n + ((m.geometry.index?.count ?? m.geometry.attributes.position.count) * (m.count ?? 1)) / 3,
      0,
    );
    assert.ok(
      triangles <= { strawberry: 4002, strawberryTree: 16000, blackberry: 24000 }[kind],
      kind + " exceeded its mesh budget: " + triangles,
    );
    assert.ok(parts(first).every((m) => m.geometry.attributes.position.array.every(Number.isFinite)));

    const nearShape = cluster.geometry;
    const before = cluster.instanceMatrix.array.slice();
    fruitDetail(first, kind, 30);
    assert.equal(cluster.geometry.attributes.position.count, 60);
    assert.equal(second.children[1].geometry, nearShape);
    fruitDetail(first, kind, 20);
    assert.notEqual(cluster.geometry, nearShape);
    fruitDetail(first, kind, 18);
    assert.equal(cluster.geometry, nearShape);
    assert.deepEqual(cluster.instanceMatrix.array, before);
    first.position.set(-50, 5, 120);
    const picked = harvestBush(first);
    assert.ok(picked.position.distanceTo(first.position) < 2);
    assert.equal(picked.geometry, cluster.geometry);
    assert.equal(cluster.visible, false);
    assert.equal(harvestBush(first), undefined);
    assert.ok(leaves.every((m) => m.visible));
    assert.ok(second.children[1].visible);
    let freed = false;
    picked.material.addEventListener("dispose", () => {
      freed = true;
    });
    picked.dispatchEvent({ type: "removed" });
    assert.ok(freed);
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
