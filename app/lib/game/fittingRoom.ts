import * as THREE from "three";

// Preview the real rig in its own lighting, independent of where the
// player opened the wardrobe. Screen coordinates use CSS pixels.
export function fittingFrame(width:number,height:number,panel:{left:number;top:number;width:number}) {
  const below=panel.width>width*.9 && panel.top>0;
  const w=Math.max(1,below?width:panel.left);
  const h=Math.max(1,below?panel.top:height);
  const size=Math.max(1,Math.min(w,h));
  return {x:w*.5,y:h*.5,scale:size/3.55};
}

export function fittingRoom(wood?:THREE.Material) {
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,80);
  const warm=new THREE.DirectionalLight(0xffdfbc,2.4);
  const rim=new THREE.DirectionalLight(0xffdb9c,3.8);
  warm.position.set(3.1,4,4);
  rim.position.set(-2.2,3.1,-3.6);
  scene.add(warm,rim,new THREE.HemisphereLight(0xdce9ff,0xd7b194,1.43));
  scene.background=new THREE.Color(0x263e39);
  // An orthographic preview has no perspective sky direction. Put a
  // cyclorama behind the turntable, with a soft pool of light at its feet.
  camera.position.set(0,3.1,9);
  camera.lookAt(0,1.12,0);
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(72,72),new THREE.ShaderMaterial({
    depthWrite:false,
    vertexShader:`varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    void main(){
      float field=exp(-.51*dot(p-vec2(-.37,.38),p-vec2(-.37,.38)));
      float floorLight=exp(-.32*p.x*p.x-4.*pow(abs(p.y+1.48),2.));
      vec2 shadow=vec2(p.x*1.02,(p.y+1.33)*5.1);
      float contact=(1.-smoothstep(1.05,1.95,length(shadow)))*.81;
      vec3 tint=vec3(.039,.081,.086)+vec3(.247,.302,.227)*field+vec3(.12,.085,.044)*floorLight;
      tint+=vec3(.054,.048,.016)*smoothstep(-2.,1.4,p.y)*exp(-.33*abs(p.x+1.4));
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      gl_FragColor=vec4(tint*(1.-contact)+(grain-.5)*.011,1.);
    }`
  }));
  backdrop.position.set(0,1.12,0).addScaledVector(camera.getWorldDirection(new THREE.Vector3()),12);
  backdrop.quaternion.copy(camera.quaternion);
  backdrop.renderOrder=-2;
  scene.add(backdrop);
  scene.environmentIntensity=.38;
  const timber=wood || new THREE.MeshStandardMaterial({color:0x5e412e});
  const bronze=new THREE.MeshStandardMaterial({color:0xc69450,roughness:.36,metalness:.61});
  const edge=new THREE.MeshStandardMaterial({color:0x312c29,roughness:.6});
  const platter=new THREE.Group();
  scene.add(platter);
  const disk=(r:number,h:number,y:number,m:THREE.Material)=>{
    const part=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,96),m);
    part.position.y=y;platter.add(part);
  };
  disk(1.59,.094,-.047,timber);
  disk(1.6,.027,-.095,bronze);
  disk(1.57,.097,-.156,edge);
  disk(1.55,.026,-.211,bronze);
  disk(1.42,.09,-.254,edge);
  for(const r of [1.32,1.41,1.554]){
    const inlay=new THREE.Mesh(new THREE.RingGeometry(r-.014,r,96).rotateX(-Math.PI/2),bronze);
    inlay.position.y=.003;platter.add(inlay);
  }
  const ticks=new THREE.InstancedMesh(new THREE.BoxGeometry(.012,.008,1),bronze,96);
  for(let i=0;i<96;i++){
    const a=2*Math.PI*i/96;
    ticks.setMatrixAt(i,new THREE.Matrix4().makeRotationY(a)
      .scale(new THREE.Vector3(i%12===0?2:1,1,i%12===0?.105:i%3===0?.077:.035))
      .setPosition(1.484*Math.sin(a),.002,1.484*Math.cos(a)));
  }
  platter.add(ticks);
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(2.84,2.84).rotateX(-Math.PI/2),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 coord;
    void main(){coord=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 coord;
    void main(){
      vec2 foot=vec2(abs(coord.x)-.127,coord.y+.075);
      float a=.68*exp(-dot(coord,coord)*23.)+.65*exp(-dot(foot,foot)*125.);
      gl_FragColor=vec4(.05,.022,.008,min(.9,a));
    }`,
  }));
  shade.position.y=.006;platter.add(shade);
  const pos=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3();
  function draw(renderer:THREE.WebGLRenderer,env:THREE.Texture|null,model:THREE.Group,panel:HTMLElement,angle:number,hat=false) {
    const {clientWidth:w,clientHeight:h}=renderer.domElement;
    const frame=fittingFrame(w,h,panel.getBoundingClientRect());
    if (hat) frame.scale *= .94;
    camera.left=-frame.x/frame.scale;
    const lift = hat ? .34 : 0;
    camera.top=frame.y/frame.scale+lift;
    camera.right=(w-frame.x)/frame.scale;
    camera.bottom=(frame.y-h)/frame.scale+lift;
    camera.updateProjectionMatrix();
    scene.environment=env;
    const parent=model.parent,visible=model.visible;
    pos.copy(model.position);q.copy(model.quaternion);scale.copy(model.scale);
    try {
      model.position.set(0,0,0);model.rotation.set(0,angle,0);model.scale.setScalar(1);model.visible=true;
      platter.rotation.y=angle;
      scene.add(model);
      renderer.render(scene,camera);
    } finally {
      scene.remove(model);
      parent?.add(model);
      model.position.copy(pos);model.quaternion.copy(q);model.scale.copy(scale);model.visible=visible;
      model.updateMatrixWorld(true);
    }
  }
  function dispose() {
    backdrop.geometry.dispose(); backdrop.material.dispose();
    ticks.dispose();
    platter.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
    if(!wood)timber.dispose();
    bronze.dispose();edge.dispose();shade.material.dispose();
    scene.environment=scene.background=null;
  }
  return {draw,dispose};
}
