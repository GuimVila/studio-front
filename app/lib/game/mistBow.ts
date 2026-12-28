import * as THREE from "three";

// Water droplets refract sunlight towards the observer. Evaluate the cone
// against the view ray of each mist fragment, never against a fixed plane.
// Red at 42°, violet at 40° from the antisolar direction.
export const bowCosines=[42,41.05,40].map(a=>Math.cos(a*Math.PI/180));

export function mistBow(x:number,y:number,z:number, texture:THREE.Texture) {
  const pos:number[]=[],uv:number[]=[],data:number[]=[],idx:number[]=[];
  let seed=23;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<34;i++){
    const dx=(rand()-.5)*5.8,dz=(rand()-.5)*8, phase=rand(), size=.68+.56*rand();
    const k=4*i;
    for(let j=0;j<4;j++) {
      pos.push(dx,0,dz);
      uv.push(j%2,Math.floor(j/2));
      data.push(phase,size);
    }
    idx.push(k,k+1,k+3,k,k+3,k+2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute("aMist",new THREE.Float32BufferAttribute(data,2));
  geo.setIndex(idx);
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(1,4,0),15);
  const u={map:{value:texture},uDir:{value:new THREE.Vector3()},uTime:{value:0},
    uLight:{value:0},uAmbient:{value:1},uBow:{value:new THREE.Vector3(...bowCosines)}};
  const mat=new THREE.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec2 aMist;
      uniform float uTime;
      uniform vec3 uDir;
      varying vec2 vUV;
      varying vec3 vEye;
      varying vec3 vSun;
      varying float vLife;
      void main(){
        float t=fract(uTime*.333+aMist.x);
        vec3 p=position+vec3(t*3.,.46+t*6.8,sin(aMist.x*22.)*t*2.7);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=(uv-.5)*aMist.y*(3.+7.*t);
        vEye=-mv.xyz;
        vSun=mat3(viewMatrix)*uDir;
        vUV=uv;
        vLife=sin(3.14159265*t);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform sampler2D map;
      uniform vec3 uBow;
      uniform float uLight;
      uniform float uAmbient;
      varying vec3 vSun;
      varying vec3 vEye;
      varying vec2 vUV;
      varying float vLife;
      void main(){
        float a=texture2D(map,vUV).a*vLife;
        vec3 mist=vec3(.76,.87,.96)*uAmbient;
        if(uLight>.02){
          float cs=dot(normalize(vEye),vSun);
          vec3 q=(vec3(cs)-uBow)*107.;
          vec3 bow=exp(-q*q)*uLight;
          mist+=bow*2.2;
          a*=1.+dot(bow,vec3(.38));
        }
        gl_FragColor=vec4(mist,a*.16);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name="Gorg · boirina";
  mesh.position.set(x,y,z);
  mesh.renderOrder=3;
  const update=(time:number,night:number,direct:number,dir:THREE.Vector3)=>{
    u.uTime.value=time;
    u.uDir.value.copy(dir);
    u.uLight.value=direct;
    u.uAmbient.value=.115+.68*(1-night);
  };
  return {mesh,update};
}
