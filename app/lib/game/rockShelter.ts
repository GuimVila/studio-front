import * as THREE from "three";
import type { Solid } from "./world3d";

export type Alcove = { x:number; z:number; dir:number; fx:number; fz:number; floor:number };
type Ground = (x:number,z:number) => number;
const blend = THREE.MathUtils.smoothstep;

// The floor is a continuous part of the landscape. Local v points downhill,
// towards daylight. Both the player and the renderer sample this cut.
export function cutShelter(c:Alcove,x:number,z:number,height:number) {
  const u = Math.abs((x-c.x)*c.fz - (z-c.z)*c.fx);
  const v = (x-c.x)*c.fx + (z-c.z)*c.fz;
  if (u>=8 || v<=-7 || v>=7) return height;
  const weight = (1-blend(u,3.8,8)) * blend(v,-7,-3.6) * (1-blend(v,1.3,7));
  const shelf = c.floor + .064*(2-v) + .023*Math.sin(x*1.35+z);
  return height+(shelf-height)*weight;
}

export function sheltered(c:Alcove,x:number,z:number) {
  if(Math.abs(x-c.x)>6 || Math.abs(z-c.z)>6) return false;
  const v=(x-c.x)*c.fx+(z-c.z)*c.fz;
  return v>=-3.1 && v<2.8 && Math.abs((x-c.x)*c.fz-(z-c.z)*c.fx)<2.4;
}

