import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Solid } from "./world3d";

// A fictional winter charcoal camp. The front of the hut faces down
// the slope. Local u follows the ridge, v runs from the bed to the door.
const X=166, Z=-620, Y=48.2;
const hx=-3.48, hz=-1.63;
const fireU=-1.52, fireV=4;
const point=(u:number,v:number):[number,number] => [X+hx+.6*u+.8*v,Z+hz-.8*u+.6*v];
// Two fire baskets flank the opening from the hut to the north path.
// Use the hut frame for planting, collisions, rendering and interactions.
export const signalPosts = [point(1.7,15.5),point(-1.7,30.5)] as const;
export function campTrail(x:number,z:number,extra=0) {
  if(x<X-2-extra || x>X+30+extra || z<Z-4-extra || z>Z+23+extra)return false;
  const dx=x-X-hx,dz=z-Z-hz;
  const u=dx*.6-dz*.8,v=dx*.8+dz*.6;
  return v>4 && v<37 && (Math.abs(u)<1.17+extra ||
    signalPosts.some(([px,pz])=>(x-px)**2+(z-pz)**2<(1.05+extra)**2));
}
export const camp = {
  x:X,z:Z,y:Y,point,
  hearth:point(fireU,fireV),
  indoors(x:number,z:number) {
    const dx=x-X-hx,dz=z-Z-hz;
    return Math.abs(dx*.6-dz*.8)<1.17 && Math.abs(dx*.8+dz*.6)<2.64;
  },
  headroom(x:number,z:number) {
    const dx=x-X-hx,dz=z-Z-hz;
    const u=Math.abs(dx*.6-dz*.8),v=dx*.8+dz*.6;
    if (u>1.3 || Math.abs(v)>2.98) return Infinity;
    const roof=(3.21+.171*v)*(1-u/2.63);
    return Y + Math.min(roof,v>2.22 ? 2.22 : Infinity);
  },
  clear(x:number,z:number) {
    return Math.abs(x-X)<9 && Math.abs(z-Z)<8 && (x-X)**2+1.32*(z-Z)**2<72;
  },
  ground(x:number,z:number,h:number) {
    // Include both supporting vertices under the kiln ladder, then blend into the hillside.
    return THREE.MathUtils.lerp(Y,h,THREE.MathUtils.smoothstep((x-X)**2+1.15*(z-Z)**2,10.5**2,18**2));
  },
};

// Move the few encroaching trunks out of the earthen yard. Leave its
// south and east sides open to the two sight lines along the trail.
export function campTree(x:number,z:number):[number,number] | undefined {
  if(campTrail(x,z,.92) && (x-X)**2+(z-Z)**2>11.6**2) {
    const dx=x-X-hx,dz=z-Z-hz;
    return point((dx*.6-dz*.8>0?1:-1)*(3.92+.83*Math.sin(z*1.1)),dx*.8+dz*.6);
  }
  if(Math.abs(x-X)>16 || Math.abs(z-Z)>16) return;
  if((x-X)**2+(z-Z)**2>11.6**2) return [x,z];
  const a=Math.sin(x*5+z*2)*1.22-.66;
  const r=12.4+Math.sin(z*1.6);
  return [X+Math.sin(a)*r,Z-Math.cos(a)*r];
}

