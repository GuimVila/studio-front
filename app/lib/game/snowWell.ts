import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";

// A filled snow store in a clearing. Local +v faces the last bend of
// the trail. The capstones, packed snow and deck share one walking level.
const X=488, Z=-357, Y=52.37, top=.72;
const yaw=Math.atan2(-12,-5), c=Math.cos(yaw), s=Math.sin(yaw);
const point=(u:number,v:number):[number,number] => [X+c*u+s*v,Z-s*u+c*v];
const d2=(x:number,z:number)=>(x-X)**2+(z-Z)**2;
export const snowWell = {
  x:X,z:Z,y:Y,point,
  ground(x:number,z:number,h:number) {
    return THREE.MathUtils.lerp(Y,h,THREE.MathUtils.smoothstep(d2(x,z),8**2,12**2));
  },
  clear(x:number,z:number) { return d2(x,z)<6.2**2; },
  floor(x:number,z:number) { return d2(x,z)<5.22**2 ? Y+top : -Infinity; },
  packed(x:number,z:number) {
    return d2(x,z)<3.86**2 && (x-X)*s+(z-Z)*c> -1.65;
  },
};

export function wellTree(x:number,z:number):[number,number] | undefined {
  if (d2(x,z)>9.7**2) return;
  const a=Math.atan2(x-X,z-Z), r=10.4+1.6*Math.sin(x*11+z*2);
  return [X+r*Math.sin(a),Z+r*Math.cos(a)];
}

