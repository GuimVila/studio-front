import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { climbStep, MOUNT_REACH, mountedStep, steerMount, terrainStep, traversable } from "../app/lib/game/movement.ts";

const loader = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { heightAt, treelineScale, summits, riverCourses, surfaceHeight: height, waterSurfaceAt, summitTrail, POOLS, lakeRadius } = await loader.import("../app/lib/game/world3d.ts");

test("walking, riding and boost steps cannot tunnel into low cliffs", () => {
  const bank = x => 9 + Math.max(0, Math.min(7, x)) * 5;
  for (const fps of [15,30,60,120]) {
    let x = -.1, z = 0;
    for (let i=0; i<fps; i++) [x,z] = terrainStep(x,z,x+14/fps,z+4/fps,bank(x),bank);
    assert.ok(x < .02 && z > 3.9);
  }
  assert.equal(traversable(0,0,12,0,9,x=>x > 5 && x < 6 ? 14 : 9), false);
  assert.equal(traversable(0,0,3,0,24,bank), true);
  assert.equal(traversable(3,0,0,0,24,bank), true);
});

test("a mount stops before its forelegs reach a cliff and can turn away",()=>{
  const bank=x=>9+Math.max(0,Math.min(x,1))*5;
  for (const fps of [15,30,60,120]) {
    const step=13.8/fps;
    let x=-6;
    for(let i=0;i<fps;i++) [x]=mountedStep(x,0,x+step,0,9,bank);
    assert.ok(x< -2 && x>=-2.05-step);
    assert.ok(bank(x+2)<9.45,"keep the boar’s nose clear");
    assert.deepEqual(mountedStep(x,0,x,step,9,bank),[x,step]);
    assert.deepEqual(mountedStep(-.1,0,-.1-step,0,9,bank),[-.1-step,0]);
    assert.deepEqual(mountedStep(x,0,x+step,0,15,bank),[x+step,0]);
    assert.deepEqual(mountedStep(0,0,step,0,0,t=>t*1.12),[step,0]);
    assert.deepEqual(mountedStep(0,0,step,0,0,t=>t>.04 && t<.46 ? 4 : 0),[0,0]);
  }
});

test("a roe deer turning at the waterfall does not snap across the rock to escape a blocked stride",()=>{
  const x=-640.79917,z=321.75354,from=2.74171;
  const [nx,nz,yaw]=steerMount(x,z,-640.82648,321.70316,from,from-.2,height(x,z),height);
  assert.ok(yaw>=from-.200001 && yaw<=from);
  assert.ok(height(nx+2*Math.sin(yaw),nz+2*Math.cos(yaw))-height(nx,nz)<.55);
});

test("climbing consumes energy per vertical metre and stops at zero", () => {
  const hill = x => 4 * x;
  assert.equal(climbStep(0,0,.1,0,1/60,0,hill),null);
  for (const fps of [24,60,120]) {
    let x = 0, spent = 0;
    for (let i=0;i<fps;i++) {
      const step = climbStep(x,0,x+4/fps,0,1/fps,50-spent,hill);
      assert.ok(step);
      x = step.x; spent += step.cost;
    }
    assert.ok(Math.abs(hill(x)-2.6)<.02);
    assert.ok(Math.abs(hill(x)*1.15-spent)<1e-6);
  }
});

test("the waterfall has a dry walkable route and a steep direct wall", () => {
  assert.equal(traversable(-517,238,-531,238,height(-517,238),height), false);
  let prev = summitTrail[0];
  for (const p of summitTrail) {
    assert.equal(waterSurfaceAt(p.x,p.y),null);
    assert.ok(traversable(prev.x,prev.y,p.x,p.y,height(prev.x,prev.y),height));
    prev = p;
  }
  assert.ok(height(prev.x,prev.y) - height(summitTrail[0].x,summitTrail[0].y) > 30);
});

test("a mount can use either side of the northern trail without a step into a ravine",()=>{
  for (let i=1;i<summitTrail.length;i++) {
    const p=summitTrail[i], t=p.clone().sub(summitTrail[i-1]).normalize();
    const y=height(p.x,p.y);
    for(const side of [-1.6,-.8,.8,1.6]){
      const x=p.x+t.y*side,z=p.y-t.x*side;
      assert.ok(Math.abs(height(x,z)-y)<.28);
      assert.equal(waterSurfaceAt(x,z),null);
    }
  }
});

