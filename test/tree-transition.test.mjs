import test from "node:test";
import assert from "node:assert/strict";
import { MeshBasicMaterial, ShaderLib, Vector4 } from "three";
import { blendTree, followBand, treeQueryRadius, treeBand, TREE_GUARD } from "../app/lib/game/treeTransition.ts";

test("the entire crossfade survives movement between draws, including a full species batch", () => {
  for (const reach of [22,30,42,55,70]) {
    const radius=treeQueryRadius(reach);
    for(const limit of [15,32,55,Infinity]) {
      const {start,end,cardFrom}=treeBand(reach,limit);
      assert.ok(end>start && start>0);
      assert.equal(end+TREE_GUARD,Math.min(limit,radius));
      assert.ok(start-cardFrom>=TREE_GUARD);
      for(let d=0;d<100;d+=.125) {
        for(const shift of [-TREE_GUARD,0,TREE_GUARD]) {
          if(d+shift<end)assert.ok(d<Math.min(limit,radius));
          if(d+shift>start)assert.ok(d>cardFrom);
        }
      }
    }
  }
});

test("bark, foliage and the distant card share one complementary mask without modifying the source photo", () => {
  const band=new Vector4(3,5,45,75);
  for(const card of [false,true]) {
    const material=new MeshBasicMaterial();
    blendTree(material,band,card);
    const shader={...ShaderLib.basic,uniforms:{}};
    material.onBeforeCompile(shader,null);
    assert.equal(shader.uniforms.uTreeBand.value,band);
    assert.match(shader.vertexShader, /#ifdef USE_INSTANCING\s+vec2 rootDelta/);
    assert.ok(shader.fragmentShader.includes(card?"cut >= vTreeFar":"cut < vTreeFar"));
  }
});

test("moving into and out of a dense group does not pop the cutoff on reselection", () => {
  const u=new Vector4(0,0,0,0), follower=followBand(u);
  follower.select(treeBand(70,50));
  for (const limit of [47,44,47,50,53]) {
    const before=u.w, band=treeBand(70,limit);
    follower.select(band);
    assert.equal(u.w,before);
    for(let i=0;i<=30;i++) {
      const travel=i/10;
      follower.advance(travel,0,travel/TREE_GUARD);
      assert.ok(Math.sqrt(u.w)<=limit-travel+1e-6);
      assert.ok(Math.sqrt(u.z)>=band.cardFrom+travel);
    }
    assert.equal(u.w,band.end**2);
  }
});

test("adjacent trees stagger the start, keeping the near and far shaders exactly paired", () => {
  const sections=[false,true].map(card => {
    const m=new MeshBasicMaterial();
    blendTree(m,new Vector4(),card);
    const shader={uniforms:{},vertexShader:"#include <common>\nvoid main() {\n}",fragmentShader:""};
    m.onBeforeCompile(shader);
    return shader.vertexShader.match(/float stagger[\s\S]*?vTreeFar = smoothstep[^;]+;/)?.[0];
  });
  assert.ok(sections[0]?.includes("instanceMatrix[3].xz"));
  assert.equal(sections[0],sections[1]);
  assert.ok(treeBand(70).end - treeBand(70).start >= 12);
});
