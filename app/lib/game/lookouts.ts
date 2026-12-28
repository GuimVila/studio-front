import { garden } from "./garden";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";

export const keep = { x: 210, z: 315, r: 5.2 };
const tau = Math.PI * 2;
type Ground = (x:number,z:number)=>number;

// A round, partly collapsed keep above the valley. The intact stonework
// has actual openings. Its shadow and the view through it follow the sun.
export function makeKeep(height: Ground) {
  const {x,z,r}=keep, level=height(x,z);
  const root=new THREE.Group(), solids:Solid[]=[];
  root.name="Hillfort";
  root.position.set(x,level,z);
  root.rotation.y=-Math.PI*.5;
  // The local gate faces down-valley (+z). Local +x points south.
  const floor=(u:number,v:number)=>height(x-v,z+u)-level;
  let seed=365;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const stone:THREE.BufferGeometry[]=[], trim:THREE.BufferGeometry[]=[];
  const block=(parts:THREE.BufferGeometry[],u:number,y:number,v:number,w:number,h:number,d:number,a=0,tilt=0)=>{
    parts.push(new THREE.BoxGeometry(w,h,d).rotateZ(tilt).rotateY(a).translate(u,y,v));
  };
  const arc=(parts:THREE.BufferGeometry[],a:number,b:number,y:number,top:number,inner:number,outer:number)=>{
    const g=new THREE.BoxGeometry(1,1,1);
    const p=g.attributes.position!;
    for(let i=0;i<p.count;i++){
      const radius=p.getZ(i)>0?outer:inner, angle=p.getX(i)>0?b:a;
      p.setXYZ(i,Math.sin(angle)*radius,p.getY(i)>0?top:y,Math.cos(angle)*radius);
    }
    g.computeVertexNormals();
    parts.push(g);
  };
  // Keystone and voussoirs span the opening rather than painting an arch
  // onto a closed wall. Leave a slightly irregular inner edge.
  function arch(u:number,y:number,v:number,radius:number,depth:number,thickness:number,body:THREE.BufferGeometry[]) {
    for(let i=0;i<15;i++){
      const g=new THREE.BoxGeometry(1,1,1);
      const p=g.attributes.position!, reach=radius+thickness+(i===7?.13:rand()*.05);
      for(let j=0;j<p.count;j++){
        const a=Math.PI*(i+(p.getX(j)>0?0:1))/15;
        const rad=p.getY(j)>0?reach:radius;
        p.setXYZ(j,u+rad*Math.cos(a),y+rad*Math.sin(a),v+p.getZ(j)*depth);
      }
      g.computeVertexNormals(); body.push(g);
    }
  }
  const split=48, da=tau/split;
  for(let i=0;i<split;i++){
    const a=da*i,b=da*(i+1),mid=(a+b)*.5;
    const floorY=floor(r*Math.sin(mid),r*Math.cos(mid));
    const broken=i>=9 && i<=21;
    const crown=broken ? 6+Math.abs(i-15)*1.21+rand()*.67 : 15.6+Math.floor(rand()*2)*.27;
    const door=i<3||i>=split-3;
    const slot=(i+1)%8<=1;
    const wall=(low:number,high:number)=>{
      if(high>low) arc(stone,a,b,low,high,r-1.22,r);
    };
    const base=door ? 3.2+Math.sqrt(Math.max(0,4.1-(Math.sin(Math.abs(mid)>Math.PI ? a : b)*4.78)**2)) : Math.min(-.45,floorY-.4);
    if(slot && crown>12) {
      wall(base,9.3);
      wall(11.45,crown);
      arc(trim,a,b,9.11,9.31,r-1.26,r+.19);
      arc(trim,a,b,11.44,11.83,r-1.23,r+.13);
    } else wall(base,crown);
    if(!door){
      arc(trim,a,b,Math.min(floorY-.52,-.65),1.28,r-1.16,r+.24);
      arc(trim,a,b,1.27,1.5,r-.45,r+.32);
      solids.push([x-(r-.58)*Math.cos(mid),z+(r-.58)*Math.sin(mid),.72,crown-floorY]);
    }
    if(!broken){
      arc(trim,a,b,13.8,14.18,r-.35,r+.22);
      if(i%3===0) arc(trim,a+.021,b-.021,13.31,13.87,r-.2,r+.35);
    }
    // Remnants of parapet, with individual coping stones and gaps.
    const extra=!broken && i%5<3 && !(i>27&&i<32) ? 1.16 : 0;
    if(extra) wall(crown-.06,crown+extra);
    arc(trim,a+.001,b-.001,crown+extra-.04,crown+extra+.2+rand()*.08,r-1.28,r+.13);
  }
  arch(0,3.2,4.48,1.85,1.78,.65,trim);
  for (const sign of [-1,1]) {
    for(let i=0;i<7;i++) block(trim,sign*2.15,i*.54-.3,4.4,.6,.54,1.64+rand()*.14,0,sign*rand()*.02);
  }

  // A second, lower gateway frames the view back to the farm.
  const v=15.5, gate=floor(0,v);
  arch(0,gate+3.26,v,2.38,1.72,.65,trim);
  // One side has sheared towards the valley. The other retains the
  // springing of a narrow lancet and a fragment of the upper storey.
  const teeth=[
    [6.45,7.36,6.12,2.84,2.2,2.43,.93,.86,1.26],
    [5.55,5.25,4.52,4.31,1.65,1.12,2.27,3.98,3.67],
  ];
  for (let i=0;i<7;i++) {
    const u=(i-3)*.775;
    const bottom=gate+3.26+Math.sqrt(2.44**2-u*u);
    const top=gate+6.46+rand()*.45-i*.13;
    if(top>bottom)block(stone,u,(top+bottom)/2,v,.78,top-bottom,1.33);
  }
  for(const sign of [-1,1]){
    for(let i=0;i<9;i++){
      const u=sign*(3.46+i*1.3);
      const foot=floor(u,v),top=Math.max(foot+.21,gate+teeth[sign===-1?0:1]![i]!);
      const offset=rand()*.18-.09;
      const bottom=Math.min(gate-2,foot-1.15);
      block(stone,u,(top+bottom)*.5,v+offset,1.307,top-bottom,1.36);
      for(let j=0;j<2;j++) block(trim,u+.64*j-.32,top+.11,v,.65,.25+rand()*.19,1.4+rand()*.17,0,.1-rand()*.2);
      for(let j=0;j<4;j++){
        const w=.31+rand()*.35,h=.14+rand()*.36;
        block(j%3?stone:trim,u+rand()-.5,top+.25+rand()*.15,v+rand()-.5,w,h,.7,rand()*.34-.17,rand()*.42-.21);
      }
      solids.push([x-v,z+u,.83,top-foot+.51]);
    }
    for(let i=0;i<10;i++)block(trim,sign*2.69,gate+3.04-i*.44,v,.63,.44,1.72+rand()*.07);
    for(let i=0;i<15;i++){
      const u=sign*(11.8+Math.sin(i*.65)*.37),w=v-i*1.25;
      const bottom=floor(u,w)-1.4, rise=1.95+rand()*.55+Math.pow(Math.cos(i*.28+sign),4)*2;
      if(i===7 || i===8 || i===9)continue;
      block(stone,u,bottom+rise*.5,w,1.24,rise,1.3);
      solids.push([x-w,z+u,.66,rise-1.4]);
    }
  }

  for(const [u,w] of [[-5.45,1.45],[7.3,1.09],[-11.6,1.15]] as const) {
    const low=floor(u,v+1.15)-.9, top=gate+(u===-5.45?5.4:2.5);
    block(stone,u,(top+low)/2,v+1.14,w,top-low,1.28);
    block(trim,u,top+.09,v+1.14,w+.1,.33,1.4);
    solids.push([x-v-1.17,z+u,w*.62,top-low]);
  }
  // Broken masonry partly buried in the grass, with a clear passage.
  for(let i=0;i<111;i++){
    const u=(rand()<.5?-1:1)*(3.48+rand()*12),w=v+rand()*6.3-2.7;
    const s=.16+Math.pow(rand(),3)*.65;
    block(i%3 ? stone : trim,u,floor(u,w)+s*.07,w,s,s*.55,s*.8,rand()*3,rand()-.5);
  }
  // Trailing ivy, a single vertex-coloured batch. Clusters hug the actual
  // cylinder, with new shoots lighter than the main stem.
  const foliage=garden();
  const tones=["#3c4925","#46572e","#2e4427","#5b6f3b","#748544"].map(hex=>new THREE.Color(hex));
  function leaf(px:number,y:number,pz:number,a:number,size:number) {
    const tint=tones[Math.floor(rand()*tones.length)]!;
    const p=new THREE.Vector3(px,y,pz);
    foliage.leaf(p,size,(rand()-.5)*2.1,(rand()-.5)*1.25,a+(rand()-.5)*1.19,tint);
  }
  for(let k=0;k<69;k++){
    const a0=(k%3===0 ? -.67 : k%3===1 ? 1.08 : 4.68)+rand()*.46-.23;
    const drop=rand()*rand()*9+1.7;
    for(let i=0;i<drop*5;i++){
      const y=15.76-i*.2;
      if(y>9.15&&y<11.63 && Math.abs(Math.sin(a0*3))<.32)continue;
      const a=a0+.036*Math.sin(i*.39+k)+rand()*.055;
      const size=.16+rand()*.17, rad=r+.04+rand()*.14+(y>13.45&&y<14.22?.23:0);
      leaf(rad*Math.sin(a),y,rad*Math.cos(a),a,size);
      leaf((rad+.06)*Math.sin(a+.024),y-.07,(rad+.06)*Math.cos(a+.024),a,size*.71);
    }
  }
  // Ivy follows the broken profile of the gateway as well as the tower.
  for(let i=0;i<26;i++){
    const u=i<17?-5.62+rand()*1.7:11.94+rand()*.79;
    const top=gate+(i<17?6.85:3.72);
    const length=4+rand()*17;
    for(let n=0;n<length;n++){
      const sz=.14+.15*rand();
      const p=u+Math.sin(n*.39+i)*.16+rand()*.29;
      const edge=n>5 && i<17 && Math.abs(p+5.45)<.81 ? 1.86 : .79;
      leaf(p,top-n*.23,v+edge+rand()*.16,0,sz);
      leaf(p-.11,top-n*.23+.12,v+edge+rand()*.16,0,sz*1.1);
    }
  }
  function batch(parts:THREE.BufferGeometry[],kind:string,color:string){
    const material=new THREE.MeshStandardMaterial({color,roughness:.92,vertexColors:!kind});
    const mesh=new THREE.Mesh(mergeGeometries(parts),material);
    if(kind) mesh.userData.kind=kind;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    for(const g of parts) g.dispose();
    return mesh;
  }
  batch(stone,"wall","#a19073");
  batch(trim,"ashlar","#b0aa96");
  const ivy=foliage.finish();
  root.add(ivy);
  const flock=jackdaws(Array.from({length:8},(_,i)=>gate+teeth[i<4?0:1]![i%4]!+.62));
  root.add(flock.mesh);
  return { root, solids, update(px:number,pz:number,t:number,night:number) {
    const dist=Math.hypot(px-x,pz-z);
    ivy.visible=dist < 165;
    flock.update(t,dist,night);
  } };
}