test("moving water flows downhill and dry banks do not trigger swimming", () => {
  for (const r of riverCourses()) {
    for (let i=1;i<r.points.length;i++) {
      const p=r.points[i];
      assert.ok(r.alt[i]<=r.alt[i-1]);
      if (Math.abs(p.x)>=1298 || Math.abs(p.y)>=998) continue;
      if (i>=24 && i<r.points.length-3) assert.ok(waterSurfaceAt(p.x,p.y) !== null, 'dry channel at '+p.x+', '+p.y);
      if (i%9===0) for (const offset of [-6,-4,4,6]) {
        const y=waterSurfaceAt(p.x+offset,p.y);
        assert.ok(y===null || height(p.x+offset,p.y)<y);
      }
    }
  }
});

test("both larger lakes have an incoming and outgoing reach, and irregular banks", () => {
  for (const [x,z,radius] of POOLS.filter(p=>p[2]>20)) {
    assert.ok(Math.abs(lakeRadius(radius,0)-lakeRadius(radius,1))>1);
    const stream=riverCourses().find(r=>r.points.some(p=>Math.hypot(p.x-x,p.y-z)<3));
    assert.ok(stream);
    const level=waterSurfaceAt(x,z);
    assert.ok(level !== null && stream.alt[0]-.4>level && stream.alt.at(-1)-.4<level);
  }
});

test("all six tributaries join a wet reach at the same elevation", async () => {
  const {confluences}=await loader.import("../app/lib/game/world3d.ts");
  const courses=riverCourses();
  for(const [tributary,main] of confluences){
    const branch=courses[tributary], trunk=courses[main];
    const end=branch.points.at(-1), y=branch.alt.at(-1);
    assert.ok(trunk.points.some(p=>p.distanceTo(end)<2.1));
    for(const c of [branch,trunk]) for(const [i,p] of c.points.entries()){
      if(p.distanceTo(end)>8) continue;
      assert.equal(c.alt[i],y);
      assert.equal(waterSurfaceAt(p.x,p.y),y-.4);
    }
  }
});

