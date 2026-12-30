import * as THREE from "three";

// The village lies on both banks and rises 32 m above the crossroads.
// Share the lower lanes, switch back on the steep side and finish on
// the +Z side of each tower, where the actual stone threshold is.
type Point = [x: number, z: number, level: number];
const fork: Point = [-280,-40,43.2];
const saddle: Point = [-280,-53,42.4];
const west: Point = [-302,-61,37.1];
const bend: Point = [-270,-40,49];
const east: Point = [-253,-55,61.9];
const crest: Point = [-248,-36,65.8];
const south: Point = [-257,-17,60.1];
const pass: Point = [-251,-62,65.9];
const lower: Point[] = [fork,[-280,-45,42.2],saddle];
const bank: Point[] = [saddle,[-286,-58,42.1],[-293,-60,41.5],west];
const rise: Point[] = [fork,[-275,-40,46.2],bend];
const climb: Point[] = [bend,[-265,-46,52.4],[-260,-51,56.6],east];
const ledge: Point[] = [east,[-250,-58,64],pass];
// The older track to Gravació crosses the slope just north of the
// stairs. Include its grade at both junctions so blending back to the
// original hillside never cuts a bank across the existing track.
const crossing: Point[] = [
  fork, [-275,-42.8,46],[-270,-45.7,49],[-265,-48.7,52.7],
  [-260,-51.5,56.9],east,[-246,-58.7,66.8],[-240,-61.2,71.1],
];
const upper: Point[] = [bend,[-262,-40,55],[-255,-37,60.7],crest];
const spur: Point[] = [fork,[-274,-34,49.2],[-266,-26,55.3],south];

// Finish levels match the floors. Keep the ford shallow enough to wade.
const branches: [Point[][], Point[], number][] = [
  [[lower,bank],[west],36.7],
  [[lower,bank],[west,[-307,-63,36.7],[-312,-67,36.3],[-316,-71,34.3],[-320,-72,34.1],[-326,-73,37.2]],37.5],
  [[lower],[saddle,[-280,-61,43.7],[-283,-69,46.6],[-284,-74,47.5]],47.5],
  [[rise,climb,ledge],[pass,[-251,-70,68.6],[-254,-77,69],[-260,-83,66.1],[-267,-85,61.9]],60.7],
  [[rise,climb,ledge],[pass,[-256,-62,68.2]],69.7],
  [[rise,climb],[east,[-245,-60,68.4],[-240,-63,71.8],[-239,-68,74.4]],75.3],
  [[rise,upper],[crest,[-244,-39,69.5]],71.7],
  [[rise,upper],[crest,[-236,-34,66.1],[-228,-33,68.2]],69.9],
  [[spur],[south,[-250,-16,62.4],[-245,-17,63.8]],64.2],
  [[spur],[south,[-250,-10,59.1],[-244,-2,58.4],[-240,1,58.4]],58.4],
];

export function hasRidgeTrail(id: string) {
  return branches.some((_, i) => id === "disseny-de-so/" + i);
}

function sample(knots: Point[]) {
  const spline = new THREE.CatmullRomCurve3(knots.map(([x,z,y])=>new THREE.Vector3(x,y,z)));
  return spline.getSpacedPoints(Math.ceil(spline.getLength()*2));
}

type Site = {id:string; pos: readonly number[]};
type Lane = {points: THREE.Vector2[]; track:boolean; wide:number};

