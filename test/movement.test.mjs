import test from "node:test";
import assert from "node:assert/strict";
import { rollingSlope, losesSupport, makeJump, takeOff, stamina, chooseMeal, serving, restoreMeter } from "../app/lib/game/movement.ts";

test("one press takes off once, regardless of frame rate, and the next press can spin", () => {
  for (const rate of [15, 30, 60, 120]) {
    const jump = makeJump(),
      actor = { grounded: true, vy: 0 };
    assert.equal(jump.step(1 / rate, true, actor.grounded, true, true), "launch");
    takeOff(actor);
    assert.equal(actor.grounded, false);
    assert.ok(actor.vy > 8);
    assert.equal(jump.step(1 / rate, false, actor.grounded, true, true), null);
    assert.equal(jump.step(1 / rate, true, actor.grounded, true, true), "spin");
    assert.equal(jump.step(1 / rate, true, actor.grounded, true, false), null);
    assert.equal(jump.step(1 / rate, false, true, true, true), "launch");
    assert.equal(jump.step(1 / rate, false, true, true, true), null);
  }
});
test("grace jumping and clearing buffered input when movement is blocked", () => {
  const jump = makeJump();
  jump.step(0.01, false, true, true, true);
  assert.equal(jump.step(0.03, true, false, true, true), "launch");
  assert.equal(jump.step(0.03, true, false, false, true), null);
  assert.equal(jump.step(0.03, false, true, true, true), null);
});
test("walking costs nothing, sprinting is independent of frame rate and rest has a ceiling", () => {
  for (const fps of [20, 30, 60, 120]) {
    let e = 100;
    for (let i = 0; i < 60 * fps; i++) e = stamina(e, 1 / fps, true, false, false, false);
    assert.equal(e, 100);
    for (let i = 0; i < 60 * fps; i++) e = stamina(e, 1 / fps, true, true, false, false);
    assert.ok(Math.abs(e - 88.6) < 1e-8);
    assert.equal(stamina(e, 5, false, false, false, false), e);
  }
  assert.equal(stamina(0, 100, false, false, false, false), 75);
  assert.equal(stamina(0, 1, true, true, true, true), 0);
});
test("meals restore missing points and small portions are used first on ties", () => {
  const pack = { strawberry: 1, grilledTrout: 1 };
  assert.equal(chooseMeal(pack, 100, 100), null);
  assert.equal(chooseMeal(pack, 99.68, 100), null);
  assert.equal(chooseMeal(pack, 99.68, 99), "strawberry");
  assert.equal(chooseMeal(pack, 98, 99), "strawberry");
  assert.equal(chooseMeal(pack, 100, 41), "grilledTrout");
  assert.deepEqual(serving("grilledTrout", 84, 90), { energy: 16, health: 10 });
  assert.deepEqual(serving("grilledTrout", 15, 50), { energy: 22, health: 12 });
});
test("old saves get full health and retain valid stamina", () => {
  assert.equal(restoreMeter(undefined), 100);
  assert.equal(restoreMeter(0), 0);
  assert.equal(restoreMeter(61.36), 61.36);
  assert.equal(restoreMeter(-6), 0);
  assert.equal(restoreMeter(110), 100);
});

test("spin adds height without adding horizontal motion or charging for the ascent", async () => {
  const { spinSpeed, landingDamage } = await import("../app/lib/game/movement.ts");
  for (const hz of [15,30,60,120,240]) for (const delay of [1, .12*hz, .28*hz, .42*hz]) {
    const dt=1/hz;
    let y=0, vy=9.2, peak=0;
    for (let frame=0; frame<2*hz; frame++) {
      if (frame===Math.round(delay)) vy=spinSpeed(vy);
      y+=(vy-16*dt)*dt;
      vy-=32*dt;
      peak=Math.max(peak,y);
      if (y<=0) break;
    }
    assert.ok(peak>1.45 && peak<2.9);
    assert.equal(landingDamage(vy,0),0);
    assert.equal(landingDamage(vy,1.2),0);
  }
  assert.equal(landingDamage(-30,-1),0);
  assert.equal(landingDamage(-31,9),landingDamage(-24));
  assert.ok(landingDamage(-25,9)>0);
});

test("walk, sprint and release have bounded acceleration across input sources", async () => {
  const { pace,wantsRun,RUN_SPEED,WALK_SPEED } = await import("../app/lib/game/movement.ts");
  assert.ok(RUN_SPEED>2*WALK_SPEED);
  for (const key of [0,1,2,3]) {
    const request = [0,1,2,3].map(i=>i===key);
    assert.ok(wantsRun(...request,100));
    assert.ok(!wantsRun(...request,10));
  }
  assert.ok(!wantsRun(false,false,false,false,100));
  for (const hz of [15,30,60,120]) {
    let v=WALK_SPEED;
    for (const target of [RUN_SPEED,WALK_SPEED]) {
      for (let i=0;i<hz;i++){
        const next=pace(v,target,1/hz);
        assert.ok(Math.abs(next-v)<=19/hz+1e-8 && next>=WALK_SPEED && next<=RUN_SPEED);
        v=next;
      }
      assert.equal(v,target);
    }
  }
});