const V=THREE.Vector3, tau=2*Math.PI;
type Stock=THREE.BufferGeometry[];
export function makeSnowWell(puff:THREE.Texture) {
  const root=new THREE.Group(), solids:Solid[]=[];
  root.position.set(X,Y,Z);
  root.rotation.y=yaw;
  root.name="Pou de neu";
  let seed=814;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const wood:Stock=[],stone:Stock=[],rope:Stock=[],iron:Stock=[],staves:Stock=[];
  const pole=(list:Stock,a:THREE.Vector3,b:THREE.Vector3,r:number,end=r) => {
    const dir=b.clone().sub(a), m=a.clone().lerp(b,.5);
    const geo=new THREE.CylinderGeometry(end,r,dir.length(),12);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize()));
    list.push(geo.translate(m.x,m.y,m.z));
  };
  function batch(list:Stock,tint:number,kind="",metalness=0) {
    const mesh=new THREE.Mesh(mergeGeometries(list),new THREE.MeshStandardMaterial({
      color:tint,vertexColors:list===stone,roughness:.89-metalness*.53,metalness,
    }));
    if(kind)mesh.userData.kind=kind;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    for(const g of list) g.dispose();
    return mesh;
  }
  // Individually tapered schist blocks, broken joints between courses
  // and a wider coping that the player can stand on.
  for(let j=0;j<5;j++) {
    const n=[45,38,44,37,29][j]!, cap=j===4;
    let a=j*1.6;
    for(let i=0;i<n;i++) {
      const b=j*1.6+tau*(i+1+(i===n-1 ? 0 : (rand()-.5)*.49))/n;
      const radius=(cap?5.07:4.94)+rand()*.12;
      const g=new THREE.BoxGeometry(),p=g.attributes.position!, colors:number[]=[];
      const hue=new THREE.Color([0x96857a,0xb6aaa0,0x768069,0x967f6d,0x938f86][Math.floor(rand()*5)]);
      const low=top+(j-5)*.20, high=low+.195;
      for(let k=0;k<p.count;k++) {
        const r=p.getZ(k)>0 ? radius + .046*Math.cos(tau*i/7+p.getY(k)) : 4.12;
        const t=p.getX(k)>0 ? b-.001 : a+.001;
        const y=p.getY(k)>0 ? high+(cap?0:.018*Math.sin(t*23)) : low-.013;
        p.setXYZ(k,Math.sin(t)*r,y,Math.cos(t)*r);
        const value=(cap?2.36:1.55+j*.25)*(p.getY(k)>low?.99:.67);
        colors.push(hue.r*value,hue.g*value,hue.b*value);
      }
      g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      g.computeVertexNormals(); stone.push(g); a=b;
    }
  }
  for(let i=0;i<42;i++) {
    const a=tau*i/42;
    solids.push([...point(4.65*Math.sin(a),4.65*Math.cos(a)),.52,top-.12]);
  }
  // Packed snow between the stones. Darken under the rim, keep the
  // walking surface planar so prints stay in contact.
  const ice=new THREE.RingGeometry(0,4.24,64,16).rotateX(-Math.PI/2);
  const p=ice.attributes.position!, uv=ice.attributes.uv!, colors:number[]=[];
  for(let i=0;i<p.count;i++){
    uv.setXY(i,p.getX(i)*.45,p.getZ(i)*.45);
    const d=Math.hypot(p.getX(i),p.getZ(i));
    const k=(.9+rand()*.1)*(1-.65*THREE.MathUtils.smoothstep(d,3.55,4.24));
    colors.push(.63*k,.83*k,.94*k);
  }
  ice.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const crust=new THREE.Mesh(ice,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72}));
  crust.receiveShadow=true;
  crust.userData.kind="packedSnow";
  crust.position.y=top;
  root.add(crust);
  for(let j=0;j<7;j++){
    const v=-1.98-j*.325;
    const length=2*Math.sqrt(4.32**2-v*v);
    wood.push(new THREE.BoxGeometry(length,.13,.31).translate(0,top-.04,v));
  }
  // Ragged straw between the snow and the coping, with loose ends
  // blowing inwards. Cluster it in the shelter of the hoist and planks.
  const straw:Stock=[];
  for(let i=0;i<530;i++) {
    const a=rand()*tau;
    if(Math.cos(a)<-.45 || (Math.sin(a)>.1 && Math.cos(a)>.42)) continue;
    const r=4.05-.29*rand()-.21*Math.sin(a*7);
    const g=new THREE.BoxGeometry(rand()*.24+.09,.009,.017);
    straw.push(g.rotateY(a+rand()*1.7-.85).rotateZ(rand()*.21).translate(r*Math.sin(a),top+.015+.06*rand(),r*Math.cos(a)));
  }
  // The cover has been rolled back over the rear edge.
  for(let k=0;k<3;k++){
    const x=(k-1)*1.78, z=-2.79+.15*Math.sin(k*2);
    for(let i=0;i<64;i++){
      const a=i/64*tau, r=.25+.065*rand();
      const y=top+.32+r*Math.cos(a), v=z+r*Math.sin(a);
      const g=new THREE.CylinderGeometry(.047,.036,1.71+rand()*.34,5);
      straw.push(g.rotateZ(Math.PI/2+.033*(rand()-.5)).rotateY(.052*(rand()-.5)).translate(x,y,v));
    }
    for(const dx of [-.61,.61]){
      rope.push(new THREE.TorusGeometry(.322,.029,5,21).rotateY(Math.PI/2).translate(x+dx,top+.32,z));
    }
    for (const dx of [-.44,.44]) solids.push([...point(x+dx,z),.39,1.28]);
  }
  batch(straw,0xc29854);
  // Two timber trestles with iron straps. The lifting block hangs
  // above the edge of the snow, leaving the central crossing free.
  for(const sign of [-1,1]){
    const x=sign*4.44;
    for(const side of [-1,1]){
      const foot=new V(x,.55,side*1.39), apex=new V(sign*4.09,6.42,0);
      pole(wood,foot,apex,.225,.148);
      solids.push([...point(x,side*1.39),.25]);
      for(const f of [.09,.92]) pole(iron,foot.clone().lerp(apex,f),foot.clone().lerp(apex,f+.025),.24-.08*f);
    }
    pole(wood,new V(x,1.63,-1.43),new V(x,1.63,1.43),.12);
    pole(wood,new V(sign*4.18,4.45,0),new V(sign*2.7,6.12,0),.125);
    solids.push([...point(x,0),.6]);
    for(let j=0;j<6;j++) {
      rope.push(new THREE.TorusGeometry(.36,.039,6,16).rotateY(Math.PI/2).translate(sign*4.09+.07*(j-3),6.1,0));
    }
  }
  pole(wood,new V(-5.1,6.1,0),new V(5.1,6.1,0),.245,.19);
  const u=-2.56;
  for(const x of [u-.1,u+.1]){
    pole(iron,new V(x,6.22,0),new V(x,5.51,0),.055);
    pole(rope,new V(x,5.51,0),new V(x,3.73,0),.034);
  }
  pole(iron,new V(u-.14,5.51,0),new V(u+.14,5.51,0),.22);
  pole(rope,new V(u,5.7,0),new V(-4.52,2.1,0),.037);
  pole(wood,new V(-5.03,2,0),new V(-3.85,2,0),.22);
  for(let j=0;j<12;j++) rope.push(new THREE.TorusGeometry(.239,.031,6,18).rotateY(Math.PI/2).translate(-4.77+j*.06,2,0));
  iron.push(new THREE.TorusGeometry(.74,.055,7,32).rotateY(Math.PI/2).translate(-5,2,0));
  for(let i=0;i<6;i++) pole(wood,new V(-5,2,0),new V(-5,2+.93*Math.sin(tau*i/6),.93*Math.cos(tau*i/6)),.05);
  // Bent iron handle and individual oak slats of the suspended bucket.
  const sling=new THREE.Group();
  sling.position.set(u,3.74,0);
  root.add(sling);
  for(let i=0;i<20;i++) {
    const a=tau*i/20;
    staves.push(new THREE.BoxGeometry(.158,.88,.055).translate(0,-.96,.52).rotateY(a));
  }
  staves.push(new THREE.CylinderGeometry(.51,.51,.06,20).translate(0,-1.38,0));
  sling.add(batch(staves,0x92633c,"movingWood"));
  const hoops:Stock=[new THREE.TorusGeometry(.54,.035,6,20,Math.PI).translate(0,-.54,0)];
  for(const y of [-.61,-1.28]) hoops.push(new THREE.CylinderGeometry(.56,.56,.089,20,1,true).translate(0,y,0));
  sling.add(batch(hoops,0x554338,"",.7));
  solids.push([...point(u,0),.53]);
  batch(stone,0xffffff,"outcrop");
  batch(wood,0x775338,"movingWood");
  batch(iron,0x493932,"",.65);
  batch(rope,0xb58a5b);
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:puff,color:0xff9a41,transparent:true,
    depthWrite:false,blending:THREE.AdditiveBlending}));
  glow.scale.set(2.6,2.6,1);
  glow.position.set(4.36,2.54,1.38);
  root.add(glow);
  const lamp=new THREE.Mesh(new THREE.CylinderGeometry(.16,.18,.41,8),
    new THREE.MeshStandardMaterial({color:0xffc270,emissive:0xff912e}));
  lamp.position.copy(glow.position);
  root.add(lamp);
  const cage:Stock=[];
  for(const y of [2.31,2.77]) pole(cage,new V(4.36,y-.044,1.38),new V(4.36,y+.044,1.38),.22);
  for(let i=0;i<4;i++) {
    const x=4.36+.17*Math.sin(i*Math.PI/2), z=1.38+.17*Math.cos(i*Math.PI/2);
    pole(cage,new V(x,2.3,z),new V(x,2.78,z),.014);
  }
  pole(cage,new V(4.32,2.78,.9),new V(4.36,2.78,1.49),.04);
  batch(cage,0x3e3027,"",.5);
  function update(t:number,x:number,z:number,night:number) {
    root.visible=d2(x,z)<220**2;
    if(!root.visible) return;
    sling.rotation.x=.061*Math.sin(t*2.6)*(.58+.4*Math.sin(.51*t));
    sling.rotation.z=.021*Math.cos(t*2.3);
    glow.material.opacity=.09+night*.61;
    lamp.material.emissiveIntensity=.33+night*2.4;
  }
  return {root,solids,update};
}
