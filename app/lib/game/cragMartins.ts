import * as THREE from "three";

// The birds turn outside the two mouths of the passage and skim over the
// walker. Sample the full circuit by arc length once, including bank angles.
const V=THREE.Vector3;
export function cragMartins(floor: (u:number, v:number)=>number) {
  const count=11, size=384, speed=11.6;
  const curve=new THREE.CatmullRomCurve3([
    [0,4.2,-3],[-1.3,4.1,10],[-3.4,6.8,20],[.8,8.5,26],[8,9.3,21],[4,7,13],
    [1,5.1,5],[.5,3.8,-5],[-3.3,4.1,-19],[-5,7.2,-27],[-.8,10,-33],[6,9,-30],[6.5,7.1,-24],[2.5,5.8,-14],
  ].map(([u,y,v])=>new V(u,Math.max(y!,floor(u!,v!)+2.6),v)),true);
  // Check inside bends too. Allow for lateral sway and the downbeat.
  // Propagate the required climb into neighbouring samples before banking.
  const path = curve.getSpacedPoints(size);
  const minima = path.map(p => Math.max(p.y, 2.55 + Math.max(floor(p.x-.65,p.z),floor(p.x,p.z),floor(p.x+.65,p.z))));
  for (let i=0; i<size; i++) {
    for(let j=-15; j<=15; j++)
      path[i]!.y = Math.max(path[i]!.y,minima[(i+j+size)%size]! - .022*j*j);
  }
  path.pop();
  const flight = new THREE.CatmullRomCurve3(path,true);
  const pts=flight.getSpacedPoints(size), length=flight.getLength(), spacing=length/size;
  const orientations:THREE.Quaternion[]=[];
  const axis=new V(),velocity=new V(),orientation=new THREE.Quaternion();
  for(let i=0;i<size;i++){
    const tangent=velocity.subVectors(pts[(i+1)%size]!,pts[(i+size-1)%size]!).normalize();
    const turn=axis.subVectors(pts[(i+6)%size]!,pts[i]!);
    const bend=(tangent.x*turn.z-tangent.z*turn.x)/(18*spacing**2);
    const bank=THREE.MathUtils.clamp(Math.atan(bend*speed*speed/9.81),-1.09,1.09);
    orientations.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(
      -Math.asin(tangent.y),Math.atan2(tangent.x,tangent.z),bank,"YXZ")));
  }
  const geo=new THREE.BufferGeometry(),col:number[]=[], index:number[]=[];
  const back=new THREE.Color(0x5b483c),dark=new THREE.Color(0x322c25),chin=new THREE.Color(0xd4cac0);
  // A short, fan-shaped tail with pale spots and two joints per wing.
  const part=(tone:THREE.Color,...ids:number[])=>{
    const v=col.length/3;
    col.push(tone.r,tone.g,tone.b);
    for(let i=1;i<ids.length;i++) index.push(v,v+ids[i-1]!,v+ids[i]!);
  };
  for(let i=0;i<count;i++){
    part(back,2,1,3,4,2);part(chin,1,3);part(dark);part(dark);part(back);
    part(dark,1,2);part(back);part(back);
    for(let j=0;j<2;j++){
      part(back,1,2);part(back,1,2,3);part(dark);
      part(dark,1,2);part(dark);part(back);part(chin,1,2);part(chin);part(chin);
    }
  }
  const vert=new THREE.BufferAttribute(new Float32Array(col.length),3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position",vert); geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  geo.setIndex(index);
  geo.boundingSphere=new THREE.Sphere(new V(0,6,-3),33);
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true}));
  mesh.name="Roquerols";
  mesh.visible=false;
  const pos=new V();
  let k=0;
  function put(x:number,y:number,z:number){
    axis.set(x,y,z).applyQuaternion(orientation).add(pos);
    vert.setXYZ(k++,axis.x,axis.y,axis.z);
  }
  function update(t:number,near:boolean,night:number) {
    mesh.visible=near && night<.58;
    if(!mesh.visible)return;
    k=0;
    for(let i=0;i<count;i++){
      const q=((t*speed*(.97+.026*Math.sin(i))/length+i*.088)%1)*size;
      const j=Math.floor(q);
      orientation.copy(orientations[j]!).slerp(orientations[(j+1)%size]!,q-j);
      pos.lerpVectors(pts[j]!,pts[j+1]!,q-j);
      pos.x+=.6*Math.sin(i*2.7+.91*t);
      pos.y+=.62*Math.cos(i*3+.73*t);
      const flap=t*34+i*1.76, force=THREE.MathUtils.smoothstep(Math.sin(t*3+i*1.2),-.36,.33);
      const elbow=.08+Math.sin(flap)*.44*force, tip=elbow+.24*force*Math.sin(flap-.95);
      put(0,.026,0);put(0,-.021,.034);put(-.021,0,-.033);put(.023,0,-.033);put(0,0,.088);
      put(0,.001,-.029);put(-.047,.005,-.106);put(.047,.005,-.106);
      for(const s of [-1,1]){
        const wrist=.109*Math.cos(elbow)*s, high=.109*Math.sin(elbow);
        const outer=wrist+.094*s*Math.cos(tip), lift=high+.094*Math.sin(tip);
        put(.01*s,.01,.035);put(wrist,high,.032);put(.018*s,0,-.046);
        put(wrist,high,-.034);put(outer,lift,-.019);put(outer*.82,lift*.8,-.058);
        put(.013*s,.006,-.074);put(.026*s,.006,-.084);put(.013*s,.006,-.094);
      }
    }
    vert.needsUpdate=true;
  }
  return {mesh,update};
}
