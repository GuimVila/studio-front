import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as T from "three";
import { makeFishingRack, rackPlot, besideRack, bankTree, bankView } from "../app/lib/game/fishingRack.ts";
import { startFishing, stepFishing, strike, haulTrout, haulSeconds } from "../app/lib/game/fishing.ts";
import { reachableBank } from "../app/lib/game/shore.ts";
import { clearWalls } from "../app/lib/game/surfaceGrid.ts";
const load=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {surfaceHeight:h,waterSurfaceAt:water}=await load.import("../app/lib/game/world3d.ts");
const {nearestRiver}=await load.import("../app/lib/game/surf.ts");

test("the frame and bench stand on dry land clear of the ford and the framing trees",()=>{
  const {root,solids,rod,light,update}=makeFishingRack(h,false);
  const [rx,rz]=rackPlot;
  assert.equal(rod.visible,true);
  assert.equal(makeFishingRack(h,true).rod.visible,false);
  let triangles=0;
  root.traverse(m=>{
    if(!m.isMesh)return;
    const g=m.geometry;
    triangles+=g.index.count/3;
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    if(g.attributes.color)assert.equal(g.attributes.color.count,g.attributes.position.count);
  });
  assert.ok(triangles<16000,triangles);
  for(const [x,z,r,top] of solids) {
    assert.equal(water(x,z),null);
    assert.ok(top>0);
    for(let i=0;i<240;i++)
      assert.ok(Math.hypot(x-2.05+.1*i*Math.sin(2.6955),z-290.8+.1*i*Math.cos(2.6955))>r+.82);
  }
  for(const [x,z] of [[-2.15,299.68],[-3.36,302.11],[-.96,305.79],[-10.76,309.91],[-13.04,309.92]]) {
    const [tx,tz]=bankTree(x,z);
    assert.equal(water(tx,tz),null);
    assert.ok(Math.hypot(tx-rx,tz-rz)>4.4);
    assert.ok(Math.abs(tx-2.05+(tz-290.8)*.478)>4.7);
  }
  assert.equal(bankTree(-17.61,307.15),undefined);
  update(rx,rz,0);
  assert.equal(light.intensity,0);
  update(rx,rz,1);
  assert.ok(light.intensity>0);
  update(rx-40,rz,1);
  assert.equal(light.intensity,0);
  update(rx-200,rz,1);
  assert.equal(root.visible,false);
});

test("casts in front of the rack reach the stream and both ends of the line fit on screen",()=>{
  const {root,solids}=makeFishingRack(h,false);
  for(const [x,z] of [[-7.4,311],[-5.8,312],[-3.3,312],[-5.66,312.65]]){
    const p={x,y:h(x,z),z};
    assert.ok(besideRack(x,p.y,z,root.position.y));
    const b=nearestRiver(x,z,9);
    assert.ok(reachableBank(p,b,water,h));
    const dx=b.x-x,dz=b.z-z,dist=Math.hypot(dx,dz);
    assert.equal(clearWalls(solids,x,z,dx/dist,dz/dist,dist),dist);
    const step=Math.min(Math.abs(b.u),2.5,b.halfW*.6);
    const float=new T.Vector3(b.x-b.fz*step,b.y,b.z+b.fx*step);
    assert.notEqual(water(float.x,float.z),null);
    for(const aspect of [1440/900,390/844]){
      const {eye,target,nearEye,nearTarget}=bankView(p,float,aspect);
      const cam=new T.PerspectiveCamera(50,aspect,.3,1600);
      cam.position.copy(eye);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      const head=new T.Vector3(x,p.y+1.5,z).project(cam);
      const cork=float.clone().project(cam);
      assert.ok(Math.abs(cork.x)<.85 && Math.abs(head.x)<.85);
      assert.ok(cork.y>-.6 && head.y<.75);
      assert.ok(Math.abs(cork.x-head.x)>.19);
      cam.position.copy(nearEye);
      cam.lookAt(nearTarget);
      cam.updateMatrixWorld();
      const direction=float.clone().sub(new T.Vector3(x,p.y,z)).setY(0).normalize();
      const nose=new T.Vector3(x,p.y+1.24,z).addScaledVector(direction,1.67);
      const tail=nose.clone().add(new T.Vector3(0,-.644,0)).project(cam);
      nose.project(cam);
      assert.ok(Math.abs(tail.x)<.88 && tail.y>-.36 && nose.y-tail.y>.1);
      const face=new T.Vector3(x,p.y+1.28,z).project(cam);
      assert.ok(Math.abs(face.x)<.9 && face.y<.8);
    }
  }
  assert.equal(besideRack(-4,h(-4,309),309,root.position.y),false);
  assert.equal(besideRack(-5,root.position.y+2,312,root.position.y),false);
  assert.equal(besideRack(-8,h(-8,319),319,root.position.y),false);
  assert.equal(bankView({x:30,y:0,z:30},new T.Vector3(30,0,35),1),null);
});

