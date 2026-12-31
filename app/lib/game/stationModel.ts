import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";
import { vault, type Line } from "./railway";

export const railTop = .284;
const gate = vault.start;
const trackX = vault.centre;
type Stock = THREE.BufferGeometry[];

/** Static, local-space geometry. Each material costs one draw regardless of
 * the number of sleepers, brackets or rows of tiles. */
export function stationModel(line:Line) {
  const group = new THREE.Group();
  const solids:Solid[]=[];
  const iron:Stock=[],timber:Stock=[],roof:Stock=[],wall:Stock=[],trim:Stock=[],steel:Stock=[],gravel:Stock=[];
  const box=(list:Stock,x:number,y:number,z:number,w:number,h:number,d:number,roll=0)=>{
    list.push(new THREE.BoxGeometry(w,h,d).rotateZ(roll).translate(x,y,z));
  };
  const beam=(list:Stock,x:number,y:number,z:number,r:number,h:number)=>{
    list.push(new THREE.CylinderGeometry(r,r,h,10).translate(x,y,z));
  };
  const add=(u:number,v:number,r:number,h?:number)=>{
    solids.push([...line.point(u,v),r,h]);
  };
  // Platform with bullnose coping, stair treads and a recessed stone plinth.
  box(wall,-2.27,.13,0,2.83,.54,15.92);
  for(let i=0;i<16;i++) box(trim,-2.27,.45,i-7.5,2.9,.10,.991);
  for(const side of [-1,1]) {
    box(trim,-2.27,.143,side*8.2,2.9,.39,.395);
    box(trim,-2.27,.052,side*8.62,2.9,.228,.435);
    box(iron,-2.27,2.7,side*1.64,.18,.72,.08);
    box(iron,-2.27,3.04,side*1.25,.18,.067,.78);
  }
  // An enamel-board frame and iron brackets below a tiled ridge.
  for(const h of [2.364,3.036]) box(iron,-2.27,h,0,.18,.066,3.34);
  for(const sign of [-1,1]){
    const x=-2.27+sign*.73;
    const roll=-.31*sign;
    box(roof,x,3.44,0,1.53,.152,8.15,roll);
    box(iron,-2.27+sign*1.446,3.166,0,.105,.122,8.24);
    for(let i=0;i<28;i++) {
      roof.push(new THREE.CylinderGeometry(.062,.062,1.56,6).rotateZ(Math.PI/2+roll).translate(x,3.524,i*.295-3.98));
    }
    for(const z of [-3.18,3.18]){
      const u=-2.27+sign*.98;
      beam(iron,u,1.83,z,.07,2.76);
      for(const [h,r,s] of [[.64,.132,.32],[.842,.105,.11],[2.91,.094,.1],[3.07,.15,.13]] as const) beam(iron,u,h,z,r,s);
      box(iron,u-sign*.252,2.86,z,.054,.78,.073,-sign*Math.PI/4);
      box(timber,x,3.21,z,1.51,.151,.12,roll);
      add(u,z,.117);
    }
  }
  // Facing the track. The middle of the platform is left free for arrivals.
  for(let k=0;k<4;k++){
    box(timber,-3.39+.117*k,.978,0,.103,.071,2.62);
    box(timber,-3.48,1.166+.126*k,0,.056,.104,2.62);
  }
  for(const s of [-1,1]){
    box(iron,-3.22,.71,s*1.04,.341,.48,.089);
    box(iron,-3.514,1.28,s*1.04,.068,.62,.084);
  }
  for(const z of [-.97,-.32,.32,.97]) add(-3.28,z,.31,1.48);

  // The wheel contact patch is exactly on the head of the rail.
  box(gravel,trackX,-.083,0,3.06,.31,108);
  for (const side of [-1,1]) {
    box(gravel,trackX+side*1.65,-.063,0,.4,.142,108,-side*.41);
  }
  for(let k=-67;k<=67;k++) box(timber,trackX,.112,k*.8,2.36,.108,.238);
  for(const u of [-.12,1.32]){
    box(steel,u,.178,0,.15,.024,108);
    box(iron,u,.221,0,.05,.082,108);
    box(steel,u,railTop-.019,0,.089,.038,108);
  }
  const gloom:Stock=[];
  // A stone gallery conceals the end of each playable section. It is
  // longer than a full car, so a car can leave view behind the portal.
  for(const side of [-1,1]){
    const z=side*(gate+vault.length/2);
    for(const dir of [-1,1]) {
      const u=trackX+dir*2.694;
      box(wall,u,1.38,z,1.04,5.62,vault.length);
      box(trim,u,3.27,side*gate,1.21,.26,.61);
      // vaultFloor supplies a continuous solid surface, including its sides.
    }
    // A continuous stone vault under the outer courses. Width and
    // springline keep the top of the carriage clear of the arch.
    for(let j=0;j<20;j++) {
      const a=(j+.5)*Math.PI/20, x=Math.cos(a), y=Math.sin(a);
      box(wall,trackX+x*2.72,vault.spring+y*2.72,z,1.08,.519,vault.length,a);
      box(trim,trackX+x*2.52,3.33+y*2.52,side*gate,.711,.407,.54,a);
    }
    // Layer attenuation inside the vault. Each section also shades
    // passing carriages, so the approaching nose emerges from the dark.
    for(let i=0;i<9;i++){
      const section=new THREE.Shape();
      section.moveTo(-2.2,-.12);
      section.lineTo(-2.2,3.33);
      section.absarc(0,3.33,2.2,Math.PI,0,true);
      section.lineTo(2.2,-.12);
      section.closePath();
      gloom.push(new THREE.ShapeGeometry(section,12).rotateY(side===1?Math.PI:0)
        .translate(trackX,0,side*(gate+1.4+.66*i)));
    }

  }
  // This is a low, jumpable obstacle, including between sleepers.
  for(let i=-34;i<=34;i++) add(trackX,i*1.2,1.0,railTop);

  function batch(pieces:Stock,kind:string,color:string,metal=0){
    const material=new THREE.MeshStandardMaterial({color,roughness:metal?.47:.91,metalness:metal});
    const mesh=new THREE.Mesh(mergeGeometries(pieces),material);
    if(kind) mesh.userData.kind=kind;
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    for(const piece of pieces) piece.dispose();
  }
  batch(iron,"","#304538",.46);
  batch(steel,"","#9d9787",.72);
  batch(timber,"wood","#794c30");
  batch(roof,"roof","#a25436");
  batch(wall,"wall","#978471");
  batch(trim,"ashlar","#c3b499");
  batch(gravel,"railBed","#4e473f");
  const shade=new THREE.Mesh(mergeGeometries(gloom),new THREE.MeshBasicMaterial({
    color:"#0e0e10",transparent:true,opacity:.43,depthWrite:false,
  }));
  shade.userData.noAO=true;
  group.add(shade);
  for (const piece of gloom) piece.dispose();
  return {group,solids};
}

export function trainPosition(train:THREE.Group,line:Line,y:number,z:number) {
  train.position.set(line.x+line.sz*trackX+line.sx*z,y+railTop,line.z-line.sx*trackX+line.sz*z);
  train.rotation.y=line.dir;
  for(const car of train.children) car.visible=Math.abs(z+car.position.z)<gate+9;
}