test("stream height matches vertical rays against both arms of every fork", async () => {
  const { riverGeometry, confluences, streamSurfaceAt } = await loader.import("../app/lib/game/world3d.ts");
  const { Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3 } = await import("three");
  const mesh = new Mesh(riverGeometry(), new MeshBasicMaterial({ side: DoubleSide }));
  const pos = mesh.geometry.attributes.position;
  const indices = mesh.geometry.index.array;
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0));
  const courses = riverCourses();
  for (const [tributary] of confluences) {
    const end = courses[tributary].points.at(-1);
    // Restrict ray tests to the triangles near this fork.
    const local = [];
    for (let i=0; i<indices.length; i+=3) {
      const a = indices[i];
      if (Math.hypot(pos.getX(a)-end.x,pos.getZ(a)-end.y)<40)
        local.push(a,indices[i+1],indices[i+2]);
    }
    mesh.geometry.setIndex(local);
    let wet = 0, dry = 0;
    for (let i=-32; i<=32; i++) for (let j=-32; j<=32; j++) {
      const x=end.x+i*.5, z=end.y+j*.5;
      ray.ray.origin.set(x,150,z);
      const y=ray.intersectObject(mesh,false)[0]?.point.y;
      const actual=streamSurfaceAt(x,z);
      if (y === undefined || y <= height(x,z)) {
        assert.equal(actual,null,[x,z,y,actual].join(", "));
        dry++;
      } else {
        assert.ok(actual!==null && Math.abs(actual-y)<.00001,[x,z,y,actual].join(", "));
        wet++;
      }
    }
    assert.ok(wet>0 && dry>0);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("surfing carries speed, steering and the preview through all six mouths", async ()=>{
  const {confluences}=await loader.import("../app/lib/game/world3d.ts");
  const {nearestRiver,rideRiver,aheadOnRiver}=await loader.import("../app/lib/game/surf.ts");
  const courses=riverCourses();
  for(const [tributary,main] of confluences) {
    const points=courses[tributary].points;
    const end=points.at(-1),start=points.findLast(p=>p.distanceTo(end)>30);
    for(const steer of [-1,0,1]){
      const s=nearestRiver(start.x,start.y,3);
      assert.equal(s.r,tributary);
      assert.ok(aheadOnRiver(s,55));
      assert.equal(s.r,tributary);
      s.v=18;
      for(let frame=0;frame<600;frame++){
        const {x,z,fx,fz,y}=s;
        assert.ok(rideRiver(s,1/60,0,steer));
        if(Math.hypot(s.x-end.x,s.z-end.y)<15){
          assert.ok(Math.hypot(s.x-x,s.z-z)<.45);
          assert.ok(fx*s.fx+fz*s.fz>Math.cos(.08));
          assert.ok(Math.abs(s.y-y)<.04);
        }
        assert.notEqual(waterSurfaceAt(s.x,s.z),null);
        if(s.r===main && Math.hypot(s.x-end.x,s.z-end.y)>20)break;
      }
      assert.equal(s.r,main);
    }
  }
});

test("each drawn lake edge lies in the bank or under the connecting stream", async ()=>{
  const {basins,basinGeometry,waterLevel,streamSurfaceAt}=await loader.import("../app/lib/game/world3d.ts");
  assert.equal(basins.length,3);
  assert.equal(waterSurfaceAt(1069,-418),null);
  assert.equal(waterSurfaceAt(1062,-407),null);
  for(const [x,z,r] of basins) {
    const y=waterLevel(x,z)+(r<20?.3:.292);
    const pos=basinGeometry(r).getAttribute("position");
    for(let i=1;i<pos.count-1;i++) for(let j=0;j<8;j++){
      const u=j/8;
      const px=x+pos.getX(i)*(1-u)+pos.getX(i+1)*u;
      const pz=z-pos.getY(i)*(1-u)-pos.getY(i+1)*u;
      if(height(px,pz)>=y)continue;
      // This test must ignore the lake itself or it cannot detect overhangs.
      const surface=streamSurfaceAt(px,pz);
      assert.ok(surface!==null && Math.abs(y-surface)<.03, [px,pz,y,surface].join(", "));
    }
  }
});

test("speed spikes cannot launch a roll and ordinary hops cannot damage the player", async () => {
  const { crestSpeed, landingDamage } = await import("../app/lib/game/movement.ts");
  for (const fps of [15,30,60,90,120,240]) {
    const vertical=crestSpeed(12,1/fps,19);
    assert.ok(vertical<=5.2 && 2*vertical/32*19<7);
    assert.equal(crestSpeed(4,1/fps,0),0);
  }
  assert.equal(landingDamage(-12),0);
  assert.ok(landingDamage(-32)>landingDamage(-22));
  assert.equal(landingDamage(-1000),65);
});

test("eight field trips can each pay once, even after a save round trip", async ()=>{
  const {excursions,arrive,explored}=await loader.import("../app/lib/game/excursions.ts");
  let seen=explored(["invalid"]);
  assert.equal(seen.size,0);
  for (const trip of excursions) {
    assert.equal(arrive(seen,trip.x,trip.z),trip);
    seen.add(trip.zone);
    seen=explored(JSON.parse(JSON.stringify([...seen])));
    assert.equal(arrive(seen,trip.x,trip.z),undefined);
    assert.ok(trip.kit.some(x=>x>0));
  }
  assert.equal(seen.size,8);
});

test("landmark bases stay level at the final position after river avoidance", async () => {
  const { MARKERS }=await loader.import("../app/lib/game/world3d.ts");
  for(const {x,z,zone} of MARKERS) {
    const h=height(x,z);
    for(let i=0;i<32;i++) {
      const px=x+Math.sin(i*Math.PI/16)*6.15,pz=z+Math.cos(i*Math.PI/16)*6.15;
      assert.ok(Math.abs(height(px,pz)-h)<.13,zone+" "+(height(px,pz)-h));
    }
  }
});

test("snow trails follow the slope, skip jumps, age out and reuse a single buffer", async ()=>{
  const { snowTracks }=await loader.import("../app/lib/game/snowTracks.ts");
  const {mesh,update}=snowTracks((x,z)=>3+.2*x+.4*z);
  const foot={getWorldPosition:v=>v.set(2.24,4,.16)};
  update(.01,0,0,0,true,0,false);
  update(.1,.8,0,0,false,0,false,foot);
  assert.equal(mesh.visible,false);
  update(.1,1.9,0,0,true,0,false);
  assert.equal(mesh.visible,false,"no print before touchdown");
  update(.1,2,0,0,true,0,false,foot);
  const position=mesh.geometry.attributes.position;
  assert.ok(mesh.visible);
  assert.ok(Math.abs(position.getX(12)-2.24)<.001 && Math.abs(position.getZ(12)-.16)<.001);
  for (let i=0;i<25;i++) assert.ok(Math.abs(position.getY(i)-3.013-.2*position.getX(i)-.4*position.getZ(i))<.001);
  update(.1,2.1,0,0,true,0,false,undefined,[foot,foot]);
  assert.equal(mesh.geometry.drawRange.count,288);
  for (let i=0;i<200;i++) update(.2,3+i,0,0,true,0,false,undefined,[foot]);
  assert.ok(mesh.geometry.drawRange.count<=mesh.geometry.index.count);
  update(15,204,0,0,false,1,false);
  assert.equal(mesh.visible,false);
});

test("newt shelters are submerged, upstream, and on separate shelves",async()=>{
  const {newtHome}=await loader.import("../app/lib/game/world3d.ts");
  const seen=[];
  for(let i=0;i<9;i++){
    const [x,z]=newtHome(i);
    const y=waterSurfaceAt(x,z);
    assert.ok(y>=35 && y<=72);
    assert.ok(y-height(x,z)>=.12 && y-height(x,z)<=.76);
    assert.ok(seen.every(([a,b])=>Math.hypot(a-x,b-z)>2));
    seen.push([x,z]);
  }
});

test("rolling compresses continuous strips of snow without bridging jumps",async()=>{
  const { snowTracks }=await loader.import("../app/lib/game/snowTracks.ts");
  const {mesh,update}=snowTracks(()=>1);
  const move=(x,z,touch=true)=>update(.03,x,z,0,touch,0,true);
  move(0,0);move(0,.1);move(0,.52);move(.15,.91);
  const p=mesh.geometry.attributes.position;
  assert.equal(mesh.geometry.drawRange.count,192);
  for(let i=0;i<5;i++){
    assert.equal(p.getX(20+i),p.getX(25+i));
    assert.equal(p.getZ(20+i),p.getZ(25+i));
  }
  move(.25,1.5,false);move(.25,2);move(.25,2.1);
  assert.equal(mesh.geometry.drawRange.count,192);
  move(.25,2.51);
  assert.equal(mesh.geometry.drawRange.count,288);
});

test("the cliff cannot cut the camera ray, including negative axes and tile diagonals",async()=>{
  const {clearTerrain}=await loader.import("../app/lib/game/surfaceGrid.ts");
  let corrected=0;
  for(const [x,z] of [[-527,239],[-526,241],[-527,240],[-526.2,240.1],[-524,238],[-522,241.5],[-523.5,236],[-581.72,154.6],[0,298]]) {
    const player={x,z,y:height(x,z)};
    for (let i=0;i<32;i++) {
      const px=x+Math.sin(i*Math.PI/16)*7, pz=z+Math.cos(i*Math.PI/16)*7;
      const camera={x:px,z:pz,y:Math.max(height(px,pz)+1,player.y+2.6)};
      clearTerrain(camera,player,height);
      if(Math.hypot(camera.x-px,camera.z-pz)>.01)corrected++;
      for(let j=0;j<=120;j++){
        const t=j/120;
        const terrain=height(x+(camera.x-x)*t,z+(camera.z-z)*t);
        assert.ok(player.y+.42+(camera.y-player.y-.42)*t>terrain+.179);
      }
    }
  }
  assert.ok(corrected>16);
});

test("skipping needs reachable water at the end of an unobstructed throw", async () => {
  const { skippable, reachableBank } = await import("../app/lib/game/shore.ts");
  const origin = { x:0, y:0, z:0 };
  const wall = (_x,z) => z < -1 && z > -3 ? 2 : 0;
  const water = (_x,z) => z < -4 ? -.5 : null;
  assert.ok(skippable(origin,0,water,()=>-.6));
  assert.equal(skippable(origin,0,water,wall),false);
  assert.equal(skippable(origin,Math.PI,water,()=>0),false);
  assert.equal(skippable({x:-531,y:height(-531,239),z:239},-2.14,waterSurfaceAt,height),false);
  const target = { x:0,y:-.5,z:-6 };
  assert.equal(reachableBank(origin,target,water,wall),false);
  assert.equal(reachableBank(origin,{...target,z:-8},water,()=>0),false);
  assert.equal(reachableBank({x:-527.124,y:51.08,z:241.2},{x:-529.087,y:49.22,z:248.884},waterSurfaceAt,height),false);
  assert.equal(reachableBank(origin,target,water,()=>0),true);
  assert.equal(reachableBank(origin,target,()=>null,()=>0),false);
  assert.equal(reachableBank({...origin,y:40},target,water,()=>0),false);
});

test("the three unlabeled summits rise at the same coordinates on the map and terrain", () => {
  assert.equal(summits.length, 3);
  const levels = [];
  for (const [x,z] of summits) {
    const y = height(x,z);
    for (let a = 0; a < 6.28; a += .25)
      assert.ok(height(x + 10*Math.cos(a), z + 10*Math.sin(a)) < y);
    levels.push(y);
  }
  assert.ok(levels[0] > levels[1] && levels[1] > levels[2], levels.join(" / "));
});

test("loose boulders cannot hang from the waterfall or shift later rock variants", async () => {
  const { groundedRocks } = await loader.import("../app/lib/game/world3d.ts");
  const samples = [
    [-521.03,257.70,1.71], [-523.07,253.79,1.45], [-523.48,255.07,.85],
    [1017,224,.33],
  ];
  assert.deepEqual(groundedRocks(samples),[[...samples[3],3,height(1017,224)]]);
});

test("the water leaving the lip clears the cliff instead of crossing a raised end cap", () => {
  const upper=riverCourses()[9], end=upper.points.at(-1), y=upper.alt.at(-1)-.4;
  const pool=waterSurfaceAt(-511,250);
  assert.ok(pool!==null);
  for (const z of [249,250,251,252]) {
    for(let i=1;i<=32;i++) {
      const travel=i*.25;
      const sheet=y-(y-pool)*(travel/16.4)**2;
      const bed=height(end.x+travel,z);
      assert.ok(bed<sheet,[travel,z,bed,sheet].join(", "));
    }
  }
});

test("the river never cuts a stripe through the foam looking upstream", async () => {
  const { waterfallSheets } = await loader.import("../app/lib/game/wonders.ts");
  const { waterfallLip: lip, WONDERS } = await loader.import("../app/lib/game/world3d.ts");
  const { Texture, Raycaster, Vector3 } = await import("three");
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0));
  const layers=waterfallSheets(()=>new Texture());
  const outer=layers[0].m;
  assert.ok(outer.material.depthWrite);
  for (const {m: mesh, tex} of layers) {
    if (mesh!==outer) {
      assert.ok(!mesh.material.depthWrite);
      assert.ok(mesh.renderOrder<outer.renderOrder);
    }
    const half=lip.width*(mesh===outer ? .42 : .2);
    for (let i=-8;i<=8;i++) {
      const z=lip.z+i*half/8;
      const end=lip.x+(z-WONDERS.waterfall.z)*lip.across;
      for (let j=0;j<=75;j++) {
        const x=end-.001-j*.01;
        const water=waterSurfaceAt(x,z);
        assert.ok(water!==null);
        ray.ray.origin.set(x,lip.y+1,z);
        const hit=ray.intersectObject(mesh,false)[0];
        assert.ok(hit && hit.point.y>water && hit.point.y-water<.01, [x,z,hit?.point.y,water].join(", "));
      }
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
    tex.dispose();
  }
});

