import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { plantPatches, cleared, plants } from "../app/lib/game/plantPatches.ts";
import { frameScenery } from "../app/lib/game/frameScenery.ts";

const terrain = {
  surfaceHeight: (x, z) => 15 + x * 0.1 - z * 0.02,
  waterSurfaceAt: () => null,
  pathDistance: () => 99,
  riverDistance: () => 99,
  builtNear: () => false,
  woodedAt: () => 0,
};

test("walking between patch cells keeps each overlapping plant in place", () => {
  const a = plantPatches(terrain, 0, 0, 18, [], false),
    b = plantPatches(terrain, -3.3, 1.42, 14, [], false);
  const coords = (ps) =>
    ps
      .filter((p) => Math.hypot(p.x, p.z) < 9)
      .map(({ distance, ...p }) => p)
      .sort((a, b) => a.x - b.x);
  assert.ok(coords(a).length > 20);
  assert.deepEqual(coords(a), coords(b));
  assert.ok(a.every((p, i) => p.y === terrain.surfaceHeight(p.x, p.z) && (i === 0 || p.distance >= a[i - 1].distance)));
});
test("shade, riverbanks and open meadows have different species and seasonal flowering", () => {
  const woods = plantPatches({ ...terrain, woodedAt: () => 1 }, 0, 0, 20, [], false);
  const bank = plantPatches({ ...terrain, riverDistance: () => 4 }, 0, 0, 20, [], false);
  const meadow = (winter) => plantPatches(terrain, 0, 0, 20, [], winter).filter((p) => p.kind === "dandelion_01");
  assert.ok(woods.some((p) => p.kind === "dead_tree_trunk"));
  assert.ok(!woods.some((p) => p.kind === "dandelion_01"));
  assert.deepEqual(new Set(bank.map((p) => p.kind)), new Set(["nettle_plant", "fern_02"]));
  assert.ok(meadow(false).length > meadow(true).length);
});
test("plant roots avoid water, paths, settlements and rotated player-built floors", () => {
  const boxes = [[5, 2, Math.PI / 2, 4, 1]];
  assert.equal(cleared(5, 5, boxes), true);
  assert.equal(cleared(8, 2, boxes), false);
  const scene = {
    ...terrain,
    builtNear: (x) => x < 0,
    pathDistance: (_, z) => Math.abs(z),
    waterSurfaceAt: (x) => (x > 11 ? 99 : null),
  };
  const a = plantPatches(scene, 0, 0, 18, boxes, false);
  assert.ok(
    a.length > 0 && a.every((p) => p.x >= 0 && p.x <= 11 && Math.abs(p.z) >= 2.27 && !cleared(p.x, p.z, boxes)),
  );
});
test("turning around restores culled trees and keeps colours and shadow counts intact", () => {
  const main = new THREE.PerspectiveCamera(54, 1, 0.1, 80),
    mirror = main.clone(),
    group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshBasicMaterial(), 4);
  group.add(mesh);
  for (let i = 0; i < 4; i++) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, [10, -9, 12, -6][i]));
    mesh.setColorAt(i, new THREE.Color(i + 1, 0, 0));
  }
  for (const facing of [-1, 1, -1]) {
    main.lookAt(0, 0, facing);
    main.updateMatrixWorld();
    frameScenery(main, undefined, group);
    assert.equal(mesh.count, 4);
    mesh.onBeforeRender(null, null, main);
    assert.equal(mesh.count, 2);
    for (let j = 0; j < mesh.count; j++) {
      const m = new THREE.Matrix4(),
        c = new THREE.Color();
      mesh.getMatrixAt(j, m);
      mesh.getColorAt(j, c);
      assert.equal(Math.sign(m.elements[14]), facing);
      assert.equal(m.elements[14], [10, -9, 12, -6][c.r - 1]);
    }
    mesh.onAfterRender();
    assert.equal(mesh.count, 4);
    mesh.onBeforeRender(null, null, mirror);
    assert.equal(mesh.count, 4);
    mesh.onAfterRender();
  }
});
test("valley models are self-contained glTF with packed PBR maps and bounded geometry", () => {
  for (const kind of [...plants, "wooden_bucket_01", "wooden_crate_01", "wooden_axe_02"]) {
    const b = readFileSync(new URL("../public/game/models/valley/" + kind + ".glb", import.meta.url));
    assert.equal(b.toString("ascii", 0, 4), "glTF");
    assert.equal(b.readUInt32LE(4), 2);
    assert.equal(b.readUInt32LE(8), b.length);
    const size = b.readUInt32LE(12),
      doc = JSON.parse(b.toString("utf8", 20, 20 + size));
    assert.equal(doc.buffers[0].byteLength + size + 28, b.length);
    assert.equal(doc.images.length, 3);
    for (const { bufferView } of doc.images) {
      const ofs = doc.bufferViews[bufferView].byteOffset + size + 28;
      assert.equal(b.toString("ascii", ofs + 8, ofs + 12), "WEBP");
    }
    for (const mesh of doc.meshes) {
      const faces = doc.accessors[mesh.primitives[0].indices].count / 3;
      assert.ok(faces > 0 && faces < 6600);
    }
  }
});

