import * as THREE from "three";
import type { Solid } from "./world3d";

// The last bend in the track out of Edició runs along the main joint.
// Local v follows the path, u cuts across it. Everything is built in metres.
const x=464.88,z=347,yaw=.385,c=Math.cos(yaw),s=Math.sin(yaw);
export const fracture={
  x,z,yaw,
  point:(u:number,v:number):[number,number]=>[x+c*u+s*v,z+c*v-s*u],
  side:(px:number,pz:number)=>c*(px-x)-s*(pz-z),
  along:(px:number,pz:number)=>s*(px-x)+c*(pz-z),
};
type Ground=(x:number,z:number)=>number;

export function makeTors(ground: Ground) {
  const root=new THREE.Group(), solids:Solid[]=[];
  const level=ground(x,z);
  root.name="Esquei";
  root.position.set(x,level,z);
  root.rotation.y=yaw;
  const floor=(u:number,v:number)=>ground(...fracture.point(u,v))-level;
  let seed=3395;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const position:number[]=[], colour:number[]=[], index:number[]=[];
  const blockTone=new THREE.Color();
  // Weathering follows a single grain through the entire rock. Keep the
  // seams between blocks dark. Upper surfaces pick up lichen and light.
  function block(u:number,v:number,bottom:number,top:number,w:number,d:number,
                 angle:number,lean:number,round:number,tint:number,buried=false) {
    const n=w>3 ? 21 : w>1 ? 12 : 7, first=position.length/3, a=Math.cos(angle), b=Math.sin(angle);
    const thick=top-bottom, bevel=Math.min(thick*.29,w*.24,d*.31);
    const curl=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),round+.12);
    const leanU=(random()-.58)*.76,leanV=(random()-.5)*.49;
    const shear=(random()-.5)*.42, breakAt=random()*.48+.26;
    const uneven=Math.min(.91,thick*.19);
    const sides=Array.from({length:n},(_,i)=>{
      const theta=(i+random()*.42)*Math.PI*2/n;
      return [curl(Math.cos(theta))*(.84+.27*random()),curl(Math.sin(theta))*(.85+.26*random())] as const;
    });
    const layers=w<1 ? [0,thick*.56,thick] : [0,bevel*.21,bevel,thick*.48,thick-bevel,thick-.19*bevel,thick];
    const trim=w<1 ? [.92,0,1.21] : [.94,.39,.04,0,.08,.51,1.39];
    const slope=lean+(random()-.5)*.11;
    blockTone.setHex(random()>.34 ? 0xc9dcf9 : 0xc3cbc9).multiplyScalar(tint*(.94+.23*random()));
    for(let j=0;j<layers.length;j++) {
      const t=layers[j]!, edge=trim[j]!*bevel;
      for(let i=0;i<n;i++) {
        const [sx,sz]=sides[i]!;
        const norm=t/thick, tip=norm-.39;
        const split=Math.max(0,norm-breakAt);
        const r=sx*(w-edge)*(.95+.092*random()-split*.48), q=sz*(d-edge)*(.94+.12*random()-.2*tip);
        const px=u+a*r+b*q, pz=v+a*q-b*r;
        const joint=px*.78+pz*1.41;
        const py=bottom+t+slope*r+shear*q+uneven*(.34*Math.sin(joint)+.22*Math.sin(px*3.4+pz)
          +.37*Math.sin(.66*px+.53*pz)+.12*Math.cos(5*joint));
        const cut=.12*Math.sin(py*1.65+px+Math.sin(pz*1.2))+.075*Math.sin(py*4+joint);
        const drift=thick*tip;
        position.push(px+leanU*drift+cut*sx,py,pz+leanV*drift+cut*sz);
        const shade=[.37,.64,1,.96,1.18,1.29,1.14][w<1 ? j*3 : j]!*(.81+.42*random());
        const moss=(j>=5 || py<1.1) && Math.sin(px*.61+pz*1.4)+.44*Math.cos(py*2.7+px)>.5;
        colour.push(blockTone.r*shade*(moss?.63:1),blockTone.g*shade*(moss?.84:1),blockTone.b*shade*(moss?.42:1));
        if(j) {
          const k=first+j*n+i, l=first+j*n+(i+1)%n;
          index.push(k-n,k,l,l,l-n,k-n);
        }
      }
    }
    const last=first+(layers.length-1)*n;
    for(let i=2;i<n;i++) {
      if(!buried) index.push(first,first+i-1,first+i);
      index.push(last,last+i,last+i-1);
    }
  }
  // Cover long, irregular footprints with several small circles. A single
  // oversized collider would also block the walkable cleft beside the tor.
  function base(u:number,v:number,top:number,w:number,d:number,a=0,tilt=-.16) {
    const py=floor(u,v);
    block(u,v,py-1.6-w*Math.abs(tilt),top,w,d,a,tilt,.45,.91,true);
    const r=Math.min(w,d,3.04)*.98;
    const nu=w<=1.075*r ? 0 : Math.ceil((w-r)/r), nv=d<=1.075*r ? 0 : Math.ceil((d-r)/r);
    for(let i=0;i<=nu;i++) for(let j=0;j<=nv;j++) {
      const dx=nu ? (w-r)*(2*i/nu-1) : 0,dz=nv ? (d-r)*(2*j/nv-1) : 0;
      const q=fracture.point(u+dx*Math.cos(a)+dz*Math.sin(a),v+dz*Math.cos(a)-dx*Math.sin(a));
      solids.push([...q,r,Math.max(.22,top+level-ground(...q)+tilt*dx)]);
    }
  }
  // Two leaning buttresses. A wedge of fallen granite bridges the joint,
  // narrower at the back. A separate slit of sky is visible above it.
  base(-10.2,0,9.3,5.9,5.4,.12,.19);
  base(-14.6,4.7,13,4.6,4.8,-.19,.25);
  block(-9.8,-.4,8.2,15.2,6.1,5.5,.04,.16,.41,1);
  block(-12.2,1.6,13.2,24.3,5.3,5.6,-.1,.19,.52,.94);
  block(-12.8,1.1,23.2,27.3,4.1,4.6,.03,.13,.56,1.03);
  base(10.2,1,7.9,5.2,6.6,-.07,-.21);
  block(10.3,1,6.4,13.5,5.7,5.9,-.08,-.24,.44,.89);
  block(12.5,.8,11.1,19.1,5.9,4.6,-.09,-.25,.42,.99);
  block(-.2,.7,10.2,15.5,8.9,4.6,.14,-.26,.39,1.04);
  block(-6.3,-1.7,8.1,13.3,3,3,.4,.32,.54,1);
  block(6.7,1.5,6.1,10.7,3.8,4,.34,-.53,.55,1.1);
  block(-4.4,1.9,15.9,20.8,5.5,3.2,.19,-.29,.49,1);
  // A parallel split ridge descends toward the plain on either side.
  base(-19.1,-3,17.1,4.6,6,.47,.42);
  block(-18.3,-4.2,15.7,20.1,4.1,4.8,.14,.27,.68,.95);
  base(-10.1,-7.2,5.7,5,4.3,.24,.14);
  base(-14.5,-8.1,9.8,3.9,4.1,.24,.35);
  base(-24,-.3,9,5.3,8.1,.33,.31);
  base(-31.5,-1,5.7,5,6.5,.21,.2);
  base(19.2,1.4,11.2,6,6,-.24,.18);
  base(15.3,-5,6.6,4.9,4.6,-.18,.21);
  base(22.7,-8.8,4.2,6,5.6,-.23,-.16);
  base(20.3,8.7,6,7.2,4.6,-.19,-.22);
  base(-12.7,8.3,6.4,6.5,5.6,.2,.34);
  base(26,3.2,7.7,5.2,6.2,-.37,-.31);
  // An isolated rocking stone and a low skirt of eroded corestones.
  base(34,-17.5,4.8,4,5.1,-.38);
  block(34.1,-17.1,3.7,9.4,3.3,3.8,.2,-.13,.77,.94);
  block(34.4,-16.9,8.6,16.3,6.2,4.8,-.24,-.24,.87,1.02);
  for(const [u,v,w,h] of [
    [-30,-10,3.8,2],[-20,-13,2.1,3],[-13,-14.5,1.8,2.1],[-6.3,-12,1,1.2],
    [-7.4,6.8,2,2.1],[-18,14,3,2],[-10,16,2,1.9],[8,8,1.8,2.6],[11.3,-9,2,2.3],
    [6,-5,1,1.1],[21,14,3.8,4],[32,-9,2.3,3.9],[37,-22,2.2,2],[31,-21,2.1,2.7],
  ] as const) base(u,v,floor(u,v)+h,w,w*.91,random()*2);
  // Exfoliation sheets branch off the face at different depths. The
  // open middle of the cleft and the road in front remain unobstructed.
  for(const [u,v,w,h] of [
    [-16,-8,3,14],[-9,-5,2.4,11],[11,-4,4,10],[14,6,3,14],
    [23,5,4,8],[-15,7,3.1,13],[-9,7,2.4,7],[-24,4,3.5,10],
  ] as const){
    const layers=4+Math.floor(random()*4);
    for(let i=0;i<layers;i++){
      const side=Math.sign(u);
      const baseLevel=i*h/layers;
      const offset=side*(random()-.38)*w;
      block(u+offset,v+Math.sign(v)*random()*1.37,baseLevel-1,baseLevel+h/layers+.51,
            (.49+random()*.64)*w,1.6+random(),random()*.32,-side*(.14+.41*random()),.71,.76+random()*.29);
    }
  }
  for(const [u,v,w] of [[-13,-11,6],[-7,-6,3],[16,-9,6],[9,9,4],[-11,14,7],[32,-21,6],[-26,8,8]] as const) {
    for(let i=0;i<16;i++){
      const du=u+w*(2*random()-1),dv=v+random()*w*Math.sign(v);
      const r=.08+.72*random()**3;
      if(Math.abs(du)<5) continue;
      const level=floor(du,dv);
      block(du,dv,level-r*.91,level+r*(.52+.72*random()),r,r*.83,random()*2,.28,.66,1,true);
      if(r>.43) solids.push([...fracture.point(du,dv),r*.88,r]);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colour,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const rock=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({roughness:.94,vertexColors:true}));
  rock.userData.kind="outcrop";
  rock.castShadow=rock.receiveShadow=true;
  root.add(rock);
  return {root,solids};
}
