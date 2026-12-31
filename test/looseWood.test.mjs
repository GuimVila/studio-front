import test from "node:test";
import assert from "node:assert/strict";
import { Mesh, Vector3 } from "three";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { woodShape, restWood, woodpile } from "../app/lib/game/looseWood.ts";

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { surfaceHeight } = await loader.import("../app/lib/game/world3d.ts");

function gaps(body, height) {
  const pos = body.geometry.getAttribute("position");
  const point = new Vector3();
  const gaps = [];
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).applyQuaternion(body.quaternion).add(body.position);
    gaps.push(point.y - height(point.x, point.z));
  }
  return gaps;
}

for (const kind of ["trunk", "branch"]) {
  test(kind + " has matching cut faces, bark grain and bounded mesh cost", () => {
    for (let i = 0; i < 3; i++) {
      const { shell, ends } = woodShape(kind, i);
      const positions = new Set();
      for (const geo of [shell, ends]) {
        const pos = geo.getAttribute("position"),
          uv = geo.getAttribute("uv");
        assert.ok([...pos.array, ...uv.array, ...geo.getAttribute("normal").array].every(Number.isFinite));
        assert.equal(pos.count, uv.count);
        assert.ok(Math.max(...geo.index.array) < pos.count);
        const point = new Vector3();
        for (let j = 0; j < pos.count; j++) {
          const key = point.fromBufferAttribute(pos, j).toArray().join(",");
          if (geo === shell) positions.add(key);
          else if (uv.getX(j) !== 0.5 || uv.getY(j) !== 0.5) assert.ok(positions.has(key), "cut edge separated from bark");
        }
      }
      assert.equal(shell.getAttribute("color").count, shell.getAttribute("position").count);
      assert.ok((shell.index.count + ends.index.count) / 3 < 650);
    }
  });

  test(kind + " rests on the actual embankment outside the cave without changing heading", () => {
    for (let i = 0; i < 3; i++) {
      const o = new Mesh(woodShape(kind, i).shell);
      for (let x = -49; x <= -42; x++)
        for (const yaw of [0, 0.5, 1.4, -2.14]) {
          restWood(o, x, -247.5, yaw, surfaceHeight);
          const d = gaps(o, surfaceHeight);
          assert.ok(Math.abs(Math.min(...d) + 0.004) < 1e-5);
          assert.deepEqual(o.scale.toArray(), [1, 1, 1]);
          const axis = new Vector3(1, 0, 0).applyQuaternion(o.quaternion);
          assert.ok(Math.abs(axis.z * Math.cos(yaw) + axis.x * Math.sin(yaw)) < 1e-5);
        }
    }
  });

  test(kind + " has ground contact on both halves on uniform grades", () => {
    for (let i = 0; i < 3; i++) {
      const o = new Mesh(woodShape(kind, i).shell);
      const pos = o.geometry.getAttribute("position");
      for (const slope of [0, 0.18, 0.7, -0.45])
        for (const yaw of [0, 0.5, Math.PI / 2, 2.1]) {
          const ground = (x, z) => slope * (0.9 * x + 0.6 * z);
          restWood(o, 0, 0, yaw, ground);
          const d = gaps(o, ground);
          for (const half of [-1, 1]) {
            const gap = Math.min(...d.filter((_, k) => half * pos.getX(k) > 0.12));
            assert.ok(gap >= -0.005 && gap < 0.025, [kind, i, yaw, slope, half, gap]);
          }
        }
    }
  });
}

test("collecting one branch preserves the shared wood and focus of the next", () => {
  const previous = globalThis.document;
  const noop = () => {};
  const ctx = { beginPath:noop, fillRect:noop, lineTo:noop, moveTo:noop, fill:noop, stroke:noop,
    save:noop, restore:noop, translate:noop, rotate:noop };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const wood = woodpile();
  try {
    const a = wood.make("branch", 2), b = wood.make("branch", 2);
    assert.notEqual(a,b);
    assert.equal(a.geometry,b.geometry);
    assert.equal(a.children[0].material.map,b.children[0].material.map);
    const released = [];
    for (const resource of [a.geometry,a.material,a.children[0].geometry,a.children[0].material,a.children[0].material.map])
      resource.addEventListener("dispose", () => released.push(resource));
    wood.focus(a,true);
    assert.notEqual(a.material,b.material);
    assert.deepEqual(a.scale.toArray(),[1,1,1]);
    wood.focus(a,false);
    assert.equal(a.material,b.material);
    assert.equal(released.length,0);
    wood.dispose();
    assert.equal(new Set(released).size,5);
    assert.equal(released.length,5);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