const V=THREE.Vector3;
const tau=Math.PI*2;
type Shape=THREE.BufferGeometry;
type Stock=Shape[];
export function makeCamp(puff:THREE.Texture) {
  const root=new THREE.Group(),work=new THREE.Group();
  root.position.set(X,Y,Z);
  root.name="Charcoal camp";
  root.add(work);
  const solids:Solid[]=[];
  let seed=81295;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const wood:Stock=[],earth:Stock=[],cut:Stock=[],stones:Stock=[],brush:Stock=[],embers:Stock=[];
  const vec=(u:number,y:number,v:number)=>new V(hx+.6*u+.8*v,y,hz-.8*u+.6*v);
  // Logical and visible walls share the same local frame.
  const log=(stock:Stock,a:THREE.Vector3,b:THREE.Vector3,r:number,end=r*.84,n=7)=>{
    const dir=b.clone().sub(a);
    const g=new THREE.CylinderGeometry(end,r,dir.length(),n);
    const orient=new THREE.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize());
    const mid=a.clone().lerp(b,.5);
    stock.push(g.applyQuaternion(orient).translate(mid.x,mid.y,mid.z));
  };
  const paint=(g:Shape,r:number,b=.87,c=.7)=>{
    const cols=new Float32Array(g.attributes.position!.count*3);
    for(let i=0;i<cols.length;i+=3) {
      cols[i]=r;cols[i+1]=r*b;cols[i+2]=r*c;
    }
    return g.setAttribute("color",new THREE.BufferAttribute(cols,3));
  };
  const lump=(p:THREE.Vector3,w:number,h:number,d:number,shade:number)=>{
    const g=new THREE.DodecahedronGeometry(1).rotateX(rand()).rotateY(rand()*4)
      .scale(w,h,d).rotateY(rand()).translate(p.x,p.y,p.z);
    stones.push(paint(g,shade,.93,.8));
  };
  const colliders:Solid[]=[];
  function wall(a:number,v:number,r:number) {
    const [x,z]=point(a,v);
    colliders.push([x,z,r,3.24]);
  }
  // A fork of two cut trunks carries a ridge sloping back into the bank.
  // Offset side poles, earth and overlapping broom bundles shed rain.
  const up=(v:number)=>3.21+.171*v;
  log(wood,vec(0,up(-3.06),-3.06),vec(0,up(3.47),3.47),.17,.145,10);
  for(const s of [-1,1]) {
    const post=vec(s*1.95,-.14,2.77);
    log(wood,post,vec(s*.04,3.54,2.77),.153);
    log(wood,vec(s*.37,2.94,2.77),vec(-s*.23,4.14,2.77),.115,.08);
    for(let i=0;i<10;i++)wall(s*1.71,-2.61+i*.593,.366);
    for(let i=0;i<=16;i++) {
      const v=-2.89+i*.358+rand()*.04;
      log(wood,vec(s*(2.64+rand()*.18),-.16,v),vec(-s*.016,up(v)+.1,v),.089+rand()*.039);
      if(i%2===0) {
        const stake=vec(s*2.52,0,v);
        lump(stake,.37,.28+rand()*.15,.49,.5+rand()*.37);
      }
    }
    const edge=new THREE.PlaneGeometry(1,1,18,16);
    const pos=edge.attributes.position!,uv=edge.attributes.uv!;
    for(let i=0;i<pos.count;i++) {
      const v=(uv.getY(i)-.5)*6.07;
      const t=uv.getX(i);
      const u=(s===1?t:1-t);
      const p=vec(s*(u*2.88-.062),up(v)*(1-u)+.214-.39*u+rand()*.132,v);
      pos.setXYZ(i,p.x,p.y,p.z);
      uv.setXY(i,t*2,v*.39);
    }
    edge.computeVertexNormals();
    earth.push(paint(edge,1,.84,.59));
    // Brooms staggered along the slope. Use tapered triangles rather
    // than individual branches or alpha-tested foliage textures.
    for(let j=0;j<620;j++){
      const v=rand()*6.17-3.06,t=rand()*.81;
      const length=.125+rand()*.164;
      const bias=(rand()-.5)*.167;
      const strand=(q:number,a:number,y:number)=>vec(s*(q*2.88-.062),up(v)*(1-q)+.37-.39*q+y,v+a);
      const shade=.044+rand()*.103;
      const p0=strand(t,0,.03),p1=strand(t+.05,.06,.053),p2=strand(t+length,bias,-rand()*.13);
      const blade=new THREE.BufferGeometry().setFromPoints([p0,p1,p2]);
      blade.computeVertexNormals();
      brush.push(paint(blade,shade,.67+rand()*.34,.29+rand()*.14));
    }
  }
  for(let i=-4;i<=4;i++)wall(i*.445,-2.56,.342);
  for(let i=-13;i<=13;i++) {
    const u=i*.193;
    log(wood,vec(u,-.19,-2.84),vec(u,.22+up(-2.84)*(1-Math.abs(u)/2.69),-2.84),.122,.097);
  }
  for(const s of [-1,1]) for(let i=0;i<7;i++) {
    const u=s*(1.18+i*.206);
    log(wood,vec(u,-.2,2.68),vec(u,.1+up(2.68)*(1-Math.abs(u)/2.71),2.68),.139,.123);
  }
  log(wood,vec(-1.22,2.36,2.82),vec(1.22,2.29,2.82),.113);
  for(let i=-6;i<=6;i++){
    const u=i*.16;
    log(wood,vec(u,2.34,2.74),vec(u,up(2.74)*(1-Math.abs(u)/2.8)+.22,2.74),.103,.084);
  }
  for(const s of [-1,1])wall(s*1.43,2.72,.35);
  // A bed of straw held between poles. A wooden bench beside the hearth.
  for(const v of [-2.26,-.64])log(wood,vec(-1.69,.06,v),vec(1.66,.08,v),.085);
  for(let i=0;i<190;i++) {
    const u=rand()*2.9-1.45,v=-2.25+rand()*.98,h=.04+rand()*.055;
    const g=new THREE.BufferGeometry().setFromPoints([
      vec(u,h,v),vec(u+.141,h,v+.04),vec(u+rand()*.213,h+.045,v+.57+rand()*.13)]);
    g.computeVertexNormals();
    brush.push(paint(g,.27+rand()*.37,.65,.25));
  }
  log(wood,vec(-3.33,.22,4.87),vec(-3.07,.23,3.13),.232,.189,9);
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    lump(vec(fireU+.56*Math.sin(a),.056,fireV+.56*Math.cos(a)),.221,.133,.212,.43+rand()*.4);
  }
  for(let i=0;i<4;i++)log(wood,vec(fireU-.24+rand()*.48,.107,fireV-.36),vec(fireU-.24+rand()*.48,.14,fireV+.36),.078);
  solids.push([...camp.hearth,.48,.29]);
  for(let i=0;i<3;i++)solids.push([...point(-3.3+.11*i,4.7-.69*i),.31,.53]);
  // Ash-black banked earth over the timber. The only visible heat is
  // inside the eye at the top and the small vents, never an open bonfire.
  const kx=4.26,kz=-.46;
  const pile=(r:number,h:number,a:number)=>new V(kx+r*Math.sin(a),h,kz+r*Math.cos(a));
  const profile=[[3.22,-.22],[3,.19],[2.65,.91],[2.11,1.76],[1.27,2.52],[.86,2.68],[.35,2.68],[.26,2.54],[.23,2.2]] as const;
  const mound=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),44);
  const pos=mound.attributes.position!,uv=mound.attributes.uv!;
  const soot:number[]=[];
  for(let i=0;i<pos.count;i++) {
    const a=uv.getX(i)*tau, j=i%profile.length;
    const ridges=.022*Math.sin(8*a)+.014*Math.cos(a*11+pos.getY(i)*3);
    const p=pile(profile[j]![0]!*(1+ridges),pos.getY(i)+.07*Math.sin(a*7+j*.55),a);
    pos.setXYZ(i,p.x,p.y,p.z);uv.setXY(i,uv.getX(i)*8,uv.getY(i)*3);
    const shade=(.17+rand()*.28)*(j>6?.11:j===0?.34:1);
    soot.push(shade,shade*.92,shade*.97);
  }
  mound.setAttribute("color",new THREE.Float32BufferAttribute(soot,3));
  mound.computeVertexNormals();
  earth.push(mound);
  colliders.push([X+kx,Z+kz,2.88,2.68]);
  solids.push(...colliders);
  for(let i=0;i<32;i++) {
    const a=tau*i/32;
    lump(pile(3.09,.071,a),.19+rand()*.24,.126+rand()*.15,.288,.311+rand()*.38);
    if(i%3===0) {
      const base=pile(2.98,.379+rand()*.12,a);
      earth.push(paint(new THREE.SphereGeometry(.138,8,6).scale(1,.83,1).translate(base.x,base.y,base.z),.052));
      const p=pile(3.089,base.y,a);
      embers.push(new THREE.SphereGeometry(.064,7,5).scale(1,.54,1).translate(p.x,p.y,p.z));
    }
  }
  embers.push(new THREE.CylinderGeometry(.266,.24,.1,15).translate(kx,2.45,kz));
  // A pair of forked rails carry the steps up to the eye.
  const angle=1.63;
  const rung=(t:number,s:number)=>pile(4.09-t*3.48,-.04+t*2.83,angle)
    .add(new V(Math.cos(angle)*s,0,-Math.sin(angle)*s));
  for(const s of [-1,1])log(wood,rung(0,s*.37),rung(1.13,s*.37),.09,.064);
  for(let i=1;i<=9;i++)log(wood,rung(i*.109,-.49),rung(i*.109,.49),.054,.058);
  solids.push([rung(.08,0).x+X,rung(.08,0).z+Z,.41,.69]);

  // Stack of freshly cut billets, end grain across the path.
  for(let j=0;j<5;j++) for(let i=j;i<11-j;i++) {
    const a=new V(.51+(i-5)*.331,.145+j*.31,-4.58+rand()*.33);
    const b=a.clone().add(new V(.41,.013,-1.69-rand()*.52));
    const r=.142+rand()*.039;
    log(wood,a,b,r,r*.95,9);
    log(cut,a,a.clone().add(new V(-.008,0,.032)),r*.88,r*.86,9);
  }
  for(const u of [-.63,.88,2.18])solids.push([X+u,Z-5.22,.817,1.54]);
  // Dark staining fades into the actual terrain. One draw call, no
  // extra texture or fragment work on the rest of the landscape.
  const radial=new THREE.RingGeometry(0,8.35,54,18).rotateX(-Math.PI/2);
  const tint:number[]=[], ground=radial.attributes.position!;
  for(let i=0;i<ground.count;i++) {
    const u=ground.getX(i),v=ground.getZ(i)*.858;
    const r=Math.hypot(u,v/.858), d=Math.hypot(u-kx,v-kz);
    ground.setXYZ(i,u,.016,v);
    const charcoal=Math.max(0,1-Math.max(0,d-1.6)*.224);
    const dark=.019+.084*(1-charcoal)+rand()*.02;
    tint.push(dark,dark*.741,dark*.56,(.32+charcoal*.61+rand()*.16)*(1-THREE.MathUtils.smoothstep(r+rand()*1.27,6.12,8.35)));
  }
  radial.setAttribute("color",new THREE.Float32BufferAttribute(tint,4));
  const yard=new THREE.Mesh(radial,new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-2}));
  yard.receiveShadow=true;
  work.add(yard);
  function batch(stock:Stock,kind:string,color:number,vertexColors=false) {
    const mesh=new THREE.Mesh(mergeGeometries(stock),new THREE.MeshStandardMaterial({
      color,vertexColors,roughness:.94,side:stock===brush || stock===earth ? THREE.DoubleSide : THREE.FrontSide,
    }));
    if(kind)mesh.userData.kind=kind;
    mesh.castShadow=mesh.receiveShadow=stock!==embers;
    for(const g of stock)g.dispose();
    work.add(mesh);
    return mesh;
  }
  batch(wood,"trunk",0x634c38);
  batch(stones,"outcrop",0x7d7772,true);
  batch(cut,"movingWood",0xd2996a);
  batch(earth,"charcoal",0x826b56,true);
  batch(brush,"",0xffffff,true);
  const hearthGlow=new THREE.Mesh(new THREE.PlaneGeometry(5.1,5.1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:puff,color:0xff7c26,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
  hearthGlow.position.copy(vec(fireU,.026,fireV));
  work.add(hearthGlow);
  const coals=batch(embers,"",0x350f04);
  coals.material.emissive.set(0xff520d);
  // Many billows share one static mesh. The fine threads by the vents
  // spread out into a single, wind-sheared column visible over the ridge.
  const positions:number[]=[],uvs:number[]=[],tufts:number[]=[],indices:number[]=[];
  for(let i=0;i<60;i++) {
    const vent=i>=42;
    const a=3*(i%11)*tau/32;
    const p=pile(vent?3:.1,vent?.44:2.56,a);
    const seed=rand(),phase=i/42;
    for(let k=0;k<4;k++){
      positions.push(p.x,p.y,p.z);uvs.push(k%2,k>>1);tufts.push(seed,phase,+vent);
    }
    const j=i*4;
    indices.push(j,j+1,j+3,j,j+3,j+2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geo.setAttribute("tuft",new THREE.Float32BufferAttribute(tufts,3));
  geo.setIndex(indices);
  geo.boundingSphere=new THREE.Sphere(new V(8,13,0),24);
  const uniforms={uPuff:{value:puff},uTime:{value:0},uLight:{value:1}};
  const smoke=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec3 tuft;
      uniform float uTime;
      varying vec2 vUV; varying float opacity;
      void main(){
        float vent=tuft.z;
        float age=fract(uTime*mix(.061,.32,vent)+tuft.y+tuft.x*.026);
        float h=age*mix(26.,2.15,vent);
        float theta=tuft.x*6.28318;
        float radius=mix(.22+age*4.85,.13+age*.75,vent)*(.71+tuft.x*.65);
        vec3 p=position;
        p.y+=h;
        p.x+=h*(.085+.43*age+.07*sin(uTime*.44-2.6*age));
        p.xz+=vec2(cos(theta+h*.28),sin(theta+h*.28))*(radius*.58);
        p.xz+=vec2(sin(h*1.35-uTime*1.96),cos(h*.84-uTime*1.6))*radius*.23;
        p.y+=radius*(tuft.x-.5)*.7;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=(uv-.5)*radius*2.7;
        opacity=mix(.54,.235,vent)*smoothstep(0.,.04,age)*(1.-smoothstep(.15,1.,age))*smoothstep(.32,1.8,-mv.z);
        vUV=uv;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform sampler2D uPuff; uniform float uLight;
      varying vec2 vUV; varying float opacity;
      void main(){
        float density=texture2D(uPuff,vUV).a;
        vec3 hue=mix(vec3(.032,.039,.056),vec3(.59,.68,.71),uLight);
        gl_FragColor=vec4(hue*(.63+.59*vUV.y),density*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  root.add(smoke);
  function update(time:number,x:number,z:number,night:number) {
    const distance=(x-X)**2+(z-Z)**2;
    root.visible=distance<490**2;
    if(!root.visible)return;
    hearthGlow.material.opacity=(.07+night*.49)*(.86+.12*Math.sin(time*7.6)+.06*Math.sin(time*13));
    uniforms.uTime.value=time;
    uniforms.uLight.value=(1-night)*(1-night);
    coals.material.emissiveIntensity=(.29+night*1.6)*(.92+.14*Math.sin(time*5.2)+.09*Math.sin(time*11));
  }
  return {root,solids,update,colliders,hearthGlow};
}
