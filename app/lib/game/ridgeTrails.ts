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


// Inlay fieldstones across the steep runs. Every corner is seated on
// the same terrain triangles as the player's feet, including crossfall.
// All flights share one static mesh and the stone material of the sills.
export function trailSteps(routes: Map<string,THREE.Vector2[]>, ground:(x:number,z:number)=>number) {
  const vertices:number[]=[];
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
      const worn=Math.sin(p.x*1.6+p.y*1.07)*.026;
      for(const sign of [-1,1]){
        const left=sign<0 ? -w : split+gap;
        const right=sign<0 ? split-gap : w;
        const scuff=noise()*.042;
        const corner=(u:number,v:number)=>{
          const px=p.x+u*z+v*x,pz=p.y-u*x+v*z;
          const lip=.035-slope*v*.16+noise()*.014+worn-scuff;
          return [px,ground(px,pz)+lip,pz];
        };
        const top=[
          corner(left,-half+.07),corner(left,half-.07),
          corner(left+.06+noise()*.04,half),corner(right-.05,half-.02),
          corner(right,half-.055),corner(right,-half+.045),
          corner(right-.08,-half),corner(left+.09,-half+.01),
        ];
        for(let j=2;j<top.length;j++)vertices.push(...top[0]!,...top[j-1]!,...top[j]!);
        for(let j=0;j<top.length;j++){
          const a=top[j]!,b=top[(j+1)%top.length]!;
          const lowerA=[a[0]!,a[1]!-.23,a[2]!],lowerB=[b[0]!,b[1]!-.23,b[2]!];
          vertices.push(...a,...lowerA,...lowerB,...a,...lowerB,...b);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0xb6a58c,roughness:.89}));
  mesh.name="Ridge paving";
  mesh.userData.kind="ashlar";
  mesh.receiveShadow=true;
  return mesh;
}
