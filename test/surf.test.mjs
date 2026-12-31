import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";

const loader = createJiti(import.meta.url, {alias: {"~": fileURLToPath(new URL("../app",import.meta.url))}});
const { nearestRiver, rideRiver, buildObstacle, startSkid, skidAlong, obstacleSite } = await loader.import("../app/lib/game/surf.ts");
// The channel now bends towards the Arbúcies mouth. Start on its straight approach.
const origin = nearestRiver(507,112,5);
const foam = new THREE.Texture();
const mats = { trunk: new THREE.MeshBasicMaterial(), rock: new THREE.MeshBasicMaterial() };
const site = obstacleSite(origin, 20);

function obstacle(kind, seed) {
  const rand = Math.random;
  try {
    Math.random = () => seed;
    const o = buildObstacle(kind, site.halfW, mats, foam);
    assert.equal(o.foam.map, foam);
    return { ...o, along: -20 };
  } finally { Math.random = rand; }
}

for (const kind of ["log","dam","rock"]) {
  test("surf: nose stops at the " + kind + " and both approaches leave a dry gap to the board", () => {
    for (const seed of [.05,.51,.95]) {
      for (const hz of [15,30,60,120]) {
        const o = obstacle(kind, seed);
        const s = {...origin, v:37, u:kind === "rock" ? (o.u0+o.u1)/2 : 0};
        const dt = 1/hz;
        let hits = 0, skid;
        for (let frame=0; frame<6*hz && o.along<6; frame++) {
          if (skid && skid.t < skid.duration) {
            const here = [s.i,s.t];
            skidAlong(s,skid,dt);
            assert.deepEqual([s.i,s.t],here);
            skid.t += dt;
          } else {
            // Deliberately steer back at the obstacle during the exit.
            assert.ok(rideRiver(s,dt,1,skid ? -skid.side : 0,[o],0));
            if (o.contact) {
              hits++;
              assert.ok(Math.abs(o.along+o.clearance)<1e-6);
              skid = startSkid(s,o);
              assert.equal(s.v,0);
              assert.ok(Math.abs(skid.target) <= o.halfW-.82);
            }
          }
          if (o.along > -o.clearance+.001 && o.along <= o.clearance) {
            assert.ok(s.u < o.u0-.55 || s.u > o.u1+.55);
          }
        }
        assert.equal(hits,1);
        assert.ok(o.along>=6);
      }
    }
  });
  test("surf: clearing the " + kind + " by jumping or steering preserves speed", () => {
    for (const seed of [.05,.95]) {
      for (const jump of [false,true]) {
        const o = obstacle(kind,seed);
        const s = {...origin,v:14,u:jump ? 0 : (o.u0+o.u1>0 ? o.u0-1 : o.u1+1)};
        for(let i=0;i<130;i++) {
          assert.ok(rideRiver(s,1/60,0,0,[o],jump ? 2.4 : 0));
          assert.ok(!o.contact);
        }
        assert.ok(o.along>4 && s.v>12);
        if (jump && kind !== "rock") assert.equal(o.lane,0);
      }
    }
  });
}

test("foam cannot bridge the dry tip at the southern confluence", async () => {
  const { riverCourses, waterSurfaceAt } = await loader.import("../app/lib/game/world3d.ts");
  const { createWake } = await import("../app/lib/game/surfWake.ts");
  const points = riverCourses()[10].points;
  const start = points.findLast(p => p.distanceTo(points.at(-1)) > 30);
  const s = nearestRiver(start.x,start.y,3);
  assert.equal(s.r,10);
  s.v = 18;
  const wake = createWake(foam, waterSurfaceAt);
  for (let frame=0;frame<220;frame++) {
    assert.ok(rideRiver(s,1/60,0,-1));
    wake.step(frame/60,s.x-s.fx*1.03,s.y,s.z-s.fz*1.03,s.fx,s.fz,s.v);
    if(frame < 165) continue;
    const geo=wake.mesh.geometry, idx=geo.index.array, pos=geo.attributes.position;
    assert.ok(geo.drawRange.count > 30);
    for(let i=0;i<geo.drawRange.count;i+=3) {
      const a=idx[i], b=idx[i+1], c=idx[i+2];
      const x=(pos.getX(a)+pos.getX(b)+pos.getX(c))/3;
      const z=(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3;
      const water=waterSurfaceAt(x,z);
      assert.notEqual(water,null,[frame,x,z].join(", "));
      const y=(pos.getY(a)+pos.getY(b)+pos.getY(c))/3;
      assert.ok(y>water && y<water+.02);
    }
  }
  assert.equal(s.r,4);
});

test("right and left move to the corresponding side of the downstream camera even through bends", () => {
  const centre={...origin, u:0, v:9};
  for(let i=0;i<120;i++) {
    const left={...centre},right={...centre};
    assert.ok(rideRiver(left,1/60,0,-1));
    assert.ok(rideRiver(right,1/60,0,1));
    assert.ok(rideRiver(centre,1/60,0,0));
    const across=s=>(s.x-centre.x)*-centre.fz+(s.z-centre.z)*centre.fx;
    assert.ok(across(left)<0 && across(right)>0);
  }
});
