import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as THREE from "three";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {railGrade,lines,railwayClearing,platformFloor,besideRail,lineAt}=await loader.import("../app/lib/game/railway.ts");
const {surfaceHeight,heightAt,waterSurfaceAt,riverDistance}=await loader.import("../app/lib/game/world3d.ts");
const {railTop,trainPosition,stationModel}=await loader.import("../app/lib/game/stationModel.ts");

test("all twelve usable lines are clear, dry and level with the wheel flanges",()=>{
  assert.equal(new Set(lines.map(l=>l.zone)).size,12);
  for(const l of lines) {
    const level=heightAt(l.x,l.z);
    const {solids,group}=stationModel(l);
    assert.ok(group.children.length<=8);
    for(let v=-42;v<=42;v+=.25) {
      for(const u of [-.12,.6,1.32]){
        const [x,z]=l.point(u,v);
        assert.equal(lineAt(x,z),l);
        assert.equal(waterSurfaceAt(x,z),null);
        assert.ok(riverDistance(x,z)>9,l.zone+" river");
        assert.ok(Math.abs(surfaceHeight(x,z)-level)<.002,l.zone+" high rail");
        assert.ok(railwayClearing(x,z));
        const [ax,az]=besideRail(l,x,z,2.77);
        assert.ok(Math.abs(l.across(ax,az)-.6)>5);
      }
    }
    for(const [u,v] of [[-2.12,0],[-1.35,-6],[-1.5,4]]) {
      const [x,z]=l.point(u,v);
      assert.equal(platformFloor(x,z,heightAt),level+.5);
      for(const [ox,oz,r] of solids) assert.ok(Math.hypot(x-ox,z-oz)>r+.55,l.zone+" blocked door");
    }
    assert.equal(platformFloor(...l.point(-2.2,-8.2),heightAt),level+.338);
    assert.equal(platformFloor(...l.point(-2.2,8.6),heightAt),level+.166);
    assert.equal(platformFloor(...l.point(-2.2,-9.6),heightAt),-Infinity);
  }
});

test("cars arrive on the rails and leave view only once inside the galleries",()=>{
  const train=new THREE.Group();
  for(let i=0;i<3;i++) {
    const car=new THREE.Group();
    car.position.z=-13.6*i;
    train.add(car);
  }
  for(const line of lines) {
    for(let v=-90;v<=90;v+=1.3){
      trainPosition(train,line,12,v);
      const centre=train.localToWorld(new THREE.Vector3());
      assert.equal(centre.y,12+railTop);
      assert.ok(Math.abs(line.across(centre.x,centre.z)-.6)<1e-8);
      for(const car of train.children) {
        const point=car.localToWorld(new THREE.Vector3());
        const along=line.along(point.x,point.z);
        if(!car.visible) assert.ok(Math.abs(along)>49);
        else assert.ok(Math.abs(along)+7.8<62);
      }
    }
  }
});

test("ground clears the portals and blends back to the original hills at both edges",()=>{
  for (const l of lines) for(const side of [-1,1]){
    const grade=(u,v)=>railGrade(l,...l.point(.6+u,side*v),15,13);
    assert.ok(grade(0,54)>19);
    assert.equal(grade(0,68),15);
    assert.equal(grade(13,54),15);
    assert.equal(grade(-13,54),15);
    assert.equal(grade(0,42),13);
  }
});

test("the stone vault supports the descent on both sides of every ridge, with no route through the portal", async()=>{
  const {vaultFloor} = await loader.import("../app/lib/game/railway.ts");
  const {terrainStep} = await loader.import("../app/lib/game/movement.ts");
  const ground=(x,z)=>Math.max(surfaceHeight(x,z),vaultFloor(x,z,heightAt));
  for(const l of lines) for(const side of [-1,1]) {
    const level=heightAt(l.x,l.z);
    for(let d=55; d>=42.1; d-=.15) {
      for(const u of [-1.25,0,1.25]) assert.ok(ground(...l.point(.6+u,d*side))>level+6.2);
    }
    for (const distance of [.08,.44,1.52]) {
      const [x,z]=l.point(.6,41.96*side);
      const [tx,tz]=l.point(.6,(41.96+distance)*side);
      const [px,pz]=terrainStep(x,z,tx,tz,level,ground);
      assert.ok(Math.abs(l.along(px,pz))<42);
      assert.ok(ground(px,pz)<level+.01);
    }
  }
});
