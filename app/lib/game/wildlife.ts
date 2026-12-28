import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const V = THREE.Vector3;
type Point = [number, number, number];
const bronze = "#c18a48";

// Batch the smaller pieces per articulated body part. Every shape retains
// its own colours without a separate draw call for every tooth or buckle.
function details(parent: THREE.Object3D) {
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: string) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    const c = new THREE.Color(color),
      attr = g.getAttribute("position");
    const values = new THREE.Float32BufferAttribute(new Float32Array(attr.count * 3), 3);
    for (let i = 0; i < attr.count; i++) values.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute("color", values);
    parts.push(g);
  }
  function line(points: Point[], start: number, end: number, color: string) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new V(...p))),
      n = points.length * 3;
    const geo = new THREE.TubeGeometry(path, n, 1, 7, false),
      p = geo.attributes.position!;
    const vec = new V();
    for (let i = 0; i <= n; i++) {
      const origin = path.getPointAt(i / n);
      const radius = THREE.MathUtils.lerp(start, end, i / n);
      for (let j = 0; j <= 7; j++) {
        const k = i * 8 + j;
        vec.fromBufferAttribute(p, k).sub(origin).multiplyScalar(radius).add(origin);
        p.setXYZ(k, vec.x, vec.y, vec.z);
      }
    }
    add(geo, color);
  }
  function oval(at: Point, scale: Point, color: string) {
    add(new THREE.SphereGeometry(1, 12, 8).scale(...scale).translate(...at), color);
  }
  function finish(name: string) {
    const mesh = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    );
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { add, line, oval, finish };
}

// All measurements on this rig are scaled by .2. Give the toes their
// own silhouette but batch the joints and claws into a mesh per limb.
export function newtDetails(root:THREE.Group, body:THREE.Mesh) {
  const face=details(root);
  const feet:THREE.Group[]=[];
  for(const s of [-1,1]) {
    const x=s*.026;
    face.oval([x,.061,.191],[.012,.013,.014],"#39281d");
    face.oval([x*1.17,.064,.193],[.009,.008,.01],"#ae8141");
    face.oval([x*1.29,.065,.196],[.008,.006,.008],"#161518");
    face.oval([x*1.51,.069,.198],[.0024,.0022,.0023],"#e9ebd2");
    face.oval([s*.016,.049,.223],[.003,.002,.003],"#2a1914");
    face.line([[s*.034,.04,.18],[s*.036,.037,.199],[s*.022,.035,.224],[0,.034,.23]],.0019,.0012,"#29190e");
    for(const front of [true,false]){
      const foot=new THREE.Group();
      foot.position.set(.022*s,.035,front?.12:-.011);
      root.add(foot);
      const hand=details(foot);
      const b=front?1:-1;
      hand.line([[0,0,0],[s*.027,.001,-b*.02],[s*.044,-.021,b*.002],[s*.051,-.028,b*.024]],.013,.006,"#4a3327");
      const n=front?4:5;
      for(let j=0;j<n;j++){
        const a=(j/(n-1)-.5)*2;
        const length=.022-.006*a*a;
        hand.line([[s*.05,-.028,b*.023],[s*(.052+a*.009),-.03,b*.03],
          [s*(.053+Math.sin(a)*length),-.031,b*(.027+Math.cos(a)*length)]],.0035,.001,"#7e5741");
      }
      hand.finish("Webless toes");
      feet.push(foot);
    }
  }
  face.finish("Eyes and muzzle");
  // Two travelling waves in quadrature let the narrow fin flex without
  // uploading geometry as the animal changes its pace.
  const geom=body.geometry, pos=geom.getAttribute("position");
  geom.morphTargetsRelative=true;
  geom.morphAttributes.position=[0,Math.PI*.5].map(phase=>{
    const values=new THREE.Float32BufferAttribute(new Float32Array(pos.count*3),3);
    for(let i=0;i<pos.count;i++) {
      const t=THREE.MathUtils.clamp((-pos.getZ(i)-.012)/.288,0,1);
      values.setX(i,t*t*.083*Math.sin(phase+t*2.7));
      values.setZ(i,t*t*.008*Math.cos(phase+t*2.7));
    }
    return values;
  });
  body.updateMorphTargets();
  return (time:number,moving:boolean)=>{
    const phase=time*(moving?10:1.75)+root.id;
    const gain=moving?1:.18;
    body.morphTargetInfluences![0]=Math.cos(phase)*gain;
    body.morphTargetInfluences![1]=Math.sin(phase)*gain;
    for(let i=0;i<feet.length;i++){
      const leg=feet[i]!, step=phase+(i===0||i===3?0:Math.PI);
      leg.rotation.y=moving?Math.sin(step)*.49*(i<2?-1:1):0;
      leg.position.y=.035+(moving?.012*Math.max(0,Math.cos(step)):0);
    }
  };
}

