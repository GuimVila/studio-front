import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as THREE from "three";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {surfaceHeight:h,waterSurfaceAt}=await loader.import("../app/lib/game/world3d.ts");
const {chestnut,makeChestnut,groveTree}=await loader.import("../app/lib/game/chestnut.ts");
const {terrainStep}=await import("../app/lib/game/movement.ts");

test("the hollow trunk faces the farmhouse and leaves room to go in on foot",()=>{
  const {group,solids,update,armLength}=makeChestnut(h,"winter");
  const {x,z,dir,point}=chestnut;
  const trunk=group.children[0];
  group.updateMatrixWorld(true);
  for(let d=62;d>0;d-=.125) {
    const [px,pz]=point(0,d), [nx,nz]=point(0,d-.125);
    assert.deepEqual(terrainStep(px,pz,nx,nz,h(px,pz),h),[nx,nz]);
    assert.equal(waterSurfaceAt(px,pz),null);
    for(const [a,b,r] of solids) assert.ok(Math.hypot(px-a,pz-b)>r+.72);
  }
  for(const [u,v] of chestnut.nuts) {
    const [px,pz]=point(u,v);
    for(const [a,b,r] of solids) assert.ok(Math.hypot(px-a,pz-b)>r+.64);
  }
  for (const height of [.13,1.1,1.84]) for(const u of [-.61,0,.61]) {
    const [px,pz]=point(u,0);
    const ray=new THREE.Raycaster(new THREE.Vector3(px,h(px,pz)+height,pz),new THREE.Vector3(Math.sin(dir),0,Math.cos(dir)),0,5);
    assert.equal(ray.intersectObject(trunk).length,0,"hollow obstructed");
    ray.ray.direction.negate();
    assert.ok(ray.intersectObject(trunk).length,"missing inner wall");
  }
  assert.ok(chestnut.inside(x,z));
  const sx=Math.sin(dir),sz=Math.cos(dir);
  assert.equal(armLength(x,z,sx,sz,6),6,"camera can see in through the split");
  for(let i=0;i<32;i++){
    const a=dir+Math.PI*.25+Math.PI*1.5*i/31;
    const free=armLength(x,z,Math.sin(a),Math.cos(a),6);
    assert.ok(free>1.28 && free<1.6,"camera must stay inside the bark when looking out");
  }
  assert.ok(armLength(...point(0,-4),sx,sz,6)<1.28,"close view behind the tree");
  assert.ok(!chestnut.inside(...point(0,4)));
  update(1,x,z,1,true);
  assert.equal(group.visible,true);
  update(2,500,500,1,true);
  assert.equal(group.visible,false);
});

test("one trunk keeps its shape over the seasons and trees do not grow through the doorway",()=>{
  const summer=makeChestnut(h,"summer"),winter=makeChestnut(h,"winter");
  const leaves=plant=>plant.group.children[1].geometry.attributes.position.count;
  assert.ok(leaves(winter)<.12*leaves(summer));
  assert.deepEqual(summer.group.children[0].geometry.attributes.position.array,winter.group.children[0].geometry.attributes.position.array);
  for(let v=-10;v<61;v++){
    const [x,z]=chestnut.point(0,v);
    const [px,pz]=groveTree(x,z);
    assert.ok(Math.hypot(px-chestnut.x,pz-chestnut.z)>10);
  }
});
