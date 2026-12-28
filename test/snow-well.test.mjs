import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {createJiti} from "jiti";
import {fileURLToPath} from "node:url";
import {snowWell as well, makeSnowWell, wellTree} from "../app/lib/game/snowWell.ts";
const loader = createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {surfaceHeight,waterSurfaceAt,builtNear}=await loader.import("../app/lib/game/world3d.ts");

test("the stone ring has a level dry seat and the trail ends outside the hoist",()=>{
  for(let i=0;i<100;i++){
    const [x,z]=well.point(5.2*Math.sin(i),5.2*Math.cos(i));
    assert.ok(Math.abs(surfaceHeight(x,z)-well.y)<.001);
    assert.ok(builtNear(x,z));
    assert.equal(waterSurfaceAt(x,z),null);
    const [tx,tz]=wellTree(x,z);
    assert.ok(!well.clear(tx,tz));
  }
  assert.equal(well.floor(480,-360),-Infinity);
  assert.ok(well.packed(well.x,well.z));
  assert.ok(!well.packed(...well.point(0,-3)));
});

test("approach stops at the stonework, the jump clears it and snow takes footprints at the rendered height",()=>{
  const {root,solids,update}=makeSnowWell(new THREE.Texture());
  const blocked=(v,y)=>{
    const [x,z]=well.point(0,v);
    return solids.some(([u,w,r,h])=>(h==null || y<=h) && Math.hypot(u-x,w-z)<r+.55);
  };
  assert.ok(!blocked(6,0));
  assert.ok(blocked(5.1,0));
  for (let i=0;i<=60;i++) assert.ok(!blocked(i*.1,.72));
  root.updateMatrixWorld(true);
  const surface=root.children.find(m=>m.userData.kind==="packedSnow");
  for(let i=-3;i<4;i++) {
    const [x,z]=well.point(i,1);
    const rays=new THREE.Raycaster(new THREE.Vector3(x,60,z),new THREE.Vector3(0,-1,0));
    const hit=rays.intersectObject(surface)[0];
    assert.ok(Math.abs(hit.point.y-well.floor(x,z))<.001);
  }
  update(1,0,0,1);
  assert.equal(root.visible,false);
  update(2,480,-360,0);
  assert.equal(root.visible,true);
});
