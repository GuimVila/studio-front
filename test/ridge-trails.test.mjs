import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import * as T from "three";

const loader=createJiti(import.meta.url,{alias:{"~":fileURLToPath(new URL("../app",import.meta.url))}});
const {lookoutRoutes,worldPaths,surfaceHeight,pathDistance,fruitBushSite,ridgeVerge,steepFace,waterSurfaceAt,PLACE_SIZE,MARKERS,MARKER_SCALE}=
  await loader.import("../app/lib/game/world3d.ts");
const {PLACES}=await loader.import("../app/composables/game/useWorldData.ts");
const {traversable}=await loader.import("../app/lib/game/movement.ts");
const {lookoutTower}=await loader.import("../app/lib/game/lookoutTower.ts");
const {trailSteps,hasRidgeTrail,RidgePaving}=await loader.import("../app/lib/game/ridgeTrails.ts");
const towers=PLACES.filter(v=>v.zone==="disseny-de-so");
const routes=lookoutRoutes();

test("all ten approaches run from the crossroads to the front door on the mapped trail",()=>{
  assert.equal(routes.size,10);
  assert.equal(hasRidgeTrail("disseny-de-so/10"),false);
  const mapped=new Set(worldPaths().flatMap(c=>c.points));
  for (const {id,pos:[x,z]} of towers){
    const path=routes.get(id);
    assert.deepEqual(path[0].toArray(),[-280,-40]);
    assert.ok(Math.abs(path.at(-1).x-x)<.001 && Math.abs(path.at(-1).y-z-5.9)<.001,id);
    for (const p of path){
      assert.ok(mapped.has(p),id);
      assert.ok(pathDistance(p.x,p.y)<.8,id);
      for(const {pos:[u,v]} of towers) assert.ok(Math.hypot(u-p.x,v-p.y)>5.65,id);
      for(const m of MARKERS) assert.ok(Math.hypot(m.x-p.x,m.z-p.y)>PLACE_SIZE[m.zone].front*MARKER_SCALE+1,id);
    }
  }
});

test("walk either way across the actual terrain triangles even off the centre line",()=>{
  for (const [id,path] of routes){
    for (const side of [-.9,-.5,0,.5,.9]){
      for (let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dir=b.clone().sub(a).normalize();
        const point=t=>[a.x+(b.x-a.x)*t+side*dir.y,a.y+(b.y-a.y)*t-side*dir.x];
        for(let j=0;j<4;j++){
          const from=point(j/4),to=point((j+1)/4);
          const diagnostic=[id,i,side,from].join(" ");
          assert.ok(traversable(...from,...to,surfaceHeight(...from),surfaceHeight),diagnostic);
          assert.ok(traversable(...to,...from,surfaceHeight(...to),surfaceHeight),diagnostic);
        }
      }
    }
  }
});

test("the path to Gravació remains walkable across both hillside junctions",()=>{
  const trail=worldPaths().find(path=>path.track && path.points[0].x===-280 &&
    path.points[0].y===-40 && path.points[1].x>-280);
  assert.ok(trail);
  let length=0;
  for(let i=1;i<trail.points.length && length<60;i++){
    const a=trail.points[i-1],b=trail.points[i],dir=b.clone().sub(a).normalize();
    const steps=Math.ceil(a.distanceTo(b)*8);
    for(const side of [-1.4,-.9,-.5,0,.5,.9,1.4]){
      const point=t=>[a.x+(b.x-a.x)*t+side*dir.y,a.y+(b.y-a.y)*t-side*dir.x];
      for(let j=0;j<steps;j++){
        const from=point(j/steps),to=point((j+1)/steps);
        assert.ok(traversable(...from,...to,surfaceHeight(...from),surfaceHeight),from.join());
        assert.ok(traversable(...to,...from,surfaceHeight(...to),surfaceHeight),to.join());
      }
    }
    length+=a.distanceTo(b);
  }
  assert.ok(length>=60);
});

test("only the west lane crosses the channel, at wading depth",()=>{
  for (const [id,path] of routes){
    const wet=path.filter(p=>waterSurfaceAt(p.x,p.y)!==null);
    if(id!=="disseny-de-so/1"){
      assert.equal(wet.length,0,id);
      continue;
    }
    assert.ok(wet.length>1 && wet[0].distanceTo(wet.at(-1))>2.5);
    for (const p of wet){
      const depth=waterSurfaceAt(p.x,p.y)-surfaceHeight(p.x,p.y);
      assert.ok(depth>0 && depth<.6,depth);
    }
    for(let z=-77;z<=-67;z+=.25)assert.notEqual(waterSurfaceAt(-319,z),null);
  }
});