test("the spring above the falls is cut into a hillside on both sides", () => {
  // Formerly the 2 m terrain triangles fell away from a narrow raised
  // channel faster than the water mesh ended. Check both exposed edges.
  for (const [x,z,level] of [
    [-603.27,261.05,50.94], [-604.57,260.71,50.98],
    [-610.67,258.91,51.19], [-609.30,259.31,51.14],
    [-607.16,255.31,51.10], [-608.99,254.97,51.15],
  ]) {
    assert.ok(height(x,z) > level, [x,z,height(x,z),level].join(", "));
    assert.equal(waterSurfaceAt(x,z),null);
  }
  assert.ok(waterSurfaceAt(-604,258)>50);
  // A low meadow must not start immediately behind the bank.
  for (const z of [252,254,262,264]) assert.ok(height(-604,z)>50.98);
});

test("neighbouring terraces meet continuously around buildings and landmarks", async () => {
  const { heightAt, MARKERS, PLACE_SIZE, MASIA } = await loader.import("../app/lib/game/world3d.ts");
  const { PLACES } = await loader.import("../app/composables/game/useWorldData.ts");
  const sites = PLACES.map(({ id, pos: [x,z], zone }) => {
    const front = PLACE_SIZE[zone]?.front ?? MASIA.frontZ;
    const floor = heightAt(x,z);
    for (const offset of [-1,0,1]) {
      assert.ok(Math.abs(height(x+offset,z+front+.45)-floor) < .18, id);
    }
    return { id,x,z };
  });
  for (const {x,z,zone} of MARKERS) sites.push({id:zone,x,z});
  for (const {x,z,id} of sites) {
    for (let a=0; a<360; a+=3) {
      // The old foundation ended at 9.5 m, cutting up to 19.77 m off the slope.
      const dx = Math.sin(a*Math.PI/180), dz = Math.cos(a*Math.PI/180);
      const inner = heightAt(x+9.49*dx,z+9.49*dz);
      const outer = heightAt(x+9.51*dx,z+9.51*dz);
      assert.ok(Math.abs(inner-outer) < .1, [id,a,inner,outer].join(", "));
    }
  }
});