// Curved, overlapping flight feathers. The pale barred underside is
// independent of the dark upper vane. One geometry per moving surface.
function fan(parent:THREE.Object3D, feathers:[number,number,number,number,number][],tail=false) {
  const pos:number[]=[], rgb:number[]=[], ids:number[]=[];
  const tipColor=new THREE.Color("#b1a595"), bar=new THREE.Color("#3e3a36");
  const pale=new THREE.Color("#dbd3bc"), dark=new THREE.Color("#595953");
  const c=new THREE.Color();
  for(const [i,[ax,az,bx,bz,width]] of feathers.entries()){
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
    for(const underside of [false,true])for(let row=0;row<=16;row++){
      const t=row/16;
      const span=width*(.62+.38*Math.sin(t*2.7))*(row===16?.58:row===15?.94:1);
      const band=(row===14 || row===9 || row===4);
      const base=row===16 ? tipColor : underside ? band?bar:pale : band?bar:dark;
      for(let j=0;j<5;j++){
        const s=(j-2)/2,u=span*s+width*.21*Math.sin(t*Math.PI);
        const lift=.006*Math.sin(Math.PI*t)+.0023*(1-Math.abs(s))+.00089*i;
        const round=t*t*t*s*s*.004/len;
        const x=ax+(t-round)*dx-dz/len*u, z=az+(t-round)*dz+dx/len*u;
        pos.push(x,lift+(underside?-.0017:0)-(tail?0:.146*x*x),z);
        c.copy(base).multiplyScalar((.89+.14*(1-s*s))*(.95+.08*Math.sin(i*12)));
        rgb.push(c.r,c.g,c.b);
        if(j && row){
          const n=pos.length/3-1;
          if(!underside)ids.push(n-6,n-5,n-1,n-1,n-5,n);
          else ids.push(n-6,n-1,n-5,n-1,n,n-5);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(ids);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89}));
  mesh.name=tail?"Tail fan":"Flight feathers";
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
}

export function goshawk(root:THREE.Group) {
  const face=details(root);
  face.oval([0,.058,.157],[.053,.052,.065],"#575750");
  face.oval([0,.032,.18],[.041,.033,.048],"#ded5b8");
  face.line([[0,.054,.203],[0,.049,.226],[0,.042,.237]],.018,.012,"#baa050");
  face.line([[0,.05,.226],[0,.047,.244],[0,.033,.25],[0,.025,.246]],.013,.002,"#2c2823");
  for(const sign of [-1,1]){
    face.oval([sign*.042,.064,.175],[.011,.011,.014],"#bc6122");
    face.oval([sign*.047,.064,.178],[.008,.007,.008],"#191715");
    face.line([[sign*.034,.074,.2],[sign*.048,.077,.168],[sign*.05,.073,.132],[sign*.049,.064,.099]],.004,.005,"#eee9d9");
    face.oval([sign*.033,-.04,-.065],[.029,.026,.057],"#b8ab93");
    face.line([[sign*.033,-.044,-.084],[sign*.035,-.054,-.138],[sign*.044,-.049,-.153]],.008,.003,"#d7a747");
  }
  face.finish("Brow, hooked bill and folded talons");
  const fanRoot=new THREE.Group();
  fanRoot.position.set(0,.009,-.092);
  root.add(fanRoot);
  const feathers:[number,number,number,number,number][]=[];
  for(let i=-5;i<=5;i++){
    feathers.push([i*.004,0,.015*i,-.229+.00105*i*i,.012]);
  }
  fan(fanRoot,feathers,true);
  const wing=new THREE.Group(), hand=new THREE.Group();
  wing.position.set(.051,.016,.072);
  const shoulder=details(wing);
  shoulder.oval([.12,.005,-.032],[.174,.033,.094],"#575751");
  shoulder.oval([.122,-.012,-.041],[.168,.021,.091],"#dad1bc");
  for(let i=0;i<13;i++){
    const u=i/12, offset=.013*Math.sin(u*Math.PI);
    const x=.015+.253*u;
    shoulder.oval([x,.018+offset,-.052],[.023,.008,.075+offset],"#666560");
    shoulder.oval([x,.023+offset,-.02],[.021,.009,.067],"#585a55");
    shoulder.oval([x,-.018-offset,-.04],[.018,.006,.078],"#b8b2a1");
  }
  shoulder.finish("Coverts");
  const secondaries:[number,number,number,number,number][]=[];
  for(let i=0;i<13;i++){
    const u=i/12;
    secondaries.push([u*.254,.011,.277*u-.021,-.207-.027*Math.sin(u*3.1)+.022*u,.022]);
  }
  fan(wing,secondaries);
  wing.add(hand);
  hand.position.set(.235,.001,0);
  const primaries:[number,number,number,number,number][]=[];
  for(let i=0;i<11;i++){
    const t=i/10, a=t*1.97;
    primaries.push([t*.052-.023,-.023+t*.059,.016+.231*Math.sin(a),-.192*Math.cos(a)-.024,.029-.008*t]);
  }
  fan(hand,primaries);
  const other=wing.clone();
  other.position.x*=-1;
  other.scale.x=-1;
  const otherHand=other.children.at(-1)!;
  root.add(wing,other);
  return (time:number)=>{
    const t=time+root.id*.118;
    const phase=t*18.6;
    const beats=THREE.MathUtils.smoothstep(Math.sin(t*1.47+.4*Math.sin(.93*t)),.1,.85);
    wing.rotation.z=.116+beats*(.05+.49*Math.sin(phase));
    other.rotation.z=-wing.rotation.z;
    hand.rotation.z=otherHand.rotation.z=-.064+.36*beats*Math.sin(phase-.91);
    hand.rotation.y=otherHand.rotation.y=.076+.1*beats*(1+Math.cos(phase));
    fanRoot.rotation.y=.082*Math.sin(t*1.9);
    fanRoot.rotation.x=-.063+.072*beats*Math.sin(phase-.31);
  };
}

// Rise before the next ridge, then glide down. Surveying a closed loop
// once avoids resampling the terrain or snapping vertically every frame.
export function flightPath(x:number,z:number,angle:number,ground:(x:number,z:number)=>number, river=false) {
  const waypoints: THREE.Vector3[]=[];
  if (river) {
    // Follow the channel low, clear the sawmill, then bank over the canopy.
    for(const [px,pz,lift] of [[-71,299,14],[-47,304,8],[-18,312,5.25],[8,321,7.8],
      [34,322,16],[60,313,20],[85,290,25],[62,270,24],[19,265,24],[-39,253,23],[-79,269,20]] as Point[])
      waypoints.push(new V(px,ground(px,pz)+lift,pz));
  } else {
    const co=Math.cos(angle),si=Math.sin(angle);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8, u=Math.cos(a)*32, v=Math.sin(a)*(22+5*Math.cos(a));
      const px=x+co*u-si*v, pz=z+si*u+co*v;
      waypoints.push(new V(px,ground(px,pz)+21+Math.sin(2*a)*2,pz));
    }
    for(let pass=0;pass<8;pass++) {
      for(let i=0;i<16;i++){
        const point=waypoints[i]!;
        point.y=Math.max(point.y,waypoints[(i+15)%16]!.y-3.1,waypoints[(i+1)%16]!.y-3.1);
      }
    }
  }
  const curve = new THREE.CatmullRomCurve3(waypoints,true);
  const pts=curve.getSpacedPoints(256);
  const length=curve.getLength(), speed=river?10.7:8.6;
  const tangent=new V();
  let phase=river ? 0 : THREE.MathUtils.euclideanModulo(angle/(2*Math.PI),1);
  return (dt:number,group:THREE.Object3D)=>{
    phase=(phase+Math.max(0,dt)*speed/length)%1;
    const k=phase*256,i=Math.floor(k);
    const prev=pts[(i+255)%256]!,next=pts[i+1]!;
    group.position.lerpVectors(pts[i]!,next,k-i);
    tangent.subVectors(next,prev).normalize();
    const beyond=pts[(i+5)%256]!;
    const bend=(tangent.x*(beyond.z-next.z)-tangent.z*(beyond.x-next.x))*65536/(length*length*10);
    const bank=THREE.MathUtils.clamp(Math.atan(bend*speed*speed/9.81),-.61,.61);
    group.rotation.set(-Math.asin(tangent.y),Math.atan2(tangent.x,tangent.z),bank,"YXZ");
  };
}

