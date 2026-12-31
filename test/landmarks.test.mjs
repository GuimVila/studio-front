import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { terrainStep } from "../app/lib/game/movement.ts";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { surfaceHeight:height,waterSurfaceAt }=await loader.import("../app/lib/game/world3d.ts");
const { makeKeep,keep }=await loader.import("../app/lib/game/lookouts.ts");
const { makeCoffer,cacheSite,cacheLocation,canOpenCache }=await loader.import("../app/lib/game/coffer.ts");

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

test("turning at the rear wall keeps the eye inside the tower but the gate stays open",()=>{
  const {armLength}=makeKeep(height);
  const {x,z}=keep;
  assert.equal(armLength(x+3.15,z,-1,0,10.1),10.1);
  assert.equal(armLength(x-10,z,1,0,10.1),10.1);
  for(const off of [0,3.15]){
    for(let i=-16;i<=16;i++) {
      const dx=Math.cos(i*Math.PI/32), dz=Math.sin(i*Math.PI/32);
      const length=armLength(x+off,z,dx,dz,10.1);
      assert.ok(length>0 && Math.hypot(off+length*dx,length*dz)<3.92);
    }
  }
});

test("walking up to the keep only reveals the ivy on the masonry",()=>{
  const {root,update}=makeKeep(height);
  const {x,z}=keep;
  const visible=()=>root.children.filter(child=>child.visible).map(child=>child.userData.kind ?? "ivy");
  update(x-200,z);
  assert.deepEqual(visible(),["wall","ashlar"]);
  update(x-15,z);
  assert.deepEqual(visible(),["wall","ashlar","ivy"]);
  update(x,z);
  assert.equal(root.children.length,3);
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

test("walking through both arches leaves the treasure visible beside the avatar",()=>{
  const {x,z,rot}=cacheLocation(()=>false);
  const base=height(x,z);
  const {group,clearing,update,giftOrigin}=makeCoffer(base,false);
  // From the near side of the door the hero must not hide the middle
  // of the box, and the lid must not cut into the inner wall.
  assert.ok(Math.abs(z-keep.z)>1.5);
  assert.ok(canOpenCache(keep.x,keep.z,height(keep.x,keep.z),base));
  assert.equal(canOpenCache(keep.x-4,keep.z,height(keep.x-4,keep.z),base),false);
  const seam=group.children.find(c=>c.userData.noAO);
  for (const t of [0,.25,.5,.75,1,1.8]) {
    update(t,2,true,false);
    group.updateMatrixWorld(true);
    assert.ok(Math.abs(seam.position.y-.652)<.001);
    for(const obj of group.children.flatMap(o=>o.isGroup?o.children:[o])){
      const a=obj.geometry.attributes.position;
      for(let i=0;i<a.count;i++){
        const point=group.position.clone().fromBufferAttribute(a,i).applyMatrix4(obj.matrixWorld);
        assert.ok(Math.hypot(point.x-keep.x,point.z-keep.z)<3.94);
        if(obj===seam)assert.ok(Math.abs(point.y-base-.652)<.04);
      }
    }
  }
  assert.equal(seam.visible,false);
  for(let i=0;i<3;i++){
    const local=group.worldToLocal(giftOrigin(i));
    assert.ok(Math.abs(local.x-(i-1)*.49)<1e-6 && Math.abs(local.z)<1e-6);
  }
  assert.equal(clearing[2],rot);
});
test("a structure built at the new location keeps the original cache and its clearing",async()=>{
  const { cleared }=await loader.import("../app/lib/game/plantPatches.ts");
  const spot=cacheLocation(({x,z})=>x===cacheSite.x && z===cacheSite.z);
  const base=height(spot.x,spot.z);
  const {group,clearing,update}=makeCoffer(base,true,spot);
  update(1,1,true,false);
  assert.equal(group.position.z,keep.z);
  assert.ok(canOpenCache(keep.x,keep.z,base,base,spot));
  assert.ok(cleared(spot.x,spot.z,[clearing]));
  assert.equal(cleared(cacheSite.x,cacheSite.z,[clearing]),false);
  assert.equal(group.children.find(c=>c.userData.noAO).visible,false);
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

test("shelter walls protect the shoulders and leave a clear view while turning",async()=>{
  const {caves}=await loader.import("../app/lib/game/world3d.ts");
  const {rockShelter,shelterLens}=await loader.import("../app/lib/game/rockShelter.ts");
  const {Raycaster,Vector3,DoubleSide}=await import("three");
  const ray=new Raycaster();
  for (const c of caves()) {
    const {group,solids}=rockShelter(c,height);
    group.updateMatrixWorld(true);
    const mesh=group.children[0];
    mesh.material.side=DoubleSide;
    const point=(u,v)=>{
      const x=c.x+c.fz*u+c.fx*v,z=c.z-c.fx*u+c.fz*v;
      return new Vector3(x,height(x,z),z);
    };
    const free=p=>solids.every(([x,z,r])=>Math.hypot(p.x-x,p.z-z)>=r+.55);
    for(const side of [-1,1]) {
      // Walk from the centre along the back wall until the foot circle stops.
      const player=point(0,-1.96);
      assert.ok(free(player));
      for(let step=1;step<=45;step++) {
        const next=point(side*step*.05,-1.96);
        if (!free(next)) break;
        player.copy(next);
      }
      const u=(player.x-c.x)*c.fz-(player.z-c.z)*c.fx;
      assert.ok(Math.abs(u)>.67 && Math.abs(u)<1.55);
      for(const angle of [0,.62,1.56,Math.PI,4.2,5.6]) {
        const eye=point(u+6.3*Math.sin(angle),-1.96+6.3*Math.cos(angle));
        eye.y=Math.max(eye.y+1,player.y+1.88);
        const close=shelterLens([c],eye,player,false,0);
        const label=[c.x,side,angle].join("/");
        if(angle===0) assert.equal(close,false,"looking inside "+label);
        if(angle===Math.PI) assert.equal(close,true,"looking out "+label);
        if(close) {
          assert.equal(eye.x,player.x);
          assert.equal(eye.z,player.z);
          assert.ok(eye.y>player.y+1.4 && eye.y<c.floor+3.2);
          continue;
        }
        const normal=new Vector3(eye.x-player.x,0,eye.z-player.z).normalize();
        for(const offset of [-.54,0,.54]) {
          const direction=new Vector3(player.x+offset*normal.z,player.y+1.08,player.z-offset*normal.x).sub(eye);
          ray.far=direction.length();
          ray.set(eye,direction.normalize());
          assert.equal(ray.intersectObject(mesh).length,0,"blocked view "+label);
        }
      }
    }
  }
});

test("shelter camera holds its view near the transition and leaves the exterior alone",async()=>{
  const {shelterLens}=await loader.import("../app/lib/game/rockShelter.ts");
  const rooms=[{x:0,z:0,fx:0,fz:1,dir:0,floor:0}];
  const player={x:0,y:.1,z:0};
  const eye=()=>({x:0,y:2,z:2.48});
  assert.equal(shelterLens(rooms,eye(),player,false,0),false);
  assert.equal(shelterLens(rooms,eye(),player,true,0),true);
  assert.equal(shelterLens(rooms,eye(),player,false,1),true);
  for(const away of [{x:0,y:7,z:0},{x:0,y:0,z:16},{x:6,y:0,z:0}]) {
    const lens={x:3,y:9,z:5};
    assert.equal(shelterLens(rooms,lens,away,false,0),undefined);
    assert.deepEqual(lens,{x:3,y:9,z:5});
  }
});
