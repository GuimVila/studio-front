import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { keep } from "./lookouts";

export const cacheSite = { x:keep.x+1.55, z:keep.z };
export function canOpenCache(x:number,z:number,y:number,base:number) {
  return Math.abs(y-base)<1.55 && (x-cacheSite.x)**2+(z-cacheSite.z)**2 < 2.85**2;
}

// Raised iron straps share the hinge pivot with the planks. The narrow
// glint from the seam lights the interior when the lid swings open.
export function makeCoffer(level:number, opened:boolean) {
  const group=new THREE.Group(), hinge=new THREE.Group();
  group.name="Travellers' coffer";
  group.position.set(cacheSite.x,level,cacheSite.z);
  group.rotation.y=-Math.PI*.5;
  hinge.position.set(0,.66,-.41);
  const wood=new THREE.MeshStandardMaterial({color:"#845733",roughness:.65});
  const bronze=new THREE.MeshStandardMaterial({color:"#cb9850",roughness:.39,metalness:.67});
  const glow=new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,1.05,.17),transparent:true,opacity:.8,depthWrite:false});
  function join(parent:THREE.Group,pieces:THREE.BufferGeometry[],material:THREE.Material) {
    const mesh=new THREE.Mesh(mergeGeometries(pieces),material);
    if(material===wood) mesh.userData.kind="wood";
    mesh.castShadow=mesh.receiveShadow=material!==glow;
    parent.add(mesh);
    for(const g of pieces)g.dispose();
    return mesh;
  }
  const planks:THREE.BufferGeometry[]=[], straps:THREE.BufferGeometry[]=[], lid:THREE.BufferGeometry[]=[], bands:THREE.BufferGeometry[]=[];
  const box=(w:number,h:number,d:number,x:number,y:number,z:number)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  planks.push(box(1.7,.12,.87,0,.03,0));
  for (const sign of [-1,1]) {
    for(let i=0;i<4;i++) {
      planks.push(box(1.64,.148,.098,0,.12+i*.151,.39*sign));
      planks.push(box(.095,.148,.687,.768*sign,.12+i*.151,0));
    }
    straps.push(box(1.72,.083,.05,0,.1,.444*sign),box(1.72,.08,.05,0,.6,.444*sign));
    for (const u of [-.67,.67]) {
      straps.push(box(.098,.69,.067,u,.316,.447*sign));
      for(const y of [.1,.34,.59])straps.push(new THREE.SphereGeometry(.027,7,5).translate(u,y,.484*sign));
    }
    // End boards fill the curved silhouette without poking past the hoops.
    const sector=new THREE.CylinderGeometry(.416,.416,.067,20,1,false,0,Math.PI);
    lid.push(sector.rotateZ(Math.PI/2).translate(sign*.78,0,.41));
  }
  for(let i=0;i<11;i++) {
    const a=(i+.5)*Math.PI/11;
    const strip=(w:number,d:number,rad:number,x:number)=>new THREE.BoxGeometry(w,.125,d).rotateX(-a)
      .translate(x,Math.sin(a)*rad,.41+Math.cos(a)*rad);
    lid.push(strip(1.65,.063,.409,0));
    for(const x of [-.67,.67]) bands.push(strip(.106,.055,.457,x));
  }
  bands.push(box(.18,.28,.07,0,.013,.88),new THREE.TorusGeometry(.065,.019,6,16).translate(0,-.078,.93));
  join(group,planks,wood); join(group,straps,bronze);
  join(hinge,lid,wood); join(hinge,bands,bronze);
  group.add(hinge);
  const seam=join(group,[box(1.61,.043,.86,0,.652,0)],glow);
  seam.userData.noAO=true;
  const start = opened ? -20 : Infinity;
  let opening=start;
  hinge.rotation.x=opened ? -1.88 : 0;
  function update(t:number,dist:number,found:boolean,reduced:boolean) {
    group.visible=dist<64;
    if(!group.visible)return;
    if(found && opening===Infinity) opening=t;
    const elapsed=t-opening;
    const k=found ? (reduced ? 1 : THREE.MathUtils.smoothstep(elapsed,0,.65)) : 0;
    hinge.rotation.x=-1.88*k;
    seam.visible=elapsed<1.6;
    if(seam.visible) {
      seam.scale.y=1+k*1.35;
      glow.opacity=(.73+(reduced?0:.19*Math.sin(t*2.7)))*(1-THREE.MathUtils.smoothstep(elapsed,.63,1.6));
    }
  }
  return {group,update};
}