// One small dynamic mesh for the entire colony. Wrists lead the wingtips,
// the tail forks and the body banks into the turn. Approaching the gate
// flushes a second group from the low curtain wall.
export function jackdaws(gateLevel:number[]) {
  const count=21, geo=new THREE.BufferGeometry();
  const positions=new THREE.BufferAttribute(new Float32Array(count*17*3),3).setUsage(THREE.DynamicDrawUsage);
  const indices:number[]=[], colors:number[]=[];
  for(let i=0;i<count;i++){
    const start=i*17;
    for(const n of [
      0,1,2, 0,2,3, 0,3,4, 0,4,1, 1,4,5, 1,5,2, 2,5,3, 3,5,4,
      5,6,7, 5,7,8, 2,6,5, 4,8,5,
      2,9,10, 2,10,5, 9,11,10, 10,11,12,
      4,13,14, 4,14,5, 13,15,14, 14,15,16
    ])indices.push(start+n);
    for(let n=0;n<17;n++) {
      const v=n===1?.26:n===9||n===13?.195:n===2||n===4?.155:.092;
      colors.push(v*.87,v*.94,v*1.08);
    }
  }
  geo.setAttribute("position",positions);
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,20,0),58);
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true}));
  mesh.name="Jackdaws";
  let rise=0, lastFlush=-100, lastUpdate=-100, armed=true;
  const update=(time:number,dist:number,night:number)=>{
    mesh.visible=dist<360 && night<.69;
    if(!mesh.visible || time-lastUpdate < (dist>100?.057:.016))return;
    if(dist>39) armed=true;
    if(armed && dist<22 && time-lastFlush>34 && rise<.02) { lastFlush=time; armed=false; }
    const age=time-lastFlush;
    rise=THREE.MathUtils.smoothstep(age,0,3.8)*(1-THREE.MathUtils.smoothstep(age,19,30));
    lastUpdate=time;
    for(let i=0;i<count;i++){
      const low=i<8, f=low ? rise : 1;
      const a=i*2.39+time*(.36+.043*(i%6)), rx=17+(i%6)*3.1;
      const radius=rx+4.4*Math.cos(time*.61+i);
      // Perched birds face out along the curtain. Turn into the tangent
      // during take-off without spinning around the perch every frame.
      const fixed = (i<4?-1:1)*.52 + .18*Math.sin(i*3.3);
      const blend = THREE.MathUtils.smoothstep(f,0,.35);
      const heading = blend>=1 ? a : Math.atan2(
        Math.sin(fixed)*(1-blend)+Math.sin(a)*blend, Math.cos(fixed)*(1-blend)+Math.cos(a)*blend);
      const ca=Math.cos(heading),sa=Math.sin(heading);
      const x=Math.cos(a)*radius*f+(i<4?-1:1)*(3.45+(i%4)*1.3)*(1-f);
      const z=Math.sin(a)*radius*f+15.48*(1-f);
      const y=(gateLevel[i] ?? 2.8)*(1-f)+(20+(i%5)*1.75+Math.sin(.92*time+i)*3.75)*f+8*Math.sin(Math.PI*f);
      const flap=time*(20+i%4)+i*4.8;
      const beat=low&&f<.96?1:THREE.MathUtils.smoothstep(Math.sin(2.15*time+i),-.73,.21);
      const elbow=(.17+.54*beat*Math.sin(flap))*f+1.31*(1-f);
      const wing=(.06+.84*beat*Math.sin(flap-.79))*f-1.42*(1-f);
      const bank=-.26*f;
      const cb=Math.cos(bank),sb=Math.sin(bank);
      const span=.94+(i%5)*.045;
      let j=i*17;
      function vertex(right:number,up:number,forward:number){
        const side=span*(cb*right-sb*up);
        positions.setXYZ(j++,x+ca*side-sa*forward,y+span*(sb*right+cb*up),z+sa*side+ca*forward);
      }
      vertex(0,.01,.33);vertex(0,.088,.15);vertex(-.081,0,.097);vertex(0,-.077,.098);vertex(.081,0,.097);
      vertex(0,.013,-.156);vertex(-.093,.01,-.29);vertex(0,0,-.24);vertex(.093,.01,-.29);
      for(let d=-1;d<=1;d+=2){
        const wrist=.27*Math.cos(elbow), lift=.27*Math.sin(elbow)*f;
        const tip=wrist+.35*Math.cos(wing), high=lift+.35*Math.sin(wing)*f;
        vertex(wrist*d,lift,.13);vertex(wrist*d,lift,-.103);
        vertex(tip*d,high,-.115);vertex(.83*tip*d,high*.89,-.184);
      }
    }
    positions.needsUpdate=true;
  };
  return {mesh,update};
}