test("stone flights form one embedded mesh without blocking the ford",()=>{
  const mesh=trailSteps(routes,surfaceHeight);
  assert.ok(mesh.isMesh && mesh.children.length===0);
  const p=mesh.geometry.attributes.position;
  const idx=mesh.geometry.index;
  assert.ok(p.count>0 && idx && idx.count/3<24000 && p.count < idx.count*.65);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    const dy=p.getY(i)-surfaceHeight(x,z);
    assert.ok(dy>=-.39 && dy<=.17,dy);
    assert.equal(waterSurfaceAt(x,z),null);
  }
});

test("walking faces drain gently across a steep run and support the animated feet",()=>{
  const paving=new RidgePaving();
  const slope=(x,z)=>.72*x+.12*z;
  const path=Array.from({length:16},(_,i)=>new T.Vector2(i*.4,0));
  const mesh=trailSteps(new Map([["climb",path]]),slope,paving);
  const p=mesh.geometry.attributes.position, n=mesh.geometry.attributes.normal;
  let tops=0, buried=0;
  const idx=mesh.geometry.index;
  for(let t=0;t<idx.count;t+=3){
    const i=idx.getX(t),j=idx.getX(t+1),k=idx.getX(t+2);
    if(n.getY(i)>.98) {
      tops++;
      const x=(p.getX(i)+p.getX(j)+p.getX(k))/3;
      const y=(p.getY(i)+p.getY(j)+p.getY(k))/3;
      const z=(p.getZ(i)+p.getZ(j)+p.getZ(k))/3;
      assert.ok(Math.abs(y-slope(x,z))<.24);
      assert.ok(paving.support(x,z,slope(x,z))>=y-1e-5);
    }
    if(p.getY(i)<slope(p.getX(i),p.getZ(i))-.04)buried++;
  }
  assert.equal(tops,(path.length-2)*2*6);
  assert.ok(buried>0);
  assert.equal(paving.support(2,2,slope(2,2)),slope(2,2));
  assert.ok(paving.support(2,0,slope(2,0))>slope(2,0));
  trailSteps(new Map(),slope,paving);
  assert.equal(paving.support(2,0,slope(2,0)),slope(2,0));
});

test("loose stones keep a nearby dry site clear of both legs of a junction",()=>{
  const dry=(x,z)=>!steepFace(x,z) && waterSurfaceAt(x,z)===null;
  for(const [x,z] of [[-278,-38],[-275,-40],[-257.4,-53.1],[-280.48,-53.78],[-270.59,-45.78]]){
    assert.ok(pathDistance(x,z)<1.65);
    const spot=ridgeVerge(x,z,dry);
    assert.ok(spot && dry(...spot));
    assert.ok(pathDistance(...spot)>=1.65);
    assert.ok(Math.hypot(x-spot[0],z-spot[1])<=4.351);
    assert.deepEqual(ridgeVerge(x,z,dry),spot);
    assert.equal(ridgeVerge(x,z,()=>false),null);
  }
  for(const pos of [[0,290],[-287,-47]]){
    assert.deepEqual(ridgeVerge(...pos,()=>assert.fail()),pos);
  }
});

test("lookout roofs fit below their markers, have distinct profiles and use the original footprint",()=>{
  const profiles=new Set();
  for(const {id} of towers){
    const root=new T.Group();
    const palette=Object.fromEntries(["stone","tile","ashlar","wood","dark","iron","glass"].map(k=>[k,new T.MeshStandardMaterial()]));
    lookoutTower(id,(geo,mat,x,y,z)=>{
      const part=new T.Mesh(geo,mat);
      part.position.set(x,y,z);
      root.add(part);
      return part;
    },palette);
    root.updateMatrixWorld(true);
    const shell=new T.Box3().setFromObject(root,true);
    assert.ok(shell.max.y<=PLACE_SIZE["disseny-de-so"].top+.05 && shell.max.y>7,id);
    const widths=Array(17).fill(0);
    for(const mesh of root.children){
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
        const r=Math.hypot(v.x,v.z);
        if(v.y<3)assert.ok(r<5.85,id);
        if(v.y>=4.5){
          const k=Math.floor((v.y-4.5)*4);
          widths[k]=Math.max(widths[k],Math.round(r*10));
        }
      }
    }
    const signature=widths.join("/");
    assert.ok(!profiles.has(signature),id);
    profiles.add(signature);
  }
});

