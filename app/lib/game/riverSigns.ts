import * as T from "three";

// A sewn trout on the ridge pole. The hoop and bridles stay fixed while
// the body fills and the two lobes of the tail move out of phase.
export function riverPennant() {
  const ring=24, rows=36, points:number[]=[], colors:number[]=[], indices:number[]=[];
  const dye=new T.Color();
  for(let i=0;i<=rows;i++) {
    const t=i/rows;
    const seam=T.MathUtils.smoothstep(t,.7,1);
    const r=.398+.092*Math.sin(Math.PI*t*1.6)-.218*t*t+.36*seam;
    for(let j=0;j<ring;j++) {
      const a=j*2*Math.PI/ring, v=Math.sin(a), w=Math.cos(a);
      const x=3.65*t-.58*seam**3*(1-Math.abs(v));
      points.push(x,v*r,w*r*(1-.83*seam));
      const eye=Math.hypot((t-.124)*3.65,(v-.21)*r);
      const stripe=i+(j%3===0?1:0);
      const color=i===0||i===2||i===8||i===10||i===27||i===34?0xffdda1:
        eye<.104?0x132d35:eye<.177?0xffe6af:
        i===1||i===9||i===28||v>.81?0x173f46:
        v<-.58?0xffbd66:i>10&&i<27&&stripe%4===0?0xff9a42:
        i>28?0xbc3624:0xe75120;
      dye.setHex(color).multiplyScalar(.91+.09*Math.sin(j*2.7)).toArray(colors,colors.length);
      if(i) {
        const k=i*ring+j, next=i*ring+(j+1)%ring;
        indices.push(k-ring,k,next,next,next-ring,k-ring);
      }
    }
  }
  const geo=new T.BufferGeometry();
  const pos=new T.Float32BufferAttribute(points,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute("position",pos);
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.boundingSphere=new T.Sphere(new T.Vector3(1.7,-.28,0),2.6);
  const cloth=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.92}));
  cloth.position.set(-1.14,6.12,0);
  cloth.name="Trout windsock";
  let last=-1;
  function wave(t:number) {
    // Limit far cloth uploads and retain normals along the sewn folds.
    if(t===last)return;
    last=t;
    for(let i=0;i<=rows;i++) {
      const u=i/rows;
      const sag=u*(.46+.18*Math.cos(2.2*t-7*u));
      const drift=u*(.45*Math.sin(1.3*t)+.26*Math.sin(4*t-8*u));
      const twist=.17*u*Math.cos(4.6*t-6*u);
      for(let j=0;j<ring;j++){
        const k=i*ring+j,y=points[3*k+1]!,z=points[3*k+2]!;
        pos.setXYZ(k,points[3*k]!,y-sag-twist*z,z+drift+twist*y);
      }
    }
    pos.needsUpdate=true;
  }
  wave(0);
  return {cloth,wave};
}

// One fish follows the feeding run in short bursts, working upstream.
// Both ends of every leap use the actual river level, even on old maps.
export function feedingRun(fish:T.Group, water:(x:number,z:number)=>number|null) {
  const group=new T.Group();
  const ripple=new T.Mesh(new T.RingGeometry(.88,1,44).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xe8f7f0,transparent:true,opacity:.5,depthWrite:false,side:T.DoubleSide}));
  fish.scale.setScalar(1.48);
  group.add(fish,ripple);
  const runs=([[1,319.7],[9,321.3],[18,322.5]] as const).flatMap(([x,z])=>{
    const start=water(x,z), end=water(x-2,z-.36);
    return start===null||end===null ? [] : [{x,z,start,end}];
  });
  group.visible=false;
  let age=0;
  function update(dt:number,px:number,pz:number,still:boolean) {
    group.visible=false;
    if(still || !runs.length || (px-4)**2+(pz-320)**2>25**2) { age=0; return; }
    age=(age+dt)%12;
    const time=age%4;
    if(time>=2) return;
    const {x,z,start,end}=runs[Math.floor(age/4)%runs.length]!;
    group.visible=true;
    const u=time/.89;
    fish.visible=u<1;
    if(fish.visible) {
      fish.position.set(x-2*u,start+(end-start)*u+3.89*u*(1-u)-.09,z-.36*u);
      fish.rotation.set(Math.atan2(3.89*(1-2*u)+end-start,2.032),Math.atan2(2,.36),.29*Math.sin(u*6.28),"YXZ");
    }
    const landing=u>=1, a=landing?time-.89:time;
    ripple.position.set(landing?x-2:x,(landing?end:start)+.038,landing?z-.36:z);
    ripple.scale.setScalar(.1+a*.86);
    ripple.material.opacity=(landing?.68:.38)*Math.max(0,1-a/(landing?1.11:.89))**2;
  }
  return {group,update};
}
