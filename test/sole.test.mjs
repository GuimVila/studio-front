import test from "node:test";
import assert from "node:assert/strict";
import { Euler, Vector3, SphereGeometry } from "three";
import { footRadius, footLength, footHeight, soleHeight } from "../app/lib/game/sole.ts";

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
