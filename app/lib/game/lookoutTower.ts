import * as THREE from "three";

// Keep every roof below the lesson marker. Use the same stone, laid tile,
// timber and iron as the rest of the valley so these join its static batches.
type Material = THREE.Material;
type Palette = { stone:Material; tile:Material; ashlar:Material; wood:Material; dark:Material; iron:Material; glass:Material };
type Part = (geometry:THREE.BufferGeometry,material:Material,x:number,y:number,z:number)=>THREE.Mesh;
const bronze=new THREE.MeshStandardMaterial({color:0xb38548,metalness:.63,roughness:.48});
const light=new THREE.MeshStandardMaterial({color:0xffda8c,emissive:0xffac43,emissiveIntensity:1.55,roughness:.6});

export function lookoutTower(id:string,add:Part,{stone,tile,ashlar,wood,dark,iron,glass}:Palette) {
  const index=id ? Number(id.split("/")[1]) : 10;
  const pi=Math.PI;
  const box=(mat:Material,w:number,h:number,d:number,x:number,y:number,z:number)=>
    add(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  const drum=(mat:Material,t:number,b:number,h:number,y:number,n=32)=>
    add(new THREE.CylinderGeometry(t,b,h,n),mat,0,y,0);
  // Slide a beam along a tangent, then turn the whole assembly about the tower.
  function ring(mat:Material,a:number,r:number,w:number,h:number,d:number,y:number,offset=0){
    const c=Math.cos(a),s=Math.sin(a);
    const m=box(mat,w,h,d,r*s+offset*c,y,r*c-offset*s);
    m.rotation.y=a;
    return m;
  }
  function rafters(radius:number,y:number,count:number){
    for(let i=0;i<count;i++){
      const a=i*2*pi/count;
      ring(wood,a,radius-.34,.17,.22,.85,y-.16);
      ring(wood,a,radius-.39,.12,.15,.78,y-.38).rotateX(-.72);
    }
  }
  function eaves(radius:number,base:number,top:number,cap:number,sides:number){
    const k=cap ? 3 : 4;
    drum(wood,radius,radius-.06,.17,base-.07,sides);
    for(let i=0;i<k;i++){
      const r=radius-(radius-cap)*i/k, next=radius-(radius-cap)*(i+1)/k;
      const h=(top-base)/k;
      drum(tile,Math.max(next-.055,.035),r+.065,h+.045,base+(i+.5)*h,sides);
    }
  }
  function gallery(y:number,r:number,h:number,n:number){
    const w=2*r*Math.sin(pi/n);
    drum(wood,r+.2,r+.14,.22,y,n);
    for(let i=0;i<n;i++){
      const a=2*pi*i/n, b=a+pi/n;
      ring(wood,a,r,.19,h,.19,y+h*.5);
      ring(wood,b,r*Math.cos(pi/n),w,.12,.12,y+.77);
      for(const side of [-1,1]){
        ring(wood,b,r*Math.cos(pi/n),.1,.1,.76,y+h-.29,side*(w/2-.28))
          .rotateY(pi/2).rotateX(side*.78);
      }
    }
  }
  function vane(y:number){
    drum(iron,.045,.072,.98,y+.45,8);
    box(iron,1.58,.06,.055,0,y+.61,0);
    add(new THREE.ConeGeometry(.19,.42,4).rotateZ(pi/2),bronze,-.8,y+.61,0);
    box(bronze,.38,.34,.045,.69,y+.61,0).rotation.z=.15;
    add(new THREE.SphereGeometry(.11,8,6),bronze,0,y+.96,0);
  }
  function belfry(y:number,count:number){
    const span=count===1 ? 1.52 : 1.19;
    const rise=count===1 ? 1.9 : 1.54;
    const half=count*span*.5;
    for(let j=0;j<=count;j++) {
      const x=-half+span*j;
      box(ashlar,.3,rise,.64,x,y+rise*.5,0);
      box(ashlar,.48,.19,.82,x,y+rise-.11,0);
      if(j===count)continue;
      const center=x+span*.5,cy=y+.37*rise;
      const profile=[[.46,0],[.5,.07],[.39,.15],[.3,.49],[.26,.68],[.14,.77],[.02,.79]]
        .map(([r,v])=>new THREE.Vector2(r!*span*.76,v!*span*.76));
      add(new THREE.LatheGeometry(profile,16),bronze,center,cy,0);
      add(new THREE.SphereGeometry(.09,8,6),iron,center,cy-.025,0);
      box(iron,.08,.54,.08,center,y+rise-.25,0);
    }
    const l=half+.42;
    box(wood,l*2,.18,.98,0,y+rise+.06,0);
    for(const side of [-1,1]){
      box(tile,l*1.14,.18,1.2,side*l*.5,y+rise+.36,0).rotation.z=-side*Math.atan(.51/l);
    }
  }
  drum(stone,4.5,4.61,4.38,1.6,40);
  drum(ashlar,4.67,4.78,.44,.12,40);
  drum(wood,4.7,4.64,.21,3.78,40);
  if(index===3 || index===8) {
    // Open observation deck with a shelter on the uphill side.
    drum(ashlar,4.78,4.61,.3,4,36);
    drum(stone,4.59,4.62,.65,4.4,36);
    drum(ashlar,4.69,4.71,.14,4.77,36);
    for(let k=0;k<16;k++){
      const a=2*pi*k/16;
      ring(stone,a,4.4,.84,.51,.47,5.08);
      ring(ashlar,a,4.4,.96,.12,.57,5.36);
    }
    if(index===3){
      gallery(4.2,2.1,2.55,8);
      eaves(2.84,6.74,8.48,0,8);
    }else{
      for(const x of [-2,2])for(const z of [-2.7,.45])box(wood,.2,2.48,.2,x,5.38,z);
      for(const side of [-1,1]){
        box(wood,4.52,.23,.22,0,6.59,side>0?.45:-2.7);
        box(tile,2.94,.22,4.4,side*1.29,7.14,-1.12).rotation.z=-side*.43;
      }
    }
  } else {
    rafters(5,3.98,16);
    if(index===1 || index===5){
      eaves(5.04,4,5.52,1.73,32);
      drum(ashlar,1.83,1.89,.23,5.58,20);
      belfry(5.67,index===1?1:2);
    }else if(index===2 || index===6){
      const base=index===6 ? 5.32 : 4;
      if(index===6)gallery(3.96,4.32,1.4,16);
      eaves(5.04,base,8.12,0,index===6?16:32);
      drum(iron,.04,.16,.52,8.28,8);
    }else{
      const square=index===4, broad=index===0 || index===10;
      const y=broad ? 5.4 : 5.98, radius=square?1.74:broad?2.45:1.33;
      const n=square?4:8, h=broad?1.53:1.2;
      eaves(5.05,4,y,radius,broad?16:32);
      if(square)drum(wood,radius,radius+.12,.21,y);
      gallery(y,radius,h,n);
      eaves(radius+.68,y+h,index===7?8.46:7.55,0,n);
      if(index!==7)vane(7.5);
    }
  }

  // Set both the glazing and its reveal into the cylinder tangentially.
  for(let i=1;i<8;i++){
    const a=pi*i/4;
    ring(glass,a,4.56,.74,1.17,.1,2.02);
    for(const offset of [-.47,.47])ring(ashlar,a,4.53,.21,1.23,.43,2.02,offset);
    ring(ashlar,a,4.57,1.24,.22,.53,2.72);
    ring(ashlar,a,4.59,1.32,.15,.58,1.35);
    ring(wood,a,4.64,.064,1.12,.08,2.02);
    ring(wood,a,4.64,.73,.067,.08,2.16);
  }
  // Timber double doors under a dressed stone arch. A recessed light
  // on either side keeps the entrance legible from a dark approach.
  box(ashlar,3.78,.17,1.13,0,.07,4.94);
  box(dark,2.32,2.59,.23,0,1.42,4.54);
  for(const s of [-1,1]){
    for(let j=0;j<5;j++)box(ashlar,.48,.47,.86,1.39*s,.39+j*.49,4.45);
    for(let j=0;j<5;j++)box(wood,.212,2.47,.11,s*(.13+.222*j),1.39,4.68);
    for(const y of [.6,2.11])box(iron,.94,.085,.057,s*.7,y,4.76);
    add(new THREE.TorusGeometry(.102,.023,6,12),bronze,s*.22,1.31,4.79);
    box(iron,.29,.12,.45,s*1.4,2.14,4.97);
    box(light,.17,.32,.18,s*1.4,1.93,5.02);
    box(iron,.24,.08,.28,s*1.4,1.74,5.02);
  }
  // Segmental arch with a deeper keystone.
  const half=.87;
  box(wood,2.36,.18,.24,0,2.68,4.67);
  for(let i=-5;i<=5;i++){
    const a=i*half/5.5;
    box(ashlar,.31,i===0?.6:.47,.78,1.89*Math.sin(a),1.28+1.89*Math.cos(a),4.53).rotation.z=-a;
  }
}
