import test from "node:test";
import assert from "node:assert/strict";
import { farmViews } from "../app/lib/game/farmViews.ts";

const level=()=>11;
const farm=farmViews([{zone:"fonaments",pos:[0,0]},{zone:"fonaments",pos:[80,0]},{zone:"edicio",pos:[40,0]}]);

test("at every farmhouse wall the eased camera stays outside even while turning",()=>{
  for (const [x,z] of [[0,6.05],[7.05,0],[0,-6.05],[-11.65,-2],[-8.8,3.05],[80,6.05]]) {
    let count=0;
    for(let i=0;i<360;i++) {
      const a=i*Math.PI/180;
      const eye={x:x+7.6*Math.sin(a),z:z+7.6*Math.cos(a),y:13};
      const close=farm.lens(eye,{x,z,y:11},level,false);
      const u=eye.x-(x>50 ? 80 : 0);
      assert.ok(Math.abs(u)>=6.8 || Math.abs(eye.z)>=5.8);
      assert.ok(Math.abs(u+8.8)>=2.6 || Math.abs(eye.z+1)>=3.8);
      if (close) {
        count++;
        assert.deepEqual(eye,{x,y:12.57,z});
      }
    }
    assert.ok(count>60 && count<210);
  }
});

test("a longer boom shortens before the stone trim and a high view can see over the roof",()=>{
  const player={x:1,y:11,z:11};
  const eye={x:1,y:13,z:-1};
  assert.equal(farm.lens(eye,player,level,false),false);
  assert.ok(Math.abs(eye.z-5.98)<.001);
  const high={x:1,y:35,z:-1};
  assert.equal(farm.lens(high,player,level,false),false);
  assert.deepEqual(high,{x:1,y:35,z:-1});
  const free={x:1,y:13,z:18};
  assert.equal(farm.lens(free,player,level,false),false);
  assert.deepEqual(free,{x:1,y:13,z:18});
});

test("save recovery moves only positions stranded inside solid farm buildings",()=>{
  for(const [x,z] of [[1,-2.7],[-8.8,-1],[83,-2]]) {
    const player={x,z,energy:37};
    farm.restore(player);
    assert.deepEqual(player,{x:x>50?80:0,z:7.1,energy:37});
  }
  for(const [x,z] of [[0,6.05],[-7,4.2],[40,0],[100,10]]) {
    const player={x,z};
    farm.restore(player);
    assert.deepEqual(player,{x,z});
  }
});
