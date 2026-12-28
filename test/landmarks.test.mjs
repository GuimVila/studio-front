import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { terrainStep } from "../app/lib/game/movement.ts";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { surfaceHeight:height,waterSurfaceAt }=await loader.import("../app/lib/game/world3d.ts");
const { makeKeep,keep,jackdaws }=await loader.import("../app/lib/game/lookouts.ts");
const { makeCoffer,cacheSite,canOpenCache }=await loader.import("../app/lib/game/coffer.ts");

test("the hillfort has a continuous approach through both gates and no slope shortcuts",()=>{
  const {root,solids}=makeKeep(height);
  const {x,z}=keep;
  assert.ok(root.children.length<=5);
  for(let px=x-41;px<=x;px+=.125){
    const y=height(px,z);
    assert.equal(waterSurfaceAt(px,z),null);
    const [next]=terrainStep(px,z,px+.125,z,y,height);
    assert.equal(next,px+.125);
    for(const [sx,sz,r] of solids) assert.ok(Math.hypot(sx-px,sz-z)>r+.81);
  }
  for(const [px,pz,r,h] of solids){
    assert.ok(r>0 && h>0 && Number.isFinite(h));
    assert.equal(waterSurfaceAt(px,pz),null);
  }
  for(const child of root.children){
    const a=child.geometry.attributes.position;
    for(let i=0;i<a.count;i++) assert.ok(Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)));
  }
});

test("birds leave the wall on approach, settle again and share one buffer",()=>{
  const {mesh,update}=jackdaws([4,3,7,5,4,5,4,5]);
  const position=mesh.geometry.attributes.position;
  update(1,70,0);
  assert.ok(position.getY(0)<5);
  update(2,15,0);
  update(6,13,0);
  assert.ok(position.getY(0)>12);
  update(34,90,0);
  assert.ok(position.getY(0)<5);
  update(35,90,1);
  assert.equal(mesh.visible,false);
  assert.equal(mesh.geometry.attributes.position,position);
});

test("supply cache needs feet at the opening, reloading skips the reveal",()=>{
  const {x,z}=cacheSite, y=height(x,z);
  assert.ok(canOpenCache(x-2,z,y,y));
  assert.equal(canOpenCache(x-3,z,y,y),false);
  assert.equal(canOpenCache(x,z,y+3,y),false);
  const {group,update}=makeCoffer(y,true);
  const lid=group.children.find(c=>c.isGroup);
  assert.ok(lid.rotation.x<-1.5);
  update(.001,5,true,false);
  assert.ok(lid.rotation.x<-1.5);
  update(1,140,true,false);
  assert.equal(group.visible,false);
});

test("the wheel dips into flowing water while the board can pass on either edge",async()=>{
  const {makeMill,mill}=await loader.import("../app/lib/game/riverMill.ts");
  const {nearestRiver,rideRiver}=await loader.import("../app/lib/game/surf.ts");
  const water=waterSurfaceAt(mill.x,mill.riverZ);
  assert.notEqual(water,null);
  for(let dx=-1.7; dx<=1.7; dx+=.1) for(const dz of [-.74,0,.74]) {
    const level=waterSurfaceAt(mill.x+dx,mill.z+dz);
    assert.ok(level!==null && level>water+mill.shaft-mill.radius);
    assert.ok(height(mill.x+dx,mill.z+dz)<water+mill.shaft-mill.radius-.12);
  }
  const {solids}=makeMill(water,height);
  for(const turn of [-1,0,1]){
    const s=nearestRiver(8,321,6);
    assert.ok(s);
    for(let i=0;i<240 && s.x<43;i++) {
      assert.equal(rideRiver(s,1/60,.68,turn),true);
      if(Math.abs(s.x-mill.x)<3.5) {
        assert.ok(s.z<mill.z-1.6,"board intersects a moving paddle");
        for (const [x,z,r] of solids) assert.ok(Math.hypot(s.x-x,s.z-z)>r+.55,"rider hits the frame");
      }
    }
    assert.ok(s.x>=43);
  }
});

test("mill linkage stays attached to the shaft throughout a full revolution",async()=>{
  const {makeMill,mill}=await loader.import("../app/lib/game/riverMill.ts");
  const plant=makeMill(9,height);
  for(let i=0;i<640;i++) {
    plant.update(1/60,30,310);
    const {wheel,carriage,rod}=plant;
    const px=-Math.sin(wheel.rotation.z)*.5, py=mill.shaft+Math.cos(wheel.rotation.z)*.5;
    assert.ok(Math.abs(Math.hypot(px,carriage.position.y+.81-py)-1.84)<1e-6);
    assert.ok(Math.abs(rod.position.y-(py+carriage.position.y+.81)*.5)<1e-6);
  }
  plant.update(1/60,-800,-200);
  assert.equal(plant.root.visible,false);
});

test("dismounts go towards the nearer bank without warping or inheriting chute speed",async()=>{
  const {nearestRiver,dismountVelocity}=await loader.import("../app/lib/game/surf.ts");
  const board=nearestRiver(15,322,6);
  for(const sign of [-1,1]) {
    board.v=37;
    board.u=sign*.33;
    const before={...board};
    const {vx,vz}=dismountVelocity(board);
    assert.deepEqual(board,before);
    assert.ok(sign*(vz*board.fx-vx*board.fz)>7);
    assert.ok(Math.hypot(vx,vz)<9.2);
  }
});

test("all seven rock shelters have a walkable recess under a real overhang",async()=>{
  const {caves,atShelter}=await loader.import("../app/lib/game/world3d.ts");
  const {rockShelter}=await loader.import("../app/lib/game/rockShelter.ts");
  const {Raycaster,Vector3,DoubleSide}=await import("three");
  assert.equal(caves().length,7);
  for(const c of caves()) {
    const {group,solids}=rockShelter(c,height);
    group.updateMatrixWorld(true);
    const mesh=group.children[0];
    assert.equal(group.children.length,2);
    mesh.material.side=DoubleSide;
    const label=" at "+c.x+","+c.z;
    for(let i=100;i>=-18;i--){
      const x=c.x+c.fx*i*.1,z=c.z+c.fz*i*.1;
      assert.equal(waterSurfaceAt(x,z),null);
      const nx=x-.1*c.fx,nz=z-.1*c.fz;
      const [rx,rz]=terrainStep(x,z,nx,nz,height(x,z),height);
      assert.ok(Math.hypot(rx-nx,rz-nz)<.0001,"unreachable entry"+label+" step "+i);
      for(const [sx,sz,r] of solids) assert.ok(Math.hypot(sx-x,sz-z)>r+.74,"blocked entry"+label);
      if (i>=36) assert.equal(atShelter(x,z),undefined);
      if (i<=17) {
        assert.equal(atShelter(x,z),c);
        const up=new Raycaster(new Vector3(x,height(x,z),z),new Vector3(0,1,0));
        const hit=up.intersectObject(mesh)[0];
        assert.ok(hit && hit.distance>3.1 && hit.distance<6.5,"roof height "+hit?.distance+label);
      }
    }
    const look=new Raycaster(new Vector3(c.x,c.floor+1.5,c.z),new Vector3(c.fx,0,c.fz),0,11);
    assert.equal(look.intersectObject(mesh).length,0,"view out"+label);
    look.ray.direction.negate();
    const back=look.intersectObject(mesh)[0];
    assert.ok(back && back.distance>2.8 && back.distance<6,"back wall "+back?.distance+label);
  }
});