test("each hillside lookout has a dry approach across walkable terrain triangles", async () => {
  const { MARKERS, riverDistance } = await loader.import("../app/lib/game/world3d.ts");
  const { PLACES } = await loader.import("../app/composables/game/useWorldData.ts");
  const lookouts = PLACES.filter(p => p.zone === "disseny-de-so");
  assert.ok(lookouts.length);
  for (const {pos:[x,z],id} of lookouts) {
    let ways = 0;
    for (let a = 0; a < 360; a += 3) {
      const dx = Math.sin(a*Math.PI/180), dz = Math.cos(a*Math.PI/180);
      const from = [x+18*dx, z+18*dz], to = [x+6*dx, z+6*dz];
      if (waterSurfaceAt(...from) !== null || riverDistance(...from) < 6) continue;
      if (PLACES.some(p => p.id !== id && Math.hypot(p.pos[0]-from[0],p.pos[1]-from[1]) < 10)) continue;
      if (MARKERS.some(p => Math.hypot(p.x-from[0],p.z-from[1]) < 11)) continue;
      if (traversable(...from,...to,height(...from),height) && traversable(...to,...from,height(...to),height)) ways++;
    }
    assert.ok(ways >= 8, [id,ways].join(", "));
  }
});

test("trees on the waterfall wall keep their index, scale and orientation on dry ground", async()=>{
  const {seatRimTrees,pathDistance,steepFace}=await loader.import("../app/lib/game/world3d.ts");
  const {Matrix4}=await import("three");
  // Actual trunks from the southern face plus an unaffected neighbour.
  const sites=[[-630.7276,323.023],[-634.36,323.25],[-634.353,323.652],[-627.961,325.035],[-625.633,328.195]];
  const trees=sites.map(([x,z],i)=>new Matrix4().makeRotationY(.13*i).multiply(new Matrix4().makeScale(1+i*.1,1+i*.1,1+i*.1)).setPosition(x,height(x,z),z));
  const saved=trees.map(m=>m.clone());
  const moves=seatRimTrees(trees);
  assert.equal(moves.size,4);
  assert.deepEqual(trees[4],saved[4]);
  for(let i=0;i<4;i++) {
    const e=trees[i].elements, x=e[12],z=e[14];
    assert.deepEqual(e.slice(0,12),saved[i].elements.slice(0,12));
    assert.deepEqual(moves.get(sites[i][0]),[x,z]);
    assert.equal(e[13],height(x,z));
    assert.equal(steepFace(x,z,.85),false);
    assert.equal(waterSurfaceAt(x,z),null);
    assert.ok(pathDistance(x,z)>=5);
    for(let j=0;j<trees.length;j++) if(i!==j)
      assert.ok(Math.hypot(x-trees[j].elements[12],z-trees[j].elements[14])>=3);
  }
  assert.equal(seatRimTrees(trees).size,0);
  assert.deepEqual(seatRimTrees(saved),moves);
});

