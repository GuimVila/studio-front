import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { terrainStep } from "../app/lib/game/movement.ts";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const { surfaceHeight:height,waterSurfaceAt }=await loader.import("../app/lib/game/world3d.ts");

import * as THREE from "three";
const {flightPath}=await loader.import("../app/lib/game/wildlife.ts");
const {buildAnimal,animalCoatWarmup}=await loader.import("../app/lib/game/world3d.ts");

test("warm the same coat programs as deferred wildlife without constructing it", () => {
  const deer = buildAnimal("roeDeer", true);
  const warm = animalCoatWarmup();
  assert.equal(deer.group.children.length, 0);
  const keys = group => {
    const set = new Set();
    group.traverse(o => {
      if (!o.isInstancedMesh || !o.material.customProgramCacheKey().startsWith("fur")) return;
      assert.equal(o.material.vertexColors, !!o.geometry.getAttribute("color"));
      set.add([o.material.customProgramCacheKey(),o.count,o.material.vertexColors,o.material.transparent].join("/"));
    });
    return set;
  };
  deer.animate(1,true,false);
  const actual = keys(deer.group);
  assert.equal(actual.size, 2);
  assert.deepEqual(keys(warm.stage), actual);
  let materials = 0, geometries = 0, instances = 0;
  warm.stage.traverse(o => {
    if (o.isMesh) o.material.addEventListener("dispose", () => materials++);
    if (o.isInstancedMesh) {
      o.geometry.addEventListener("dispose", () => geometries++);
      o.addEventListener("dispose", () => instances++);
    }
  });
  warm.dispose();
  assert.deepEqual([materials,geometries,instances], [4,2,2]);
});

test("goshawk keeps a continuous course over the sawmill and a rocky ridge",async()=>{
  const {mill,makeMill}=await loader.import("../app/lib/game/riverMill.ts");
  const {root}=makeMill(waterSurfaceAt(mill.x,mill.riverZ),height);
  const millBounds=new THREE.Box3().setFromObject(root).expandByScalar(.7);
  for(const onRiver of [true,false]){
    const fly=flightPath(-532,250,1.3,height,onRiver);
    const bird=new THREE.Group(),last=new THREE.Vector3();
    let min=Infinity,roof=Infinity;
    for(let i=0;i<2400;i++){
      fly(1/40,bird);
      const {x,y,z}=bird.position;
      if (i) assert.ok(bird.position.distanceTo(last)<.34,"sudden jump");
      last.copy(bird.position);
      min=Math.min(min,y-Math.max(waterSurfaceAt(x,z)??-Infinity,height(x,z)));
      if(Math.abs(x-28)<9 && Math.abs(z-328)<12) {
        roof=Math.min(roof,y);
        assert.ok(!millBounds.containsPoint(bird.position),"bird clips mill at "+bird.position.toArray());
      }
      assert.ok(Math.abs(bird.rotation.z)<.64);
    }
    assert.ok(min>2,"clearance "+min);
    if(onRiver)assert.ok(Number.isFinite(roof) && roof>17,"mill "+roof);
  }
});

test("brook newt and goshawk have distinct moving parts and keep the same meshes",()=>{
  for(const name of ["newt","goshawk"]){
    const a=buildAnimal(name);
    a.animate(1,true,false);
    const box=new THREE.Box3().setFromObject(a.group).getSize(new THREE.Vector3());
    if(name==="newt")assert.ok(box.z>.09 && box.z<.12);
    else assert.ok(box.x>.9 && box.x<1.38);
    const meshes=[];
    a.group.traverse(o=>{if(o.isMesh)meshes.push(o)});
    const before=meshes.map(o=>o.parent.rotation.toArray());
    a.animate(2,true,false);
    assert.ok(meshes.length<11);
    assert.notDeepEqual(meshes.map(o=>o.parent.rotation.toArray()),before);
  }
});

test("the four moving hooves produce separate strikes, never mid-air or at rest",()=>{
  for(const name of ["roeDeer","boar"]){
    const mount=buildAnimal(name), feet=new Set();
    mount.ride.on=true;
    for(let i=0;i<180;i++){
      mount.group.position.set(-165,102,-130+i/6);
      mount.ride.airborne=i>=90 && i<125;
      mount.animate(1+i/60,i<150,true);
      if(mount.ride.airborne || i>=150) assert.equal(mount.ride.strikes.length,0);
      for(const foot of mount.ride.strikes) feet.add(foot);
    }
    assert.equal(feet.size,4);
  }
});

