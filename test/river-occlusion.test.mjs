import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { TerrainCover } from "../app/lib/game/terrainView.ts";
import { RiverView } from "../app/lib/game/riverView.ts";

// A valley in a two-metre grid. Repeat the same sight lines looking
// in either direction on both axes to expose transposed vertex indices.
function valley(axis, sign, height) {
  const pos = (x,y,z) => axis==="x" ? new T.Vector3(x*sign,y,z) : new T.Vector3(z,y,x*sign);
  const camera = new T.PerspectiveCamera(54,1.6,.1,80);
  camera.position.copy(pos(0,3,0));
  camera.lookAt(pos(12,0,0));
  camera.updateMatrixWorld();
  const tile = new T.BufferGeometry(), vertices = [];
  for(let z=-20;z<=20;z+=2) for(let x=-20;x<=20;x+=2) {
    const y = axis==="x" ? height(sign*x,z) : height(sign*z,x);
    vertices.push(x,y,z);
  }
  tile.userData.surface = vertices.length/3;
  tile.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  const cover = new TerrainCover();
  cover.update(camera,tile);
  function check(points) {
    const box=new T.Box3().setFromPoints(points).expandByScalar(.05);
    const tri=new T.BufferGeometry().setFromPoints(points);
    const surface=new RiverView([new T.Mesh(tri)],640);
    const loose=cover.hidesWater(box);
    const precise=cover.hidesWater(box,points,points.length);
    const draw=surface.select(camera,0,false,cover);
    return {loose,precise,draw};
  }
  return {check,pos,cover,camera,tile};
}

test("a narrow river can disappear behind part of a bank edge in all four directions",()=>{
  for(const axis of ["x","z"])for(const sign of [-1,1]){
    const {check,pos}=valley(axis,sign,(x,z)=>x===8 && z===0 ? 1.8 : -1);
    // The endpoints at z = ±2 are below the ray, but the portion
    // of their shared edges actually crossed by the rays is above it.
    assert.deepEqual(check([pos(12,0,-.4),pos(12,0,.4),pos(13,0,0)]),
      {loose:false,precise:true,draw:"off"});
    assert.equal(check([pos(12,0,-.4),pos(12,0,2.4),pos(13,0,0)]).draw,"draw");
    assert.equal(check([pos(12,0,-.4),pos(12,0,.4),pos(13,1.6,0)]).draw,"draw");
  }
});

test("checking only the corners would hide a reflection seen through a gap",()=>{
  const {check,pos}=valley("x",1,(x,z)=>x===8 && z!==0 ? 3 : -1);
  const triangle=[pos(12,0,-4),pos(12,0,4),pos(14,0,4)];
  assert.deepEqual(check(triangle),{loose:false,precise:false,draw:"draw"});
});

test("a nearer piece of water may cross in front of an otherwise solid ridge",()=>{
  const {check,pos,cover,camera,tile}=valley("z",-1,(x,z)=>x===8 ? 4 : -1);
  const tri=[pos(5,0,.04),pos(13,0,.4),pos(15,0,-.8)];
  assert.equal(check(tri).draw,"draw");
  const far=[pos(12,0,-.2),pos(12,0,.2),pos(13,0,0)];
  assert.equal(check(far).draw,"off");
  cover.update(camera,undefined);
  assert.equal(check(far).draw,"draw");
  camera.position.y=-1;
  camera.updateMatrixWorld();
  cover.update(camera,tile);
  assert.equal(check(far).precise,false);
});

test("two staggered ridges may cover separate angular parts of the same triangle",()=>{
  function visibleThrough(shoulder) {
    const {check,pos}=valley("x",1,(x,z)=>{
      if(x===8 && z<0 || x===10 && z>0) return 3;
      if(z===0 && (x===8 || x===10)) return shoulder;
      return -1;
    });
    return check([pos(12,0,-4),pos(12,0,4),pos(13,0,0)]);
  }
  assert.deepEqual(visibleThrough(1.6),{loose:false,precise:true,draw:"off"});
  assert.deepEqual(visibleThrough(.4),{loose:false,precise:false,draw:"draw"});
});

test("every culled sample has ground in front of it, including on sloping bends",()=>{
  // Cross-check the screen-space bounds against world-space ray/triangle hits.
  const {cover,camera,tile,pos}=valley("z",-1,(x,z)=>{
    if (x===6 && z!==0) return 2.6;
    if (x===10 && z<=0) return 1.5;
    return -1;
  });
  const point=i=>new T.Vector3().fromBufferAttribute(tile.getAttribute("position"),i);
  const ground=[];
  const row=Math.sqrt(tile.userData.surface);
  for(let z=0;z<row-1;z++) for(let x=0;x<row-1;x++){
    const i=z*row+x;
    const a=point(i),b=point(i+1),c=point(i+row),d=point(i+row+1);
    ground.push([a,b,c],[b,c,d]);
  }
  const eye=camera.position, ray=new T.Ray(), hit=new T.Vector3();
  let extra=0, visible=0;
  for(let i=0;i<80;i++){
    const side=5*Math.sin(i*1.7), height=1.4*Math.cos(i*.63);
    const a=pos(12,height,side-1.6), b=pos(15,height-.3,side+1.6), c=pos(18,height+.2,side);
    const points=[a,b,c], box=new T.Box3().setFromPoints(points).expandByScalar(.05);
    const culled=cover.hidesWater(box,points,3);
    if(culled && !cover.hidesWater(box)) extra++;
    let exposed=false;
    for(let j=0;j<=5;j++) for(let k=0;k<=5-j;k++){
      const target=a.clone().multiplyScalar((5-j-k)/5).addScaledVector(b,j/5).addScaledVector(c,k/5);
      ray.set(eye,target.clone().sub(eye).normalize());
      const blocked=ground.some(([v,w,u])=>ray.intersectTriangle(v,w,u,false,hit) && hit.distanceTo(eye)<target.distanceTo(eye));
      if(!blocked) exposed=true;
    }
    if(exposed) visible++;
    assert.ok(!exposed || !culled,"visible water on bend "+i);
  }
  assert.ok(extra>0 && visible>0);
});
