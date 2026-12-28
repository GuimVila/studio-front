import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid, Station } from "./world3d";

const tau = 2*Math.PI;
const V = THREE.Vector3;
const dir = Math.atan2(66,22);
const sx = Math.sin(dir), sz = Math.cos(dir);
export const chestnut = {
  x:-63,z:269,dir,
  point(u:number,v:number):[number,number] { return [-63+sz*u+sx*v,269-sx*u+sz*v]; },
  inside(x:number,z:number) { return (x+63)**2+(z-269)**2 < 1.35**2; },
  // Seed stores between the roots, all reachable from the open side.
  nuts:[[-2.8,3.8],[.27,5.6],[3.3,3.2]] as const,
};

export function groveTree(x:number,z:number) {
  if(x < -77 || x > 0 || z<255 || z>297) return;
  const u=(x+63)*sz-(z-269)*sx, v=(x+63)*sx+(z-269)*sz;
  // Preserve the outer framing trees. The gaps between them needn't
  // be straight, unlike the path across the farmyard.
  if(u*u+v*v<10.5**2) {
    const a=Math.atan2(u,v);
    const turn=Math.abs(a)<.52 ? (u<0?-1:1)*(.59+Math.abs(a)) : a;
    const r=10.63+Math.abs(Math.sin(x*2+z))*2.7;
    return chestnut.point(Math.sin(turn)*r,Math.cos(turn)*r);
  }
  if(v>5 && v<62 && Math.abs(u)<4.35+.65*Math.sin(v*.54))
    return chestnut.point(Math.sign(u||1)*(5.41+Math.abs(u)*.93),v+Math.sin(z));
}

type Sample = [number,number,number,number];
type Ground=(x:number,z:number)=>number;

