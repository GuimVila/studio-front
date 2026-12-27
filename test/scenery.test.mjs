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
    frameScenery(main, undefined, undefined, group);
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
  frameScenery(main,light,undefined,group);
  const caster = mesh.children[0];
  assert.ok(caster.castShadow && caster.layers.test(light.shadow.camera.layers));
  assert.ok(!caster.layers.test(main.layers));
  assert.equal(caster.count,1); // only z=2 lies inside the sun's +/-5 m square
  assert.equal(caster.instanceMatrix.array[14],2);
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
  g.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({length:80}, (_,i)=>i),2));
  const mid=shapeCanopy(g,false,true);
  for (const attr of Object.values(mid.attributes)) assert.equal(attr.count,20);
  for (let j=0;j<5;j++) {
    for (let k=0;k<4;k++) {
      const i=j*8+(j%2)*4+k;
      assert.equal(mid.attributes.uv.getX(j*4+k),g.attributes.uv.getX(i));
      assert.equal(mid.attributes.color.getZ(j*4+k),g.attributes.color.getZ(i));
    }
  }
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

test("the farmhouse only occludes objects completely behind solid walls", async () => {
  const { FarmOcclusion } = await import("../app/lib/game/farmOcclusion.ts");
  const cover = new FarmOcclusion();
  const house = new THREE.Vector3(-3, 10, 4);
  const sphere = (offset, radius) => new THREE.Sphere(house.clone().add(offset), radius);
  for (const axis of ["x", "z"]) {
    for (const sign of [-1, 1]) {
      const along = (meters, y = 3) => new THREE.Vector3(0, y, 0).setComponent(axis === "x" ? 0 : 2, sign * meters);
      cover.update(house.clone().add(along(12)), house);
      assert.equal(cover.hidesSphere(sphere(along(-10), .7)), true);
      assert.equal(cover.hidesSphere(sphere(along(9), .2)), false);
      assert.equal(cover.hidesSphere(sphere(along(-10, 16), 5)), false);
      const b = new THREE.Box3().setFromCenterAndSize(house.clone().add(along(-8)), new THREE.Vector3(1, 1, 1));
      assert.equal(cover.hidesBox(b), true);
      b.max.y += 15;
      assert.equal(cover.hidesBox(b), false);
      cover.update(house);
      assert.equal(cover.hidesSphere(sphere(along(-10), 1)), false);
    }
  }
});

test("lamp range checks guard local lights without editing Three.js or the sun", async () => {
  const before = THREE.ShaderChunk.lights_fragment_begin;
  const { surfaceLights } = await import("../app/lib/game/surfaceLight.ts");
  assert.equal(THREE.ShaderChunk.lights_fragment_begin, before);
  for (const lamp of ["pointLight", "spotLight"]) {
    assert.ok(surfaceLights.includes(lamp + ".distance <= 0.0"));
  }
  const sun = "#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )";
  assert.ok(surfaceLights.endsWith(before.slice(before.indexOf(sun))));
});

test("one fruit cluster preserves seeds, materials and shared geometry on pickup", async () => {
  const { mergeStatic } = await import("../app/lib/game/performance.ts");
  const owner = new THREE.Group(), group = new THREE.Group(), scene = new THREE.Scene();
  scene.add(owner);
  owner.add(group);
  const seed = new THREE.SphereGeometry(.02, 6, 4);
  const materials = ["#d63917","#ffe268"].map(color => new THREE.MeshPhysicalMaterial({color}));
  let disposed = 0, freed = 0;
  seed.addEventListener("dispose", () => disposed++);
  for (let i=0; i<10; i++) {
    const m = new THREE.Mesh(seed, materials[i % 2]);
    m.position.x = i - 5;
    m.castShadow = true;
    group.add(m);
  }
  mergeStatic(group, Infinity, owner);
  assert.equal(group.children.length, 2);
  assert.ok(group.children.every(m=>m.castShadow && m.geometry.index.count === seed.index.count * 5));
  for (const mesh of group.children) mesh.geometry.addEventListener("dispose", () => freed++);
  scene.remove(owner);
  assert.equal(disposed, 0);
  assert.equal(freed, 2);
});

