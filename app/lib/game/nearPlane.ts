import { Vector3, type PerspectiveCamera } from "three";

type Ground = (x: number, z: number) => number;
const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();

// The rendered terrain uses two-metre cells split on x + z = 2k.
// Height along an edge of the near plane is linear between grid crossings.
function clearance(p: Vector3, q: Vector3, ground: Ground) {
  const dx = q.x-p.x, dy = q.y-p.y, dz = q.z-p.z;
  let gap = p.y-ground(p.x,p.z);
  for (let k=0; k<3; k++) {
    const start = k===0 ? p.x : k===1 ? p.z : p.x+p.z;
    const delta = k===0 ? dx : k===1 ? dz : dx+dz;
    if (Math.abs(delta)<1e-8) continue;
    const step = delta>0 ? 2 : -2;
    const first = step*(Math.floor(start/step)+1);
    for (let t=(first-start)/delta; t<1; t+=step/delta) {
      gap = Math.min(gap, p.y+t*dy-ground(p.x+t*dx,p.z+t*dz));
    }
  }
  return gap;
}

// A clear centre is insufficient on a steep slope. A corner through the
// ground exposes sky under the mountain. Lift just enough to clear the
// projected rectangle, retaining the normal near distance and depth precision.
export function nearPlaneLift(camera: PerspectiveCamera, ground: Ground) {
  const e = camera.projectionMatrix.elements;
  const n = camera.near, w = n/e[0], h = n/e[5];
  const q = camera.quaternion, eye = camera.position;
  a.set(-w,-h,-n).applyQuaternion(q).add(eye);
  b.set(w,-h,-n).applyQuaternion(q).add(eye);
  c.set(w,h,-n).applyQuaternion(q).add(eye);
  d.set(-w,h,-n).applyQuaternion(q).add(eye);
  let gap = Math.min(clearance(a,b,ground),clearance(b,c,ground),
    clearance(c,d,ground),clearance(d,a,ground));
  // An interior peak may miss all four edges. Test grid vertices in
  // the footprint using the two projected sides as a basis.
  const ux=b.x-a.x, uz=b.z-a.z, vx=d.x-a.x, vz=d.z-a.z;
  const det=ux*vz-uz*vx;
  if (Math.abs(det)>1e-9) {
    const maxX=Math.max(a.x,b.x,c.x,d.x), maxZ=Math.max(a.z,b.z,c.z,d.z);
    const minZ=2*Math.ceil(Math.min(a.z,b.z,c.z,d.z)/2);
    for (let x=2*Math.ceil(Math.min(a.x,b.x,c.x,d.x)/2);x<maxX;x+=2) {
      for (let z=minZ;z<maxZ;z+=2) {
        const u=((x-a.x)*vz-(z-a.z)*vx)/det;
        const v=((z-a.z)*ux-(x-a.x)*uz)/det;
        if (u>0 && u<1 && v>0 && v<1)
          gap=Math.min(gap,a.y+u*(b.y-a.y)+v*(d.y-a.y)-ground(x,z));
      }
    }
  }
  return Math.max(0,.035-gap);
}
