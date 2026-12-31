import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { treeSheet, faceTree } from "../app/lib/game/treeSheet.ts";
import { blendTree } from "../app/lib/game/treeTransition.ts";

function tree() {
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.25, 5).translate(0, 2.1, 0));
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2, 2.1).translate(0.6, 5.25, 0.25));
  return { stem, crown };
}

test("all sides of a leaning crown fit their own cell without moving the base", () => {
  const { stem, crown } = tree();
  const { camera, scene, plane, width, height } = treeSheet(stem, crown, 1.3);
  assert.equal(scene.children.length, 16);
  assert.equal(plane.index.count, 6);
  assert.equal(width, 1024);
  assert.equal(height % 32, 0);
  assert.ok(height <= 1024);
  plane.computeBoundingBox();
  assert.ok(Math.abs(plane.boundingBox.min.y + 0.4 * 1.3) < 1e-5);
  assert.ok(Math.abs(plane.boundingBox.max.y - 6.25 * 1.3) < 1e-5);
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  const v = new THREE.Vector3();
  for (const [j, obj] of scene.children.entries()) {
    const k = Math.floor(j / 2),
      source = j % 2 ? crown : stem;
    assert.equal(obj.material, source.material);
    assert.equal(obj.geometry, source.geometry);
    const pos = obj.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld).project(camera);
      // A texel from one view must not bleed onto a neighbouring tree.
      const u = (v.x + 1) * 2 - (k % 4),
        y = v.y + 1 - Math.floor(k / 4);
      assert.ok(u > 0.05 && u < 0.95 && y > 0.05 && y < 0.95);
    }
    const root = new THREE.Vector3().applyMatrix4(obj.matrixWorld).project(camera);
    assert.ok(Math.abs((root.x + 1) * 2 - (k % 4) - 0.5) < 1e-6);
  }
  assert.equal(stem.parent, null);
  assert.equal(crown.parent, null);
});

test("distant trees face the viewer without invalidating the shared fade or the map coordinates", () => {
  const mat = new THREE.MeshBasicMaterial({ alphaTest: 0.12 });
  mat.onBeforeCompile = faceTree;
  const band = new THREE.Vector4(0, 0, 66 ** 2, 74 ** 2);
  blendTree(mat, band, true);
  const compiled = { ...THREE.ShaderLib.basic, uniforms: {} };
  mat.onBeforeCompile(compiled, null);
  assert.equal(compiled.uniforms.uTreeBand.value, band);
  assert.match(compiled.vertexShader, /cameraPosition-treeWorld/);
  assert.match(compiled.vertexShader, /vTreeUv=vec4/);
  assert.ok(
    compiled.vertexShader.indexOf("vTreeFar = smoothstep") < compiled.vertexShader.indexOf("transformed.xz="),
  );
  assert.match(compiled.fragmentShader, /cut >= vTreeFar/);
  assert.match(compiled.fragmentShader, /mix\(sampleA,sampleB,vTurn\)/);
  assert.doesNotMatch(compiled.fragmentShader, /#include <map_fragment>/);
});