test("the first flight frame cannot move behind the start of the spline",()=>{
  for (const [phase,river] of [[0,true],[-.12,false]]) {
    const fly=flightPath(0,0,phase,()=>1,river), bird=new THREE.Group();
    fly(0,bird);
    const start=bird.position.clone();
    fly(-.015,bird);
    assert.ok(start.equals(bird.position));
    fly(.016,bird);
    assert.ok(start.distanceTo(bird.position)>.1);
  }
});

test("leaving the yard does not change the shader inputs of empty woodland batches", async () => {
  const { woodlandDebris } = await loader.import("../app/lib/game/woodlandDebris.ts");
  const root = new THREE.Group();
  const update = woodlandDebris(root,"winter");
  const [leaves, stones] = root.children;
  const colors = root.children.map(mesh => {
    assert.equal(mesh.count,0);
    assert.ok(mesh.instanceColor);
    assert.equal(mesh.instanceColor.count,mesh.instanceMatrix.count);
    assert.equal(mesh.instanceColor.usage,THREE.DynamicDrawUsage);
    return mesh.instanceColor;
  });
  update(2,290.8);
  update(-8,287);
  update(480,-360);
  assert.ok(leaves.count > 0 && stones.count > 0);
  for (const [i,mesh] of root.children.entries()) {
    assert.equal(mesh.instanceColor,colors[i]);
    assert.ok(mesh.instanceColor.version > 0);
    assert.ok(mesh.instanceColor.getX(0) < 1);
  }
});

