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
      "q.x=mix(q.x,(abs(q.x)-.29)*2.25,hoof);",
      "float r=length(q*vec2(1.31+q.y*.13,1.15));",
      "float edge=smoothstep(.71,.91,r);",
      "float alpha=(1.-smoothstep(.8,1.,r))*life;",
      "gl_FragColor=vec4(mix(vec3(.051,.09,.16),vec3(.93,.975,1.),edge),alpha*(.54+.18*q.y));",
      "#include <tonemapping_fragment>",
      "#include <colorspace_fragment>",
      "}",
    ].join("\n"),
  });
  mat.forceSinglePass=true;
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name="Snow tracks"; mesh.visible=false; mesh.frustumCulled=false; mesh.userData.noAO=true;
  let next=0,count=0,previousX=Infinity,previousZ=Infinity,step=0,right=1,latest=-Infinity;
  function stamp(x:number,z:number,dir:number,hoof:boolean) {
    const cs=Math.cos(dir),sn=Math.sin(dir);
    for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
      const k=next*size+j*side+i,u=i*.5-1,v=j*.5-1;
      const lateral=right*(hoof?.245:.208)+u*(hoof?.126:.166), forward=v*(hoof?.155:.214);
      const px=x+lateral*cs+forward*sn,pz=z-lateral*sn+forward*cs;
      vertices.setXYZ(k,px,height(px,pz)+.013,pz);marks.setXYZW(k,u,v,clock.value,Number(hoof));
    }
    vertices.addUpdateRange(next*size*3,size*3);
    marks.addUpdateRange(next*size*4,size*4);
    vertices.needsUpdate=marks.needsUpdate=true;
    count=Math.min(capacity,count+1);next=(next+1)%capacity;
    geo.setDrawRange(0,count*(side-1)**2*6);
    latest=clock.value; right=-right; mesh.visible=true;
  }
  function update(dt:number,x:number,z:number,dir:number,hoof:boolean,contact:boolean,falling:number) {
    clock.value+=dt*(1+Math.max(0,falling)*3);
    if(clock.value-latest>54) mesh.visible=false;
    const travel=Math.hypot(x-previousX,z-previousZ);
    previousX=x; previousZ=z;
    if(!contact || travel>3) {step=0;return;}
    step+=travel;
    const stride=hoof?.84:.68;
    if(step>=stride) { step%=stride; stamp(x,z,dir,hoof); }
  }
  return {mesh,update};
}