test("the two southern cliff approaches stop on foot and allow a deliberate climb",()=>{
  for (const [px,pz] of [[-588,339],[-630,337]]) {
    let x=px,z=pz;
    for(let i=0;i<230;i++) [x,z]=terrainStep(x,z,x,z-6.5/60,height(x,z),height);
    const start=height(x,z);
    assert.ok(start<10 && z>325.7);
    let spent=0;
    for(let i=0;i<180;i++) {
      const step=climbStep(x,z,x,z-6.5/60,1/60,100-spent,height);
      assert.ok(step);
      x=step.x;
      z=step.z;
      spent+=step.cost;
    }
    const climbed=height(x,z)-start;
    assert.ok(climbed>7.5 && climbed<=7.8001);
    assert.ok(Math.abs(climbed*1.15-spent)<1e-6);
  }
});

test("a sprint towards either cliff leaves room for the mounted view even at 15 fps",async()=>{
  const {clearTerrain,cliffLens}=await loader.import("../app/lib/game/surfaceGrid.ts");
  for (const [x,start] of [[-588,339],[-630.632,337]]) {
    for (const fps of [15,30,60,120]) {
      let z=start;
      for(let i=0;i<fps*2;i++) [,z]=mountedStep(x,z,x,z-13.8/fps,height(x,z),height);
      const player={x,z,y:height(x,z)}, eye={x,y:player.y+2.6,z:z-8.4};
      assert.ok(z>start-8 && z<start-6 && height(x,z-2)<player.y+.55);
      clearTerrain(eye,player,height,12);
      assert.equal(cliffLens(eye,player,height,false,MOUNT_REACH),true);
      assert.deepEqual(mountedStep(x,z,x,z+.18,player.y,height),[x,z+.18]);
    }
  }
});

