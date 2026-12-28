import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";

export const rim={x:-530,z:240,y:51.08};
export const rimClearing=(x:number,z:number)=>Math.abs(x-rim.x)<5.2 && Math.abs(z-rim.z)<2.86;
export function terrace(x:number,z:number,h:number) {
  // The rock lip shares the terrain vertices and collision mesh. It cannot
  // detach when a far tile takes over, or lift a swimmer at the foot.
  if(Math.abs(x-rim.x)>6 || Math.abs(z-rim.z)>4) return h;
  const t=Math.max(0,Math.abs(x-rim.x)-4,Math.abs(z-rim.z)-2)*.5;
  return THREE.MathUtils.lerp(rim.y,h,t*t*(3-2*t));
}

// Two sets of lightly twisted, hammered vanes turn against each other.
// Wind through the gaps grows stronger at the end of the walk.
export function rimWind(x:number,z:number,y:number,t:number) {
  if(Math.abs(x-rim.x)>26 || Math.abs(z-rim.z)>26 || Math.abs(y-rim.y)>5) return 0;
  const d=Math.hypot(x-rim.x-.35,z-rim.z-1.6);
  const close=1-THREE.MathUtils.smoothstep(d,1.3,17);
  return close*(.66+.23*Math.sin(t*1.52)+.1*Math.sin(t*.51));
}

