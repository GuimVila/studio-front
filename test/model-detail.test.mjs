import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";
import * as THREE from "three";
import { RiverCrop } from "../app/lib/game/riverView.ts";

const modules = createJiti(import.meta.url);
const { bindDetail, readDetail, detailOf } = await modules.import("../app/lib/game/modelDetail.ts");
const { frameScenery } = await modules.import("../app/lib/game/frameScenery.ts");

test("compiled models contain bounded triangle indices for both seasons and all 13 scans", () => {
  const file = readFileSync(new URL("../public/game/models/detail-v1.bin", import.meta.url));
  const { table, data } = readDetail(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  assert.equal(Object.keys(table).filter(k => k.startsWith("rock_")).length, 13);
  assert.ok(table["beech1-winter"] && table.beech0 && table.holmOak0 && table.fir1);
  let next = 0;
  for (const [name, model] of Object.entries(table)) {
    assert.ok(model.levels.length, name);
    let count = model.indices, previous = 0;
    for (const { length, error, offset } of model.levels) {
      assert.equal(offset, next);
      assert.ok(length > 0 && length < count && length % 3 === 0);
      assert.ok(error > previous && Number.isFinite(error));
      for (const index of data.subarray(offset, offset+length)) assert.ok(index < model.vertices);
      next += length;
      count = length;
      previous = error;
    }
  }
  assert.equal(next, data.length);
});

test("a model splits only visible instances, reuses attributes and leaves the full shadow source intact", () => {
  const geo = new THREE.BoxGeometry(1,1,1,2,2,2), mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial(), 3);
  const group = new THREE.Group();
  group.add(mesh);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.fixedShadow = true;
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 200);
  const projection = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  for (const [i,z] of [-7,-40,30].entries()) mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0,0,z));
  const library = {
    table: { stone: { vertices: 54, indices: 144, levels: [{offset:0,length:18,error:.03}] } },
    data: new Uint16Array(geo.index.array.slice(0,18))
  };
  bindDetail(mesh, "unknown", library);
  assert.equal(detailOf(mesh), undefined);
  bindDetail(mesh, "stone", library);
  const [near, far] = mesh.children;
  assert.equal(far.geometry.attributes.uv,geo.attributes.uv);
  assert.equal(far.geometry.attributes.normal,geo.attributes.normal);
  assert.equal(far.material, mesh.material);
  assert.equal(far.castShadow,false);
  const sun = new THREE.DirectionalLight();
  frameScenery(camera, sun, {height:900}, group);
  const caster = mesh.children[2];
  assert.ok(caster.castShadow);
  assert.equal(caster.geometry,geo);
  assert.equal(mesh.intersectsFrustum(projection),false);
  assert.equal(mesh.count,3);
  assert.equal(near.count,1);
  assert.equal(far.count,1);
  assert.equal(near.instanceMatrix.array[14],-7);
  assert.equal(far.instanceMatrix.array[14],-40);
  const revision = far.instanceMatrix.version;
  mesh.intersectsFrustum(projection);
  assert.equal(far.instanceMatrix.version,revision);
  frameScenery(camera, undefined, {height:2160}, group);
  mesh.intersectsFrustum(projection);
  assert.equal(near.count,2);
  assert.equal(far.visible,false);
  mesh.count=0;
  frameScenery(camera, undefined, {height:900}, group);
  mesh.intersectsFrustum(projection);
  assert.equal(near.visible,false);
  assert.equal(far.visible,false);
});