test("reversing on foot retains the input line as the character turns", async () => {
  const {steerStep,turnTowards}=await import("../app/lib/game/movement.ts");
  for (const rate of [15,30,60,90,120,240]) {
    const dt=1/rate, v={x:0,z:0};
    for(const angle of [1.252,0,Math.PI*.25,-2.14]){
      const dx=Math.sin(angle),dz=Math.cos(angle);
      let x=0,z=0,yaw=0;
      for(let leg=0;leg<8;leg++) {
        const sign=leg%2?1:-1;
        for(let i=0;i<rate*2;i++){
          yaw=turnTowards(yaw,sign*dx,sign*dz,dt);
          steerStep(v,sign*dx,sign*dz,dt);
          x+=v.x*6.5*dt;z+=v.z*6.5*dt;
          assert.ok(Math.abs(x*dz-z*dx)<1e-8);
          assert.ok(Math.hypot(v.x,v.z)<=1.00001);
        }
        assert.ok(sign*(Math.sin(yaw)*dx+Math.cos(yaw)*dz)>.999);
      }
      for(let i=0;i<rate;i++){
        steerStep(v,0,0,dt);
        x+=v.x*6.5*dt;z+=v.z*6.5*dt;
      }
      assert.equal(Math.hypot(v.x,v.z),0);
      assert.ok(Math.hypot(x,z)<.28);
    }
    steerStep(v,1,1,dt,true);
    assert.ok(Math.abs(Math.hypot(v.x,v.z)-1)<1e-8);
  }
});

test("a drop detaches even at 240 Hz, walkable diagonals and uphill steps keep contact",()=>{
  for(const fps of [15,30,60,120,240]){
    for (const speed of [.1,6.5,12,17]) {
      const d=speed/fps;
      assert.equal(losesSupport(d*1.12,.8*d,-.6*d),false);
      assert.equal(losesSupport(d*1.25,.8*d,-.6*d),true);
      assert.equal(losesSupport(-5*d,0,d),false);
    }
  }
});

test("the downhill hint stays off at a cliff or after a short dip",()=>{
  assert.equal(rollingSlope(0,0,0,(_,z)=>-.6*z),true);
  assert.equal(rollingSlope(0,0,0,(_,z)=>z>7 ? -30 : -.6*z),false);
  assert.equal(rollingSlope(0,0,0,(_,z)=>-Math.min(3,z)*.6),false);
});

test("ten seconds on level ground stay within one paw of the same distance at 5–120 Hz", async () => {
  const { strideTime, steerStep, walkStep, WALK_SPEED, RUN_SPEED } = await import("../app/lib/game/movement.ts");
  for (const speed of [WALK_SPEED, RUN_SPEED]) {
    const distances = [5, 10, 15, 30, 60, 120].map(hz => {
      const v = { x: 0, z: 0 };
      let x = 0;
      for (let frame = 0; frame < 10 * hz; frame++) {
        const dt = strideTime(1 / hz, v.x > 0);
        steerStep(v, 1, 0, dt);
        const length = dt * v.x * speed;
        const steps = Math.ceil(dt * speed / .32);
        for (let i=0; i<steps; i++) [x] = walkStep(x, 0, x + length / steps, 0, 0, () => 0);
      }
      return x;
    });
    console.log("10s", speed, distances.map(v=>v.toFixed(2)));
    assert.ok(Math.max(...distances) - Math.min(...distances) < .8);
    assert.ok(Math.min(...distances) > speed * 9.79);
  }
  assert.equal(strideTime(4, true), .066);
  assert.equal(strideTime(.18, false), .066);
});

test("a fast oblique roll skips once, a dive or a slow entry sinks into a swim", async () => {
  const { skimWater } = await import("../app/lib/game/movement.ts");
  assert.equal(skimWater(0,0,0), null);
  assert.equal(skimWater(5,3,-1), null);
  assert.equal(skimWater(8,0,-8), null);
  assert.equal(skimWater(21,0,-14), null);
  for (const speed of [7,10,14,24,90]) {
    const { vx,vy,vz } = skimWater(speed*.6,-speed*.8,-2);
    assert.ok(Math.abs(vx/vz+.75)<1e-6);
    assert.ok(Math.hypot(vx,vz)<=5.81);
    assert.ok(vy*vy/64 <= .48 && vy>3);
    assert.equal(skimWater(vx,vz,-vy), null);
  }
});