// A local one-metre mask for the new footpaths. Keep the old global mask
// for seeded scenery, so revisiting a saved world never renumbers trees.
const x0 = -348, z0 = -110, width = 150, depth = 128;
export function ridgeTrails(sites: Site[], paths: Lane[]) {
  const distance = new Float32Array(width*depth).fill(99);
  const road = new Float32Array(width*depth).fill(99);
  const heights = new Float32Array(width*depth), weights = new Float32Array(width*depth);
  const pieces = new Map<Point[],THREE.Vector2[]>();
  const routes = new Map<string,THREE.Vector2[]>();

  function trace(x:number, z:number, height?:number, mapped=true) {
    if (x<x0-7 || x>x0+width+7 || z<z0-7 || z>z0+depth+7) return;
    const u=x-x0, v=z-z0;
    for (let j=Math.max(0,Math.floor(v-6)); j<=Math.min(depth-1,v+6); j++) {
      for (let i=Math.max(0,Math.floor(u-6)); i<=Math.min(width-1,u+6); i++) {
        const k=j*width+i, d2=(u-i)**2+(v-j)**2;
        if (d2>36) continue;
        const d=Math.sqrt(d2);
        if (mapped) distance[k]=Math.min(distance[k]!,d);
        if (height===undefined) continue;
        road[k]=Math.min(road[k]!,d);
        const w=Math.max(0,1-d2/16)**2;
        heights[k]!+=height*w;
        weights[k]!+=w;
      }
    }
  }

  for (const path of paths) for (const p of path.points) trace(p.x,p.y);
  for (const p of sample(crossing)) trace(p.x,p.z,p.y,false);
  for (const [i,[shared,tail,h]] of branches.entries()) {
    const site=sites.find(p=>p.id==="disseny-de-so/"+i);
    if (!site) continue;
    const route: THREE.Vector2[]=[];
    for (const section of [...shared, [...tail, [site.pos[0]!,site.pos[1]!+5.9,h] as Point]]) {
      let segment=pieces.get(section);
      if (!segment) {
        segment=sample(section).map(p=>{
          trace(p.x,p.z,p.y);
          return new THREE.Vector2(p.x,p.z);
        });
        pieces.set(section,segment);
        paths.push({points:segment,wide:1.5,track:false});
      }
      route.push(...segment.slice(route.length ? 1 : 0));
    }
    routes.set(site.id,route);
  }

  function read(grid: Float32Array,x:number,z:number) {
    const u=x-x0,v=z-z0, i=Math.floor(u),j=Math.floor(v), a=u-i,b=v-j;
    const k=j*width+i;
    return (grid[k]!*(1-a)+grid[k+1]!*a)*(1-b)
      + (grid[k+width]!*(1-a)+grid[k+width+1]!*a)*b;
  }
  return {
    routes, paths,
    inside:(x:number,z:number)=>x>=x0 && x<x0+width-1 && z>=z0 && z<z0+depth-1,
    distance:(x:number,z:number)=>read(distance,x,z),
    grade(x:number,z:number,y:number,clearance:number) {
      const d=read(road,x,z);
      if (d>=3.5 || clearance<=0) return y;
      // Leave the dry approaches on the low west bank untouched.
      const weight=THREE.MathUtils.smoothstep(x,-307,-293)*(1-THREE.MathUtils.smoothstep(d,1.8,3.5))*THREE.MathUtils.smoothstep(clearance,0,2.4);
      return THREE.MathUtils.lerp(y,read(heights,x,z)/read(weights,x,z),weight);
    },
  };
}


type Tread = {
  x:number; z:number; dx:number; dz:number;
  across:number; along:number; width:number; depth:number; y:number;
  outline: readonly (readonly [number,number])[]; rim:number;
};

// Keep locomotion on the continuous grade. Only the soles follow the small
// changes at stone edges. The local index is built with the mesh, never by
// raycasting the whole village during a frame.
export class RidgePaving {
  private cells = new Map<number,Tread[]>();
  clear() { this.cells.clear(); }

  add(t:Tread) {
    const radius = Math.hypot(t.width,t.depth) + .13;
    for(let i=Math.floor(t.x-radius);i<=t.x+radius;i++){
      for(let j=Math.floor(t.z-radius);j<=t.z+radius;j++){
        const key = i*4096 + j;
        const cell = this.cells.get(key);
        if (cell) cell.push(t);
        else this.cells.set(key,[t]);
      }
    }
  }

  support(x:number,z:number,ground:number,hoof=false) {
    const cell = this.cells.get(Math.floor(x)*4096+Math.floor(z));
    let y = ground;
    if(cell) for(const t of cell){
      const u=(x-t.x)*t.dz-(z-t.z)*t.dx, v=(x-t.x)*t.dx+(z-t.z)*t.dz;
      const gap=Math.max(Math.abs(u)-t.width,Math.abs(v)-t.depth);
      if (gap>(hoof ? 0 : .13)) continue;
      const level=t.y+t.across*u+t.along*v;
      if (hoof) {
        // A narrow hoof can land between the stones. Use the actual
        // clockwise outline here, including the chipped corners.
        let margin=Infinity;
        for(let i=0;i<t.outline.length;i++){
          const a=t.outline[i]!,b=t.outline[(i+1)%t.outline.length]!;
          const x=b[0]-a[0],z=b[1]-a[1];
          const side=(u-a[0])*z-(v-a[1])*x;
          if(side<0){margin=-1;break}
          margin=Math.min(margin,side/Math.sqrt(x*x+z*z));
        }
        if(margin>=0)y=Math.max(y,level-Math.max(0,t.rim-margin));
      } else {
        // The player's much wider sole spans narrow joints.
        y=Math.max(y,ground+Math.min(.16,level-ground)*(1-THREE.MathUtils.smoothstep(gap,0,.13)));
      }
    }
    return y;
  }
}