export function faceDetails(head: THREE.Group, deer: boolean) {
  const { oval, line, finish } = details(head);
  for (const s of [-1, 1]) {
    if (deer) {
      // Swept rose, beam and three tines. Keep the brow clear of the ears.
      line(
        [
          [s * 0.029, 0.051, 0.035],
          [s * 0.049, 0.124, 0.006],
          [s * 0.082, 0.22, -0.051],
          [s * 0.083, 0.298, -0.018],
          [s * 0.07, 0.343, 0.023],
        ],
        0.017,
        0.002,
        "#957558",
      );
      line(
        [
          [s * 0.054, 0.14, -0.005],
          [s * 0.062, 0.172, 0.028],
          [s * 0.067, 0.216, 0.063],
        ],
        0.011,
        0.0015,
        "#b39770",
      );
      line(
        [
          [s * 0.081, 0.216, -0.047],
          [s * 0.098, 0.249, -0.096],
          [s * 0.114, 0.291, -0.117],
        ],
        0.012,
        0.0013,
        "#a3845c",
      );
      for (let j = 0; j < 3; j++)
        oval([s * (0.035 + 0.003 * j), 0.075 + 0.008 * j, 0.026 - 0.004 * j], [0.021, 0.006, 0.02], "#705137");
      line(
        [
          [s * 0.065, 0.044, 0.061],
          [s * 0.062, 0.058, 0.081],
          [s * 0.048, 0.045, 0.134],
        ],
        0.009,
        0.003,
        "#dfbc8e",
      );
      line(
        [
          [s * 0.062, 0.02, 0.081],
          [s * 0.057, 0.018, 0.112],
          [s * 0.047, 0.001, 0.153],
        ],
        0.006,
        0.002,
        "#5d3828",
      );
      oval([s * 0.018, -0.015, 0.263], [0.01, 0.006, 0.008], "#100f11");
      line(
        [
          [s * 0.034, -0.045, 0.203],
          [s * 0.031, -0.04, 0.235],
          [s * 0.011, -0.042, 0.265],
        ],
        0.004,
        0.003,
        "#39211b",
      );
    } else {
      line(
        [
          [s * 0.078, -0.069, 0.399],
          [s * 0.115, -0.046, 0.438],
          [s * 0.136, 0.008, 0.454],
          [s * 0.14, 0.072, 0.427],
        ],
        0.024,
        0.002,
        "#f0d7a2",
      );
      line(
        [
          [s * 0.13, 0.13, 0.104],
          [s * 0.137, 0.116, 0.176],
          [s * 0.119, 0.089, 0.23],
        ],
        0.021,
        0.009,
        "#94775b",
      );
      line(
        [
          [s * 0.12, -0.07, 0.31],
          [s * 0.091, -0.073, 0.432],
          [s * 0.062, -0.058, 0.529],
        ],
        0.009,
        0.004,
        "#211714",
      );
      line(
        [
          [s * 0.12, 0.008, 0.24],
          [s * 0.115, -0.003, 0.295],
          [s * 0.086, -0.005, 0.412],
        ],
        0.011,
        0.001,
        "#ad8c68",
      );
    }
  }
  finish(deer ? "Roe antlers and facial markings" : "Tusks and brows");
}

