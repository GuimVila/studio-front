import * as THREE from "three";

// One transparent batch, no terrain shader loop and no allocations per step.
// The local grid follows triangle seams. Time advances faster in fresh snow.
export function snowTracks(height: (x:number,z:number)=>number) {
  const capacity=96, side=5, size=side*side;
  const pos=new Float32Array(capacity*size*3), data=new Float32Array(capacity*size*4);
  const index:number[]=[];
  for(let k=0;k<capacity;k++) for(let j=1;j<side;j++) for(let i=1;i<side;i++) {
    const b=k*size+j*side+i;
    index.push(b-side-1,b-1,b,b,b-side,b-side-1);
  }
  const geo=new THREE.BufferGeometry();
  const vertices=new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage);
  const marks=new THREE.BufferAttribute(data,4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position",vertices); geo.setAttribute("mark",marks); geo.setIndex(index);
  const clock={value:0};
  const mat=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2,
    uniforms:{clock},side:THREE.DoubleSide,
    vertexShader:[
      "attribute vec4 mark; varying vec4 trail;",
      "void main(){trail=mark;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    ].join("\n"),
    fragmentShader:[
      "uniform float clock; varying vec4 trail;",
      "void main(){",
      "float life=1.-smoothstep(31.,54.,clock-trail.z);",
      "vec2 q=trail.xy; float hoof=step(.5,trail.w);",
      "float r;",
      "if(trail.w>1.5){",
      "  r=abs(q.x);", // compressed strip, feather the two ridges
      "  life*=.57;",
      "} else {",
      "  q.x=mix(q.x,(abs(q.x)-.29)*2.25,hoof);",
      "  r=length(q*vec2(1.24-q.y*.19,1.14));",
      "  r+=.019*sin(q.x*24.+q.y*12.)+.013*cos(q.y*32.);",
      "}",
      "float edge=smoothstep(.57,.86,r);",
      "float alpha=(1.-smoothstep(.77,1.,r))*life;",
      "float shade=trail.w>1.5 ? .52+.16*q.x : .63+.21*q.y;",
      "gl_FragColor=vec4(mix(vec3(.048,.09,.18),vec3(1.),edge),alpha*shade);",
      "#include <tonemapping_fragment>",
      "#include <colorspace_fragment>",
      "}",
    ].join("\n"),
  });
  mat.forceSinglePass=true;
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name="Snow tracks"; mesh.visible=false; mesh.frustumCulled=false; mesh.userData.noAO=true;
  let next=0,count=0,previousX=Infinity,previousZ=Infinity,latest=-Infinity;
  // Reuse the stamp grid for the ribbon between successive ball contacts.
  // Sharing the ends prevents cracks on bends. A jump starts a new strip.
  let startX=0,startZ=0,axisX=0,axisZ=0,rolling=false;
  function stamp(x:number,z:number,dir:number,kind:0|1|2) {
    const cs=Math.cos(dir),sn=Math.sin(dir);
    for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
      const k=next*size+j*side+i,u=i*.5-1,v=j*.5-1;
      let px,pz;
      if(kind===2) {
        const f=j/(side-1), w=.385*u;
        px=(startX+w*axisX)*(1-f)+(x+w*cs)*f;
        pz=(startZ+w*axisZ)*(1-f)+(z-w*sn)*f;
      } else {
        const lateral=u*(kind?.126:.201), forward=v*(kind?.155:.254);
        px=x+lateral*cs+forward*sn;
        pz=z-lateral*sn+forward*cs;
      }
      vertices.setXYZ(k,px,height(px,pz)+.013,pz);marks.setXYZW(k,u,v,clock.value,kind);
    }
    vertices.addUpdateRange(next*size*3,size*3);
    marks.addUpdateRange(next*size*4,size*4);
    vertices.needsUpdate=marks.needsUpdate=true;
    count=Math.min(capacity,count+1);next=(next+1)%capacity;
    geo.setDrawRange(0,count*(side-1)**2*6);
    latest=clock.value; mesh.visible=true;
  }
  const sole=new THREE.Vector3();
  function update(dt:number,x:number,z:number,dir:number,contact:boolean,falling:number,
                  roll:boolean, paw?:THREE.Object3D, hooves?:readonly THREE.Object3D[]) {
    clock.value+=dt*(1+Math.max(0,falling)*3);
    if(clock.value-latest>54) mesh.visible=false;
    const travel=Math.hypot(x-previousX,z-previousZ);
    previousX=x; previousZ=z;
    if(!contact || travel>3) {rolling=false;return;}
    if(roll) {
      if(rolling && Math.hypot(x-startX,z-startZ)<.28) return;
      if(rolling) {
        dir=Math.atan2(x-startX,z-startZ);
        if(axisX*Math.cos(dir)-axisZ*Math.sin(dir)>.2) stamp(x,z,dir,2);
      }
      startX=x;startZ=z;axisX=Math.cos(dir);axisZ=-Math.sin(dir);
      rolling=true;
      return;
    }
    rolling=false;
    if(paw) {
      paw.getWorldPosition(sole);
      stamp(sole.x,sole.z,dir,0);
    }
    if(hooves) for(const hoof of hooves) {
      hoof.getWorldPosition(sole);
      stamp(sole.x,sole.z,dir,1);
    }
  }
  return {mesh,update};
}
