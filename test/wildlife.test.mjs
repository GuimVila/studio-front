import test from "node:test";
import assert from "node:assert/strict";
import { advanceGait, hoofPath, solveLeg, strideFor } from "../app/lib/game/gait.ts";
import { restoreCompanions, specialty } from "../app/lib/game/companions.ts";

test("the hoof stays planted while the body advances, then clears the ground", () => {
  for (const speed of [1.2, 4, 7.6, 8.6, 11.6, 13.8]) {
    const {duty,length,running}=strideFor(speed,1.1);
    const step = t=>hoofPath(t,duty,length,1.1,running);
    for(let i=0;i<20;i++){
      const phase=duty*i/20;
      assert.ok(Math.abs(phase*length+step(phase).forward-step(0).forward)<1e-8);
      assert.equal(step(phase).lift,0);
    }
    assert.ok(step((1+duty)/2).lift>.1);
  }
});
test("elbows and hocks bend in opposite directions and reach the sole target", () => {
  const links=[.22,.2,.1];
  for(const rear of [true,false])for(const forward of [-.16,0,.18]){
    const p=solveLeg(links,.46,forward,rear,0);
    const angles=[p.top,p.top+p.knee,p.top+p.knee+p.ankle];
    assert.ok(rear?p.knee>0:p.knee<0);
    assert.ok(Math.abs(angles[2]+p.foot)<1e-8);
    assert.ok(Math.abs(links.reduce((a,l,i)=>a+l*Math.cos(angles[i]),p.drop)-.46)<1e-8);
    assert.ok(Math.abs(links.reduce((a,l,i)=>a-l*Math.sin(angles[i]),0)-forward)<1e-8);
  }
});
test("a stationary mount never cycles, jumps tuck the feet and landing absorbs the impact",()=>{
  const move=advanceGait();
  move(0,0,0,1,false);
  const a=move(.1,.6,0,1,false);
  assert.ok(a.phase>0);
  assert.equal(move(.2,.6,0,1,false).phase,a.phase);
  assert.equal(move(.3,1.5,0,1,true).phase,a.phase);
  assert.equal(move(.4,2,0,1,false).impact,1);
  assert.ok(move(.5,2,0,1,false).impact<.3);
});
test("companion selection survives rest and reload without duplicating penned animals",()=>{
  const herd=[{a:{species:"boar"},pet:true,pen:"garden"},{a:{species:"roeDeer"}},{a:{species:"boar"}}];
  const saved=["boar","roeDeer","boar","bad-data","__proto__"];
  assert.equal(restoreCompanions(herd,saved,-1).active,null);
  assert.equal(restoreCompanions(herd,saved,undefined).active,herd[1]);
  const {members,active}=restoreCompanions(herd,saved,2);
  assert.deepEqual(members,herd);
  assert.equal(active,herd[2]);
  assert.ok(specialty(active.a.species).finds.includes("mushroom"));
  assert.equal(specialty("unknown"),undefined);
  const firstFree = restoreCompanions(herd, saved, 0);
  assert.equal(firstFree.active, herd[2]);
  assert.deepEqual(firstFree.members, [herd[2], herd[1], herd[0]]);
});