test("the feeding pool shortens the wait but still requires hooking and managing the tension",()=>{
  const p=new T.Vector3();
  for(let i=0;i<40;i++){
    const calm=startFishing(p,p),pool=startFishing(p,p,true);
    assert.ok(calm.biteAt>=4 && calm.biteAt<13);
    assert.ok(pool.biteAt>=2.5 && pool.biteAt<5.5);
    assert.ok(pool.nibbles.every(t=>t+.25<pool.biteAt));
    assert.equal(strike(pool),false);
    stepFishing(pool,pool.biteAt,false);
    assert.equal(pool.phase,"bite");
    if(i%2)assert.equal(stepFishing(pool,.91,false),"missed");
    else {
      assert.equal(strike(pool),true);
      pool.tension=.999;
      assert.equal(stepFishing(pool,.1,true),"snapped");
    }
  }
});

test("the catch leaves the float continuously and the mouth stays on the end of the line",()=>{
  const tip=new T.Vector3(-3.06,12.54,312.9),float=new T.Vector3(-3.49,9.3,314);
  const fish=new T.Group(),mouth=new T.Vector3(),prev=float.clone();
  fish.scale.setScalar(1.54);
  for(let i=0;i<haulSeconds*60;i++){
    const t=i/60;
    haulTrout(fish,tip,float,mouth,-.33,t,false);
    fish.updateMatrix();
    assert.ok(new T.Vector3(0,0,-.18).applyMatrix4(fish.matrix).distanceTo(mouth)<1e-8);
    assert.ok(prev.distanceTo(mouth)<.19);
    if(i===0)assert.ok(mouth.distanceTo(float)<1e-8);
    if(t>.5)assert.ok(Math.abs(mouth.distanceTo(tip)-.68)<1e-8);
    prev.copy(mouth);
  }
  haulTrout(fish,tip,float,mouth,.4,0,true);
  prev.copy(fish.position);
  haulTrout(fish,tip,float,mouth,.4,1.3,true);
  assert.ok(prev.equals(fish.position));
});

test("the cloth moves from its fixed rim and the trout lands in the river ahead",async()=>{
  const {feedingRun,riverPennant}=await load.import("../app/lib/game/riverSigns.ts");
  const {cloth,wave}=riverPennant();
  const vertices=cloth.geometry.getAttribute("position");
  const before=vertices.array.slice();
  wave(2);
  assert.deepEqual(vertices.array.slice(0,72),before.slice(0,72));
  assert.notDeepEqual(vertices.array.slice(-72),before.slice(-72));
  const trout=new T.Group();
  const {group,update}=feedingRun(trout,water);
  update(.4,-17,284,false);
  assert.equal(group.visible,false);
  for(let turn=0;turn<3;turn++){
    update(.445,-4,310,false);
    assert.ok(group.visible && trout.visible);
    const {x,y,z}=trout.position;
    assert.ok(y>water(x,z)+.78);
    update(.48,-4,310,false);
    assert.ok(group.visible && !trout.visible);
    const ring=group.children[1];
    const hit=water(ring.position.x,ring.position.z);
    assert.notEqual(hit,null);
    assert.ok(Math.abs(hit+.038-ring.position.y)<.001);
    update(3.075,-4,310,false);
  }
  update(.4,-4,310,true);
  assert.equal(group.visible,false);
});