test("fruit bushes leave the stair treads, track and farm aprons clear",()=>{
  assert.equal(fruitBushSite(-257.4,-53.1),false);
  for(const path of routes.values()){
    for(const pos of path)assert.equal(fruitBushSite(pos.x,pos.y),false);
  }
  for(const {pos:[x,z]} of PLACES.filter(l=>l.zone==="fonaments")){
    assert.equal(fruitBushSite(x,z+6),false);
  }
  assert.equal(fruitBushSite(-257,-49),true);
  assert.equal(fruitBushSite(-25,282),true);
});

test("the stone gate and gallery read differently at eye level without blocking the entrance or adding batches",async()=>{
  const {mergeStatic}=await loader.import("../app/lib/game/performance.ts");
  for(const index of [3,8]){
    const {id,pos:[x,z]}=towers.find(t=>t.id==="disseny-de-so/"+index);
    const root=new T.Group();
    root.position.set(x,0,z);
    const palette=Object.fromEntries(["stone","tile","ashlar","wood","dark","iron","glass"].map((k,i)=>[k,new T.MeshStandardMaterial({color:0x101010+i})]));
    lookoutTower(id,(geo,mat,x,y,z)=>{
      const m=new T.Mesh(geo,mat);
      m.position.set(x,y,z);
      root.add(m);
      return m;
    },palette);
    const entry=new T.Box3(new T.Vector3(x-.75,.21,z+4.96),new T.Vector3(x+.75,2.16,z+6));
    let fan=false,hood=false,lamps=0,triangles=0;
    root.updateMatrixWorld(true);
    for(const m of root.children){
      const shape=new T.Box3().setFromObject(m,true);
      assert.ok(!shape.intersectsBox(entry),"obstruction at "+id);
      if(m.material.emissiveIntensity>1 && shape.max.z>z+4.62 && shape.max.x-shape.min.x>2)fan=true;
      if(m.material===palette.tile && shape.min.y<3.6 && shape.max.z>z+5.4)hood=true;
      if(m.material.emissiveIntensity>1 && shape.min.y>5)lamps++;
      triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
    }
    assert.equal(fan,index===3);
    assert.equal(hood,index===8);
    assert.equal(lamps,index===8 ? 4 : 0);
    assert.ok(triangles<4600);
    mergeStatic(root);
    assert.ok(root.children.length<=9);
  }
});

test("sound design workshops share a table without leaking props into the next room",async()=>{
  const {soundBench}=await loader.import("../app/lib/game/soundBench.ts");
  const {INTERIOR}=await loader.import("../app/lib/game/world3d.ts");
  const room=new T.Group(),s=INTERIOR.scale;
  room.scale.set(s,1,s);
  const candle=new T.Group();
  const furnish=soundBench(room,s,candle);
  const active=()=>room.children.filter(c=>c.visible);
  furnish("mescla/3");
  assert.equal(room.children.length,0);
  const table=new T.Box3(new T.Vector3(-2.4*s,.6639,-.3*s),new T.Vector3(-1.38*s,1.66,.7*s));
  for(const [id,name] of [[3,"field"],[8,"modular"]]){
    assert.equal(furnish("disseny-de-so/"+id),true);
    room.updateMatrixWorld(true);
    assert.equal(active().length,1);
    const kit=active()[0];
    assert.equal(kit.name,"Sound bench "+name);
    assert.ok(candle.position.z>.2);
    const box=new T.Box3().setFromObject(kit,true);
    assert.ok(table.containsBox(box),"keep tools clear of the book, table edge and benches");
    assert.ok(Math.abs(box.min.y-.664)<.001);
    assert.ok(box.max.y>1.3);
    assert.equal(kit.children.length,2);
    assert.ok(kit.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0)<10000);
    for(const m of kit.children){
      const attrs=m.geometry.attributes;
      assert.equal(attrs.color.count,attrs.position.count);
      assert.ok(attrs.position.array.every(Number.isFinite));
    }
  }
  assert.equal(furnish("disseny-de-so/2"),false);
  assert.equal(active().length,0);
  assert.equal(candle.position.length(),0);
  const first=room.children[0];
  furnish("disseny-de-so/3");
  assert.equal(active()[0],first);
  assert.equal(room.children.length,2);
});