export function makeChestnut(ground:Ground,season:Station) {
  const {x,z,point}=chestnut;
  const y=ground(x,z);
  const local=(u:number,v:number)=>ground(...point(u,v))-y;
  const group=new THREE.Group();
  group.name="Hollow chestnut";
  group.position.set(x,y,z);
  group.rotation.y=dir;
  const solids:Solid[]=[];
  let seed=38471;
  const R=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pos:number[]=[],uv:number[]=[],col:number[]=[],ids:number[]=[];
  const bark=(p:THREE.Vector3,u:number,v:number,shade:number)=>{
    pos.push(p.x,p.y,p.z);
    uv.push(u,v);
    col.push(shade,shade*.917,shade*.794);
  };
  const quad=(i:number,j:number,k:number,l:number,reverse=false)=>{
    if(reverse) ids.push(i,k,j,j,k,l);
    else ids.push(i,j,k,j,l,k);
  };
  // Two concentric corrugated shells with an irregular, narrowing split.
  // The cut edges face the entrance. A visitor can stand inside the bole.
  const profile:Sample[]=[
    [-.98,2.77,1.87,.71],[.14,2.64,1.88,.695],[.65,2.42,1.82,.73],
    [1.32,2.27,1.81,.736],[2.12,2.22,1.75,.672],[2.61,2.16,1.75,.538],
    [3.03,2.12,1.69,.351],[3.39,2.14,1.62,.212],[3.76,2.06,1.61,.088],
    [4.27,2.23,1.6,.052],[4.77,2.29,1.52,.092],[5.16,2.37,1.64,.18],
  ];
  const n=80;
  for(let j=0;j<profile.length;j++){
    const [h,o,inside,gap]=profile[j]!;
    for(let s=0;s<2;s++){
      for(let i=0;i<=n;i++){
        const k=i/n, a=gap+(tau-2*gap)*k+.051*Math.sin(h*3);
        const grain=.091*Math.cos(12*a-.52*h)+.047*Math.sin(22*a-.72*h)+.082*Math.cos(a*4+.4*h);
        const root=Math.max(0,1.2-h)*.31*Math.max(0,Math.sin(9*a+.46));
        const radius=s?inside+grain*.29:o+grain+root;
        const top=j===profile.length-1 ? .63*Math.sin(8*a)+.24*Math.cos(13*a) : .064*Math.cos(a*6.4);
        const p=new V(radius*Math.sin(a)-.028*h,h+top,radius*Math.cos(a)+.11*Math.sin(h));
        const shade=s ? .46+.14*Math.cos(a)+.13*Math.sin(h) : (.91+grain*1.17)*(.84+.16*THREE.MathUtils.smoothstep(h,0,1.6));
        bark(p,k*6+s*(radius-o)*.43,h*.418,shade);
        if(j && i){
          const d=pos.length/3-1,t=d-2*(n+1);
          quad(t-1,t,d-1,d,!!s);
        }
      }
    }
  }
  for(const end of [0,n]){
    for(let j=1;j<profile.length;j++){
      const lo=(j-1)*2*(n+1)+end, hi=lo+2*(n+1);
      quad(lo,lo+n+1,hi,hi+n+1,end===0);
    }
  }
  const last=(profile.length-1)*2*(n+1);
  for(let i=last;i<last+n;i++)quad(i,i+1,i+n+1,i+n+2);
  for(let i=0;i<=17;i++){
    const a=.87+(tau-1.74)*i/17;
    solids.push([...point(2.15*Math.sin(a),2.15*Math.cos(a)),.416]);
  }

  // Test only the trunk, never branches or low roots. A normal third-person
  // arm is wider than the hollow. Trace towards the eye on both sides of
  // the entrance, allowing an unobstructed view through the split.
  const walls=solids.slice();
  function armLength(px:number,pz:number,dx:number,dz:number,limit:number) {
    if((px-x)**2+(pz-z)**2>(limit+3.1)**2)return limit;
    for(const [wx,wz,r] of walls) {
      const vx=wx-px,vz=wz-pz;
      const along=vx*dx+vz*dz;
      if(along<=0 || along>limit+1)continue;
      const chord=(r+.37)**2-(vx*dz-vz*dx)**2;
      if(chord>0) limit=Math.min(limit,Math.max(.05,along-Math.sqrt(chord)));
    }
    return limit;
  }

  // Parallel-transport the cross-section down a branch so that the
  // bark and ridges follow the grain, even where an old limb doubles back.
  function limb(path:Sample[],sides:number,facets:number) {
    const points=path.map(([u,h,v])=>new V(u,h,v));
    const curve=new THREE.CatmullRomCurve3(points);
    const frames=curve.computeFrenetFrames(facets,false);
    const reps=Math.max(.31,Math.ceil(path[0]![3]*tau*.48));
    const length=curve.getLength(),phase=R()*tau;
    for(let j=0;j<=facets;j++){
      const t=j/facets;
      const p=curve.getPointAt(t),axis=frames.normals[j]!,bin=frames.binormals[j]!;
      const u=t*(path.length-1),k=Math.min(path.length-2,Math.floor(u));
      const r=THREE.MathUtils.lerp(path[k]![3],path[k+1]![3],u-k);
      for(let i=0;i<=sides;i++){
        const a=tau*i/sides;
        const ridge=.067*Math.sin(5*a+phase+t*4)+.04*Math.sin(3*a+phase-t*2);
        const v=p.clone().addScaledVector(axis,r*(1+ridge)*Math.cos(a)).addScaledVector(bin,r*(1+ridge)*Math.sin(a));
        bark(v,reps*i/sides,t*length*.46,.9+ridge*1.53);
        if(i && j) {
          const d=pos.length/3-1;
          quad(d-sides-2,d-sides-1,d-1,d);
        }
      }
    }
  }

  for(let i=0;i<13;i++){
    const a=.82+(tau-1.64)*(i+R()*.38)/13, reach=3.98+R()*2.49;
    const root:Sample[]=[];
    for(const [d,h,r] of [[2.08,1.74,.34],[2.32,.8,.58],[2.84,.22,.46],[3.61,.08,.28],[reach,-.19,.06]] as [number,number,number][]) {
      const turn=a+.29*Math.sin(d*1.7+i)*Math.max(0,d-2)*.34;
      const u=d*Math.sin(turn),v=d*Math.cos(turn);
      root.push([u,h+local(u,v),v,r*(.74+.39*R())]);
    }
    limb(root,11,10);
    // Keep the taller portion of each root solid. Only its low tip can be jumped.
    solids.push([...point(root[2]![0],root[2]![2]),.447,.78]);
  }

  const leafPos:number[]=[], leafCol:number[]=[], leafIds:number[]=[];
  const palette = season==="spring" ? [0x7d9940,0xacc85c,0xa0b342] :
    season==="summer" ? [0x607a2c,0x759039,0x435f2a] :
    season==="autumn" ? [0xe19a20,0xd66f18,0xedbe44] : [0x92572b,0x7f4618,0xbb7132];
  const colours=palette.map(k=>new THREE.Color(k));
  function leaf(origin:THREE.Vector3,angle:number,tilt:number,length:number,shade:number) {
    const start=leafPos.length/3, s=Math.sin(angle), b=Math.cos(angle);
    const tint=colours[Math.floor(R()*3)]!;
    const vec=(a:number,w:number,h:number,l:number)=>{
      leafPos.push(origin.x+length*(s*a+b*w),origin.y+length*(a*tilt+h),origin.z+length*(b*a-s*w));
      leafCol.push(tint.r*l*shade,tint.g*l*shade,tint.b*l*shade);
    };
    vec(0,0,0,.4);vec(.47,-.158,-.05,.82);vec(.47,0,.08,1.08);vec(.47,.158,-.054,.94);vec(1,0,-.171,1.12);
    leafIds.push(start,start+1,start+2,start,start+2,start+3,start+2,start+1,start+4,start+2,start+4,start+3);
  }

  for(let i=0;i<8;i++){
    const a=tau*(i+.33+.12*R())/8;
    const spread=i===4?3.7:5.82+R()*2.13;
    const crown=i===4?14.1:i===6?8.5:9.6+R()*3.24;
    const position=(d:number,angle:number,h:number,r:number):Sample=>[Math.sin(angle)*d,h,Math.cos(angle)*d,r];
    const main:Sample[]=[
      position(1.71,a,3.8,.64),position(1.92,a,5.21,.86),
      position(2.84,a-.147,6.45,.64),position(spread*.76,a+.131,crown*.74,.411),
      position(spread*.78,a+.051,crown*.917,.224),position(spread,a,crown,.036),
    ];
    limb(main,16,19);
    for(let k=0;k<6;k++){
      const origin=main[2+Math.floor(k*.5)]!,sign=k%2?-1:1;
      const turn=a+sign*(.44+R()*.83),dx=Math.sin(turn),dz=Math.cos(turn);
      const length=2.26+R()*1.75, rise=.94+R()*2.63;
      const arm:Sample[]=[
        [origin[0],origin[1],origin[2],.247],
        [origin[0]+dx*length*.46,origin[1]+rise*.25,origin[2]+dz*length*.46,.159],
        [origin[0]+dx*length*.71+dz*.37,origin[1]+rise*.71,origin[2]+dz*length*.71-dx*.37,.092],
        [origin[0]+dx*length,origin[1]+rise,origin[2]+dz*length,.012],
      ];
      limb(arm,7,8);
      for(let j=0;j<6;j++){
        const base=arm[1+Math.floor(j/2)]!, az=turn+((j%2)?-1:1)*(.65+.9*R());
        const l=.8+R()*1.32, height=.54+R()*1.46, wx=Math.sin(az)*l,wz=Math.cos(az)*l;
        const knot=new V(base[0]+wx*.43,base[1]+height*.38,base[2]+wz*.43);
        const tip=new V(base[0]+wx,base[1]+height,base[2]+wz);
        limb([[base[0],base[1],base[2],.069],[knot.x,knot.y,knot.z,.039],[tip.x,tip.y,tip.z,.004]],5,4);
        for(let k=0;k<4;k++){
          const a0=az+1.91*k, from=knot.clone().lerp(tip,k*.26);
          const out=new V(Math.sin(a0)*.81,.16+.52*R(),Math.cos(a0)*.81);
          const dest=from.clone().add(out);
          limb([[from.x,from.y,from.z,.026],[dest.x,dest.y,dest.z,.004]],3,1);
          // Keep the branch structure deterministic as the seasons change.
          const hold=R();
          for(let t=0;t<14;t++){
            const angle=a0+((t%2)?1:-1)*(.6+R()*1.03),droop=R()*.97-.47,len=.3+.24*R();
            const p=from.clone().addScaledVector(out,t/14);
            if(season!=="winter" || (hold<.083 && t>7))leaf(p,angle,droop,len,.68+.037*p.y);
            else R();
          }
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  geo.setIndex(ids);
  geo.computeVertexNormals();
  const trunk=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:"#725137",vertexColors:true,roughness:.97}));
  trunk.userData.kind="oldBark";
  trunk.castShadow=trunk.receiveShadow=true;
  group.add(trunk);
  const canopy=new THREE.BufferGeometry();
  canopy.setAttribute("position",new THREE.Float32BufferAttribute(leafPos,3));
  canopy.setAttribute("color",new THREE.Float32BufferAttribute(leafCol,3));
  canopy.setIndex(leafIds);
  canopy.computeVertexNormals();
  const leaves=new THREE.Mesh(canopy,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.84}));
  leaves.castShadow=leaves.receiveShadow=true;
  group.add(leaves);

  // A working lantern hung from a square hook on the inner wall.
  const metal:THREE.BufferGeometry[]=[];
  const iron=(u:number,h:number,v:number,w:number,l:number,d:number)=>{
    metal.push(new THREE.BoxGeometry(w,l,d).translate(u,h,v));
  };
  const lampX=-.71;
  iron(lampX,2.52,-1.22,.079,.084,1.04);
  iron(lampX,2.39,-.78,.036,.33,.041);
  for(const a of [-.169,.169])for(const b of [-.169,.169])iron(lampX+a,1.98,-.78+b,.021,.424,.021);
  iron(lampX,1.748,-.78,.387,.07,.387);
  metal.push(new THREE.CylinderGeometry(.089,.312,.149,4).rotateY(Math.PI*.25).translate(lampX,2.253,-.78));
  const frame=new THREE.Mesh(mergeGeometries(metal),new THREE.MeshStandardMaterial({color:"#6f4a24",metalness:.48,roughness:.62}));
  for(const piece of metal) piece.dispose();
  const lamp=new THREE.Mesh(new THREE.BoxGeometry(.331,.408,.331),new THREE.MeshStandardMaterial({
    color:"#ffe7b6",emissive:"#ffad4c",emissiveIntensity:2.55,
  }));
  lamp.position.set(lampX,1.977,-.78);
  group.add(frame,lamp);
  // Bake a warm pool on the surrounding wood. No extra light needs to
  // be evaluated on the rest of the landscape.
  const shade=geo.getAttribute("color");
  for(let i=0;i<shade.count;i++){
    const dx=pos[i*3]!-lampX,dy=pos[i*3+1]!-lamp.position.y,dz=pos[i*3+2]!+.78;
    const glow=Math.max(0,1-(dx*dx+dy*dy+dz*dz)/4)**2;
    shade.setXYZ(i,shade.getX(i)+glow*4.9,shade.getY(i)+glow*1.72,shade.getZ(i)+glow*.52);
  }
  const clock={value:0};
  leaves.material.onBeforeCompile=shader=>{
    shader.uniforms.uBreeze=clock;
    shader.vertexShader="uniform float uBreeze;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      transformed.x += .048*sin(position.x*.56 + position.z*.4 + uBreeze*1.38);
      transformed.y += .035*cos(position.y*3.1 + uBreeze*2.15);
    `);
  };
  leaves.material.customProgramCacheKey=()=>"chestnut-leaves";
  function update(time:number,px:number,pz:number,night:number,reduced=false) {
    const d2=(px-x)**2+(pz-z)**2;
    group.visible=d2<285*285;
    if(!group.visible)return;
    frame.visible=lamp.visible=d2<110*110;
    lamp.material.emissiveIntensity=2.31+night*1.4+(reduced?0:.18*Math.sin(time*7.68));
    clock.value=reduced?0:time;
  }
  return {group,solids,update,armLength};
}
