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

test("the approach to the snow store stays walkable on the actual terrain triangles",()=>{
  for(const u of [-.7,0,.7]){
    let last=surfaceHeight(...well.point(u,6));
    for(let i=1;i<=26;i++){
      const [x,z]=well.point(u,6+i*.5);
      const h=surfaceHeight(x,z);
      assert.ok(Math.abs(last-h)<.21, "half metre at "+i+" rises by "+Math.abs(last-h));
      assert.equal(waterSurfaceAt(x,z),null);
      last=h;
    }
  }
});

test("only the winch and bucket are interactive, with no long reach across the snow or through the floor",()=>{
  const near=(u,v,h=0)=>{const [x,z]=well.point(u,v);return well.atWinch(x,well.y+h,z);};
  assert.ok(near(-5.95,1.5));
  assert.ok(near(-2,1,.72));
  assert.ok(!near(3.1,0,.72));
  assert.ok(!near(-5.95,1.5,2));
  assert.ok(!near(-5.95,1.5,-3));
  assert.ok(!near(-5.95,4));
});

test("the ropes meet the handle throughout the lift and cancellation returns an empty bucket",()=>{
  const {root,update,lift}=makeSnowWell(new THREE.Texture());
  const bucket=root.getObjectByName("Snow bucket");
  const lines=root.getObjectByName("Hoist ropes");
  const contents=root.getObjectByName("Lifted snow");
  const sample=(t,loaded=false)=>{
    lift(t,loaded);update(1,well.x,well.z,0);
    assert.ok(Math.abs(lines.position.y-lines.scale.y-bucket.position.y)<1e-6);
    assert.ok(bucket.position.y-1.41>=.72);
    return bucket.position.y;
  };
  const top=sample(0);
  assert.ok(sample(.48)<top-1.5);
  assert.ok(contents.visible);
  assert.equal(sample(0),top);
  assert.ok(!contents.visible);
  assert.equal(sample(1,true),top);
  assert.ok(contents.visible);
  assert.ok(root.getObjectByName("Sledge cargo"));
});
