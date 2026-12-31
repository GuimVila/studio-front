import test from "node:test";
import assert from "node:assert/strict";
import { Euler, Vector3, SphereGeometry, Group, Matrix4 } from "three";
import { ankleRig, ankleShape } from "../app/lib/game/ankles.ts";
import { footRadius, footLength, footHeight, soleHeight, pawContact } from "../app/lib/game/sole.ts";

test("the base of each paw clears the hillside without lifting the fur from the ground", () => {
  // Check real vertices with Three's XYZ rotation, then apply the parent scale.
  const sphere = new SphereGeometry(footRadius, 24, 16).scale(1,footHeight,footLength);
  const pts = sphere.attributes.position, v = new Vector3();
  for (const sy of [.68,.68*.72,.68*.78]) {
    for (const cross of [-1.12,-.36,0,.62,1.21]) {
      for (const slope of [-1.18,-.43,0,.84,1.2]) {
        for (const stride of [0,.28,-.38]) {
          const pitch = stride - Math.max(-.7,Math.min(.7,Math.atan(slope)));
          const roll = Math.max(-.7,Math.min(.7,Math.atan(cross)));
          const rotation = new Euler(pitch,0,roll);
          const center = soleHeight(cross,slope,pitch,roll,.68,sy);
          let min = Infinity;
          for (let i=0;i<pts.count;i++) {
            v.fromBufferAttribute(pts,i).applyEuler(rotation);
            min=Math.min(min,center+v.y*sy-.68*(cross*v.x+slope*v.z));
          }
          const gap = min/Math.hypot(cross,1,slope);
          assert.ok(gap>=.015 && gap<.029, JSON.stringify({cross,slope,sy,stride,gap}));
        }
      }
    }
  }
  sphere.dispose();
});

test("walking on low steps preserves the full stride with one support probe", () => {
  const root = {x: 5, y: 11, z: -7};
  for (const dh of [-.18, -.03, 0, .04, .18]) {
    const paw = {x:.36, z:.23};
    let probes = 0;
    const plant = pawContact(() => {probes++; return 11 + dh;}, () => -Infinity);
    const hit = plant(paw,root,1,0,.68);
    assert.deepEqual(paw,{x:.36,z:.23});
    assert.equal(hit.y,11+dh);
    assert.equal(probes,1);
  }
});

test("steep ground keeps the feet apart along the contour in both directions", () => {
  const root = {x:5, y:11, z:-7};
  for (const yaw of [0,.783,-2.16]) {
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    for (const slope of [-5,-1.7,-1,1,1.7,5]) {
      const terrain = (x,z) => 11 + slope * ((x-5)*sn + (z+7)*cs);
      const plant = pawContact(terrain, () => -Infinity);
      for (const x of [-.36,.36]) {
        const paw = {x,z:.49};
        const hit = plant(paw,root,cs,sn,.68);
        assert.ok(Math.abs(paw.x - x) < 1e-10);
        assert.ok(paw.z > 0 && paw.z < .49);
        assert.ok(Math.abs(hit.y-11)<.27 && (hit.y-11)*slope>0);
        assert.equal(hit.y,terrain(hit.x,hit.z));
        assert.equal(hit.deck,false);
      }
    }
  }
});

test("a different face cannot turn a descending stride into a raised foot", () => {
  const paw = {x:.36,z:.22};
  const root = {x:0,y:0,z:0};
  // The straight path slopes down. A folded surface rises on either side.
  const terrain = (x,z) => z < .001 ? -.64 : Math.abs(.22*x-.36*z) > .005 ? .05 : -3*x;
  const hit = pawContact(terrain, () => -Infinity)(paw,root,1,0,1);
  assert.ok(hit.y < -.18 && hit.y >= -.3);
  assert.equal(terrain(paw.x,paw.z),hit.y);
});

test("a thin step or a sudden drop cannot trap the toe beyond its reach", () => {
  const root = {x:5,y:10,z:12};
  for (const rise of [-.57,.81]) {
    let probes=0;
    const floor = x => { probes++; return x < 5.025 ? 10 : 10 + rise; };
    const plant = pawContact(() => 8, floor);
    const paw = {x:.37,z:.14};
    const hit = plant(paw,root,1,0,1);
    assert.ok(probes<=8);
    assert.equal(hit.deck,true);
    assert.equal(hit.y,10);
    assert.ok(hit.x < 5.025 && hit.x >= 5);
    assert.equal(5+paw.x,hit.x);
    assert.equal(12+paw.z,hit.z);
  }
});

test("the two ends of each ankle stay inside the moving body and paw without changing the sole", () => {
  const root = new Group(), rig = new Group(), body = new Group();
  const feet = [new Group(),new Group()], legs = [new Group(),new Group()];
  root.add(rig,...feet,...legs);
  rig.add(body);
  body.position.y=1.05;
  root.position.set(-590,10,329);
  const fit=ankleRig(rig,feet,legs);
  const geo=ankleShape(), points=geo.attributes.position;
  const point=new Vector3(), toBody=new Matrix4(), toFoot=new Matrix4();
  for (const yaw of [0,1.73,-2.62]) for (const crouch of [1,.72]) {
    root.rotation.y=yaw;
    root.scale.set(.68,.68*crouch,.68);
    for (const hop of [0,.5,1]) for (const side of [-1,1]) {
      rig.rotation.set(.26*hop,.12*side,.2*hop*side);
      rig.position.y=.285+.34*hop;
      rig.scale.set(1+.14*(1-hop),.84+.2*hop,1+.14*(1-hop));
      feet[0].position.set(-.36,-.62,.61);
      feet[1].position.set(.36,.43,-.15);
      for (const foot of feet) foot.rotation.set(.61,0,-.7*side);
      const before=feet.map(f=>f.position.clone());
      fit();
      root.updateMatrixWorld(true);
      for (const [i,leg] of legs.entries()) {
        assert.ok(leg.visible);
        assert.deepEqual(feet[i].position,before[i]);
        toBody.copy(body.matrixWorld).invert().multiply(leg.matrixWorld);
        toFoot.copy(feet[i].matrixWorld).invert().multiply(leg.matrixWorld);
        let heel=false, hip=false;
        for (let j=0;j<points.count;j++) {
          point.fromBufferAttribute(points,j).applyMatrix4(toBody);
          if (point.length() < .89) hip=true;
          point.fromBufferAttribute(points,j).applyMatrix4(toFoot);
          if (Math.hypot(point.x,point.y/footHeight,point.z/footLength) < footRadius-.01) heel=true;
        }
        assert.ok(heel && hip);
      }
    }
  }
  fit(false);
  assert.ok(legs.every(l=>!l.visible));
  feet[0].visible=false;
  fit();
  assert.ok(!legs[0].visible && legs[1].visible);
  geo.dispose();
});