test("turning against a sheer cliff looks out over the meadow without clipping the wall",async()=>{
  const {clearTerrain,cliffLens}=await loader.import("../app/lib/game/surfaceGrid.ts");
  for (const [x,z] of [[-587.413,329.873],[-631.585,327.908],[-630.7,325.994],[-588.17,327.944]]) {
    const player={x,y:height(x,z),z};
    const eye={x,y:player.y+2.6,z:z-8.4};
    clearTerrain(eye,player,height,12);
    assert.equal(cliffLens(eye,player,height,false),true);
    assert.deepEqual(eye,{x,y:player.y+1.57,z});
    const free={x,y:player.y+2.6,z:z+8.4};
    const original={...free};
    assert.equal(cliffLens(free,player,height,true),false);
    assert.deepEqual(free,original);
    assert.equal(cliffLens({x,y:player.y+17,z:z-2},player,()=>player.y,false),false);
  }
});

test("the south meadow stays clear of detached cones beyond the cliff's foot",()=>{
  // The spur at (-580,330) rose 3.8 m above the grass and the one
  // at (-570,326) left a deep ditch between its peak and the wall.
  for(let x=-580;x<=-564;x+=2) {
    for(let z=326;z<=334;z+=2) {
      const h=height(x,z);
      assert.ok(h<=height(x,z-2)+.32,[x,z,h]);
      if(z>=328) assert.ok(h<9.5,[x,z,h]);
    }
  }
});

test("the upper forest tapers continuously below the skyline without shrinking valley trees", () => {
  for (const [x,z] of summits) {
    let last = 1;
    for (let h=0;h<=87;h++) {
      const t=treelineScale(x,z,h);
      if (h<=43) assert.equal(t,1);
      assert.ok(t<=last && last-t<.03 && t>=.36);
      last=t;
    }
    assert.equal(last,.36);
  }
  assert.equal(treelineScale(300,220,72),1);
  assert.notEqual(treelineScale(-140,-100,62),treelineScale(-160,-100,62));
});

test("the upper slopes leave each crest visible from its valley and accessible on foot", () => {
  for (const [i,[u,v]] of summits.entries()) {
    // Looking up the west, north and south-east valleys respectively.
    // Neighbouring ridges occlude the old view from the south-east.
    const a = [275,180,55][i]*Math.PI/180;
    const x = u+290*Math.sin(a), z = v+290*Math.cos(a);
    const y = height(x,z)+1.6, top = height(u,v);
    // Trace sightlines over the last 200 m including a tall crown at
    // every possible tree site. Foreground trunks can still mask a view.
    for (let r=40;r<200;r+=2) {
      const t=r/Math.hypot(x-u,z-v), a=u+(x-u)*t, b=v+(z-v)*t;
      const h=height(a,b), crown=h>88 ? 0 : 18*treelineScale(a,b,h);
      assert.ok(h+crown < top+(y-top)*t, [i,r,h,crown]);
    }
    // A broad choice of gradients rather than a single pixel-wide route.
    let open=0;
    for (let deg=0;deg<360;deg+=10) {
      const a=deg*Math.PI/180, startX=u+45*Math.sin(a), startZ=v+45*Math.cos(a);
      if (traversable(startX,startZ,u,v,height(startX,startZ),height)) open++;
    }
    assert.ok(open>=10, [i,open]);
  }
});

