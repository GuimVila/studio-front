import test from "node:test";
import assert from "node:assert/strict";
import { ShaderLib, Texture, Vector3 } from "three";
import { beechMist } from "../app/lib/game/beechMist.ts";

test("the mist keeps every card, shares a material and never streams new vertices", () => {
  const puffs = Array.from({ length: 110 }, (_, i) => ({
    x: 480 + Math.sin(i) * 106,
    z: -360 + Math.cos(i) * 102,
    y: 33,
    size: 24 + (i % 26),
    phase: i * 0.07,
  }));
  const { group, update } = beechMist(new Texture(), puffs);
  assert.ok(group.children.length <= 16);
  const material = group.children[0].material;
  assert.ok(material.transparent && !material.depthWrite);
  const shader = { ...ShaderLib.basic, uniforms: {} };
  material.onBeforeCompile(shader);
  for (let i = 0; i < 120; i++) update(i / 60, 0.8);
  assert.equal(shader.uniforms.uMistTime.value, 119 / 60);
  assert.equal(material.opacity, 0.25);
  let count = 0;
  for (const mesh of group.children) {
    assert.equal(mesh.material, material);
    const { position, uv, mistCard } = mesh.geometry.attributes;
    assert.equal(position.version, 0);
    assert.equal(mistCard.version, 0);
    assert.equal(position.count, uv.count);
    assert.equal(mesh.geometry.index.count, position.count * 1.5);
    const sphere = mesh.geometry.boundingSphere;
    for (let i = 0; i < position.count; i += 4) {
      count++;
      const p = new Vector3().fromBufferAttribute(position, i);
      const size = mistCard.getX(i);
      assert.ok(
        sphere.radius - sphere.center.distanceTo(p) >=
          Math.hypot(size * 0.5, size * 0.21) + 8.5,
      );
    }
  }
  assert.equal(count, 110);
});
