import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { nearPlaneLift } from "../app/lib/game/nearPlane.ts";
import { surfaceGrid } from "../app/lib/game/surfaceGrid.ts";

function measuredGap(camera, height, samples = 24) {
  camera.updateMatrixWorld();
  const v=new Vector3();
  let gap=Infinity;
  for (let j=0;j<=samples;j++) for (let k=0;k<=samples;k++) {
    v.set(2*j/samples-1,2*k/samples-1,-1).unproject(camera);
    gap=Math.min(gap, v.y-height(v.x,v.z));
  }
  return gap;
}

test("a near corner cannot show through a steep bank when the centre is in the clear", () => {
  const height = surfaceGrid((x,z) => -4*x-.17*z);
  for (const aspect of [390/844,1,1.6,2.4]) {
    const camera=new PerspectiveCamera(66,aspect,.3,1600);
    camera.position.set(0,.29,0);
    camera.lookAt(0,-.8,-6);
    const gap=measuredGap(camera,height);
    const before=camera.position.clone();
    const adjustment=nearPlaneLift(camera, height);
    assert.deepEqual(camera.position,before);
    assert.ok(gap<0);
    assert.ok(Math.abs(gap+adjustment-.035)<1e-6);
    camera.position.y+=adjustment;
    assert.ok(nearPlaneLift(camera,height)<1e-7);
  }
});

test("a grid peak inside the near rectangle is cleared even when every corner misses it", () => {
  const height=surfaceGrid((x,z)=>x===0 && z===0 ? 8 : 0);
  const camera=new PerspectiveCamera(90,1.6,.3,1600);
  camera.position.set(-.04,8.12,.05);
  camera.rotation.x=-Math.PI/2;
  assert.ok(measuredGap(camera,height,1)>.25);
  assert.ok(Math.abs(nearPlaneLift(camera,height)-.215)<1e-7);
});

test("rotated views clear grid seams and diagonals without raising a clear camera", () => {
  const height=surfaceGrid((x,z)=>2.3*Math.sin(x*2+z)+1.2*Math.cos(z*4));
  let corrected=0, clear=0;
  for (let i=0;i<96;i++) {
    const camera=new PerspectiveCamera(52+i%45,i%2 ? 1.75 : .46,.3,1600);
    const x=-2.2+i*.09, z=-1.8+1.9*Math.sin(i*.27);
    camera.position.set(x,height(x,z)+.2,z);
    camera.rotation.set(-1.28*Math.cos(.18*i),.27*i,.12,"YXZ");
    const gap=measuredGap(camera,height);
    const dy=nearPlaneLift(camera,height);
    assert.ok(dy>=0 && gap+dy>=.035-1e-6);
    if (gap>.16) { assert.equal(dy,0); clear++; }
    if (gap<0) { assert.ok(gap+dy<.14); corrected++; }
  }
  assert.ok(clear>10 && corrected>10);
});