test("the two overlapping crests form a continuous pass on the survey grid", () => {
  const [x,z]=summits[0];
  for (let a=2.2;a<=3.3;a+=.01) {
    const sample=r=>heightAt(x+r*Math.sin(a),z+r*Math.cos(a));
    const delta=Math.abs(sample(39.0001)-sample(38.9999));
    assert.ok(delta<.001, [a,delta]);
  }
});

test("the rivers pass through their geographic anchors and meet the sea",async()=>{
  const {sils,tenes,fogars,coast,seaLevel}=await loader.import("../app/lib/game/hydrography.ts");
  const rivers=riverCourses();
  for(const [index,fix] of [[0,fogars],[7,fogars],[8,tenes],[11,sils]]){
    const [x,z]=fix;
    // The branch joins on the main tangent 9 m downstream from the fix.
    const tolerance=index===7 ? 12 : 4;
    assert.ok(rivers[index].points.some(p=>Math.hypot(p.x-x,p.y-z)<tolerance),index);
    assert.notEqual(waterSurfaceAt(x,z),null);
  }
  for(const index of [4,5,8]) assert.ok(rivers[index].points.at(-1).y>1000);
  const end=rivers[0].points.at(-1);
  assert.ok(Math.abs(end.y-coast(end.x))<2);
  assert.equal(waterSurfaceAt(1170,560),seaLevel);
  assert.ok(height(1170,560)<seaLevel);
});

test("the indicated first bounce fits a narrow stream and a gold throw can score five", async () => {
  const { release, skipPower, skipBudget, skipTarget, sweetSpot, flyStone } = await import("../app/lib/game/shore.ts");
  assert.equal(skipPower(.95),1);
  assert.ok(Math.abs(skipPower(1.9)) < 1e-8);
  assert.equal(skipBudget(sweetSpot),5);
  assert.equal(skipBudget(1),7);
  for (const hz of [15,30,60,120]) for (const width of [5,60]) {
    const water=(_x,z)=>z < -4 && z > -4-width ? 0 : null;
    const floor=(x,z)=>water(x,z)===null ? 0 : -.7;
    const target=skipTarget({x:0,y:0,z:0},0,water,floor);
    assert.ok(target && target.z < -4 && target.z > -5);
    const p={ x:0,y:release.up,z:-release.forward };
    const v={ x:0,y:target.lift,z:-target.speed };
    let count=0, hit;
    for (let i=0;i<5*hz;i++) {
      hit=flyStone(p,v,1/hz,5-count,water,floor,undefined,count);
      if (hit==="bounce") count++;
      if (hit==="ground" || hit==="sunk") break;
    }
    assert.ok(count>=1);
    if(width>5) { assert.equal(count,5); assert.equal(hit,"sunk"); }
    else assert.equal(hit,"ground");
  }
});

test("the side throw leaves the player's silhouette and reaches the marked point on the live river", async () => {
  const { skipLane, flyStone, release, previewSkips }=await import("../app/lib/game/shore.ts");
  const x=506.8486554,z=109.0038198,az=-2.52055191;
  const from={x,y:height(x,z),z};
  const side=p=>(p.x-x)*Math.cos(az)-(p.z-z)*Math.sin(az);
  for (const way of [1,-1]) {
    const aim=skipLane(from,az,waterSurfaceAt,height,p=>way*side(p)>0);
    assert.ok(aim && way*side(aim)>1.35);
    const rings=[];
    assert.equal(previewSkips(aim,from.y,waterSurfaceAt,height,p=>rings.push({...p})),5);
    assert.ok(rings.every(p=>waterSurfaceAt(p.x,p.z)!==null));
    for (const hz of [15,30,60,120]) for (const budget of [5,7]) {
      const p={ x:aim.startX,y:from.y+release.up,z:aim.startZ };
      const v={ x:aim.dx*aim.speed,y:aim.lift,z:aim.dz*aim.speed };
      let count=0;
      for(let i=0;i<4*hz && count<5;i++) {
        const hit=flyStone(p,v,1/hz,budget-count,waterSurfaceAt,height,contact=>{
          if (!count) assert.ok(Math.hypot(contact.x-aim.x,contact.z-aim.z)<.25);
          assert.ok(Math.hypot(contact.x-rings[count].x,contact.z-rings[count].z)<.28);
          count++;
        },count);
        if(hit==="sunk"||hit==="ground")break;
      }
      assert.equal(count,5);
    }
  }
});
