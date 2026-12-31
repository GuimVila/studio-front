import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";
import type { Clearing } from "./plantPatches";

// Local +Z points down the bank. Leave the ford to the west entirely open.
const x=-3.82, z=310.05, rot=-.29, c=Math.cos(rot), s=Math.sin(rot);
const point=(u:number,v:number):[number,number] => [x+c*u+s*v,z-s*u+c*v];
export const rackPlot: Clearing = [x,z,rot,2.1,1.02];

// Keep the current species, scale and felling ID. These two trees used to
// stand directly behind one another as seen from the courtyard.
// Turn the pair on the near bank back from the reach of the fishing line.
export function bankTree(px:number,pz:number):[number,number] | undefined {
  if (pz>309 && pz<311 && px< -10 && px> -14) return [px-1.42,pz-3.1];
  if (pz<294 || pz>309) return;
  // Two separate sightlines from the courtyard. Leave the space
  // between the gear and the mill wooded beyond the first bend.
  const west=2.05-(pz-290.8)*.33;
  const east=3+(pz-291)*.66;
  const u=px-west;
  if(u < -5.3 || u > 5.5) return;
  if(u<=2) {
    const z=pz-1.6+Math.sin(px*4);
    // Keep room for the footpath to the ford on the other diagonal.
    const ford=2.05-(z-290.8)*.478;
    return [Math.min(west-6.1+u*.58,ford-5.15),z];
  }
  return [east+4.8+.51*(u-2),pz-.7+Math.sin(px*3)];
}

// Only reach the gear on its open side, standing on the same bank.
// The steep channel and the roof are both out of reach.
export function besideRack(px:number,py:number,pz:number,base:number) {
  const u=c*(px-x)-s*(pz-z), v=s*(px-x)+c*(pz-z);
  return v>.48 && v<3.65 && Math.abs(py-base)<1.17 && (u+1.35)**2+(v-.6)**2<3.15**2;
}

// The bank between the stand and the ford has an unobstructed view
// downstream. Frame the player and float together from over the water.
export function bankView(p:{x:number;y:number;z:number}, float:T.Vector3, aspect:number) {
  const u=c*(p.x-x)-s*(p.z-z), v=s*(p.x-x)+c*(p.z-z);
  if(u < -8 || u>4 || v<.4 || v>4.4 || float.z<p.z+1) return null;
  return frameCast(p,float,aspect,s,c,1);
}

// At a feeding reach, use the side of the line the camera is already on.
// The player can still orbit or zoom to release the framing immediately.
export function poolView(p:{x:number;y:number;z:number}, float:T.Vector3, aspect:number, eye:T.Vector3) {
  const dx=float.x-p.x, dz=float.z-p.z, reach=Math.hypot(dx,dz);
  if(reach<1)return null;
  const side=(eye.z-p.z)*dx-(eye.x-p.x)*dz;
  return frameCast(p,float,aspect,dx/reach,dz/reach,side>=0?1:-1);
}

function frameCast(p:{x:number;y:number;z:number}, float:T.Vector3, aspect:number, dx:number,dz:number,side:number) {
  const narrow=1-T.MathUtils.smoothstep(aspect,.47,1.05);
  const target=new T.Vector3(p.x,p.y+1.35,p.z).lerp(float,.48+.065*narrow);
  target.y-=.3+.64*narrow;
  const reach=Math.hypot(float.x-p.x,float.z-p.z);
  const across=7.6*side, out=5.6+narrow*Math.max(5,reach+.75);
  const eye=target.clone().add(new T.Vector3(-dz*across+dx*out,4.24+2.6*narrow,dx*across+dz*out));
  // Close in along the same sight line as the float leaves the water.
  // Aim at the middle of the action, not the swinging hook itself.
  const nearTarget=new T.Vector3(p.x,p.y+.83,p.z);
  nearTarget.x+=(float.x-p.x)*1.14/reach;
  nearTarget.z+=(float.z-p.z)*1.14/reach;
  const nearEye=new T.Vector3().subVectors(eye,target).setLength(4.05+2.35*narrow).add(nearTarget);
  return {eye,target,nearEye,nearTarget,focus:target.clone()};
}