// A flight consists of split stones bedded into the hillside. Give the
// walking face a small drainage pitch and sink its skirt into the ground.
export function trailSteps(routes: Map<string,THREE.Vector2[]>, ground:(x:number,z:number)=>number, paving?:RidgePaving) {
  paving?.clear();
  const vertices:number[]=[], indices:number[]=[];
  const seen=new Set<THREE.Vector2>();
  // Treat junctions as landings. Laying each branch right up to their
  // shared point would stack the first stones on top of one another.
  const landings=[fork,bend,east,crest,pass,south,saddle,west];
  // Do not advance the global scenery seed.
  let seed=127;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const path of routes.values()){
    for(let i=1;i<path.length-1;i++){
      const p=path[i]!;
      if(seen.has(p))continue;
      seen.add(p);
      const a=path[i-1]!,b=path[i+1]!;
      const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz);
      if(len<.1)continue;
      const slope=(ground(b.x,b.y)-ground(a.x,a.y))/len;
      if(landings.some(([x,z])=>(x-p.x)**2+(z-p.y)**2 < 2.56))continue;
      if(Math.abs(slope)<.38 || (Math.abs(p.x+319)<5 && Math.abs(p.y+72)<6))continue;
      const x=dx/len,z=dz/len;
      const w=.71+noise()*.23, gap=.012+noise()*.022;
      const split=(noise()-.5)*1.03;
      const half=Math.min(.24,len*(.214+.024*noise()));
      const worn=Math.sin(p.x*1.6+p.y*1.07)*.012;
      for(const sign of [-1,1]){
        const left=sign<0 ? -w : split+gap;
        const right=sign<0 ? split-gap : w;
        const mid=(left+right)*.5, width=(right-left)*.5;
        const cx=p.x+mid*z, cz=p.y-mid*x;
        const across=THREE.MathUtils.clamp((ground(cx+width*z,cz-width*x)-ground(cx-width*z,cz+width*x))/(2*width),-.12,.12);
        const along=THREE.MathUtils.clamp(slope*.12,-.09,.09);
        const rim=.016+noise()*.012;
        const outline=[
          [-width,-half+.052],[-width,half-.054],
          [-width+.04+noise()*.03,half],[width-.043,half-.013],
          [width,half-.055],[width,-half+.046],
          [width-.063,-half],[-width+.058,-half+.009],
        ] as const;
        const bed=ground(cx,cz);
        // Cap the exposed lip and reject extreme crossfall rather than
        // stretching the stone or letting its front edge hang in the air.
        let level=bed+.087+worn-noise()*.022, lowest=-Infinity;
        const edge=outline.map(([u,v])=>{
          const px=cx+u*z+v*x,pz=cz-u*x+v*z;
          const h=ground(px,pz), offset=u*across+v*along;
          level=Math.min(level,h-offset+.158);
          lowest=Math.max(lowest,h-offset-.215);
          return {u,v,px,pz,h,offset};
        });
        if (level<lowest || level<bed-.055) continue;
        paving?.add({x:cx,z:cz,dx:x,dz:z,width,depth:half,y:level,across,along,outline,rim});
        const top=edge.map(({u,v})=>{
          const a=u*(1-rim/width), b=v*(1-rim/half);
          return [cx+a*z+b*x,level+across*a+along*b,cz-a*x+b*z];
        });
        const bevel=edge.map(({px,pz,offset})=>[px,level+offset-rim,pz]);
        const bottom=edge.map(({px,pz,h,offset})=>[px,Math.min(h-.08,level+offset-.14),pz]);
        // Keep sharp normals across the bevel, share vertices within each face.
        const first=vertices.length/3;
        for(const point of top)vertices.push(...point);
        for(let j=2;j<top.length;j++)indices.push(first,first+j-1,first+j);
        for(const [upper,lower] of [[top,bevel],[bevel,bottom]] as const){
          for(let j=0;j<upper.length;j++){
            const k=(j+1)%upper.length;
            const start=vertices.length/3;
            vertices.push(...upper[j]!,...lower[j]!,...lower[k]!,...upper[k]!);
            indices.push(start,start+1,start+2,start,start+2,start+3);
          }
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0xb6a58c,roughness:.89}));
  mesh.name="Ridge paving";
  mesh.userData.kind="ashlar";
  mesh.receiveShadow=true;
  return mesh;
}