// A slightly dished saddle and a curved, woven saddlecloth. Both move
// with the thorax, and the rider's pivot is a child of the same assembly.
export function fitSaddle(parent: THREE.Group, deer: boolean) {
  const saddle = new THREE.Group(),
    seat = new THREE.Object3D();
  saddle.name = "Saddle";
  saddle.position.set(0, deer ? 0.761 : 0.807, deer ? -0.064 : -0.095);
  seat.position.y = 0.058;
  saddle.add(seat);
  parent.add(saddle);
  const { line, oval, add, finish } = details(saddle);
  const w = deer ? 0.187 : 0.302,
    h = deer ? 0.18 : 0.268;
  const half = deer ? 0.213 : 0.268;
  const path = (a: number, z: number): Point => [
    w * Math.sin(a),
    h * (Math.cos(a) - 1) + z * 0.049 + 0.01 * Math.sin(z * 45),
    z,
  ];
  const pos: number[] = [],
    idx: number[] = [],
    rgb: number[] = [];
  const palette = ["#164348", "#256468", "#d2a261", "#903e2a", "#ead2a0"].map((c) => new THREE.Color(c));
  const nu = 48,
    nv = 32;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const k = i * (nv + 1) + j,
        edge = Math.min(i, nu - i, j, nv - j);
      pos.push(...path((i / nu - 0.5) * 3.94, half * ((2 * j) / nv - 1)));
      const c =
        palette[
          edge === 0
            ? 0
            : edge === 1
              ? 2
              : edge === 2
                ? 3
                : edge === 3
                  ? 4
                  : Math.abs(i - nu / 2) > 14 && (i + j) % 6 === 0
                    ? 2
                    : (i + j) % 2
        ]!;
      rgb.push(c.r, c.g, c.b);
      if (i && j) idx.push(k - nv - 2, k - nv - 1, k, k - nv - 2, k, k - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.96,
    }),
  );
  cloth.receiveShadow = true;
  saddle.add(cloth);
  oval([0, 0.012, 0], [w * 0.84, 0.046, half * 0.89], "#6c3720");
  for (const s of [-1, 1]) {
    oval([0, 0.043, half * s * 0.77], [w * 0.77, 0.054, 0.047], "#58321e");
    line(
      [
        [s * w * 0.49, 0.04, 0.04],
        [s * w, -h * 0.43, 0.056],
        [s * (w + 0.014), -h * 1.1, 0.063],
      ],
      0.021,
      0.017,
      "#572d18",
    );
    line(
      [
        [s * w, -h, 0.054],
        [s * (w + 0.034), -h - 0.072, 0.064],
        [s * (w + 0.083), -h - 0.07, 0.065],
        [s * (w + 0.061), -h, 0.067],
        [s * w, -h, 0.054],
      ],
      0.008,
      0.008,
      bronze,
    );
    for (let i = -2; i <= 2; i++)
      add(new THREE.SphereGeometry(0.009, 7, 5).translate(s * w, -h * 0.89, i * 0.058), bronze);
  }
  finish("Leather, stirrups and studs");
  return { saddle, seat };
}