export function makeFishingRack(ground:(x:number,z:number)=>number, owned:boolean, halo?:T.Texture) {
  const y=ground(x,z), root=new T.Group();
  root.name="Fishing rack";
  root.position.set(x,y,z);
  root.rotation.y=rot;
  const local=(u:number,v:number)=>ground(...point(u,v))-y;
  const V=T.Vector3, wood:T.BufferGeometry[]=[], gear:T.BufferGeometry[]=[], spare:T.BufferGeometry[]=[];
  const pole=(a:T.Vector3,b:T.Vector3,r:number,end=r,segments=8)=>{
    const dir=b.clone().sub(a);
    const g=new T.CylinderGeometry(end,r,dir.length(),segments);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize()));
    return g.translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5);
  };
  function tint(g:T.BufferGeometry,hex:number,batch=gear) {
    const tone=new T.Color(hex), n=g.getAttribute("position").count;
    const colors=new Float32Array(3*n);
    for(let i=0;i<n;i++)tone.toArray(colors,3*i);
    g.setAttribute("color",new T.BufferAttribute(colors,3));
    batch.push(g);
  }
  const rope=0xbd925d, dark=0x433327;
  const top=(u:number)=>3.42-.278*u;
  const solids:Solid[]=[];
  for(const u of [-1.76,1.76]) {
    const h=top(u);
    // Lashed pairs cross under the ridgeline. Both feet follow the slope.
    for(const side of [-1,1]) {
      const v=side*.75, floor=local(u,v);
      wood.push(pole(new V(u,floor-.2,v),new V(u,h+.32,-v*.084),.104,.068,10));
      solids.push([...point(u,v*.83),.2,h+.32-floor]);
    }
    for(let j=0;j<5;j++)tint(new T.TorusGeometry(.146,.023,5,16).rotateX(1.48)
      .translate(u,h-.19+j*.042,0),j%2?rope:0x986937);
  }
  // Extend the crossed uprights above the canvas. Three lines keep
  // the windsock's mouth open even when the wind drops.
  const mast=new V(-1.76,6.12,0);
  wood.push(pole(new V(-1.76,top(-1.76)-.3,0),new V(-1.76,6.45,0),.073,.043,10));
  for(let i=0;i<3;i++){
    const a=2*Math.PI*i/3;
    tint(pole(mast,new V(-1.14,6.12+.398*Math.sin(a),.398*Math.cos(a)),.013,.009,5),rope);
  }
  tint(new T.TorusGeometry(.398,.023,6,24).rotateY(Math.PI/2).translate(-1.14,6.12,0),rope);
  wood.push(pole(new V(-2.01,top(-2.01),0),new V(2.01,top(2.01),0),.093,.071,10));
  for(const side of [-1,1])
    wood.push(pole(new V(-1.91,2.29,side*.88),new V(1.91,1.85,side*.88),.044));
  for(const u of [-1.76,1.76]) {
    const h=2.07-u*.125;
    wood.push(pole(new V(u,h,-.97),new V(u,h,.97),.051));
  }

  // Weathered oilcloth. The raised hems, folds, panel seams and narrow
  // woven bands share the same continuous surface on either side.
  for(const side of [-1,1]){
    const cols=64, rows=16, vertices:number[]=[], colors:number[]=[], indices:number[]=[], uv:number[]=[];
    for(let i=0;i<=cols;i++){
      const u=(i/cols-.5)*3.46;
      const sag=1-(2*i/cols-1)**2;
      for(let j=0;j<=rows;j++) {
        const f=j/rows;
        const pleat=.019*Math.sin(u*19+f*2)+.012*Math.cos(u*32-f*3)+(i%16===0?.025:0);
        const ridge=top(u)+.115;
        const edge=2.14-.125*u-.21*sag;
        vertices.push(u,ridge+(edge-ridge)*f-.14*Math.sin(Math.PI*f)+pleat*f,
          side*(.025+f*.947+pleat*Math.sin(f*2.9)));
        uv.push(i/cols,f);
        const stripe=i===2||i===62||j===14;
        const tone=new T.Color(stripe?0xf3cb88:j===16||i%16===0?0x943327:0xd54d25);
        tone.multiplyScalar(.93+pleat*3+.07*Math.cos(i*.76+j*.9)).toArray(colors,colors.length);
        if(i && j) {
          const k=i*(rows+1)+j;
          indices.push(k-rows-2,k-rows-1,k,k-rows-2,k,k-1);
        }
      }
    }
    const cloth=new T.BufferGeometry();
    cloth.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    cloth.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    cloth.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    cloth.setIndex(indices);
    cloth.computeVertexNormals();
    gear.push(cloth);
  }
  // Workbench, bracing, a willow creel with a carrying loop, a coil of
  // line and a drying net with a bowed headrope and individual corks.
  for(let i=-1;i<=1;i++) wood.push(new T.BoxGeometry(3.47,.085,.244).translate(0,.82,.253*i));
  for(const u of [-1.27,1.27]) for(const v of [-.26,.26]){
    wood.push(pole(new V(u,local(u,v)-.13,v),new V(u,.8,v),.069));
    wood.push(pole(new V(u,.35,v),new V(u*.61,.78,v),.046));
  }
  for(const u of [-1.4,-.7,0,.7,1.4])solids.push([...point(u,0),.4,.91-local(u,0)]);
  for(let j=0;j<12;j++) {
    const r=.257+.065*Math.sin(Math.PI*j/11);
    tint(new T.TorusGeometry(r,.024,5,24).rotateX(Math.PI/2).scale(1.16,1,.8)
      .translate(.9,.884+j*.041,0),j%2?0xa66936:0xd69b58);
  }
  for(let i=0;i<16;i++){
    const a=2*Math.PI*i/16;
    tint(pole(new V(.9+.31*Math.cos(a),.88,.21*Math.sin(a)),
      new V(.9+.31*Math.cos(a),1.35,.21*Math.sin(a)),.016,.016,5),0x79502e);
  }
  tint(new T.TorusGeometry(.306,.026,6,16,Math.PI).translate(.9,1.32,0),dark);
  for(let i=0;i<5;i++)tint(new T.TorusGeometry(.225+.01*(i%2),.021,6,22).rotateX(1.57)
    .translate(-.14,.886+i*.038,.016*i),rope);
  const net=(u:number,v:number)=>new V(1.57-u*1.41,1.88+.12*u-.34*Math.sin(u*Math.PI)-.68*v,
    -.6-.08*Math.sin(u*Math.PI)+v*.16);
  for(let i=0;i<12;i++){
    const a=net(i/12,0), b=net((i+1)/12,0);
    tint(pole(a,b,.012),rope);
    if(i%2===0)tint(new T.SphereGeometry(.052,8,6).scale(1.47,.87,.94).translate(a.x,a.y,a.z),0xc47a3f);
    for(let j=0;j<5;j++) for(const d of [0,1])
      tint(pole(net(i/12,(j+d)/5),net((i+1)/12,(j+1-d)/5),.005,.005,3),0x817762);
  }
  tint(pole(net(1,0),new V(.16,2.12,-.88),.015),rope);
  tint(pole(net(0,0),new V(1.76,1.87,-.35),.015),rope);

  // The rod leans into the fork lashed to the outer leg. Its length
  // matches the hand-held rod. The fork stays behind after collection.
  const handle=new V(-1.37,local(-1.37,.64),.64), tip=new V(-2.36,2.18,.74);
  const peg=handle.clone().lerp(tip,.51);
  tint(pole(new V(-1.76,peg.y,.51),peg,.034),dark);
  tint(new T.TorusGeometry(.065,.017,5,14).rotateX(1.57).translate(peg.x,peg.y,peg.z),rope);
  tint(pole(handle,tip,.037,.011),0xc89458,spare);
  tint(pole(handle,handle.clone().lerp(tip,.19),.052),0x543829,spare);
  const bob=tip.clone().add(new V(0,-.96,0));
  tint(pole(tip,bob,.005),0xd9c298,spare);
  for(const side of [-1,1])
    tint(new T.SphereGeometry(.073,10,5,0,Math.PI*2,side>0?0:Math.PI/2,Math.PI/2)
      .scale(1,1.78,1).translate(bob.x,bob.y,bob.z),side>0?0xff3d1e:0xfff0cc,spare);

  const lx=-1.24, ly=1.665, lz=.856;
  tint(pole(new V(lx,2.24,lz),new V(lx,ly+.23,lz),.015),dark);
  for(const sign of [-1,1]){
    tint(new T.CylinderGeometry(.165,.173,.06,8).translate(lx,ly+sign*.19,lz),dark);
    for(const side of [-1,1])tint(new T.CylinderGeometry(.014,.014,.37,5)
      .translate(lx+.097*sign,ly,lz+.097*side),dark);
  }
  tint(new T.CylinderGeometry(.067,.204,.123,8).translate(lx,ly+.266,lz),0x724827);
  function batch(parts:T.BufferGeometry[], mat:T.Material) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.castShadow=mesh.receiveShadow=true;
    for(const g of parts)g.dispose();
    root.add(mesh);
    return mesh;
  }
  batch(wood,new T.MeshStandardMaterial({color:0x94613a})).userData.kind="wood";
  const cloth=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89});
  batch(gear,cloth);
  const rod=batch(spare,cloth);
  rod.name="Spare rod";
  rod.visible=!owned;
  const glass=new T.MeshStandardMaterial({color:0xf9af4b,emissive:0xff9931});
  const lamp=batch([new T.CylinderGeometry(.135,.135,.36,8).translate(lx,ly,lz)],glass);
  lamp.castShadow=false;
  const glow=new T.Sprite(new T.SpriteMaterial({map:halo??null,color:0xffac55,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  glow.position.set(lx,ly,lz);
  glow.scale.setScalar(2.5);
  glow.userData.noAO=true;
  const light=new T.PointLight(0xffa253,0,4.7);
  light.position.copy(glow.position);
  root.add(glow,light);
  function update(px:number,pz:number,night:number) {
    const d2=(px-x)**2+(pz-z)**2;
    root.visible=d2<185**2;
    if(!root.visible)return;
    const dusk=T.MathUtils.smoothstep(night,.025,.55);
    glass.emissiveIntensity=.08+3.1*dusk;
    glow.visible=!!halo && dusk>.01;
    glow.material.opacity=dusk*.66;
    light.intensity=7*dusk*(1-T.MathUtils.smoothstep(d2,22**2,36**2));
  }
  return {root,rod,solids,light,update};
}
