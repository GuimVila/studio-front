import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";

// A fictional undershot sawmill. Local +X is downstream, +Z is the
// mill side of the channel. The upstream shore stays open to board riders.
export const mill={x:28,z:328.7,riverZ:323.3,radius:3.26,shaft:2.83};
// A workbench on the dry west bank, outside the solid mill platform.
export const sawBench = {x: mill.x-6.65, z: mill.z+6.45};
export function bySawBench(x:number,y:number,z:number,ground:number) {
  const dx=x-sawBench.x, dz=Math.max(0,Math.abs(z-sawBench.z)-1.12);
  return dx<1.6 && dx*dx+dz*dz<=2.45**2 && Math.abs(y-ground)<.86;
}
const tau=2*Math.PI;
// A woven tool emblem, legible from either side. UVs follow the folds.
function sawPennant() {
  const size=128, pixels=new Uint8Array(size*size*4);
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const u=(col+.5)/size, v=(row+.5)/size;
    const edge=Math.min(u,v,1-u,1-v);
    const x=u-.5, y=v-.45;
    const radius=Math.hypot(x,y), tooth=Math.atan2(y,x)*8/Math.PI;
    const rim=radius<.255+.054*(tooth-Math.floor(tooth)) && radius>.065;
    const ivory=rim || edge>.042 && edge<.057 || edge>.08 && edge<.09;
    const dye=ivory ? [255,238,180] : edge<.025 ? [133,54,23] : [238,134,30];
    const weave=.91+.047*(row%2)+.04*(col%2);
    const i=4*(row*size+col);
    for(let k=0;k<3;k++)pixels[i+k]=dye[k]!*weave;
    pixels[i+3]=255;
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
type Stock=THREE.BufferGeometry[];

export function makeMill(water:number,ground:(x:number,z:number)=>number, halo?: THREE.Texture) {
  const {x,z,shaft,radius}=mill;
  const root=new THREE.Group(), wheel=new THREE.Group(), carriage=new THREE.Group(), rod=new THREE.Group();
  root.name="Water-powered sawmill";
  root.position.set(x,water,z);
  wheel.position.y=shaft;
  root.add(wheel,carriage,rod);
  const solids:Solid[]=[];
  const base=(u:number,v:number)=>ground(x+u,z+v)-water;
  const timber:Stock=[], masonry:Stock=[],roof:Stock=[],rotor:Stock=[],hoops:Stock=[],iron:Stock=[],log:Stock=[],cut:Stock=[];
  const box=(list:Stock,u:number,y:number,v:number,w:number,h:number,d:number,a=0,b=0)=>{
    const g=new THREE.BoxGeometry(w,h,d);
    if(list===rotor){
      const uv=g.attributes.uv!;
      for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*(j<8?d:w)*.49,uv.getY(j)*(j>=8&&j<16?d:h)*.49);
    }
    list.push(g.rotateZ(a).rotateY(b).translate(u,y,v));
  };
  const cylinder=(list:Stock,u:number,y:number,v:number,r:number,d:number)=>{
    list.push(new THREE.CylinderGeometry(r,r,d,24).rotateX(Math.PI/2).translate(u,y,v));
  };
  // Twin felloe rings, overlapping straps, wedged spokes and oak floats.
  const sides=24, step=tau/sides;
  for(let i=0;i<sides;i++){
    const a=step*i,s=Math.sin(a),c=Math.cos(a);
    for(const side of [-.57,.57]){
      const at=(bucket:Stock,r:number,w:number,h:number,d:number)=>box(bucket,r*c,r*s,side,w,h,d,a);
      at(rotor,2.88,.27,.772,.17);
      at(hoops,3.015,.035,.802,.196);
      if(i%2===0) {
        at(rotor,1.52,2.67,.16,.149);
        at(hoops,.56,.11,.21,.19);
        cylinder(hoops,c*2.88,s*2.88,side,.046,.233);
      }
    }
    box(rotor,(radius-.208)*c,(radius-.208)*s,0,.427,.068,1.48,a-.18);
  }
  cylinder(rotor,0,0,2.38,.25,7.44);
  cylinder(rotor,0,0,0,.45,1.53);
  for(const v of [-.74,-.49,.49,.74]) cylinder(hoops,0,0,v,.47,.093);
  cylinder(hoops,0,0,-1.34,.28,.09);
  // Crank pinned to the same shaft. The sliding saw frame is constrained
  // vertically, so its connecting rod must keep a constant length.
  cylinder(hoops,0,0,6.12,.62,.13);
  cylinder(hoops,0,.5,6.25,.092,.23);
  const wallY=2.27;
  for(const v of [-1.04,1.31]){
    for(const sign of [-1,1]){
      const u=sign*.71;
      box(timber,u,.65,v,.21,4.1,.29);
      box(timber,u,1.87,v,.14,1.92,.17,sign*.77);
      solids.push([x+u,z+v,.45,shaft+.36-base(u,v)]);
    }
    box(timber,0,2.52,v,2.12,.24,.31);
    box(iron,0,shaft,v,.63,.61,.27);
  }
  for(let i=-4;i<=4;i++) {
    const u=i*.63;
    solids.push([u+x,z,1.02,shaft+Math.sqrt(radius*radius-u*u)-base(u,0)]);
  }

  // A stone mill leat under the eaves and an open-sided drying shed.
  for(const u of [-4.02,4.02]){
    for(const v of [3.15,9.44]){
      const h=base(u,v)-.85;
      box(masonry,u,(wallY+h)/2,v,.99,wallY-h,.97);
      box(timber,u,4.13,v,.32,4,.32);
      box(timber,u-Math.sign(u)*.6,5.37,v,.19,1.84,.22,-Math.sign(u)*Math.PI/4);
      solids.push([x+u,z+v,.55,6.2]);
    }
    box(timber,u,6.03,6.27,.33,.31,7.6);
  }
  const bank=base(0,4.5)-1.9;
  box(masonry,0,(wallY+bank)/2,6.33,8.85,wallY-bank,7.08);
  for(let u=-3.6;u<4.2;u+=1.2) for(const v of [3.54,5.32,7.2,9.12])solids.push([x+u,z+v,.89,4.7]);
  for(let i=0;i<31;i++)box(timber,i*.28-4.2,wallY+.05,6.33,.269,.13,7.25);
  for(const v of [3.15,5.31,7.27,9.44]){
    box(timber,0,6.07,v,9.1,.28,.25);
    box(timber,0,7.12,v,.22,2.07,.23);
    for (const sign of [-1,1])box(timber,sign*2.4,7.02,v,5.39,.24,.245,-sign*.45);
  }
  for(const sign of [-1,1]) {
    const slope=-sign*.45;
    box(roof,sign*2.43,7.22,6.29,5.45,.16,8.71,slope);
    for(const v of [1.94,10.64])box(timber,sign*2.46,7.12,v,5.45,.26,.13,slope);
    for(let i=0;i<26;i++){
      const v=2.08+i*.338;
      roof.push(new THREE.CylinderGeometry(.096,.096,5.47,7).rotateZ(Math.PI/2+slope).translate(sign*2.46,7.314,v));
    }
  }
  cylinder(roof,0,8.47,6.3,.142,8.93);
  // Timber being sawn, two guides and air-dried planks.
  for(const u of [-.68,.68]){
    box(timber,u,4.26,6.48,.21,3.85,.19);
    box(iron,u,4.45,6.33,.065,2.92,.08);
    box(timber,u,2.81,6.56,.19,.77,5.21);
  }
  for(const v of [4.1,7.15,8.49])box(timber,0,3.05,v,1.71,.19,.26);
  for(let j=0;j<6;j++){
    const u=-2.76+(j%3)*.65, y=2.68+Math.floor(j/3)*.62;
    cylinder(log,u,y,6.16,.306,5.93);
    for(const v of [3.18,9.14]) cylinder(cut,u,y,v,.267,.025);
  }
  for(let i=0;i<12;i++)box(timber,2.54,2.49+.12*i,6.9,1.23,.113,5.45+.2*Math.cos(i));
  // Two trestles, a split trunk and a bow saw. Share existing material
  // batches with the mill. Keep the two open ends of the bench clear.
  const bx=sawBench.x-x, bz=sawBench.z-z, by=base(bx,bz);
  for (const sign of [-1,1]) {
    const v=bz+sign*.94;
    const floor=base(bx,v)-.15;
    for(const dir of [-1,1]) {
      box(timber,bx+dir*.22,(by+.97+floor)/2,v,.112,by+1.04-floor,.13,dir*.44);
      cylinder(iron,bx,by+.93,v,.048,.213);
    }
    box(timber,bx,by+.34,v,.71,.095,.15);
    solids.push([x+bx,z+v,.53,1.38]);
  }
  solids.push([sawBench.x,sawBench.z,.51,1.45]);
  cylinder(log,bx,by+1.15,bz,.21,2.77);
  for(const sign of [-1,1]) {
    cylinder(cut,bx,by+1.15,bz+sign*1.389,.189,.012);
    box(timber,bx,by+1.58,bz+sign*.59,.086,.59,.078);
    box(iron,bx,by+1.401,bz+sign*.59,.104,.09,.094);
  }
  box(timber,bx,by+1.68,bz,.075,.078,1.24);
  box(iron,bx,by+1.39,bz,.015,.109,1.12);
  for(let i=0;i<25;i++)box(iron,bx,by+1.331,bz+i*.043-.516,.019,.036,.035,0,.2);
  // A forked ochre pennant above the saw catches the light from the river.
  box(timber,bx+.27,by+1.7,bz-1.52,.092,3.8,.092);
  box(timber,bx+.27,by+3.45,bz-.92,.101,.083,1.54);
  solids.push([sawBench.x+.27,sawBench.z-1.52,.16,3.6]);
  const cloth=new THREE.BufferGeometry(), vertices:number[]=[], uv:number[]=[], triangles:number[]=[];
  for(let i=0;i<=12;i++){
    const u=i/12, fall=1.16+.37*Math.abs(u*2-1);
    for(let j=0;j<=5;j++){
      const v=j/5;
      uv.push(u,v);
      vertices.push(bx+.27+(.038+.093*v)*Math.sin(11*u+v),by+3.45-v*fall,bz-1.39+u*1.13);
      if(i && j) {
        const a=i*6+j;
        triangles.push(a-7,a-6,a,a,a-1,a-7);
      }
    }
  }
  cloth.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  cloth.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  cloth.setIndex(triangles);
  cloth.computeVertexNormals();
  const flag=new THREE.Mesh(cloth,new THREE.MeshStandardMaterial({map:sawPennant(),roughness:.97,side:THREE.DoubleSide}));
  flag.name="Sawmill pennant";
  flag.receiveShadow=true;
  root.add(flag);
  // Oil lamps on iron brackets. Share a single material for the glass.
  const glass: Stock = [];
  for (const sign of [-1,1]) {
    const u = sign * 4.02;
    box(iron,u,5.09,2.77,.068,.07,.87);
    box(iron,u,4.92,2.39,.04,.32,.04);
    box(iron,u,4.55,2.39,.303,.066,.303);
    iron.push(new THREE.CylinderGeometry(.062,.252,.165,4).rotateY(Math.PI/4).translate(u,4.987,2.39));
    box(glass,u,4.74,2.39,.261,.34,.261);
    for(const a of [-.133,.133]) for(const b of [-.133,.133])
      box(iron,u+a,4.74,2.39+b,.023,.34,.023);
  }
  function batch(parent:THREE.Group,pieces:Stock,kind:string,color:string,metal=false){
    const material=new THREE.MeshStandardMaterial({color,roughness:metal?.5:.84,metalness:metal?.58:0});
    const mesh=new THREE.Mesh(mergeGeometries(pieces),material);
    if(kind) mesh.userData.kind=kind;
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    for(const g of pieces)g.dispose();
    return mesh;
  }
  const lamp = batch(root,glass,"","#e59c4c");
  lamp.material.emissive.set("#ffac46");
  lamp.castShadow=false;
  const glow = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints([-4.02,4.02].map(u=>new THREE.Vector3(u,4.74,2.39))),
    new THREE.PointsMaterial({ map:halo??null, color:"#ffac4f", size:3.85, transparent:true,
      depthWrite:false, blending:THREE.AdditiveBlending })
  );
  glow.userData.noAO=true;
  root.add(glow);
  batch(root,masonry,"wall","#a59278");
  batch(root,roof,"roof","#9f5a3e");
  batch(root,timber,"wood","#804f30");
  batch(root,iron,"","#312c26",true);
  batch(root,log,"trunk","#65391e");
  batch(root,cut,"","#be9464");
  batch(wheel,rotor,"movingWood","#67432b");
  batch(wheel,hoops,"","#997552",true);
  const bar:Stock=[],blade:Stock=[];
  box(bar,0,0,0,.145,1.84,.12);
  cylinder(bar,0,-.92,0,.145,.165);
  cylinder(bar,0,.92,0,.145,.165);
  batch(rod,bar,"","#66462e");
  for(const sign of [-1,1])box(blade,sign*.48,0,0,.088,1.64,.11);
  for(const y of [-.81,.81])box(blade,0,y,0,1.19,.11,.1);
  box(blade,0,0,0,.05,1.59,.18);
  batch(carriage,blade,"","#87847c",true);
  // The initial velocity and launch phase are fixed per droplet. Send
  // them once, then advance one uniform instead of uploading 84 positions.
  const geo=new THREE.BufferGeometry(), launches=new THREE.BufferAttribute(new Float32Array(84*3),3);
  const phases=new THREE.BufferAttribute(new Float32Array(84),1);
  for(let i=0;i<launches.count;i++) {
    launches.setXYZ(i,1.36+1.23*Math.sin(722.71*i),.99+2.2*(.5+.5*Math.sin(i*3.431)),.64*Math.sin(i*34.8));
    phases.setX(i,(i*.12719)%.73);
  }
  geo.setAttribute("position",launches);
  geo.setAttribute("launchPhase",phases);
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(1.8,.7,0),2.6);
  const sprayTime={value:0};
  const mist=new THREE.PointsMaterial({color:"#e1f4ef",size:.047,transparent:true,opacity:.76,depthWrite:false});
  mist.onBeforeCompile=shader=>{
    shader.uniforms.sprayTime=sprayTime;
    shader.vertexShader="uniform float sprayTime;\nattribute float launchPhase;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      float t = mod(sprayTime + launchPhase, 0.73);
      vec3 transformed = vec3(1.54 + position.x*t, 0.03 + position.y*t - 4.91*t*t, position.z + 0.13*t);
    `);
  };
  const spray=new THREE.Points(geo,mist);
  spray.name="Mill spray";
  spray.userData.noAO=true;
  root.add(spray);
  let angle=0;
  function update(dt:number,px:number,pz:number,night=0) {
    const r2=(px-x)**2+(pz-z)**2;
    root.visible=r2<345*345;
    if(!root.visible)return;
    const dusk = THREE.MathUtils.smoothstep(night, .018, .53);
    lamp.material.emissiveIntensity = .065 + 3.2*dusk;
    glow.visible = !!halo && dusk>.01 && r2<150*150;
    glow.material.opacity = dusk*.74;
    const close=r2<86*86;
    spray.visible=rod.visible=carriage.visible=close;
    angle=(angle+dt*.69)%tau;
    wheel.rotation.z=angle;
    if(!close)return;
    sprayTime.value = (sprayTime.value + dt) % .73;
    const dx=.5*Math.sin(angle), y=shaft+.5*Math.cos(angle);
    const rise=Math.sqrt(1.84**2-dx**2);
    rod.position.set(-dx*.5,y+rise*.5,6.25);
    rod.rotation.z=-Math.asin(dx/1.84);
    carriage.position.set(0,y+rise-.81,6.25);
  }
  return {root,solids,update,wheel,carriage,rod};
}