test("shadow batches keep offscreen casters but reject distant rocks", () => {
  const main = new THREE.PerspectiveCamera(54, 1, .1, 80), light = new THREE.DirectionalLight();
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 24, 16), new THREE.MeshBasicMaterial(), 3);
  mesh.castShadow = true;
  group.add(mesh);
  for(const [i,z] of [-7,2,25].entries()) mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,z));
  light.position.set(0,20,.001);
  frameScenery(main,light,group);
  mesh.onBeforeShadow(null,null,main,light.shadow.camera);
  assert.equal(mesh.count,2);
  mesh.onAfterShadow();
  mesh.onBeforeRender(null,null,main);
  assert.equal(mesh.count,1);
  mesh.onAfterRender();
  assert.equal(mesh.count,3);
});

test("canopy has nonuniform light, finite normals and a cheaper middle distance", async () => {
  const {shapeCanopy}=await import("../app/lib/game/canopy.ts");
  const g=new THREE.BufferGeometry(),pts=[];
  for(let i=0;i<5;i++) {
    for(let j=0;j<2;j++) {
      for(const [x,y] of [[-1,1],[-1,0],[1,0],[1,1]])pts.push(j?0:x,i+y,j?x:0);
    }
  }
  g.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
  g.setAttribute("normal",new THREE.Float32BufferAttribute(pts,3));
  const mid=shapeCanopy(g,false,true);
  assert.equal(mid.index.count,5*6);
  assert.ok(Array.from(g.getAttribute("normal").array).every(Number.isFinite));
  assert.ok(new Set(g.getAttribute("color").array).size>5);
});

test("the grass window retains visible blades across wrap seams and culls empty mountains",async()=>{
  const {meadowView,meadowBatch}=await import("../app/lib/game/meadowView.ts");
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute("aOff",new THREE.InstancedBufferAttribute(new Float32Array([0,72,0,0,0,18,0,0]),4));
  const origin=new THREE.Vector2(-160,-160),terrain=new Float32Array(160*160*4);
  const cull=meadowView(terrain,160,origin,[meadowBatch(geo)]);
  const camera=new THREE.PerspectiveCamera(56,1,.1,80);
  const center=new THREE.Vector2(0,0);
  camera.position.y=.6;
  camera.updateMatrixWorld();
  cull(camera,center,1);
  assert.equal(geo.instanceCount,0);
  for(let i=1;i<terrain.length;i+=4)terrain[i]=1;
  for(const s of [-1,1,-1]){
    camera.lookAt(0,0,s*18);
    camera.updateMatrixWorld();
    cull(camera,center,1);
    assert.equal(geo.instanceCount,1);
    assert.equal(geo.getAttribute("aOff").getY(0),s===1?18:72);
  }
});