test("the cropped river camera preserves texels and depth and restores state on an interrupted render", () => {
  const clip = new RiverCrop(), scene = new THREE.Scene(), target = new THREE.WebGLRenderTarget(640,640);
  target.scissorTest = true;
  const eye = new THREE.PerspectiveCamera(50,1.6,.1,200);
  eye.projectionMatrix.elements[2] = .07;
  eye.projectionMatrix.elements[6] = .15;
  const projection = eye.projectionMatrix.clone(), inverse = eye.projectionMatrixInverse.clone();
  const original = target.viewport, hook = scene.onBeforeRender;
  clip.prepare(eye,new THREE.Vector4(100,33,240,136),640);
  assert.throws(() => clip.render(scene,target,() => {
    const renderer = {getRenderTarget: () => target};
    scene.onBeforeRender(renderer,scene,new THREE.PerspectiveCamera(),target);
    assert.ok(eye.projectionMatrix.equals(projection));
    scene.onBeforeRender(renderer,scene,eye,target);
    const v = target.viewport;
    assert.equal(v.w,138);
    assert.equal(clip.pixelHeight,138);
    const view = new THREE.Frustum().setFromProjectionMatrix(eye.projectionMatrix);
    assert.equal(clip.apply(view),view);
    for (const point of [new THREE.Vector3(-3,-4,-10),new THREE.Vector3(1,-2,-5)]) {
      const first=point.clone().applyMatrix4(projection),second=point.clone().applyMatrix4(eye.projectionMatrix);
      assert.ok(Math.abs((first.x+1)*320 - (v.x+(second.x+1)*v.z/2))<1e-8);
      assert.ok(Math.abs((first.y+1)*320 - (v.y+(second.y+1)*v.w/2))<1e-8);
      assert.equal(first.z,second.z);
    }
    throw Error("cancel");
  }), /cancel/);
  assert.equal(scene.onBeforeRender,hook);
  assert.equal(target.viewport,original);
  assert.ok(eye.projectionMatrix.equals(projection));
  assert.ok(eye.projectionMatrixInverse.equals(inverse));
});

test("gravel bars follow the inside bend, stay grounded, and leave the channel and paths open", async () => {
  const { riverShingle, shingleSites } = await modules.import("../app/lib/game/riverShingle.ts");
  const stream = {
    points: Array.from({length: 12}, (_,i) => new THREE.Vector2(i*5, i*i*.03)),
    alt: Array(12).fill(.4), halfWidth: () => 3
  };
  const sites = shingleSites([stream]);
  assert.ok(sites.length >= 2 && sites.every(p=>p.width > 0));
  const source = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(),1);
  bindDetail(source,"test",{table:{test:{vertices:24,indices:36,levels:[{offset:0,length:18,error:.03}]}},
    data:new Uint16Array(source.geometry.index.array.slice(0,18))});
  const group = new THREE.Group();
  const ground = (x,z) => z - .03*(x/5)**2 - 3;
  const place = riverShingle(group,[{im:source,size:1}],[stream],ground,x=>x<12);
  const colors = group.children[0].instanceColor;
  assert.ok(colors);
  assert.equal(group.children[0].count,0);
  place(22,0);
  assert.equal(group.children[0].instanceColor,colors);
  const draw = group.children[0], saved = draw.instanceMatrix.array.slice();
  assert.ok(draw.count > 3 && draw.count <= draw.instanceMatrix.count);
  for (let i=0; i<draw.count; i++) {
    const [x,y,z] = saved.slice(i*16+12,i*16+15);
    assert.ok(x>=12 && ground(x,z)>=-.181 && ground(x,z)<=.571);
    assert.ok(y<ground(x,z) && y>ground(x,z)-.08);
  }
  place(-300,10);
  assert.equal(draw.count,0);
  place(22,0);
  assert.deepEqual(draw.instanceMatrix.array,saved);
});

test("a cropped bend hidden by the bank cannot trigger a second world pass", async () => {
  const { RiverView } = await import("../app/lib/game/riverView.ts");
  const geom = new THREE.PlaneGeometry(18,3,6,1);
  geom.rotateX(-Math.PI/2);
  geom.translate(0,0,-12);
  const patch = new RiverView([new THREE.Mesh(geom)],640);
  const eye = new THREE.PerspectiveCamera(54,1.67,.1,80);
  eye.position.set(0,3,0);
  eye.lookAt(0,0,-12);
  eye.updateMatrixWorld();
  const cover = {revision:1, hidesWater: box=>box.max.x - box.min.x < 4};
  assert.equal(patch.select(eye,0,false,cover),"off");
  assert.equal(patch.select(eye,0), "draw");
});