function rotor(n:number,r:number,side:number) {
  const pos:number[]=[],colors:number[]=[],ids:number[]=[];
  const root=new THREE.Group(),paint=new THREE.Color();
  // Curled sheets with a central crease, verdigris in the folds, burnished edges.
  for(let i=0;i<n;i++){
    const start=pos.length/3, a=2*Math.PI*i/n;
    for(let j=0;j<=16;j++){
      const u=j/16,rad=.23+(r-.23)*u;
      const chord=rad/n*2.7*(.12+Math.sin(Math.PI*u)**.67);
      const bend=a+side*(.66*u+.08*Math.sin(u*6.28));
      for(let k=0;k<=6;k++){
        const f=(k-3)/3, across=chord*f;
        const t=side*(.095*(1-f*f)+.087*f+.085*Math.sin(Math.PI*u));
        pos.push(rad*Math.cos(bend)-across*Math.sin(bend),
          rad*Math.sin(bend)+across*Math.cos(bend),t);
        paint.setHex(k===6 || k===0 || j===16 || k===3 ? 0xf3bd6c :
          side<0 ? (k<3 ? 0x38766b : 0x62a394) : (k<3 ? 0x9d522d : 0xce8043));
        paint.multiplyScalar(.84+.16*Math.cos(j*.41+i)+.09*(k%2));
        colors.push(paint.r,paint.g,paint.b);
        if(k && j) {
          const b=start+7*j+k;
          ids.push(b-8,b-7,b,b-8,b,b-1);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(ids);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    vertexColors:true,metalness:.57,roughness:.36,side:THREE.DoubleSide,
    emissive:side>0 ? 0x381408 : 0x061614,emissiveIntensity:.28,
  }));
  mesh.receiveShadow=true;
  root.add(mesh);
  return root;
}

export function windTerrace() {
  const root=new THREE.Group(),solids:Solid[]=[];
  root.position.set(rim.x,rim.y,rim.z);
  root.name="Mirador del salt";
  type Parts=THREE.BufferGeometry[];
  const wood:Parts=[],stone:Parts=[],metal:Parts=[],rimMetal:Parts=[];
  const V=THREE.Vector3,Y=new V(0,1,0);
  const bar=(parts:Parts,p:THREE.Vector3,q:THREE.Vector3,r:number,end=r,facets=10)=>{
    const g=new THREE.CylinderGeometry(end,r,p.distanceTo(q),facets);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y,q.clone().sub(p).normalize()));
    parts.push(g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2));
  };
  const emit=(parts:Parts,kind:string,color:number,metalness:number)=>{
    const geo=mergeGeometries(parts);
    const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,metalness,roughness:metalness ? .37 : .85}));
    m.castShadow=m.receiveShadow=true;
    if(kind)m.userData.kind=kind;
    root.add(m);
  };
  // Short cleft-chestnut rails, housed in individual granite feet. Leave
  // the entrance at the rear open and the view in front below eye level.
  const posts=[[-2.65,-1.84],[-.65,-1.84],[1.35,-1.84],[3.52,-1.84],[3.52,0],
    [3.52,1.84],[1.35,1.84],[-.65,1.84],[-2.65,1.84]] as const;
  for(let i=0;i<posts.length;i++){
    const [x,z]=posts[i]!;
    stone.push(new THREE.BoxGeometry(.37,.31,.37).translate(x,.08,z));
    bar(wood,new V(x,.15,z),new V(x,1.07,z),.094,.079);
    for(const y of [.23,.93]) bar(metal,new V(x,y,z),new V(x,y+.045,z),.101);
    bar(metal,new V(x,1.065,z),new V(x,1.11,z),.094,.028);
    const next=posts[i+1];
    if(!next)break;
    const [u,v]=next;
    for(const h of [.48,.91])bar(wood,new V(x,h,z),new V(u,h,v),.069,.061);
    for(let j=0;j<=6;j++){
      const t=j/6;
      solids.push([rim.x+x*(1-t)+u*t,rim.z+z*(1-t)+v*t,.095,1.02]);
    }
  }
  // Compass inlaid in the rock, pointing to geographic north (-Z).
  for(let j=0;j<16;j++){
    const angle=Math.PI*j/8, r=j%4===0 ? 1.16 : j%2===0 ? .8 : .53;
    const triangle=new THREE.ConeGeometry(.078,r,4);
    triangle.translate(0,r/2,0).scale(1,1,.21).rotateX(-Math.PI/2).rotateY(angle).translate(-1.35,.025,0);
    rimMetal.push(triangle);
  }
  for(const r of [.34,.93,1.23,1.27]){
    rimMetal.push(new THREE.TorusGeometry(r,.018,6,56).rotateX(-Math.PI/2).translate(-1.35,.026,0));
  }
  // Bronze wind instrument bolted to a socket in the southern parapet.
  const pivot=new V(.35,2.88,1.74),a=-Math.PI*.61;
  const axle=new V(Math.sin(a),0,Math.cos(a));
  for (const sign of [-1,1]){
    const p=new V(.35+sign*.46,.14,1.74);
    bar(metal,p,pivot,.06,.035);
    bar(rimMetal,p.clone().setY(.01),p.clone().setY(.25),.118,.085);
  }
  bar(metal,pivot.clone().addScaledVector(axle,-.37),pivot.clone().addScaledVector(axle,.37),.138,.154,20);
  for(const sign of [-1,1]){
    const p=pivot.clone().addScaledVector(axle,.31*sign);
    rimMetal.push(new THREE.SphereGeometry(.245,20,12).scale(1,1,.51).rotateY(a).translate(p.x,p.y,p.z));
  }
  const ring=new THREE.TorusGeometry(1.69,.035,8,72).rotateY(a).translate(pivot.x,pivot.y,pivot.z);
  rimMetal.push(ring);
  const bearing=new THREE.Group();
  bearing.position.copy(pivot);bearing.rotation.y=a;
  const front=rotor(11,1.19,1),back=rotor(17,1.58,-1);
  front.position.z=.2;back.position.z=-.2;
  bearing.add(front,back);root.add(bearing);
  emit(wood,"wood",0x815e3c,0);
  emit(stone,"ashlar",0x94897c,0);
  emit(metal,"",0x423e37,.58);
  emit(rimMetal,"",0xd29951,.59);
  let speed=.2;
  function update(t:number,dt:number,player:{x:number;y:number;z:number}){
    if(Math.abs(player.x-rim.x)>230 || Math.abs(player.z-rim.z)>230) return;
    const wind=rimWind(player.x,player.z,player.y,t);
    speed+=(.24+.12*Math.sin(t*.43)+1.08*wind-speed)*(1-Math.exp(-dt*1.82));
    front.rotation.z+=speed*dt;
    back.rotation.z-=speed*.57*dt;
  }
  return {root,solids,update};
}