// The crossroad is steep enough that testing a flat plane misses most
// failures. Measure the mesh in world space, independently of the rig.
test("companions and riders plant individual hooves on the visible stone or soil",async()=>{
  const {worldPaths,buildRidgePaving}=await loader.import("../app/lib/game/world3d.ts");
  const mesh=buildRidgePaving();
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  const path=worldPaths().find(p=>p.track && p.points[0].x===-280 &&
    p.points[0].y===-40 && p.points[1].x>-280).points;
  const line=new THREE.CurvePath();
  for(let i=1;i<44;i++)line.add(new THREE.LineCurve(path[i-1],path[i]));
  const length=line.getLength();
  for(const species of ["roeDeer","boar","goat"]){
    const a=buildAnimal(species), soles=new Map();
    a.group.traverse(g=>{
      if(!["Forefoot","Hind foot"].includes(g.name))return;
      const shape=g.children[0].geometry;
      shape.computeBoundingBox();
      const p=shape.boundingBox.getCenter(new THREE.Vector3());
      p.y=shape.boundingBox.min.y;
      soles.set(g,p);
    });
    assert.equal(soles.size,4);
    for(const speed of (species==="goat"?[0]:[0,5,10]))for(const dir of [1,-1]){
      const root=a.group;
      a.ride.on=speed!==0;
      let tick=0,stones=0,dirt=0;
      const step=speed ? speed/60 : .39;
      for(let d=.3;d<length-.3;d+=step){
        const u=dir>0 ? d/length : 1-d/length;
        const {x,y:z}=line.getPoint(u), f=line.getTangent(u);
        root.position.set(x,height(x,z),z);
        root.rotation.y=Math.atan2(dir*f.x,dir*f.y)+(speed ? 0 : .41);
        a.animate(++tick/60,speed>0,speed>=10,true);
        root.updateMatrixWorld();
        for(const g of speed ? a.ride.strikes : soles.keys()){
          const p=soles.get(g).clone().applyMatrix4(g.matrixWorld);
          const y=height(p.x,p.z);
          ray.ray.origin.set(p.x,y+2,p.z);
          const top=Math.max(y,ray.intersectObject(mesh,false)[0]?.point.y??-Infinity);
          if(top>y+.001)stones++;else dirt++;
          assert.ok(Math.abs(p.y-top)<.05,[species,speed,dir,p.x,p.z,p.y-top].join(" "));
        }
      }
      assert.ok(stones>=4 && dirt>=20,"sample both stone and soil in each direction");
    }
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("the saddle follows the incline without pulling the root, jumping or following the ground through a deck",()=>{
  const a=buildAnimal("roeDeer");
  a.ride.on=true;
  const x=-256.36943,z=-53.4869,y=height(x,z);
  const saddle=new THREE.Vector3();
  for(const dir of [1,-1]){
    a.group.position.set(x,y,z);
    a.group.rotation.y=2.47386+(dir<0 ? Math.PI : 0);
    a.animate(1,false,false,true);
    assert.ok(a.ride.pitch*dir<-.35);
    assert.deepEqual(a.group.position.toArray(),[x,y,z]);
    a.ride.seat.getWorldPosition(saddle);
    assert.ok(saddle.y>y+1 && saddle.y<y+2);
    const pitch=a.ride.pitch;
    a.ride.airborne=true;
    a.ride.vy=7;
    a.group.position.y+=.1;
    a.animate(1+1/60,true,true,true);
    assert.ok(Math.abs(a.ride.pitch-pitch)<.24);
    assert.equal(a.ride.strikes.length,0);
    a.ride.airborne=false;
    a.group.position.y=y+2;
    a.animate(2,false,false,true);
    assert.equal(a.ride.pitch,0);
    assert.equal(a.ride.strikes.length,0);
  }
});

test("turning on the ridge keeps a loaded hoof in place until lift-off",async()=>{
  const {worldPaths,buildRidgePaving}=await loader.import("../app/lib/game/world3d.ts");
  const mesh=buildRidgePaving();
  const path=worldPaths().find(p=>p.track && p.points[0].x===-280 &&
    p.points[0].y===-40 && p.points[1].x>-280).points;
  const line=new THREE.CurvePath();
  for(let i=1;i<44;i++)line.add(new THREE.LineCurve(path[i-1],path[i]));
  const length=line.getLength();
  for(const species of ["roeDeer","boar"])for(const dir of [1,-1]){
    const a=buildAnimal(species),contacts=new Map();
    a.ride.on=true;
    const at=d=>{
      const u=dir===1 ? d/length : 1-d/length;
      const t=line.getTangent(u);
      return line.getPoint(u).addScaledVector(new THREE.Vector2(-t.y,t.x),.8*Math.sin(.5*d));
    };
    let tick=0,n=0,worst=0;
    for(let d=.3;d<length-.3;d+=5/60){
      const xy=at(d), facing=at(d+.15).sub(at(d-.15));
      a.group.position.set(xy.x,height(xy.x,xy.y),xy.y);
      a.group.rotation.y=Math.atan2(facing.x,facing.y);
      a.animate(++tick/60,true,false,true);
      a.group.updateMatrixWorld();
      if(tick<60)continue;
      for(const foot of a.ride.strikes)contacts.set(foot,foot.getWorldPosition(new THREE.Vector3()));
      for(const [foot,first] of contacts){
        // The joint is level while bearing weight. Lift-off rotates it.
        if(foot.matrixWorld.elements[5]/a.group.scale.y<1-1e-8){contacts.delete(foot);continue}
        if(a.ride.strikes.includes(foot))continue;
        worst=Math.max(worst,first.distanceTo(foot.getWorldPosition(new THREE.Vector3())));
        n++;
      }
    }
    assert.ok(n>90);
    assert.ok(worst<.05,[species,dir,worst].join(" "));
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("a pivot outside leg reach lifts the hoof, with the same recovery at 30 and 60 Hz",async()=>{
  const {HoofPlant}=await loader.import("../app/lib/game/gait.ts");
  function pivot(fps){
    const p=new HoofPlant();
    const update=(x,dt=1/fps)=>p.update(x,0,1,0,1,1,dt,0,false);
    update(0);
    update(.2);
    assert.ok(Math.abs(.2+p.side)<1e-6);
    for(let i=0;i<fps/15;i++)update(.47);
    assert.ok(p.lift>.9);
    const mid=[p.side,p.lift];
    for(let i=0;i<fps/5;i++)update(.47);
    assert.equal(p.lift,0);
    assert.equal(p.side,0);
    update(10);
    assert.equal(p.side,0);
    assert.equal(p.lift,0);
    update(10.1);
    update(10.2,.3);
    assert.equal(p.side,0);
    assert.equal(p.lift,0);
    return mid;
  }
  const slow=pivot(30),normal=pivot(60);
  assert.ok(Math.abs(slow[0]-normal[0])<1e-6);
  assert.ok(Math.abs(slow[1]-normal[1])<1e-6);
});

test("the first weight-bearing frame after a pivot is the anchor for the next one",async()=>{
  const {HoofPlant}=await loader.import("../app/lib/game/gait.ts");
  const p=new HoofPlant();
  const step=x=>p.update(x,0,1,0,1,1,1/60,0,false);
  step(0);
  step(.42);
  assert.ok(p.lift>0);
  for(let i=0;i<15 && p.lift>0;i++)step(.5);
  assert.equal(p.lift,0);
  step(.56);
  assert.ok(Math.abs(.56+p.side-.5)<1e-6);
});

test("the ridden boar raises its snout across the hollow at the foot of the falls", () => {
  const boar = buildAnimal("boar"),
    root = boar.group;
  boar.ride.on = true;
  const snout = root.getObjectByName("Snout");
  const vertices = snout.geometry.getAttribute("position"),
    v = new THREE.Vector3();
  let time = 0;
  for (const [x, z, dir] of [
    [-640.17, 321.16, 3.93],
    [-640.07, 321.34, 4.53],
    [-626.53, 328.23, 0.16],
    [-639.783, 321.9204, Math.PI],
    [-639.783, 321.9204, 2.74178],
  ]) {
    root.position.set(x, height(x, z), z);
    root.rotation.y = dir;
    for (let i = 0; i < 30; i++) {
      boar.animate((time += 1 / 60), false, false, true);
      root.updateMatrixWorld();
      for (let j = 0; j < vertices.count; j++) {
        v.fromBufferAttribute(vertices, j).applyMatrix4(snout.matrixWorld);
        assert.ok(v.y >= height(v.x, v.z), [x, z, i, j, v.y - height(v.x, v.z)].join(" "));
      }
    }
  }
  boar.ride.on = false;
  boar.animate(time + 1, true, false, true);
  assert.ok(Math.abs(snout.parent.rotation.x - 0.32) < 0.001);
});

test("a boar shortens an extended stride at the rock beside the southern falls", () => {
  const {group, ride, animate} = buildAnimal("boar");
  ride.on = true;
  const soles = [];
  group.traverse(o => {
    if (o.name !== "Forefoot" && o.name !== "Hind foot") return;
    const mesh = o.children[0];
    mesh.geometry.computeBoundingBox();
    soles.push([mesh, mesh.geometry.boundingBox.min.y]);
  });
  assert.equal(soles.length, 4);
  // Same turn, different phases of the gait. The shoulder itself has
  // room but the extended hoof previously landed inside the rock.
  let t = 0;
  for (let i = 0; i < 32; i++) {
    group.rotation.y = Math.PI;
    group.position.set(-639.724, height(-639.724,324.30), 324.30);
    animate(t += .5, false, false);
    group.rotation.y = 2.942;
    const z = 324.15 - i * .005;
    group.position.set(-639.577, height(-639.577,z), z);
    animate(t += .05, true, true);
    group.updateMatrixWorld();
    for (const [mesh, y] of soles) {
      const p = new THREE.Vector3(0, y, 0).applyMatrix4(mesh.matrixWorld);
      const gap = p.y - height(p.x, p.z);
      assert.ok(gap > -.035, [i, p.x, p.z, gap].join(" "));
    }
  }
});

test("backing off a bank keeps the uphill shoulder up during short drops without a false hoof strike", () => {
  const {group, ride, animate} = buildAnimal("boar");
  ride.on = true;
  group.rotation.y = 2.942;
  group.position.set(-639.526, height(-639.526,323.956), 323.956);
  animate(1, false, false);
  assert.ok(ride.pitch < -.5);
  ride.airborne = true;
  for (const [i,z] of [323.975, 324.011, 324.061].entries()) {
    group.position.z = z;
    group.position.y = height(group.position.x,z) + .025;
    ride.vy = -(i + 1) * 32 / 60;
    animate(1 + (i + 1) / 60, true, false);
    assert.ok(ride.pitch < -.45);
    assert.equal(ride.strikes.length, 0);
  }
  group.position.y += 1;
  ride.vy = -7;
  animate(1.5, true, false);
  assert.ok(ride.pitch > 0);
  assert.equal(ride.strikes.length, 0);
});
