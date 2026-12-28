import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { makeCamp, camp, campTree } from "../app/lib/game/charcoalCamp.ts";
import { clearWalls } from "../app/lib/game/surfaceGrid.ts";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {surfaceHeight:h,waterSurfaceAt,builtNear}=await loader.import("../app/lib/game/world3d.ts");
const scene=makeCamp(new THREE.Texture());

test("a hiker can reach the bed through the hut door without clipping the fire or charcoal pile",()=>{
  for(let i=0;i<31;i++){
    const [x,z]=camp.point(0,5.1-i*.2);
    assert.ok(Math.abs(h(x,z)-camp.y)<.001);
    assert.equal(waterSurfaceAt(x,z),null);
    assert.ok(builtNear(x,z));
    assert.ok(scene.solids.every(([u,v,r])=>Math.hypot(u-x,v-z)>r+.55));
  }
  const [x,z]=camp.point(0,0);
  assert.ok(camp.indoors(x,z));
  assert.ok(camp.headroom(x,z)>camp.y+3);
  assert.ok(camp.headroom(...camp.point(0,2.4))<=camp.y+2.25);
  assert.equal(camp.headroom(...camp.point(0,3.8)),Infinity);
  assert.ok(!camp.indoors(...camp.hearth));
  assert.ok(clearWalls(scene.colliders,x,z,.8,.6,6)>5.9);
  assert.ok(clearWalls(scene.colliders,x,z,.6,-.8,6)<1.1);
  assert.ok(clearWalls(scene.colliders,x,z,-.8,-.6,6)<2);
  assert.ok(scene.solids.every(([u,v])=>Math.abs(h(u,v)-camp.y)<.01));
});

test("roof and plume are physical batches, clear of the north trail",()=>{
  scene.root.updateMatrixWorld(true);
  for(const v of [-1,0,1.9]) {
    const [x,z]=camp.point(0,v);
    const ray=new THREE.Raycaster(new THREE.Vector3(x,camp.y+1.7,z),new THREE.Vector3(0,1,0));
    const hits=ray.intersectObject(scene.root,true);
    assert.ok(hits[0].distance<2.6 && hits[0].distance>.9);
  }
  let draws=0;
  scene.root.traverse(m=>{
    if(!m.isMesh)return;
    draws++;
    const p=m.geometry.getAttribute("position");
    assert.ok(p.count>0 && p.array.every(Number.isFinite));
  });
  assert.equal(draws,9);
  scene.update(6,0,291,0);
  assert.equal(scene.root.visible,false);
  scene.update(10,180,-609,1);
  assert.ok(scene.root.visible);
  for(let x=156;x<=176;x+=.5)for(let z=-630;z<=-610;z+=.5) {
    const [tx,tz]=campTree(x,z);
    assert.ok(!camp.clear(tx,tz));
  }
});