export function rockShelter(c:Alcove,ground:Ground) {
  const group = new THREE.Group();
  group.position.set(c.x,c.floor,c.z);
  group.rotation.y=c.dir;
  group.name="Rock shelter";
  const solids:Solid[]=[];
  const X=(u:number,v:number)=>c.x+c.fz*u+c.fx*v;
  const Z=(u:number,v:number)=>c.z-c.fx*u+c.fz*v;
  const support=(u:number,v:number)=>ground(X(u,v),Z(u,v))-c.floor;
  let seed=(c.x*7111+c.z*9769)>>>0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pos:number[]=[], colour:number[]=[], ids:number[]=[];
  const dip=(random()-.5)*.24;
  const power=.33+.52*random();
  const lean=random()<.5?-1:1;
  const windbreak = c.x===66 || c.x===-285 || c.x===-393;
  const curl=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),power);

  // Fractured beds. A persistent ring profile gives a common joint line
  // through the bevels, with independent widths, tilt and weathering.
  function bed(x:number,z:number,base:number,top:number,w:number,d:number,angle:number,shade:number) {
    const n=14, start=pos.length/3, a=Math.cos(angle), b=Math.sin(angle);
    const shape=Array.from({length:n},(_,i)=>{
      const theta=(i+random()*.37)*2*Math.PI/n;
      return [curl(Math.cos(theta))*(.91+random()*.14),curl(Math.sin(theta))*(.89+random()*.17)] as const;
    });
    const depth=top-base, skew=.12*depth*(random()-.5);
    for(let j=0;j<4;j++) {
      const t=[0,.18,.77,1][j]!, k=j===0?.81:j===3?.79:1;
      for(let i=0;i<n;i++) {
        const [r,s]=shape[i]!;
        const u=(r*w*a-s*d*b)*(k+.055*random())+skew*t;
        const v=(r*w*b+s*d*a)*(k+.052*random());
        const y=base+(t+.056*(random()-.5))*depth + dip*u + .067*v;
        const px=x+u, pz=z+v;
        pos.push(px,y,pz);
        const light=.39+.66*blend(pz+.34*Math.abs(px),-2.7,3.3);
        const grain=shade*(.86+.25*random())*light*(.67+.33*blend(t,0,.8));
        const moss = blend(t,.61,.97)*blend(v,-.1,.4)*random();
        colour.push(grain*(1-.47*moss),grain*(.95-.17*moss),grain*(.9-.53*moss));
        if(j>0) {
          const prev=start+(j-1)*n, l=prev+i, rgt=prev+(i+1)%n;
          ids.push(l,l+n,rgt,rgt,l+n,rgt+n);
        }
      }
    }
    for(let i=1;i<n-1;i++){
      const end=start+3*n;
      ids.push(start,start+i,start+i+1,end,end+i+1,end+i);
    }
  }
  // The rock faces go into the slope. The recess stays open all the way
  // to its back, including around the player's feet and the camera.
  const ledge=4.2+random()*.6;
  bed(0,-5.7,-1,6.6,5.75,2.38,.05,.79);
  for(let i=-2;i<=2;i++) solids.push([X(1.71*i,-4.75),Z(1.71*i,-4.75),1.52]);
  for (const side of [-1,1]) {
    const spur=side===lean;
    const lip = spur ? .16+random()*.66 : -1.65+random()*1.28;
    const u=side*(5.32+random()*.32);
    const twist=side*(.08+random()*.17);
    // Tilted, thinner shelves on the exposed flank. A much larger
    // undercut boulder holds up the other side of the roof.
    if(spur) {
      const split=ledge*(.22+.48*random());
      bed(u,-.8+lip,-2.56,split+.29,3.06,4.2,twist,1.04);
      bed(u,-1+lip,split-.27,ledge+.62,3.17,4.12,twist-.08,.94);
      bed(u+side*.12,3.5,-1.82,.8+random()*1.64,1.79,1.15,.54*side,.98);
      solids.push([X(u,3.8),Z(u,3.8),1.51]);
    } else {
      bed(u,-1.3+lip,-1.56,ledge+.44,3.16,4.36,twist,.84);
      const layers = 3+Math.floor(random()*4);
      for(let j=0;j<layers;j++) {
        const y=ledge*j/layers-.38;
        bed(u+side*.38,1.57+lip,y-.6,y+ledge/layers+.41,3.04,1.44+random()*.76,twist,.8+random()*.46);
      }
    }
    for(let j=-1;j<3;j++) {
      const a=side*(3.92+.19*j), b=j*1.62-1;
      solids.push([X(a,b),Z(a,b),1.39]);
    }
    // A fan of fallen slabs frames one side without mirroring the other.
    for(let j=0;j<6;j++){
      const a=side*(5.8+random()*3.8), b=-4+random()*7.8;
      const h=support(a,b), size=1.02+random()*1.34;
      bed(a,b,h-size*1.52,h+size*(.6+random()),size*1.18,size,random(),.88+.34*random());
      solids.push([X(a,b),Z(a,b),size*.87]);
    }
    for(let j=0;j<16;j++) {
      const a=side*(2.15+random()*2.2), b=-1.38+random()*6.4;
      const h=support(a,b), r=.08+.27*random();
      bed(a,b,h-r*.76,h+r*.64,r*1.36,r,random()*2,.82+.43*random());
    }
  }
  bed(.1,-1.27,ledge-.36,ledge+1.5,7.53,4.8,dip,1.06);
  for(let i=0;i<5;i++){
    const u=(i-2)*1.58;
    bed(u,-3.93,-.7,1.5+random()*2.9,1.12,.84+random()*.18,dip,.89+random()*.51);
  }
  if(windbreak) {
    // A remnant of a dry-stone sheepfold, stepping downhill from the cliff.
    // The top course has mostly fallen away. Leave a wide central opening.
    for(let i=0;i<8;i++){
      const a=i/7, x=lean*(3.52-1.42*Math.sin(a*1.87)), z=2.3+3.99*a;
      const y=support(x,z);
      const count = 2+Math.floor(4*(1-a)+random()*1.5);
      for(let j=0;j<count;j++){
        const level=y+.251*j;
        bed(x+.06*(random()-.5),z+(j%2)*.193,level-(j===0?.73:.075),level+.27,.37,.391,.16*lean,.87+.51*random());
      }
      solids.push([X(x,z),Z(x,z),.4,.251*count]);
    }
  }
  bed(random()*2-1,-2.35,ledge+.9,ledge+3.1,7.01,4.72,-dip,.91);
  for(let i=0;i<5;i++){
    const u=(i-2)*2.34, v=-2-random()*3.89;
    bed(u,v,ledge+1.7,ledge+3.2+random()*2,1.82+random(),2.89,random(),.88+random()*.27);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colour,3));
  geo.setIndex(ids);
  geo.computeVertexNormals();
  const rock=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:"#997867",vertexColors:true,roughness:.98}));
  rock.userData.kind="outcrop";
  rock.castShadow=rock.receiveShadow=true;
  group.add(rock);

  // Occlusion painted on the same triangles as the walkable surface.
  // This remains legible even when the sun is behind the ridge.
  const floorPos:number[]=[],floorRGB:number[]=[],floorIds:number[]=[];
  for (let j=-4;j<=4;j++) for(let i=-4;i<=4;i++) {
    const x=Math.floor(c.x/2)*2+i*2,z=Math.floor(c.z/2)*2+j*2;
    const u=(x-c.x)*c.fz-(z-c.z)*c.fx,v=(x-c.x)*c.fx+(z-c.z)*c.fz;
    const shade=(1-blend(Math.abs(u),2.52,4.1))*blend(v,-5.7,-3.6)*(1-blend(v,-2.5,3.4));
    floorPos.push(u,ground(x,z)-c.floor,v);
    floorRGB.push(.027,.016,.009,.76*shade);
    const k=(j+4)*9+i+4;
    if(j<4 && i<4) floorIds.push(k,k+9,k+1,k+10,k+1,k+9);
  }
  const shadeGeo = new THREE.BufferGeometry();
  shadeGeo.setAttribute("position",new THREE.Float32BufferAttribute(floorPos,3));
  shadeGeo.setAttribute("color",new THREE.Float32BufferAttribute(floorRGB,4));
  shadeGeo.setIndex(floorIds);
  const floor=new THREE.Mesh(shadeGeo,new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,depthWrite:false}));
  floor.userData.noAO=true;
  group.add(floor);
  return {group,solids};
}