test("small batches can repopulate after being empty and retain their mirror and shadow transforms", () => {
  const eye = new THREE.PerspectiveCamera(54, 1, .1, 80), light = new THREE.DirectionalLight();
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.25, 8, 6).toNonIndexed(), new THREE.MeshBasicMaterial(), 2);
  mesh.count = 0;
  mesh.castShadow = true;
  group.add(mesh);
  light.position.set(0,20,.001);
  frameScenery(eye, light, undefined, group);
  assert.equal(mesh.intersectsFrustum(new THREE.Frustum()), false);
  mesh.count = 2;
  for (const [i,z] of [2,-17].entries()) mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0,0,z));
  mesh.instanceMatrix.needsUpdate = true;
  frameScenery(eye, light, undefined, group);
  assert.equal(mesh.intersectsFrustum(new THREE.Frustum()), true);
  mesh.onBeforeRender(null,null,eye);
  assert.equal(mesh.count, 1);
  assert.equal(mesh.instanceMatrix.array[14], -17);
  mesh.onAfterRender();
  assert.equal(mesh.count, 2);
  assert.equal(mesh.children[0].count, 1);
  assert.equal(mesh.children[0].instanceMatrix.array[14], 2);
  mesh.count = 0;
  frameScenery(eye, light, undefined, group);
  assert.equal(mesh.children[0].count, 0);
});

test("the sun keeps every tree between the view and the light, including behind the eye", async () => {
  const { ShadowFootprint } = await import("../app/lib/game/shadowFootprint.ts");
  const area = new ShadowFootprint(), light = new THREE.DirectionalLight();
  const camera = new THREE.PerspectiveCamera(50, 1.6, .3, 1600);
  camera.position.set(1, 5, 2);
  camera.updateMatrixWorld();
  const sample = new THREE.Sphere(new THREE.Vector3(), .03);
  for (const direction of [[0, 1, 0], [1, .2, .5], [0, .1, -1], [0, .09, 1], [-.3, .7, .15]]) {
    light.position.fromArray(direction).normalize();
    assert.equal(area.update(camera, light, true, false), true);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const ray = new THREE.Vector3(x, y, 0).unproject(camera).sub(camera.position).normalize();
      for (const distance of [1, 11, 40, 100]) for (const shadow of [0, 5, 25, 50]) {
        sample.center.copy(camera.position).addScaledVector(ray, distance).addScaledVector(light.position, shadow);
        assert.equal(area.intersects(sample), true);
      }
    }
  }
  light.position.set(0, 1, 0);
  area.update(camera, light, true, false);
  sample.center.set(1, 10, 30);
  assert.equal(area.intersects(sample), false);
  assert.equal(area.update(camera, light, false, false), false);
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld();
  assert.equal(area.update(camera, light, false, false), true);
  assert.equal(area.intersects(sample), true);
  assert.equal(area.update(camera, light, false, true), true);
  sample.center.set(20, 10, -20);
  assert.equal(area.intersects(sample), true);
  assert.equal(area.update(camera, light, false, true), false);
});

test("fine terrain reuses its index until the view changes and restores all ranges for a second eye", async () => {
  const { terrainView } = await import("../app/lib/game/terrainView.ts");
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute([
    -3,0,-12, -3,1,-12, -4,0,-12, 3,0,12, 3,1,12, 4,0,12,
    -3,-5,-12, -4,-5,-12, 3,-5,12, 4,-5,12
  ], 3));
  const indices = [0,1,2, 3,4,5, 0,2,6,6,2,7, 3,5,8,8,5,9];
  mesh.setIndex(indices);
  const draw = terrainView(mesh, [3,6,12,18]);
  const camera = new THREE.PerspectiveCamera(72, 1, .1, 200);
  const check = (z, expected) => {
    camera.lookAt(0,0,z);
    camera.updateMatrixWorld();
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const view = new THREE.Frustum().setFromProjectionMatrix(vp);
    assert.ok(draw(view));
    assert.deepEqual([...mesh.index.array.slice(0, mesh.drawRange.count)], expected);
    const version = mesh.index.version;
    assert.ok(draw(view));
    assert.equal(mesh.index.version, version);
  };
  check(-12, [0,1,2, 0,2,6,6,2,7]);
  check(12, [3,4,5, 3,5,8,8,5,9]);
  camera.position.z = 40;
  check(-12,indices);
});

test("landscape shadows retain the five PCF taps and skip only back-facing direct light", async () => {
  const { landscapeLights, landscapeShadows } = await import("../app/lib/game/surfaceLight.ts");
  assert.match(landscapeLights, /dot\(geometryNormal, directLight.direction\) > 0.0/);
  const taps = [...landscapeShadows.matchAll(/diskRotation \* vec2\(([^,]+), ([^)]+)\)/g)];
  assert.equal(taps.length, 5);
  for (const [i, [,x,y]] of taps.entries()) {
    const theta = i * 2.399963229728653;
    const r = Math.sqrt((i+.5)/5);
    assert.ok(Math.abs(Number(x) - r * Math.cos(theta)) < 1e-8);
    assert.ok(Math.abs(Number(y) - r * Math.sin(theta)) < 1e-8);
  }
  assert.equal(THREE.ShaderChunk.shadowmap_pars_fragment.includes('diskRotation'), false);
});
